// 詳細画面の動画1本分：プレビュー → メインコピー → 台本・解析（折りたたみ）。1位・2位・3位で共通。
import type { ReactNode } from "react";
import type { ScriptScene } from "@/server/services/combination-detail";
import type { VideoAnalysis } from "@/lib/domain/video-analysis";
import { DriveEmbed } from "@/components/drive-embed";
import { driveFileId } from "@/lib/domain/drive";
import { CreativeAnalysisPanel } from "./media-panels";

export function aspect(w: number, h: number): string {
  const g = (a: number, b: number): number => (b === 0 ? a : g(b, a % b));
  const d = g(w, h);
  return `${w / d}:${h / d}`;
}

export interface MediaSource {
  kind: "video" | "banner";
  r2Key: string | null;
  sourceUrl: string | null;
  width: number | null;
  height: number | null;
}

export function CreativeMedia({ creative }: { creative: MediaSource }) {
  const src = creative.r2Key ? `/api/files/${creative.r2Key}` : null;
  const landscape = Boolean(creative.width && creative.height && creative.width > creative.height);
  const box = `relative w-full shrink-0 bg-ink-3 overflow-hidden flex items-center justify-center ${landscape ? "sm:w-[320px] aspect-video self-start" : "sm:w-[200px] h-[356px]"}`;
  if (!src && driveFileId(creative.sourceUrl)) {
    return (
      <div className={`${box} flex-col`}>
        <DriveEmbed url={creative.sourceUrl!} className="w-full h-full" />
        <a href={creative.sourceUrl!} target="_blank" rel="noreferrer noopener" className="absolute right-1.5 top-1.5 bg-white/90 text-[11px] px-1.5 py-0.5 underline">ドライブで開く</a>
      </div>
    );
  }
  if (src && creative.kind === "video") {
    return (
      <div className={box}>
        <video src={src} controls preload="metadata" className="w-full h-full object-contain" />
      </div>
    );
  }
  if (src) {
    return (
      <a href={src} target="_blank" rel="noreferrer" className={`${box} bg-thumb`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private R2 file */}
        <img src={src} alt="バナー" className="w-full h-full object-contain" />
      </a>
    );
  }
  return (
    <div className={box}>
      {creative.sourceUrl ? (
        <a href={creative.sourceUrl} target="_blank" rel="noreferrer noopener" className="flex size-14 items-center justify-center bg-white text-2xl" aria-label="クリエイティブを開く">
          ▶
        </a>
      ) : (
        <span className="text-white text-xs">ファイル未登録</span>
      )}
    </div>
  );
}

function Fold({ title, children, hint }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <details className="border border-line-3 bg-white">
      <summary className="cursor-pointer px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold">{title}</span>
        {hint ? <span className="text-xs text-ink-3">{hint}</span> : null}
      </summary>
      <div className="px-3 pb-3 pt-2 border-t border-line-3">{children}</div>
    </details>
  );
}

function ScriptList({ script }: { script: ScriptScene[] }) {
  if (script.length === 0) return <p className="text-sm text-ink-4">台本はまだありません（AIで解析すると入ります）</p>;
  return (
    <ol className="flex flex-col gap-2.5">
      {script.map((s, j) => (
        <li key={j} className="flex gap-3 text-sm">
          <span className="w-16 shrink-0 text-ink-3">{s.from}〜{s.to}秒</span>
          <span>{[s.narration, s.telop && `［テロップ］${s.telop}`, s.visual && `［映像］${s.visual}`].filter(Boolean).join(" ")}</span>
        </li>
      ))}
    </ol>
  );
}

interface VideoBlockProps {
  rank: number;
  meta: string;
  creative: MediaSource & { id: string; mainCopy: string | null; script: ScriptScene[]; analysis: VideoAnalysis | null };
  productName: string;
  canAnalyze: boolean;
  /** この動画の配信金額（円）。取得できていなければ null（「— 円」と表示）。 */
  spend?: number | null;
  /** 右上の操作（「外す」など）。 */
  action?: ReactNode;
}

export function VideoBlock({ rank, meta, creative, productName, canAnalyze, spend = null, action }: VideoBlockProps) {
  const isVideo = creative.kind === "video";
  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <p className="text-sm font-bold">{isVideo ? `動画 ${rank}位` : "クリエイティブ"}　{meta}</p>
        {action}
      </div>
      <div className="flex flex-col sm:flex-row gap-4">
        <CreativeMedia creative={creative} />
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          {isVideo ? (
            <p className="text-sm">
              <span className="text-xs font-bold text-ink-3 mr-2">配信金額</span>
              <b>{spend === null ? "—" : spend.toLocaleString("ja-JP")}</b> 円
            </p>
          ) : null}
          {creative.mainCopy ? (
            <div>
              <p className="text-xs font-bold text-ink-3 mb-1">メインコピー</p>
              <p className="text-sm">{creative.mainCopy}</p>
            </div>
          ) : null}
          {isVideo ? (
            <>
              <Fold title="台本" hint={creative.script.length > 0 ? `${creative.script.length}シーン` : "未登録"}>
                <ScriptList script={creative.script} />
              </Fold>
              <Fold title="動画の解析（AI）" hint={creative.analysis ? undefined : "未解析"}>
                <CreativeAnalysisPanel
                  creativeId={creative.id}
                  r2Key={creative.r2Key}
                  sourceUrl={creative.sourceUrl}
                  mainCopy={creative.mainCopy}
                  productName={productName}
                  analysis={creative.analysis}
                  hasScript={creative.script.length > 0}
                  canEdit={canAnalyze}
                />
              </Fold>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
