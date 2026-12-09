import { handler, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth";
import { patchDproCondition } from "@/server/services/dpro-conditions";
import { dproConditionPatchSchema } from "@/lib/domain/dpro-condition";

export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("admin");
  await patchDproCondition(user, (await params).id, await parseJson(req, dproConditionPatchSchema));
  return ok({ ok: true });
});
