"use client";
// 動画ごとの配信金額（手入力）。見出しと同じ大きさで表示し、「編集」で金額を直せる。
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { api, errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";

interface SpendEditorProps {
  combinationId: string;
  creativeId: string;
  spend: number | null;
  canEdit: boolean;
}

export function SpendEditor({ combinationId, creativeId, spend, canEdit }: SpendEditorProps) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/combinations/${combinationId}/videos/${creativeId}/spend`, { method: "PUT", json: { spend: draft.trim() === "" ? null : Number(draft) } });
      setEditing(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-base font-bold">配信金額</span>
        <Input value={draft} inputMode="numeric" autoFocus className="!w-36" onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))} onKeyDown={(e) => { if (e.key === "Enter") void save(); }} placeholder="空で未入力" />
        <span className="text-base font-bold">円</span>
        <Button size="xs" variant="dark" disabled={busy} onClick={save}>保存</Button>
        <Button size="xs" disabled={busy} onClick={() => setEditing(false)}>やめる</Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-base font-bold">配信金額　{spend === null ? "—" : spend.toLocaleString("ja-JP")} 円</h2>
      {canEdit ? <Button size="xs" onClick={() => { setDraft(spend === null ? "" : String(spend)); setEditing(true); }}>編集</Button> : null}
    </div>
  );
}
