"use client";
// 勝因メモ: AIが書いたエモーションリレー総括（下書き）。人の編集は隣のメモ欄に残す。
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { api, errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";
import { dateTime } from "@/lib/format";

interface EmotionRelayAiProps {
  combinationId: string;
  text: string | null;
  at: string | null;
  canEdit: boolean;
}

export function EmotionRelayAi({ combinationId, text, at, canEdit }: EmotionRelayAiProps) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await api(`/api/combinations/${combinationId}/emotion-relay`, { method: "POST" });
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-ink-3">AIの総括{at ? `（${dateTime(at)}）` : ""}</p>
        {canEdit ? <Button size="xs" variant={text ? "secondary" : "primary"} onClick={run} disabled={busy}>{busy ? "AIが作成中…" : text ? "AIで作り直す" : "AIで総括を作る"}</Button> : null}
      </div>
      {text ? <p className="text-sm whitespace-pre-wrap bg-canvas px-4 py-3.5">{text}</p> : <p className="text-sm text-ink-4">まだ作っていません</p>}
    </div>
  );
}
