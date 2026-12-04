import { LpPreviewImage } from "@/components/lp-preview";
import type { LpPreview } from "@/lib/domain/lp-preview";
import { PREVIEW_HEIGHT } from "./video-block";

interface ArticleEmbedProps {
  url: string;
  preview: LpPreview | null;
  screenshotKey: string | null;
}

/** Squad beyondの管理画面URLは埋め込めない（ログインが要る）ので、その場合はキャプチャで代替する。 */
function embeddable(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname !== "app.squadbeyond.com";
  } catch {
    return false;
  }
}

/** 記事LPのプレビューURLを埋め込み、スクロールして中ほどまで見られるようにする。 */
export function ArticleEmbed({ url, preview, screenshotKey }: ArticleEmbedProps) {
  return (
    <div className={`relative w-full ${PREVIEW_HEIGHT} border border-line bg-thumb-2`}>
      {embeddable(url) ? (
        <iframe src={url} title="記事LPのプレビュー" loading="lazy" sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full bg-white" />
      ) : (
        <LpPreviewImage preview={preview} screenshotKey={screenshotKey} className="h-full max-w-[480px] mx-auto" emptyLabel="プレビューなし（プレビューURLを登録すると埋め込めます）" />
      )}
    </div>
  );
}
