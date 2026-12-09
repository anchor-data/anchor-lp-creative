"use client";
// 動画広告分析Pro候補のサムネイル2枚: 広告動画と記事LPのファーストビュー（画面に入ったときにLPから取得）。
// どちらも押すとモーダルで見られる（動画はYouTubeのみ再生、記事LPは取得した画像を縦に並べる）。
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LpPreview } from "@/lib/domain/lp-preview";
import { api } from "@/components/client";
import { LpPreviewImage } from "@/components/lp-preview";
import { youtubeIdFromThumbnail } from "@/lib/domain/dpro-items";
import { limited } from "./version-thumb";

const BOX = "w-[90px] h-[160px] shrink-0 bg-thumb-2 border border-line overflow-hidden flex items-center justify-center text-[10px] text-ink-3 relative";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="bg-white max-h-full w-full max-w-md flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 h-12 border-b border-line shrink-0">
          <p className="font-bold text-sm">{title}</p>
          <button type="button" onClick={onClose} className="text-xl leading-none px-2" aria-label="閉じる">×</button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

type View = "video" | "lp" | null;

export function DproThumbs({ id, thumbnailUrl, lpUrl }: { id: string; thumbnailUrl: string | null; lpUrl: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(null);
  const [preview, setPreview] = useState<LpPreview | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "none">(lpUrl ? "idle" : "none");
  const videoId = youtubeIdFromThumbnail(thumbnailUrl);
  const lpImage = preview?.ogImage ?? preview?.images[0] ?? null;

  useEffect(() => {
    const el = box.current;
    if (!lpUrl || !el) return;
    let cancelled = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      setStatus("loading");
      limited(() => api<{ preview: LpPreview | null }>(`/api/dpro/candidates/${id}/preview`))
        .then((res) => {
          if (cancelled) return;
          setPreview(res.preview);
          setStatus(res.preview && (res.preview.ogImage ?? res.preview.images[0]) ? "idle" : "none");
        })
        .catch(() => { if (!cancelled) setStatus("none"); });
    });
    observer.observe(el);
    return () => { cancelled = true; observer.disconnect(); };
  }, [id, lpUrl]);

  const close = () => setView(null);

  return (
    <div ref={box} className="flex gap-1.5 shrink-0">
      <button type="button" onClick={() => setView("video")} disabled={!thumbnailUrl} className={BOX} aria-label="動画を見る">
        {thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- external ad thumbnail
          <img src={thumbnailUrl} alt="広告のサムネイル" className="w-full h-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
        ) : <span>動画なし</span>}
        {videoId ? <span className="absolute inset-0 flex items-center justify-center text-white text-2xl bg-black/20">▶</span> : null}
      </button>
      <button type="button" onClick={() => setView("lp")} disabled={!lpUrl} className={BOX} aria-label="記事LPを見る">
        {lpImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- external LP image
          <img src={lpImage} alt="記事LPのファーストビュー" className="w-full h-full object-cover object-top" referrerPolicy="no-referrer" loading="lazy" />
        ) : <span>{status === "none" ? "記事LPなし" : "読み込み中…"}</span>}
      </button>

      {view === "video" ? (
        <Modal title="広告動画" onClose={close}>
          {videoId ? (
            <div className="aspect-[9/16] max-h-[75vh] mx-auto bg-black">
              <iframe src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`} title="広告動画" allow="autoplay; encrypted-media; fullscreen" allowFullScreen className="w-full h-full border-0" />
            </div>
          ) : (
            <div className="p-4 flex flex-col gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- external ad thumbnail */}
              {thumbnailUrl ? <img src={thumbnailUrl} alt="広告のサムネイル" className="w-full h-auto" referrerPolicy="no-referrer" /> : null}
              <p className="text-xs text-ink-3">この媒体の動画は、動画広告分析Proから再生用のURLが届いていないため、サムネイルのみ表示しています。</p>
            </div>
          )}
        </Modal>
      ) : null}
      {view === "lp" ? (
        <Modal title="記事LP" onClose={close}>
          {preview && (preview.ogImage || preview.images.length > 0) ? <LpPreviewImage preview={preview} /> : <p className="p-4 text-sm text-ink-3">{status === "loading" ? "読み込み中…" : "記事LPの画像を取得できませんでした。"}</p>}
          {lpUrl ? (
            <a href={lpUrl} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 text-sm underline border-t border-line">元のページを開く</a>
          ) : null}
        </Modal>
      ) : null}
    </div>
  );
}
