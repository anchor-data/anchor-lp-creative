import { handler, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createDproCondition, listDproConditionsAdmin } from "@/server/services/dpro-conditions";
import { dproConditionSchema } from "@/lib/domain/dpro-condition";

export const GET = handler(async () => {
  await requireUser("admin");
  return ok({ items: await listDproConditionsAdmin() });
});

export const POST = handler(async (req: Request) => {
  const user = await requireUser("admin");
  return ok({ id: await createDproCondition(user, await parseJson(req, dproConditionSchema)) }, { status: 201 });
});
