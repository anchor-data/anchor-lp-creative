// 取り込み候補 › Squad beyond: 記事LPの1 Version にまとめた候補（媒体ごとに1行）。
import type { SbCandidate } from "@/server/services/candidates";
import { CandidateRow } from "./sb-candidate-row";
import { VersionThumb } from "./version-thumb";

export function VersionGroupCard({ items }: { items: SbCandidate[] }) {
  const head = items[0];
  return (
    <div className="bg-white border border-line p-4 flex gap-4">
      <VersionThumb versionId={head.versionId} initial={head.versionPreview} />
      <div className="flex-1 min-w-0 flex flex-col gap-3">
        <div className="min-w-0">
          <p className="font-bold truncate">{head.pageName ?? "（beyondページ未同期）"}</p>
          <p className="text-sm text-ink-3 truncate">
            Version：<span className="text-ink font-bold">{head.versionName ?? head.versionId}</span>
            {head.versionUrl ? <>　<a href={head.versionUrl} target="_blank" rel="noreferrer noopener" className="underline">記事LPを開く</a></> : null}
            　｜　{items.length}媒体の候補
          </p>
        </div>
        <div className="flex flex-col divide-y divide-line-3 border-t border-line-3">
          {items.map((c) => <CandidateRow key={c.id} c={c} />)}
        </div>
      </div>
    </div>
  );
}
