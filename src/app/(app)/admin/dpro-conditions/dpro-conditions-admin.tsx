"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mediaLabel } from "@/lib/domain/constants";
import type { DproConditionInput } from "@/lib/domain/dpro-condition";
import type { AdminDproCondition } from "@/server/services/dpro-conditions";
import { dateTime } from "@/lib/format";
import { Button, Card, Chip, EmptyState } from "@/components/ui";
import { api } from "@/components/client";
import { useToast } from "@/components/toast";
import { ConditionForm, EMPTY_CONDITION } from "./condition-form";

interface Props {
  conditions: AdminDproCondition[];
  categories: { id: string; label: string }[];
}

const yen = (n: number | null): string => (n === null ? "指定なし" : `${n.toLocaleString("ja-JP")}円以上`);

export function DproConditionsAdmin({ conditions, categories }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<string | "new" | null>(null);

  const save = async (id: string | null, value: DproConditionInput) => {
    if (id) await api(`/api/admin/dpro-conditions/${id}`, { method: "PATCH", json: value });
    else await api("/api/admin/dpro-conditions", { method: "POST", json: value });
    toast.info("保存しました");
    setEditing(null);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-3 max-w-3xl">
        ジョブ J-06（A-06から手動で実行）が、ここで有効にしている条件ごとに動画広告分析Proを検索し、推定消化額の伸びが大きい順に上位の広告を取り込み候補に入れます。
        条件は削除できません。使わないものは「この条件を使う」を外してください。
      </p>
      <div><Button variant="primary" size="sm" disabled={editing === "new"} onClick={() => setEditing("new")}>条件を追加</Button></div>
      {editing === "new" ? <Card className="p-5"><ConditionForm initial={EMPTY_CONDITION} categories={categories} submitLabel="追加" onSubmit={(v) => save(null, v)} onCancel={() => setEditing(null)} /></Card> : null}
      {conditions.length === 0 && editing !== "new" ? <EmptyState title="取り込み条件がまだありません">「条件を追加」から登録すると、J-06 で候補を取り込めます。</EmptyState> : null}
      {conditions.map((c) => (
        <Card key={c.id} className={`p-5 ${c.isActive ? "" : "opacity-60"}`}>
          {editing === c.id ? (
            <ConditionForm initial={c} categories={categories} submitLabel="保存" onSubmit={(v) => save(c.id, v)} onCancel={() => setEditing(null)} />
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-2 text-sm">
                <p className="font-bold">{c.categoryLabel}{c.isActive ? null : <span className="text-xs text-ink-3 font-normal ml-2">使っていません</span>}</p>
                <dl className="grid grid-cols-[8rem_1fr] gap-y-1">
                  <dt className="text-ink-3">ジャンルID</dt><dd>{c.dproGenre ?? "全ジャンル"}</dd>
                  <dt className="text-ink-3">キーワード</dt><dd className="flex flex-wrap gap-1">{c.keywords.length ? c.keywords.map((k) => <Chip key={k}>{k}</Chip>) : "指定なし"}</dd>
                  <dt className="text-ink-3">媒体</dt><dd>{c.media.length ? c.media.map(mediaLabel).join("・") : "全媒体"}</dd>
                  <dt className="text-ink-3">推定消化額</dt><dd>{yen(c.minEstSpend)}</dd>
                  <dt className="text-ink-3">配信日数</dt><dd>{c.minDays === null ? "指定なし" : `${c.minDays}日以上`}</dd>
                  <dt className="text-ink-3">取り込む件数</dt><dd>上位{c.topN}件</dd>
                </dl>
                <p className="text-xs text-ink-4">取り込んだ候補：{c.candidateCount}件 ／ 更新：{dateTime(c.updatedAt)}</p>
              </div>
              <Button size="sm" onClick={() => setEditing(c.id)}>編集</Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
