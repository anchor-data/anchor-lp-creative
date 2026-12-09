import { listCategoriesAdmin } from "@/server/services/admin";
import { listDproConditionsAdmin } from "@/server/services/dpro-conditions";
import { PageTitle } from "@/components/ui";
import { DproConditionsAdmin } from "./dpro-conditions-admin";

export default async function DproConditionsPage() {
  const [conditions, cats] = await Promise.all([listDproConditionsAdmin(), listCategoriesAdmin()]);
  const parents = cats.filter((c) => !c.parentId);
  const categories = cats
    .filter((c) => c.parentId && c.isActive)
    .map((c) => ({ id: c.id, label: `${parents.find((p) => p.id === c.parentId)?.name ?? ""} ＞ ${c.name}` }));
  return (
    <>
      <PageTitle eyebrow="A-04">動画広告分析Proの取り込み条件</PageTitle>
      <DproConditionsAdmin conditions={conditions} categories={categories} />
    </>
  );
}
