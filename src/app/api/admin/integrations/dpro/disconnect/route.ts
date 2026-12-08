import { handler, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { disconnectDpro } from "@/server/integrations/dpro-oauth";

export const POST = handler(async () => {
  await requireUser("admin");
  await disconnectDpro();
  return ok({ ok: true });
});
