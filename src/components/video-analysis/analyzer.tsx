"use client";
// 「AIで動画を解析」 button + result view, shared by the wizard (STEP2) and the detail page.
import { useState } from "react";
import { Button } from "@/components/ui";
import { errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";
import { useConfirm } from "@/components/confirm";
import type { VideoAnalysis } from "@/lib/domain/video-analysis";
import { runVideoAnalysis, videoSrc, type AnalysisPhase, type AnalyzedVideo, type VideoSource } from "./run";

export { videoSrc, type AnalyzedVideo, type VideoSource };

interface VideoAnalyzerProps {
  source: VideoSource;
  mainCopy?: string | null;
  productName?: string | null;
  hasResult: boolean;
  onAnalyzed: (result: AnalyzedVideo) => Promise<void> | void;
}

export function VideoAnalyzer({ source, mainCopy, productName, hasResult, onAnalyzed }: VideoAnalyzerProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [phase, setPhase] = useState<AnalysisPhase>({ kind: "idle" });
  const src = videoSrc(source);

  const run = async () => {
    if (!src) return;
    if (hasResult && !source.knownTranscript && !(await confirm({ title: "AIで動画を解析し直しますか？", message: "今の解析結果は、AIの新しい結果で置き換わります。動画の読み込みに時間がかかります。", confirmLabel: "解析し直す" }))) return;
    try {
      const result = await runVideoAnalysis(source, { mainCopy, productName, onPhase: setPhase });
      await onAnalyzed(result);
      toast.info(result.analysis.transcriptSource === "dpro" ? "動画を解析しました（動画広告分析Proの文字起こしを保持）" : result.analysis.transcriptSource === "whisper" ? "動画を解析しました（音声の文字起こしつき）" : "動画を解析しました（音声なし・画面の文字から解析）");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPhase({ kind: "idle" });
    }
  };

  const busy = phase.kind !== "idle";
  const label =
    phase.kind === "capture" ? `動画を読み込んでいます… ${Math.round(phase.ratio * 100)}%`
      : phase.kind === "upload" ? "フレームを送信しています…"
        : phase.kind === "analyze" ? "AIが解析しています（30秒ほど）…"
          : hasResult ? "AIで解析し直す" : "AIで動画を解析";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm" variant={hasResult ? "secondary" : "primary"} onClick={run} disabled={!src || busy}>{label}</Button>
      {!src ? <span className="text-xs text-ink-4">ファイルかURLを入れると解析できます</span> : null}
      {busy ? <span className="text-xs text-ink-3">このタブを開いたままにしてください（動画を3倍速で読み込みます）</span> : null}
    </div>
  );
}

/** Analysis summary (scenes are shown as the 台本). */
export function VideoAnalysisView({ analysis, showScenes = false }: { analysis: VideoAnalysis; showScenes?: boolean }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      {analysis.summary ? <p>{analysis.summary}</p> : null}
      <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5">
        {analysis.hook.text || analysis.hook.type ? (
          <>
            <dt className="text-ink-3">フック</dt>
            <dd>
              {analysis.hook.type ? <span className="font-bold mr-1.5">［{analysis.hook.type}］</span> : null}
              {analysis.hook.text}
              {analysis.hook.why ? <span className="block text-xs text-ink-3 mt-0.5">{analysis.hook.why}</span> : null}
            </dd>
          </>
        ) : null}
        {analysis.appealPoints.length ? (
          <>
            <dt className="text-ink-3">訴求ポイント</dt>
            <dd><ul className="list-disc pl-4">{analysis.appealPoints.map((p) => <li key={p}>{p}</li>)}</ul></dd>
          </>
        ) : null}
        {analysis.structure ? (<><dt className="text-ink-3">構成</dt><dd>{analysis.structure}</dd></>) : null}
        {analysis.cta ? (<><dt className="text-ink-3">CTA</dt><dd>{analysis.cta}</dd></>) : null}
      </dl>
      {showScenes && analysis.scenes.length ? (
        <ol className="flex flex-col gap-1.5 border-t border-line-3 pt-2">
          {analysis.scenes.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-16 shrink-0 text-ink-3">{s.from}〜{s.to}秒</span>
              <span>{[s.narration, s.telop && `［テロップ］${s.telop}`, s.visual && `［映像］${s.visual}`].filter(Boolean).join(" ")}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {analysis.transcript ? (
        <details className="text-xs">
          <summary className="cursor-pointer text-ink-3">音声の文字起こし</summary>
          <p className="mt-1.5 whitespace-pre-wrap text-ink-2">{analysis.transcript}</p>
        </details>
      ) : null}
      <p className="text-[11px] text-ink-4">
        {analysis.transcriptSource === "dpro" ? "動画広告分析Proの文字起こしを取り込み・" : `${analysis.transcriptSource === "whisper" ? "音声の文字起こしとフレーム" : "フレーム（画面の文字）のみ"} ${analysis.frameCount}枚から解析・`}{new Date(analysis.analyzedAt).toLocaleString("ja-JP")}
      </p>
    </div>
  );
}
