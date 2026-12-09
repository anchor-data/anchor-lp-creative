import "server-only";
import { getRawClient } from "../db/client";
import { jstToday } from "@/lib/format";
import { DPRO_MCP_URL, getDproAccessToken } from "./dpro-oauth";

// Minimal MCP client (Streamable HTTP, JSON-RPC 2.0) for 動画広告分析Pro. Stateless per use:
// initialize → notifications/initialized → requests, all in one short-lived session.

const PROTOCOL_VERSION = "2025-03-26";

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

export class DproMcpError extends Error {}

interface RpcResponse {
  id?: number;
  result?: unknown;
  error?: { code: number; message: string };
}

/** DPro counts tool calls per user per JST day (1,000 on a normal contract, 30 on the trial). */
const DAILY_TOOL_CALL_LIMIT = 1000;

export class DproRateLimitError extends DproMcpError {}

async function reserveToolCall(): Promise<void> {
  const client = getRawClient();
  const date = jstToday();
  const used = Number((await client.execute({ sql: "SELECT SUM(count) n FROM api_usage WHERE provider = 'dpro' AND date = ?", args: [date] })).rows[0]?.n ?? 0);
  if (used >= DAILY_TOOL_CALL_LIMIT) throw new DproRateLimitError(`動画広告分析Proの1日の利用上限（${DAILY_TOOL_CALL_LIMIT}回）に達しました`);
  await client.execute({
    sql: "INSERT INTO api_usage (provider, date, minute, count) VALUES ('dpro', ?, ?, 1) ON CONFLICT (provider, date, minute) DO UPDATE SET count = count + 1",
    args: [date, new Date().toISOString().slice(11, 16)],
  });
}

/** Pulls the JSON-RPC message with `id` out of either a JSON body or an SSE stream. */
export function parseRpcBody(contentType: string, text: string, id: number): RpcResponse {
  if (contentType.includes("text/event-stream")) {
    for (const block of text.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (!data) continue;
      const msg = JSON.parse(data) as RpcResponse;
      if (msg.id === id) return msg;
    }
    throw new DproMcpError("MCPの応答に結果が含まれていません");
  }
  const msg = JSON.parse(text) as RpcResponse | RpcResponse[];
  const found = Array.isArray(msg) ? msg.find((m) => m.id === id) : msg;
  if (!found) throw new DproMcpError("MCPの応答に結果が含まれていません");
  return found;
}

export class DproMcpClient {
  private nextId = 1;
  private sessionId: string | null = null;
  private token = "";
  private ready = false;

  private async post(body: unknown, expectId?: number, retried = false): Promise<RpcResponse | null> {
    const res = await fetch(DPRO_MCP_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${this.token}`,
        ...(this.ready ? { "mcp-protocol-version": PROTOCOL_VERSION } : {}),
        ...(this.sessionId ? { "mcp-session-id": this.sessionId } : {}),
      },
      body: JSON.stringify(body),
    });
    if (res.status === 401 && !retried) {
      this.token = await getDproAccessToken({ forceRefresh: true });
      return this.post(body, expectId, true);
    }
    if (!res.ok) throw new DproMcpError(`動画広告分析Proへのリクエストが失敗しました（${res.status}）`);
    this.sessionId = res.headers.get("mcp-session-id") ?? this.sessionId;
    if (expectId === undefined) return null;
    const msg = parseRpcBody(res.headers.get("content-type") ?? "", await res.text(), expectId);
    if (msg.error) throw new DproMcpError(`動画広告分析Proがエラーを返しました：${msg.error.message}`);
    return msg;
  }

  private async request(method: string, params?: unknown): Promise<unknown> {
    const id = this.nextId++;
    return (await this.post({ jsonrpc: "2.0", id, method, params }, id))?.result;
  }

  async connect(): Promise<void> {
    this.token = await getDproAccessToken();
    await this.request("initialize", { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "anchor-lp", version: "0.1.0" } });
    this.ready = true;
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" });
  }

  async listTools(): Promise<McpTool[]> {
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    do {
      const r = (await this.request("tools/list", cursor ? { cursor } : {})) as { tools?: McpTool[]; nextCursor?: string };
      tools.push(...(r.tools ?? []));
      cursor = r.nextCursor;
    } while (cursor);
    return tools;
  }

  /** Calls a tool and returns its structured content, else the JSON found in its text content. */
  async callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    await reserveToolCall();
    const r = (await this.request("tools/call", { name, arguments: args })) as {
      isError?: boolean;
      structuredContent?: unknown;
      content?: { type: string; text?: string }[];
    };
    const text = (r.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
    if (r.isError) throw new DproMcpError(`ツール ${name} がエラーを返しました：${text.slice(0, 300)}`);
    if (r.structuredContent !== undefined) return r.structuredContent;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
}

export async function connectDproMcp(): Promise<DproMcpClient> {
  const client = new DproMcpClient();
  await client.connect();
  return client;
}
