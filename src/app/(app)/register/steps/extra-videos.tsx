"use client";
// 1位のほかに紐付ける動画（2位・3位）。登録ウィザードの「クリエイティブ」と、詳細画面の「動画を追加」で共有する。
import { useRef, useState, type DragEvent } from "react";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";
import { MAX_EXTRA_VIDEOS } from "@/lib/domain/combination-videos";
import { emptyExtraVideo, type ExtraVideoRow, type FormState } from "../form-state";
import { SectionLabel, captureVideoFrame, upload, type StepProps } from "./shared";

interface VideoSlotProps {
  value: ExtraVideoRow;
  onChange: (patch: Partial<ExtraVideoRow>) => void;
  error?: string;
}

/** 動画の配信金額（円・任意）。 */
export function SpendField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="配信金額（円・任意）" hint="あとから詳細ページでも変えられます">
      <Input value={value} inputMode="numeric" onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))} placeholder="例：500000" />
    </Field>
  );
}

/** 動画1本分の入力（ファイルのドラッグ／選択、またはURLだけ）。 */
export function VideoSlot({ value, onChange, error }: VideoSlotProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await upload("video", file);
      const meta = await captureVideoFrame(file);
      const thumb = meta.thumb ? await upload("screenshot", meta.thumb, "thumb.jpg") : null;
      onChange({
        r2Key: res.key, fileSha256: res.sha256, fileName: file.name, thumbnailKey: thumb?.key ?? "",
        durationSec: meta.duration ? meta.duration.toFixed(1) : "", width: String(meta.width || ""), height: String(meta.height || ""),
      });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setDragging(false); void onFile(e.dataTransfer.files?.[0]); }}
        className={`border border-dashed px-4 py-4 text-sm flex flex-wrap items-center gap-x-3 gap-y-2 ${dragging ? "border-orange bg-orange-tint" : error && !value.r2Key ? "border-red" : "border-line-2"}`}
      >
        {value.thumbnailKey ? (
          // eslint-disable-next-line @next/next/no-img-element -- private R2 file
          <img src={`/api/files/${value.thumbnailKey}`} alt="" className="w-20 h-12 object-cover bg-ink-3" />
        ) : null}
        <span className="min-w-0 truncate">{uploading ? "アップロードしています…" : value.fileName || "ファイルをここにドラッグ または"}</span>
        <Button size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>ファイルを選ぶ</Button>
        {value.r2Key ? <Button size="sm" variant="ghost" className="underline" onClick={() => onChange({ r2Key: "", fileSha256: "", fileName: "", thumbnailKey: "", durationSec: "", width: "", height: "" })}>外す</Button> : null}
        <input ref={inputRef} type="file" accept="video/mp4,video/quicktime" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      <Field label="または 動画のURL" error={error}>
        <Input value={value.sourceUrl} onChange={(e) => onChange({ sourceUrl: e.target.value })} placeholder="https://" invalid={Boolean(error)} />
      </Field>
      <SpendField value={value.spend} onChange={(spend) => onChange({ spend })} />
    </div>
  );
}

/** 登録ウィザード: 1位の動画の下に、2位・3位を追加する。 */
export function ExtraVideosEditor({ state, update, errors }: StepProps) {
  const rows = state.extraVideos;
  const set = (fn: (r: ExtraVideoRow[]) => ExtraVideoRow[]) => update((s: FormState) => ({ ...s, extraVideos: fn(s.extraVideos) }));
  return (
    <div className="flex flex-col gap-3">
      <SectionLabel>この記事LPの動画（上位{MAX_EXTRA_VIDEOS + 1}本まで）</SectionLabel>
      <p className="text-xs text-ink-3">上で入れた動画が1位です。2位・3位はファイルかURLだけ入れてください。解析は登録後にAIが行います。</p>
      {rows.map((v, i) => (
        <div key={i} className="border border-line p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">{i + 2}位の動画</p>
            <Button size="xs" onClick={() => set((r) => r.filter((_, j) => j !== i))}>削除</Button>
          </div>
          <VideoSlot value={v} onChange={(patch) => set((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))} error={errors[`extra.${i}.sourceUrl`]} />
        </div>
      ))}
      {rows.length < MAX_EXTRA_VIDEOS ? (
        <Button size="sm" className="w-fit" onClick={() => set((r) => [...r, emptyExtraVideo()])}>＋ {rows.length + 2}位の動画を追加</Button>
      ) : null}
    </div>
  );
}
