import { handler, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { connectDproMcp } from "@/server/integrations/dpro-mcp";

/** Lists the tools 動画広告分析Pro's MCP exposes (used to check the connection and map fields). */
export const GET = handler(async () => {
  await requireUser("admin");
  const client = await connectDproMcp();
  return ok({ tools: await client.listTools() });
});
