import { handler, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { startAuthorization } from "@/server/integrations/dpro-oauth";

/** Starts the OAuth flow for 動画広告分析Pro and returns the URL the admin should be sent to. */
export const POST = handler(async (req: Request) => {
  const user = await requireUser("admin");
  const redirectUri = `${new URL(req.url).origin}/api/admin/integrations/dpro/callback`;
  return ok({ url: await startAuthorization(redirectUri, user.id) });
});
