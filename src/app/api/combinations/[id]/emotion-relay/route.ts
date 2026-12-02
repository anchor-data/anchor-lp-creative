import { handler, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { generateEmotionRelay } from "@/server/services/emotion-relay";

/** Detail page「AIで総括を作る」: drafts the エモーションリレー総括 from the video and the article. */
export const POST = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireUser("register");
  return ok(await generateEmotionRelay((await params).id));
});
