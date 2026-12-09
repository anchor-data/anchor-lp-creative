"use client";
import { useState } from "react";
import { MEDIA } from "@/lib/domain/constants";
import { parseKeywords, type DproConditionInput } from "@/lib/domain/dpro-condition";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { api, errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";

export const EMPTY_CONDITION: DproConditionInput = { categoryId: "", dproGenre: null, keywords: [], media: [], minEstSpend: null, minDays: null, topN: 20, isActive: true };

const toNumber = (v: string): number | null => (v.trim() === "" ? null : Number(v));

interface Props {
  initial: DproConditionInput;
  categories: { id: string; label: string }[];
  submitLabel: string;
  onSubmit: (value: DproConditionInput) => Promise<void>;
  onCancel?: () => void;
}

export function ConditionForm({ initial, categories, submitLabel, onSubmit, onCancel }: Props) {
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [keywords, setKeywords] = useState(initial.keywords.join(", "));
  const [genreQuery, setGenreQuery] = useState("");
  const [genres, setGenres] = useState<{ id: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);

  const searchGenres = async () => {
    setBusy(true);
    try { setGenres((await api<{ genres: { id: string; name: string }[] }>(`/api/admin/integrations/dpro/genres?name=${encodeURIComponent(genreQuery)}`)).genres); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const submit = async () => {
    setBusy(true);
    try { await onSubmit({ ...v, keywords: parseKeywords(keywords) }); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="取り込み先の業種カテゴリ" required>
          <Select value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value })}>
            <option value="">選んでください</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label="DProのジャンルID" hint="空欄なら全ジャンルが対象です。下で名前から探せます">
          <Input value={v.dproGenre ?? ""} inputMode="numeric" onChange={(e) => setV({ ...v, dproGenre: e.target.value.trim() || null })} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        <Field label="ジャンルを名前で探す" className="w-64"><Input value={genreQuery} onChange={(e) => setGenreQuery(e.target.value)} placeholder="例：洗顔" className="h-9" /></Field>
        <Button size="sm" variant="dark" disabled={busy} onClick={searchGenres}>探す</Button>
        {genres?.map((g) => <Button key={g.id} size="xs" onClick={() => setV({ ...v, dproGenre: g.id })}>{g.name}（{g.id}）</Button>)}
        {genres?.length === 0 ? <span className="text-xs text-ink-3">見つかりませんでした</span> : null}
      </div>
      <Field label="キーワード" hint="カンマか改行で区切ります（10個まで）。どれかに当てはまる広告を探します">
        <Textarea value={keywords} onChange={(e) => setKeywords(e.target.value)} className="min-h-16" />
      </Field>
      <Field label="媒体" hint="未選択なら全媒体が対象です">
        <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
          {MEDIA.map((m) => (
            <Checkbox key={m.code} label={m.label} checked={v.media.includes(m.code)} onChange={(on) => setV({ ...v, media: on ? [...v.media, m.code] : v.media.filter((x) => x !== m.code) })} />
          ))}
        </div>
      </Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="推定消化額の下限（円）"><Input value={v.minEstSpend ?? ""} inputMode="numeric" onChange={(e) => setV({ ...v, minEstSpend: toNumber(e.target.value) })} /></Field>
        <Field label="配信日数の下限（日）"><Input value={v.minDays ?? ""} inputMode="numeric" onChange={(e) => setV({ ...v, minDays: toNumber(e.target.value) })} /></Field>
        <Field label="取り込む件数（上位）" hint="1〜100"><Input value={v.topN} inputMode="numeric" onChange={(e) => setV({ ...v, topN: Number(e.target.value) || 0 })} /></Field>
      </div>
      <div className="flex items-center justify-between">
        <Checkbox label="この条件を使う" checked={v.isActive} onChange={(on) => setV({ ...v, isActive: on })} />
        <div className="flex gap-2">
          {onCancel ? <Button size="sm" onClick={onCancel}>キャンセル</Button> : null}
          <Button size="sm" variant="primary" disabled={busy || !v.categoryId} onClick={submit}>{submitLabel}</Button>
        </div>
      </div>
    </div>
  );
}
