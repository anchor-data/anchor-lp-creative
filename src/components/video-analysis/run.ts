import { api } from "@/components/client";
import type { VideoAnalysis } from "@/lib/domain/video-analysis";
import { youtubeIdFromUrl } from "@/lib/domain/dpro-items";
import { captureVideo } from "./capture";

export interface VideoSource {
  r2Key?: string | null;
  url?: string | null;
  /** Narration imported from 動画広告分析Pro. Kept as the transcript and fed to the AI together with the frames. */
  knownTranscript?: string | null;
  durationSec?: number | null;
}

export interface AnalyzedVideo {
  analysis: VideoAnalysis;
  /** First-frame thumbnail uploaded to R2 (null when the upload failed). */
  thumbnailKey: string | null;
  width: number;
  height: number;
}

/** Same-origin stream for the source (R2 file or proxied URL). */
export function videoSrc(source: VideoSource): string | null {
  if (!source.r2Key && youtubeIdFromUrl(source.url)) return source.url ?? null;
  if (source.r2Key) return `/api/files/${source.r2Key}`;
  if (source.url && /^https?:\/\//.test(source.url)) return `/api/creatives/source?url=${encodeURIComponent(source.url)}`;
  return null;
}

export type AnalysisPhase = { kind: "idle" } | { kind: "capture"; ratio: number } | { kind: "upload" } | { kind: "analyze" };

async function uploadThumb(blob: Blob): Promise<string | null> {
  const fd = new FormData();
  fd.set("purpose", "screenshot");
  fd.set("file", new File([blob], "thumb.jpg", { type: "image/jpeg" }));
  try {
    const res = await api<{ key: string }>("/api/uploads", { method: "POST", body: fd });
    return res.key;
  } catch {
    return null;
  }
}

/** Checks the proxied URL first so a private Drive file gets the clear sharing message, not a codec error. */
async function assertReachable(src: string): Promise<void> {
  if (!src.startsWith("/api/creatives/source")) return;
  const res = await fetch(src, { headers: { range: "bytes=0-1023" } });
  if (res.ok) {
    await res.body?.cancel();
    return;
  }
  let message = `動画を取得できませんでした（${res.status}）`;
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body.error?.message) message = body.error.message;
  } catch {
    /* not JSON */
  }
  throw new Error(message);
}

/** YouTube's own preview frames (at 25/50/75% of the video). Its video file cannot be downloaded, so only these can be read. */
async function youtubeFrames(id: string, durationSec: number | null): Promise<{ t: number; blob: Blob }[]> {
  const total = durationSec && durationSec > 0 ? durationSec : 30;
  const frames: { t: number; blob: Blob }[] = [];
  for (const [name, ratio] of [["hq1", 0.25], ["hq2", 0.5], ["hq3", 0.75]] as const) {
    try {
      const res = await fetch(`https://img.youtube.com/vi/${id}/${name}.jpg`, { referrerPolicy: "no-referrer" });
      if (res.ok) frames.push({ t: Math.round(total * ratio * 10) / 10, blob: await res.blob() });
    } catch {
      /* skip this frame */
    }
  }
  return frames;
}

export interface RunVideoAnalysisOptions {
  mainCopy?: string | null;
  productName?: string | null;
  onPhase?: (phase: AnalysisPhase) => void;
}

/** Captures frames + audio in the browser, then sends them to the AI (shared by the detail page and the post-register runner). */
export async function runVideoAnalysis(source: VideoSource, opts: RunVideoAnalysisOptions = {}): Promise<AnalyzedVideo> {
  const src = videoSrc(source);
  if (!src) throw new Error("動画のファイルかURLがありません");
  const onPhase = opts.onPhase ?? (() => undefined);
  onPhase({ kind: "capture", ratio: 0 });
  const ytId = source.r2Key ? null : youtubeIdFromUrl(source.url);
  if (!ytId) await assertReachable(src);
  const cap = ytId
    ? { frames: await youtubeFrames(ytId, source.durationSec ?? null), audio: null as Blob | null, durationSec: source.durationSec ?? 0, width: 0, height: 0 }
    : await captureVideo(src, { onProgress: (ratio) => onPhase({ kind: "capture", ratio }) });
  if (cap.frames.length === 0) throw new Error("動画のフレームを取得できませんでした");
  onPhase({ kind: "upload" });
  const poster = cap.frames.find((f) => f.t >= 1) ?? cap.frames[0];
  const thumbnailKey = await uploadThumb(poster.blob);
  const fd = new FormData();
  fd.set("meta", JSON.stringify({ times: cap.frames.map((f) => f.t), durationSec: cap.durationSec || null, mainCopy: opts.mainCopy || null, productName: opts.productName || null, transcript: source.knownTranscript || null }));
  cap.frames.forEach((f, i) => fd.set(`frame${i}`, new File([f.blob], `f${i}.jpg`, { type: "image/jpeg" })));
  if (cap.audio) fd.set("audio", new File([cap.audio], "audio.wav", { type: "audio/wav" }));
  onPhase({ kind: "analyze" });
  const analysis = await api<VideoAnalysis>("/api/ai/video-analysis", { method: "POST", body: fd });
  return { analysis, thumbnailKey, width: cap.width, height: cap.height };
}
