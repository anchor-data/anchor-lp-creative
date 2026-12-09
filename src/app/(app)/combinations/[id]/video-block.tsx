// 詳細画面の動画1本分：プレビュー → メインコピー → 台本・解析（折りたたみ）。1位・2位・3位で共通。
import type { ReactNode } from "react";
import type { ScriptScene } from "@/server/services/combination-detail";
import type { VideoAnalysis } from "@/lib/domain/video-analysis";
import { youtubeIdFromUrl } from "@/lib/domain/dpro-items";
import { DriveEmbed } from "@/components/drive-embed";
import { driveFileId } from "@/lib/domain/drive";
import { CreativeAnalysisPanel } from "./media-panels";
import { Fold } from "./fold";
import { SpendEditor } from "./spend-editor";

/** 動画と記事LPのプレビューで高さをそろえる。 */
export const PREVIEW_HEIGHT = "h-[360px] sm:h-[480px]";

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
  const box = `relative w-full ${PREVIEW_HEIGHT} bg-ink-3 overflow-hidden flex items-center justify-center`;
  if (!src && driveFileId(creative.sourceUrl)) {
    return (
      <div className={`${box} flex-col`}>
        <DriveEmbed url={creative.sourceUrl!} className="w-full h-full" />
        <a href={creative.sourceUrl!} target="_blank" rel="noreferrer noopener" className="absolute right-1.5 top-1.5 bg-white/90 text-[11px] px-1.5 py-0.5 underline">ドライブで開く</a>
      </div>
    );
  }
  const youtube = !src && creative.kind === "video" ? youtubeIdFromUrl(creative.sourceUrl) : null;
  if (youtube) {
    return (
      <div className={box}>
        <iframe src={`https://www.youtube-nocookie.com/embed/${youtube}?rel=0`} title="YouTubeの動画" allow="encrypted-media; fullscreen" allowFullScreen className="w-full h-full border-0 bg-black" />
        <a href={creative.sourceUrl!} target="_blank" rel="noreferrer noopener" className="absolute right-1.5 top-1.5 bg-white/90 text-[11px] px-1.5 py-0.5 underline">YouTubeで開く</a>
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
  creative: MediaSource & { id: string; mainCopy: string | null; script: ScriptScene[]; analysis: VideoAnalysis | null; analyzing: boolean };
  productName: string;
  canAnalyze: boolean;
  /** この動画の配信金額（円）。取得できていなければ null（「— 円」と表示）。 */
  spend?: number | null;
  /** 右上の操作（「外す」など）。 */
  action?: ReactNode;
  combinationId: string;
  /** 配信金額を編集できるか。 */
  canEditSpend: boolean;
}

export function VideoBlock({ rank, meta, creative, productName, canAnalyze, spend = null, action, combinationId, canEditSpend }: VideoBlockProps) {
  const isVideo = creative.kind === "video";
  const openHref = creative.sourceUrl ?? (creative.r2Key ? `/api/files/${creative.r2Key}` : null);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 mb-4">
        <h2 className="text-base font-bold">{isVideo ? `動画 ${rank}位` : "クリエイティブ"}　{meta}</h2>
        {isVideo ? <SpendEditor combinationId={combinationId} creativeId={creative.id} spend={spend} canEdit={canEditSpend} /> : null}
        {openHref ? <a href={openHref} target="_blank" rel="noreferrer noopener" className="ml-auto text-sm underline underline-offset-2">{isVideo ? "動画を開く ↗" : "クリエイティブを開く ↗"}</a> : null}
        {action}
      </div>
      <div className="flex flex-col gap-4">
        <CreativeMedia creative={creative} />
        <div className="min-w-0 flex flex-col gap-3">
          {creative.mainCopy ? (
            <div>
              <p className="text-xs font-bold text-ink-3 mb-1">メインコピー</p>
              <p className="text-sm">{creative.mainCopy}</p>
            </div>
          ) : null}
          {isVideo ? (
            <>
              <Fold title="台本" hint={creative.analyzing ? "分析中…" : creative.script.length > 0 ? `${creative.script.length}シーン` : "未登録"} busy={creative.analyzing}>
                <ScriptList script={creative.script} />
              </Fold>
              <Fold title="動画の解析（AI）" hint={creative.analyzing ? "分析中…" : creative.analysis ? undefined : "未解析"} busy={creative.analyzing}>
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
