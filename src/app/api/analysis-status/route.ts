import { z } from "zod";
import { handler, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth";
import { markAnalysisFailed } from "@/server/services/media-analysis";

const bodySchema = z.object({ kind: z.enum(["creative", "article"]), id: z.string().min(1).max(40) });

/** The browser reports a video analysis that did not finish, so the gallery stops showing 分析中. */
export const POST = handler(async (req: Request) => {
  await requireUser("register");
  const { kind, id } = await parseJson(req, bodySchema);
  await markAnalysisFailed(kind, id);
  return ok({ ok: true });
});
