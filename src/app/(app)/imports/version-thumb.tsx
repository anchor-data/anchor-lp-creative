"use client";
// 取り込み候補の記事LPサムネイル。保存済みならそのまま、なければ画面に入ったときにVersionの本文から取得する。
import { useEffect, useRef, useState } from "react";
import type { LpPreview } from "@/lib/domain/lp-preview";
import { api } from "@/components/client";

const MAX_PARALLEL = 2;
let active = 0;
const waiting: (() => void)[] = [];

/** Squad beyond へ同時に投げる取得を絞る（候補が多いと一斉に呼んでしまうため）。 */
export async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await task();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

type Status = "idle" | "loading" | "none";

function firstImage(preview: LpPreview | null): string | null {
  return preview?.ogImage ?? preview?.images[0] ?? null;
}

export function VersionThumb({ versionId, initial }: { versionId: string; initial: LpPreview | null }) {
  const [preview, setPreview] = useState<LpPreview | null>(initial);
  const [status, setStatus] = useState<Status>(firstImage(initial) ? "idle" : "loading");
  const box = useRef<HTMLDivElement>(null);
  const image = firstImage(preview);

  useEffect(() => {
    if (firstImage(initial)) return;
    const el = box.current;
    if (!el) return;
    let cancelled = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      limited(() => api<{ preview: LpPreview | null }>(`/api/sb/versions/${versionId}/content`))
        .then((res) => {
          if (cancelled) return;
          setPreview(res.preview);
          setStatus(firstImage(res.preview) ? "idle" : "none");
        })
        .catch(() => {
          if (!cancelled) setStatus("none");
        });
    });
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [versionId, initial]);

  return (
    <div ref={box} className="w-[90px] h-[160px] shrink-0 bg-thumb-2 border border-line overflow-hidden flex items-center justify-center text-[10px] text-ink-3">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- external LP image
        <img src={image} alt="記事LPのファーストビュー" className="w-full h-full object-cover object-top" referrerPolicy="no-referrer" loading="lazy" />
      ) : status === "loading" ? (
        <span>読み込み中…</span>
      ) : (
        <span>画像なし</span>
      )}
    </div>
  );
}
