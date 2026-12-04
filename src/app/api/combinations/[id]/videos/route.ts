import { handler, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth";
import { addExtraVideo } from "@/server/services/combination-videos";
import { extraVideoSchema } from "@/lib/domain/combination-videos";

type Ctx = { params: Promise<{ id: string }> };

/** 詳細画面「動画を追加」: 2位・3位の動画を紐付ける。 */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const user = await requireUser("edit_own");
  return ok(await addExtraVideo(user, (await params).id, await parseJson(req, extraVideoSchema)), { status: 201 });
});
