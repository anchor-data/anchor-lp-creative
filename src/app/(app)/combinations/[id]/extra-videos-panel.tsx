"use client";
// 詳細画面: 1位のほかに紐付いた動画（2位・3位）の追加と削除。
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { api, errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";
import { useConfirm } from "@/components/confirm";
import { useAnalysisRunner } from "@/components/analysis-runner";
import { extraVideosSchema } from "@/lib/domain/combination-videos";
import { emptyExtraVideo, extraVideosPayload, type ExtraVideoRow, type FormState } from "../../register/form-state";
import { VideoSlot } from "../../register/steps/extra-videos";

export function AddVideoForm({ combinationId, nextRank }: { combinationId: string; nextRank: number }) {
  const router = useRouter();
  const toast = useToast();
  const analysisRunner = useAnalysisRunner();
  const [open, setOpen] = useState(false);
  const [row, setRow] = useState<ExtraVideoRow>(emptyExtraVideo());
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const [payload] = extraVideosPayload({ extraVideos: [row] } as FormState) as unknown[];
    const parsed = extraVideosSchema.safeParse([payload]);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "入力を確認してください");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const added = await api<{ creativeId: string; reused: boolean }>(`/api/combinations/${combinationId}/videos`, { method: "POST", json: payload });
      toast.info(added.reused ? `${nextRank}位の動画を追加しました（登録済みの同じ動画を使いました）` : `${nextRank}位の動画を追加しました。AIが解析します`);
      if (!added.reused) analysisRunner.enqueue({
        label: `${nextRank}位の動画`,
        creative: { id: added.creativeId, r2Key: row.r2Key || null, url: row.r2Key ? null : row.sourceUrl.trim() || null, mainCopy: null, productName: null, applyScript: true },
        articleId: null,
      });
      setRow(emptyExtraVideo());
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <Button size="sm" className="w-fit" onClick={() => setOpen(true)}>＋ {nextRank}位の動画を追加</Button>;
  return (
    <div className="border border-line p-4 flex flex-col gap-3 max-w-xl">
      <p className="text-sm font-bold">{nextRank}位の動画を追加</p>
      <VideoSlot value={row} onChange={(patch) => setRow((r) => ({ ...r, ...patch }))} error={error} />
      <div className="flex gap-2">
        <Button size="sm" variant="dark" disabled={busy} onClick={submit}>{busy ? "追加しています…" : "追加する"}</Button>
        <Button size="sm" disabled={busy} onClick={() => { setOpen(false); setError(undefined); }}>やめる</Button>
      </div>
    </div>
  );
}

export function RemoveVideoButton({ combinationId, creativeId, rank }: { combinationId: string; creativeId: string; rank: number }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!(await confirm({ title: `${rank}位の動画を外しますか？`, message: "この事例との紐付けだけを外します。動画そのものは削除しません。", confirmLabel: "外す" }))) return;
    setBusy(true);
    try {
      await api(`/api/combinations/${combinationId}/videos/${creativeId}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };
  return <Button size="xs" disabled={busy} onClick={run}>外す</Button>;
}
