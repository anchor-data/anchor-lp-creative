"use client";
// Runs the AI analysis queued by 「登録する」. It lives in the app layout, so it keeps going while the user browses
// (a full reload or closing the tab stops video analysis: frames are captured in this browser).
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, errorMessage } from "@/components/client";
import { useToast } from "@/components/toast";
import { runVideoAnalysis, type AnalysisPhase } from "@/components/video-analysis/run";

export interface AnalysisJob {
  label: string;
  creative: { id: string; r2Key: string | null; url: string | null; mainCopy: string | null; productName: string | null; applyScript: boolean } | null;
  articleId: string | null;
}

interface RunnerApi {
  enqueue: (job: AnalysisJob) => void;
}

const Ctx = createContext<RunnerApi | null>(null);

export function useAnalysisRunner(): RunnerApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("AnalysisRunnerProvider is missing");
  return v;
}

const phaseText = (p: AnalysisPhase): string =>
  p.kind === "capture" ? `動画を読み込み中 ${Math.round(p.ratio * 100)}%` : p.kind === "upload" ? "フレームを送信中" : p.kind === "analyze" ? "AIが解析中" : "";

async function reportFailed(kind: "creative" | "article", id: string): Promise<void> {
  await api("/api/analysis-status", { method: "POST", json: { kind, id } }).catch(() => undefined);
}

export function AnalysisRunnerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const [queue, setQueue] = useState<AnalysisJob[]>([]);
  const [phase, setPhase] = useState<AnalysisPhase>({ kind: "idle" });
  const running = useRef(false);
  const enqueue = useCallback((job: AnalysisJob) => setQueue((q) => [...q, job]), []);
  const current = queue[0];

  useEffect(() => {
    if (!current || running.current) return;
    running.current = true;
    const failures: string[] = [];
    const videoTask = async () => {
      const c = current.creative;
      if (!c) return;
      try {
        const res = await runVideoAnalysis({ r2Key: c.r2Key, url: c.url }, { mainCopy: c.mainCopy, productName: c.productName, onPhase: setPhase });
        await api(`/api/creatives/${c.id}/analysis`, {
          method: "PUT",
          json: { analysis: res.analysis, applyScript: c.applyScript, thumbnailKey: res.thumbnailKey ?? undefined, width: res.width || undefined, height: res.height || undefined },
        });
      } catch (err) {
        failures.push(`動画: ${errorMessage(err)}`);
        await reportFailed("creative", c.id);
      }
    };
    const articleTask = async () => {
      if (!current.articleId) return;
      try {
        await api(`/api/articles/${current.articleId}/analyze`, { method: "POST" });
      } catch (err) {
        failures.push(`記事LP: ${errorMessage(err)}`);
        await reportFailed("article", current.articleId);
      }
    };
    void Promise.all([videoTask(), articleTask()]).then(() => {
      if (failures.length) toast.error(`「${current.label}」のAI分析に失敗しました（${failures.join(" / ")}）。詳細ページから再実行できます`);
      else toast.info(`「${current.label}」のAI分析が完了しました`);
      setPhase({ kind: "idle" });
      running.current = false;
      setQueue((q) => q.slice(1));
      router.refresh();
    });
  }, [current, router, toast]);

  useEffect(() => {
    if (queue.length === 0) return;
    const warn = (e: BeforeUnloadEvent): void => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [queue.length]);

  const value = useMemo<RunnerApi>(() => ({ enqueue }), [enqueue]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {current ? (
        <div className="fixed bottom-4 right-4 z-40 bg-white border border-ink px-4 py-2.5 text-sm shadow-lg" role="status">
          <span className="font-bold">AI分析中…</span> {current.label}
          {phaseText(phase) ? <span className="block text-xs text-ink-3">{phaseText(phase)}（このタブを開いたままにしてください）</span> : null}
        </div>
      ) : null}
    </Ctx.Provider>
  );
}
