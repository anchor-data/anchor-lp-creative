import { handler, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { removeExtraVideo } from "@/server/services/combination-videos";

/** 2位・3位の動画を外す。 */
export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string; creativeId: string }> }) => {
  const user = await requireUser("edit_own");
  const { id, creativeId } = await params;
  await removeExtraVideo(user, id, creativeId);
  return ok({ ok: true });
});
