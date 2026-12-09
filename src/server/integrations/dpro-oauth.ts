import "server-only";
import { getRawClient } from "../db/client";
import { getEnv } from "../env";
import { ApiError } from "../http";

// OAuth 2.1 (authorization code + PKCE, dynamic client registration) against 動画広告分析Pro's MCP server.
// The server has no client_credentials grant, so an admin authorizes once from A-06 and we keep the
// refresh token. Tokens live in `settings` (key dpro_oauth), encrypted with a key derived from SERVICE_TOKEN.

export const DPRO_MCP_URL = "https://api.kashika-20mile.com/mcp";
const SETTINGS_KEY = "dpro_oauth";
const PENDING_PREFIX = "dpro_oauth_pending:";
const PENDING_TTL_MS = 10 * 60_000;
const SCOPE = "read";
const REFRESH_MARGIN_MS = 60_000;

export class DproNotConnectedError extends Error {
  constructor() {
    super("動画広告分析Proに接続されていません（A-06の「接続する」から認可してください）");
  }
}

interface ServerMetadata {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
}

export interface DproTokens {
  clientId: string;
  tokenEndpoint: string;
  accessToken: string;
  refreshToken: string | null;
  /** ms since epoch */
  expiresAt: number;
  scope: string;
  connectedAt: string;
}

interface Pending {
  verifier: string;
  redirectUri: string;
  clientId: string;
  tokenEndpoint: string;
  createdAt: number;
}

