import Link from "next/link";
import type { CardRow } from "@/server/services/combination-list";
import { int, pct, yen } from "@/lib/format";
import { JudgeBadge, MarketJudgeBadge, MediaBadge, SourceBadge } from "./ui";
import { DriveThumb } from "./drive-embed";
import { youtubeIdFromUrl } from "@/lib/domain/dpro-items";

function Thumb({ src, label, dashed, driveUrl, fitWidth }: { src: string | null; label: string; dashed?: boolean; driveUrl?: string | null; fitWidth?: boolean }) {
  return (
    <div className={`relative w-full overflow-hidden ${fitWidth ? (src ? "max-h-[260px]" : "h-[260px]") : "h-[193px]"} ${dashed ? "bg-thumb-2 border border-dashed border-line-2" : "bg-thumb"}`}>
      {src && fitWidth ? (
        // Fit the capture to the card width and keep the top, so more of the page below the first view shows.
        // eslint-disable-next-line @next/next/no-img-element -- private R2 files served via authenticated route
        <img src={src} alt="" className="block w-full h-auto" loading="lazy" referrerPolicy="no-referrer" />
      ) : src ? (
        // eslint-disable-next-line @next/next/no-img-element -- private R2 files served via authenticated route
        <img src={src} alt="" className="absolute inset-0 w-full h-full object-cover object-top" loading="lazy" referrerPolicy="no-referrer" />
      ) : youtubeIdFromUrl(driveUrl) ? (
        // eslint-disable-next-line @next/next/no-img-element -- external YouTube poster
        <img src={`https://img.youtube.com/vi/${youtubeIdFromUrl(driveUrl)}/hqdefault.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
      ) : driveUrl ? (
        <DriveThumb url={driveUrl} className="absolute inset-0 w-full h-full object-cover" />
      ) : null}
      <span className="absolute left-2.5 bottom-2.5 text-xs font-bold text-ink-2 bg-white/70 px-1">{label}</span>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="@container flex-1 min-w-0">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="text-[clamp(0.75rem,12cqw,1rem)] leading-tight font-bold break-all">{value}</p>
    </div>
  );
}

/** Gallery card (Figma "Gallery card"); metrics per spec S-01. */
export function GalleryCard({ row }: { row: CardRow }) {
  const kindLabel = row.kind === "video" ? `動画${row.durationSec ? ` ${Math.round(row.durationSec)}秒` : ""}` : "バナー";
  return (
    <Link href={`/combinations/${row.id}`} className="bg-white border border-line p-4 flex flex-col gap-3.5 hover:border-ink transition-colors">
      <div className="flex gap-2 items-start">
        <div className="flex-1 min-w-0 flex flex-col gap-1.5 items-start">
          <Thumb src={row.thumbnailKey ? `/api/files/${row.thumbnailKey}` : null} driveUrl={row.sourceUrl} label={kindLabel} />
          {row.extraVideos > 0 ? <span className="text-xs font-bold px-1.5 py-0.5 bg-ink text-white">+{row.extraVideos}動画</span> : null}
        </div>
        <div className="flex-1 min-w-0">
          <Thumb src={row.screenshotKey ? `/api/files/${row.screenshotKey}` : row.fvKey ? `/api/files/${row.fvKey}` : row.lpImage} label="記事LP" dashed fitWidth />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <SourceBadge origin={row.origin} long />
        {row.origin === "market" ? <MarketJudgeBadge /> : <JudgeBadge judge={row.judge} manual={row.judgeManual} />}
        <MediaBadge media={row.media} />
        {row.analysis === "analyzing" ? <span className="inline-flex items-center gap-1 text-xs font-bold px-1.5 py-0.5 bg-orange-tint border border-orange" role="status"><span className="inline-block size-2 rounded-full bg-orange animate-pulse" aria-hidden />AI分析中</span> : null}
        {row.analysis === "failed" ? <span className="text-xs font-bold px-1.5 py-0.5 border border-red text-red">AI分析できませんでした</span> : null}
      </div>
      <p className="text-base font-bold leading-normal line-clamp-2">
        {row.productName} × 記事「{row.articleTitle ?? "（無題）"}」
      </p>
      <div className="flex gap-2 border-t border-line-3 pt-3">
        {row.origin === "own" ? (
          <>
            <Metric label="配信金額" value={yen(row.spend)} />
            <Metric label="CPA" value={yen(row.cpa)} />
            <Metric label="mCVR" value={pct(row.mcvr)} />
          </>
        ) : (
          <>
            <Metric label="推定消化額" value={yen(row.estSpend)} />
            <Metric label="配信日数" value={row.deliveryDays !== null ? `${row.deliveryDays}日` : "—"} />
            <Metric label="再生数" value={int(row.views)} />
          </>
        )}
      </div>
      {row.origin === "market" ? <p className="text-[11px] text-ink-4 -mt-2">※ 推定値</p> : null}
      {row.tags.length > 0 ? <p className="text-[13px] text-ink-3 truncate">{row.tags.map((t) => `#${t}`).join(" ")}</p> : null}
    </Link>
  );
}

export function GalleryCardSkeleton() {
  return (
    <div className="bg-white border border-line p-4 flex flex-col gap-3.5">
      <div className="flex gap-2">
        <div className="skeleton flex-1 h-[193px]" />
        <div className="skeleton flex-1 h-[260px]" />
      </div>
      <div className="skeleton h-5 w-40" />
      <div className="skeleton h-6 w-full" />
      <div className="skeleton h-10 w-full" />
    </div>
  );
}
