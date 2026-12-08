import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { completeAuthorization } from "@/server/integrations/dpro-oauth";

/** OAuth redirect target. Always ends on A-06 with ?dpro=connected or ?dpro=error. */
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const back = (result: string, message?: string): Response => {
    const dest = new URL("/admin/integrations", url.origin);
    dest.searchParams.set("dpro", result);
    if (message) dest.searchParams.set("message", message.slice(0, 200));
    return NextResponse.redirect(dest);
  };
  try {
    const user = await requireUser("admin");
    const oauthError = url.searchParams.get("error");
    if (oauthError) return back("error", `認可が完了しませんでした（${oauthError}）`);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) return back("error", "認可の応答が正しくありません");
    await completeAuthorization(code, state, user.id);
    return back("connected");
  } catch (err) {
    console.error(JSON.stringify({ level: "error", where: "dpro-oauth-callback", message: err instanceof Error ? err.message : String(err) }));
    return back("error", err instanceof Error ? err.message : "接続に失敗しました");
  }
}