// --- encryption -----------------------------------------------------------------

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (bytes: Uint8Array): string => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function aesKey(): Promise<CryptoKey> {
  const secret = getEnv().SERVICE_TOKEN;
  if (!secret) throw new Error("SERVICE_TOKEN is required to store the DPro connection");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`dpro-oauth:${secret}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptJson(value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), data));
  return JSON.stringify({ iv: b64(iv), data: b64(sealed) });
}

export async function decryptJson<T>(stored: string): Promise<T> {
  const { iv, data } = JSON.parse(stored) as { iv: string; data: string };
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(), unb64(data));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

// --- storage --------------------------------------------------------------------

async function putSetting(key: string, valueJson: string, userId: string | null): Promise<void> {
  await getRawClient().execute({
    sql: "INSERT INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at",
    args: [key, valueJson, userId, new Date().toISOString()],
  });
}

async function getSetting(key: string): Promise<string | null> {
  const row = (await getRawClient().execute({ sql: "SELECT value_json FROM settings WHERE key = ?", args: [key] })).rows[0];
  return row ? String(row.value_json) : null;
}

async function loadTokens(): Promise<DproTokens | null> {
  const stored = await getSetting(SETTINGS_KEY);
  if (!stored) return null;
  try {
    return await decryptJson<DproTokens>(stored);
  } catch {
    return null; // SERVICE_TOKEN rotated or data corrupt: treat as not connected
  }
}

async function saveTokens(tokens: DproTokens, userId: string | null): Promise<void> {
  await putSetting(SETTINGS_KEY, await encryptJson(tokens), userId);
}

export async function dproConnection(): Promise<{ connected: boolean; connectedAt: string | null }> {
  const t = await loadTokens();
  return { connected: Boolean(t), connectedAt: t?.connectedAt ?? null };
}

export async function disconnectDpro(): Promise<void> {
  await getRawClient().execute({ sql: "DELETE FROM settings WHERE key = ?", args: [SETTINGS_KEY] });
}

// --- discovery ------------------------------------------------------------------

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new ApiError("UPSTREAM_ERROR", `動画広告分析Proの認証情報を取得できませんでした（${res.status}）`);
  return (await res.json()) as T;
}

async function discover(): Promise<ServerMetadata> {
  const resource = await getJson<{ authorization_servers?: string[] }>("https://api.kashika-20mile.com/.well-known/oauth-protected-resource/mcp");
  const issuer = resource.authorization_servers?.[0];
  if (!issuer) throw new ApiError("UPSTREAM_ERROR", "動画広告分析Proの認可サーバーが見つかりません");
  const u = new URL(issuer);
  // RFC 8414 puts the issuer path after the well-known segment.
  return getJson<ServerMetadata>(`${u.origin}/.well-known/oauth-authorization-server${u.pathname === "/" ? "" : u.pathname}`);
}

// --- authorize / callback -------------------------------------------------------

export async function startAuthorization(redirectUri: string, userId: string): Promise<string> {
  const meta = await discover();
  if (!meta.registration_endpoint) throw new ApiError("UPSTREAM_ERROR", "動画広告分析Proがクライアント登録に対応していません");
  const reg = await fetch(meta.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      client_name: "anchor-lp",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPE,
    }),
  });
  if (!reg.ok) throw new ApiError("UPSTREAM_ERROR", `動画広告分析Proへのクライアント登録に失敗しました（${reg.status}）`);
  const { client_id: clientId } = (await reg.json()) as { client_id: string };

  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const pending: Pending = { verifier, redirectUri, clientId, tokenEndpoint: meta.token_endpoint, createdAt: Date.now() };
  await putSetting(PENDING_PREFIX + state, JSON.stringify(pending), userId);

  const url = new URL(meta.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: SCOPE,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: DPRO_MCP_URL,
  }).toString();
  return url.toString();
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

async function tokenRequest(endpoint: string, body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) throw new ApiError("UPSTREAM_ERROR", `動画広告分析Proのトークン取得に失敗しました（${res.status}）`);
  return (await res.json()) as TokenResponse;
}

export async function completeAuthorization(code: string, state: string, userId: string): Promise<void> {
  const key = PENDING_PREFIX + state;
  const stored = await getSetting(key);
  if (!stored) throw new ApiError("VALIDATION_ERROR", "認可の確認に失敗しました。もう一度「接続する」から始めてください");
  await getRawClient().execute({ sql: "DELETE FROM settings WHERE key = ?", args: [key] });
  const pending = JSON.parse(stored) as Pending;
  if (Date.now() - pending.createdAt > PENDING_TTL_MS) throw new ApiError("VALIDATION_ERROR", "認可の有効時間が過ぎました。もう一度お試しください");
  const t = await tokenRequest(pending.tokenEndpoint, {
    grant_type: "authorization_code",
    code,
    redirect_uri: pending.redirectUri,
    client_id: pending.clientId,
    code_verifier: pending.verifier,
    resource: DPRO_MCP_URL,
  });
  await saveTokens(
    {
      clientId: pending.clientId,
      tokenEndpoint: pending.tokenEndpoint,
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? null,
      expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000,
      scope: t.scope ?? SCOPE,
      connectedAt: new Date().toISOString(),
    },
    userId,
  );
}

// --- access token ---------------------------------------------------------------

/** Returns a valid access token, refreshing (and rotating the refresh token) when it is about to expire. */
export async function getDproAccessToken(opts: { forceRefresh?: boolean } = {}): Promise<string> {
  const tokens = await loadTokens();
  if (!tokens) throw new DproNotConnectedError();
  if (!opts.forceRefresh && tokens.expiresAt - REFRESH_MARGIN_MS > Date.now()) return tokens.accessToken;
  if (!tokens.refreshToken) {
    await disconnectDpro();
    throw new DproNotConnectedError();
  }
  let t: TokenResponse;
  try {
    t = await tokenRequest(tokens.tokenEndpoint, { grant_type: "refresh_token", refresh_token: tokens.refreshToken, client_id: tokens.clientId, resource: DPRO_MCP_URL });
  } catch (err) {
    throw new ApiError("UPSTREAM_ERROR", `動画広告分析Proの認可が切れています。A-06から接続し直してください（${err instanceof Error ? err.message : String(err)}）`);
  }
  await saveTokens(
    { ...tokens, accessToken: t.access_token, refreshToken: t.refresh_token ?? tokens.refreshToken, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000, scope: t.scope ?? tokens.scope },
    null,
  );
  return t.access_token;
}
