import { z } from "zod";
import { handler, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth";
import { setVideoSpend } from "@/server/services/combination-videos";
import { videoSpendSchema } from "@/lib/domain/combination-videos";

const bodySchema = z.object({ spend: videoSpendSchema });

/** 動画1本の配信金額（手入力）を更新する。spend 未指定で未入力に戻す。 */
export const PUT = handler(async (req: Request, { params }: { params: Promise<{ id: string; creativeId: string }> }) => {
  const user = await requireUser("edit_own");
  const { id, creativeId } = await params;
  const body = await parseJson(req, bodySchema);
  await setVideoSpend(user, id, creativeId, body.spend ?? null);
  return ok({ ok: true });
});
