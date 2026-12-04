"use client";
// S-03 「編集」: edits a registered combination in place: info, 手入力の実績 and judgment.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MEDIA } from "@/lib/domain/constants";
import { combinationEditSchema, type CombinationEdit, type EditJudge } from "@/lib/domain/combination-edit";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { api, errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";
import { CategorySelect, type CategoryOption } from "../../register/steps/shared";

export interface EditProduct {
  clientName: string;
  targetGender: string;
  targetAge: string;
  targetPain: string;
  priceRange: string;
  offer: string;
  usp: string;
}

/** 手入力の実績。null = 連携データ（または複数期間）の事例で、数字は直接変えられない。 */
export interface EditMetrics {
  spend: number | null;
  imp: number | null;
  click: number | null;
  pv: number | null;
  cv: number | null;
  mcv: number | null;
  fsver: number | null;
  oar: number | null;
}

const METRIC_FIELDS = [
  { key: "spend", label: "配信金額（円）", required: true },
  { key: "imp", label: "表示回数" },
  { key: "click", label: "クリック数" },
  { key: "pv", label: "PV数" },
  { key: "cv", label: "CV数", required: true },
  { key: "mcv", label: "mCV数" },
  { key: "fsver", label: "FSVER（%）" },
  { key: "oar", label: "OAR（%）" },
] as const satisfies readonly { key: keyof EditMetrics; label: string; required?: boolean }[];

const PRODUCT_FIELDS = [
  { key: "targetGender", label: "ターゲット性別" },
  { key: "targetAge", label: "ターゲット年代" },
  { key: "targetPain", label: "ターゲットの悩み" },
  { key: "priceRange", label: "価格帯" },
  { key: "offer", label: "オファー" },
] as const satisfies readonly { key: keyof EditProduct; label: string }[];

export interface EditInitial {
  updatedAt: string;
  productName: string;
  categoryId: string;
  articleTitle: string;
  media: string;
  startDate: string;
  endDate: string | null;
  targetCpa: number | null;
  judge: EditJudge;
  judgeReason: string;
  product: EditProduct;
  mainCopy: string;
  finalLpUrl: string;
  metrics: EditMetrics | null;
}

export interface EditPanelProps {
  id: string;
  initial: EditInitial;
  categories: CategoryOption[];
  /** Metrics come from Squad beyond / DPro by media, so media stays fixed. */
  mediaLocked: boolean;
  /** Market cases have no own judgment. */
  market: boolean;
  onClose: () => void;
}

interface FormValues {
  productName: string;
  categoryId: string;
  articleTitle: string;
  media: string;
  startDate: string;
  endDate: string;
  targetCpa: string;
  judge: EditJudge;
  judgeReason: string;
  product: EditProduct;
  mainCopy: string;
  finalLpUrl: string;
  metrics: Record<keyof EditMetrics, string> | null;
}

const asText = (n: number | null): string => (n === null ? "" : String(n));
/** "" → null (the schema then rejects it for required numbers); anything else → Number (NaN fails the schema). */
const asNumber = (v: string): number | null => {
  const t = v.replaceAll(",", "").trim();
  return t === "" ? null : Number(t);
};

function toForm(i: EditInitial): FormValues {
  return {
    ...i,
    endDate: i.endDate ?? "",
    targetCpa: asText(i.targetCpa),
    metrics: i.metrics ? (Object.fromEntries(METRIC_FIELDS.map((f) => [f.key, asText(i.metrics?.[f.key] ?? null)])) as Record<keyof EditMetrics, string>) : null,
  };
}

function toInput(v: FormValues, updatedAt: string): unknown {
  return {
    ...v,
    updatedAt,
    endDate: v.endDate || null,
    targetCpa: asNumber(v.targetCpa),
    metrics: v.metrics ? Object.fromEntries(METRIC_FIELDS.map((f) => [f.key, asNumber(v.metrics?.[f.key] ?? "")])) : undefined,
  };
}

export function EditPanel({ id, initial, categories, mediaLocked, market, onClose }: EditPanelProps) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<FormValues>(() => toForm(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<FormValues>) => setV((prev) => ({ ...prev, ...patch }));
  const setProduct = (patch: Partial<EditProduct>) => setV((prev) => ({ ...prev, product: { ...prev.product, ...patch } }));
  const setMetric = (key: keyof EditMetrics, value: string) => setV((prev) => (prev.metrics ? { ...prev, metrics: { ...prev.metrics, [key]: value } } : prev));

  const save = async () => {
    const parsed = combinationEditSchema.safeParse(toInput(v, initial.updatedAt));
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join(".") || "form", i.message])));
      toast.error("入力内容を確認してください");
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api(`/api/combinations/${id}`, { method: "PATCH", json: parsed.data satisfies CombinationEdit });
      toast.info("保存しました");
      onClose();
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-line-2 w-full md:w-[680px] h-full flex flex-col">
      <div className="px-4 py-3 border-b border-line-3 shrink-0">
        <p className="text-base font-bold">事例を編集</p>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="商材名" required error={errors.productName} hint="同じ商材の他の事例にも反映されます">
          <Input value={v.productName} onChange={(e) => set({ productName: e.target.value })} invalid={Boolean(errors.productName)} />
        </Field>
        <Field label="業種カテゴリ" required error={errors.categoryId} hint="変えると同じ商材の事例の自動判定を計算し直します">
          <CategorySelect value={v.categoryId} onChange={(categoryId) => set({ categoryId })} categories={categories} invalid={Boolean(errors.categoryId)} />
        </Field>
      </div>
      <Field label="クライアント名" required error={errors["product.clientName"]} hint="同じ商材の他の事例にも反映されます">
        <Input value={v.product.clientName} onChange={(e) => setProduct({ clientName: e.target.value })} invalid={Boolean(errors["product.clientName"])} />
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        {PRODUCT_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} error={errors[`product.${f.key}`]}>
            <Input value={v.product[f.key]} onChange={(e) => setProduct({ [f.key]: e.target.value })} invalid={Boolean(errors[`product.${f.key}`])} />
          </Field>
        ))}
      </div>
      <Field label="強み（USP）" error={errors["product.usp"]}>
        <Textarea value={v.product.usp} onChange={(e) => setProduct({ usp: e.target.value })} />
      </Field>
      <Field label="メインコピー" error={errors.mainCopy} hint="このクリエイティブを使う他の事例にも反映されます">
        <Input value={v.mainCopy} onChange={(e) => set({ mainCopy: e.target.value })} invalid={Boolean(errors.mainCopy)} />
      </Field>
      <Field label="記事タイトル" error={errors.articleTitle}>
        <Input value={v.articleTitle} onChange={(e) => set({ articleTitle: e.target.value })} invalid={Boolean(errors.articleTitle)} />
      </Field>
      <Field label="商品LPのURL" error={errors.finalLpUrl} hint="https:// で始まるURL。空欄にすると未設定に戻ります">
        <Input value={v.finalLpUrl} onChange={(e) => set({ finalLpUrl: e.target.value })} placeholder="https://" invalid={Boolean(errors.finalLpUrl)} />
      </Field>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="媒体" required error={errors.media} hint={mediaLocked ? "連携データの事例は変えられません" : undefined}>
          <Select value={v.media} onChange={(e) => set({ media: e.target.value })} disabled={mediaLocked}>
            {MEDIA.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
          </Select>
        </Field>
        <Field label="配信開始日" required error={errors.startDate}>
          <Input type="date" value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} invalid={Boolean(errors.startDate)} />
        </Field>
        <Field label="配信終了日" error={errors.endDate} hint="配信中なら空欄">
          <Input type="date" value={v.endDate} onChange={(e) => set({ endDate: e.target.value })} invalid={Boolean(errors.endDate)} />
        </Field>
      </div>
      {market ? null : v.metrics ? (
        <fieldset className="flex flex-col gap-2 border border-line p-3">
          <legend className="px-1 text-sm font-bold">実績（手入力）</legend>
          <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
            {METRIC_FIELDS.map((f) => (
              <Field key={f.key} label={f.label} required={"required" in f} error={errors[`metrics.${f.key}`]}>
                <Input inputMode="decimal" value={v.metrics?.[f.key] ?? ""} onChange={(e) => setMetric(f.key, e.target.value)} invalid={Boolean(errors[`metrics.${f.key}`])} />
              </Field>
            ))}
          </div>
          <p className="text-xs text-ink-3">保存すると、CPA・mCVRと当たり判定を計算し直します。</p>
        </fieldset>
      ) : (
        <p className="text-xs text-ink-3 border border-line bg-canvas px-3 py-2">実績の数字は、連携データ（Squad beyond・DPro）から自動で取得されるため、ここでは変えられません。</p>
      )}
      {market ? null : (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="目標CPA（円）" error={errors.targetCpa}>
            <Input inputMode="numeric" value={v.targetCpa} onChange={(e) => set({ targetCpa: e.target.value })} invalid={Boolean(errors.targetCpa)} />
          </Field>
          <Field label="判定" error={errors.judge}>
            <Select value={v.judge} onChange={(e) => set({ judge: e.target.value as EditJudge })}>
              <option value="auto">自動判定に任せる</option>
              <option value="hit">当たり（手動）</option>
              <option value="fair">まずまず（手動）</option>
              <option value="miss">外れ（手動）</option>
            </Select>
          </Field>
        </div>
      )}
      {!market && v.judge !== "auto" ? (
        <Field label="手動判定の理由（任意）" hint="500文字以内。例：CPA目標内・消化額基準クリア" error={errors.judgeReason}>
          <Textarea value={v.judgeReason} onChange={(e) => set({ judgeReason: e.target.value })} />
        </Field>
      ) : null}
      </div>
      <div className="flex justify-end gap-2 px-4 py-3 border-t border-line-3 shrink-0 bg-white">
        <Button size="sm" onClick={onClose} disabled={busy}>やめる</Button>
        <Button size="sm" variant="primary" onClick={() => void save()} disabled={busy} aria-busy={busy}>保存</Button>
      </div>
    </div>
  );
}
