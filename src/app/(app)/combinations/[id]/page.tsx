import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { listCategoriesAdmin } from "@/server/services/admin";
import { ApiError } from "@/server/http";
import { getCombinationDetail, getTopVideos, type CombinationDetail, type TopVideo } from "@/server/services/combination-detail";
import { blockLabel, JUDGE_LABEL } from "@/lib/domain/constants";
import { can, canDelete } from "@/lib/domain/permissions";
import { date, dateTime, int, pct, yen } from "@/lib/format";
import { Card, CardTitle, Chip, JudgeBadge, LinkButton, MarketJudgeBadge, MediaBadge, SourceBadge, StatTile } from "@/components/ui";
import { DetailActions, JudgeBasisLine, MemoComposer } from "./detail-client";
import { ArticleAnalyzeButton, CreativeAnalysisPanel } from "./media-panels";
import { ArticleEmbed } from "./article-embed";
import { DriveEmbed } from "@/components/drive-embed";
import { LpOgpCard, LpPreviewImage } from "@/components/lp-preview";
import { driveFileId } from "@/lib/domain/drive";
import { listExtraVideos, type ExtraVideo } from "@/server/services/combination-videos";
import { MAX_VIDEOS } from "@/lib/domain/combination-videos";
import { AddVideoForm, RemoveVideoButton } from "./extra-videos-panel";

export default async function CombinationPage({ params, searchParams }: PageProps<"/combinations/[id]">) {
  const user = await requireUser("view");
  const { id } = await params;
  const justRegistered = (await searchParams).registered === "1";
  let d: CombinationDetail;
  try {
    d = await getCombinationDetail(id);
  } catch (err) {
    if (err instanceof ApiError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
  const canEdit = can(user.role, "edit_any") || (can(user.role, "edit_own") && user.id === d.createdBy.id);
  const [topVideos, extraVideos, cats] = await Promise.all([
    getTopVideos(id),
    listExtraVideos(id),
    canEdit ? listCategoriesAdmin() : Promise.resolve([]),
  ]);
  const categoryOptions = cats.filter((c) => !c.parentId && c.isActive).map((p) => ({
    id: p.id, name: p.name,
    children: cats.filter((c) => c.parentId === p.id && (c.isActive || c.id === d.category.id)).map((c) => ({ id: c.id, name: c.name })),
  }));
  const kindLabel = d.creative.kind === "video" ? `動画 ${d.creative.durationSec ? `${Math.round(d.creative.durationSec)}秒` : ""}${d.creative.width && d.creative.height ? `・${aspect(d.creative.width, d.creative.height)}` : ""}` : `バナー${d.creative.width ? `・${d.creative.width}×${d.creative.height}` : ""}`;

  return (
    <div className="px-4 lg:px-8 pt-7 pb-12 flex flex-col gap-6">
      {justRegistered ? (
        <div className="bg-ink text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>登録しました。同じ商材の外れた組み合わせも登録すると、何が効いたかを比べられます。</span>
          <Link href="/register" className="underline font-bold">同じ商材の外れた組み合わせも登録する</Link>
        </div>
      ) : null}
      <Link href={`/?category=${d.category.id}`} className="text-sm underline underline-offset-2 w-fit">
        ← {d.category.name}のギャラリーに戻る
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex flex-col gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            <SourceBadge origin={d.origin} long />
            {d.origin === "market" ? <MarketJudgeBadge /> : <JudgeBadge judge={d.judge} manual={Boolean(d.judgeManual) && !d.judgeManual?.reason} detail={d.judgeManual?.reason || undefined} />}
            <MediaBadge media={d.media} />
            <Chip>配信期間 {date(d.startDate)}〜{d.endDate ? date(d.endDate) : "配信中"}</Chip>
          </div>
          <h1 className="text-[28px] font-bold leading-tight">
            {d.article.title?.trim() || `${d.product.name}（${d.category.name}）`}
          </h1>
          <WhoWhat d={d} />
          <p className="text-sm text-ink-3">
            {d.category.parentName ? `${d.category.parentName} ＞ ` : ""}
            {d.category.name}　｜　登録：{d.createdBy.name}　｜　{date(d.createdAt)}
          </p>
          {d.origin === "own" && !d.judgeManual ? <JudgeBasisLine basis={d.basis} /> : null}
          {d.autoChangedSinceManual ? <p className="text-sm text-orange font-bold">自動判定が変わりました（現在の自動判定：{d.judgeAuto ? JUDGE_LABEL[d.judgeAuto] : "—"}）</p> : null}
          {d.judgeManual ? <p className="text-xs text-ink-3">手動判定（{d.judgeManual.by ?? "—"}・{dateTime(d.judgeManual.at)}）</p> : null}
        </div>
        <DetailActions
          id={d.id}
          canEdit={canEdit}
          canDelete={canDelete(user.role, user.id, d.createdBy.id)}
          edit={{
            initial: {
              updatedAt: d.updatedAt, productName: d.product.name, categoryId: d.category.id, articleTitle: d.article.title ?? "",
              media: d.media, startDate: d.startDate, endDate: d.endDate, targetCpa: d.targetCpa,
              judge: d.judgeManual?.value === "hit" || d.judgeManual?.value === "fair" || d.judgeManual?.value === "miss" ? d.judgeManual.value : "auto",
              judgeReason: d.judgeManual?.reason ?? "",
              product: { clientName: d.product.clientName, targetGender: d.product.targetGender ?? "", targetAge: d.product.targetAge ?? "", targetPain: d.product.targetPain ?? "", priceRange: d.product.priceRange ?? "", offer: d.product.offer ?? "", usp: d.product.usp ?? "" },
              mainCopy: d.creative.mainCopy ?? "",
              finalLpUrl: d.article.finalLpUrl ?? "",
              metrics: d.editableMetrics,
            },
            categories: categoryOptions,
            mediaLocked: d.metricsSource === "sb" || d.metricsSource === "dpro",
            market: d.origin === "market",
          }}
        />
      </div>

      {d.origin === "own" ? (
        <>
          <div className="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
            <StatTile label="消化金額" note="記事全体" value={yen(d.articleSpend ?? d.totals.spend)} target={target(d, "spend")} />
            <StatTile label="CPA" value={yen(d.totals.cpa)} target={d.targetCpa !== null ? yen(d.targetCpa) : target(d, "cpa")} />
            <StatTile label="PV数" value={int(d.totals.pv)} target={null} />
            <StatTile label="mCV数" value={int(d.totals.mcv)} target={null} />
            <StatTile label="CV数" value={int(d.totals.cv)} target={target(d, "cv")} />
            <StatTile label="mCVR" value={pct(d.totals.mcvr)} target={target(d, "mcvr")} />
            <StatTile label="CVR" value={pct(d.totals.cvr)} target={null} />
          </div>
        </>
      ) : (
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
          <StatTile label="推定消化額" value={yen(d.market?.estSpend ?? null)} note="推定値" />
          <StatTile label="配信日数" value={d.market?.deliveryDays !== null && d.market?.deliveryDays !== undefined ? `${d.market.deliveryDays}日` : "—"} note="推定値" />
          <StatTile label="再生数" value={int(d.market?.views ?? null)} note="推定値" />
          <StatTile label="取得日" value={date(d.market?.snapshotDate ?? null)} />
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <CardTitle>{d.creative.kind === "video" ? "動画 1位　" : "クリエイティブ　"}{kindLabel}</CardTitle>
          <div className="flex flex-col sm:flex-row gap-4">
            <CreativeMedia creative={d.creative} />
            <div className="flex-1 min-w-0">
              {d.creative.mainCopy ? (
                <div className="mb-4">
                  <p className="text-xs font-bold text-ink-3 mb-1">メインコピー</p>
                  <p className="text-sm">{d.creative.mainCopy}</p>
                </div>
              ) : null}
              <p className="text-xs font-bold text-ink-3 mb-2">台本（この記事の動画・配信金額順 上位{topVideos.length || 1}本）</p>
              <TopVideoScripts videos={topVideos} current={d} />
            </div>
          </div>
          {d.creative.kind === "video" ? (
            <div className="mt-5 border-t border-line-3 pt-4">
              <p className="text-xs font-bold text-ink-3 mb-2">動画の解析（AI）</p>
              <CreativeAnalysisPanel
                creativeId={d.creative.id}
                r2Key={d.creative.r2Key}
                sourceUrl={d.creative.sourceUrl}
                mainCopy={d.creative.mainCopy}
                productName={d.product.name}
                analysis={d.creative.analysis}
                hasScript={d.creative.script.length > 0}
                canEdit={can(user.role, "register")}
              />
            </div>
          ) : null}
        </Card>

        <Card className="p-5">
          <CardTitle aside={d.article.screenshotKey ? <a href={`/api/files/${d.article.screenshotKey}`} target="_blank" rel="noreferrer" className="text-sm underline">全画面を見る</a> : null}>記事LP</CardTitle>
          <div className="flex flex-col sm:flex-row gap-4">
            <ArticleEmbed
              url={d.article.finalLpUrl ?? d.article.url}
              preview={d.article.preview}
              screenshotKey={d.article.fvKey ?? d.article.screenshotKey}
            />
            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <LpOgpCard preview={d.article.preview} url={d.article.url} fallbackTitle={d.article.title} />
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-bold text-ink-3">記事の構成（AIで分解）</p>
                  {can(user.role, "register") ? <ArticleAnalyzeButton articleId={d.article.id} hasBlocks={d.article.blocks.length > 0} /> : null}
                </div>
                {d.article.blocks.length > 0 ? (
                  <ol className="flex flex-col gap-2 text-sm">
                    {d.article.blocks.map((b, i) => (
                      <li key={i}>
                        <span className="font-bold">{i + 1}. {blockLabel(b.type)}</span>：{b.heading}
                        {b.summary ? <span className="block text-xs text-ink-3 mt-0.5 pl-4">{b.summary}</span> : null}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-ink-4">構成ブロックは未登録です</p>
                )}
              </div>
              <dl className="text-xs flex flex-col gap-1 break-all">
                <div><dt className="inline text-ink-3">記事LP：</dt><dd className="inline"><a className="underline" href={d.article.url} target="_blank" rel="noreferrer noopener">{d.article.url}</a></dd></div>
                {d.article.finalLpUrl ? <div><dt className="inline text-ink-3">最終LP：</dt><dd className="inline"><a className="underline" href={d.article.finalLpUrl} target="_blank" rel="noreferrer noopener">{d.article.finalLpUrl}</a></dd></div> : null}
              </dl>
            </div>
          </div>
        </Card>
      </div>

      {d.creative.kind === "video" && (extraVideos.length > 0 || canEdit) ? (
        <Card className="p-5">
          <CardTitle>この記事LPの動画　2位・3位（1位を含め最大{MAX_VIDEOS}本）</CardTitle>
          <div className="flex flex-col gap-5">
            {extraVideos.length === 0 ? <p className="text-sm text-ink-4">1位のほかに紐付いた動画はありません</p> : null}
            {extraVideos.map((v) => <ExtraVideoRow key={v.creativeId} v={v} combinationId={d.id} productName={d.product.name} canEdit={canEdit} canAnalyze={can(user.role, "register")} />)}
            {canEdit && extraVideos.length < MAX_VIDEOS - 1 ? <AddVideoForm combinationId={d.id} nextRank={extraVideos.some((v) => v.rank === 2) ? 3 : 2} /> : null}
          </div>
        </Card>
      ) : null}

      <Card className="p-5">
        <CardTitle>勝因メモ</CardTitle>
        <div className="flex flex-col gap-3">
          {d.memos.length === 0 ? <p className="text-sm text-ink-4">まだメモがありません</p> : null}
          {d.memos.map((m) => (
            <div key={m.id} className="bg-canvas px-4 py-3.5">
              <p className="text-xs font-bold text-ink-3">
                {m.kind === "win" ? "勝因メモ" : m.kind === "miss" ? "外れた理由メモ" : "次に試したいこと"}（{m.author}）
              </p>
              <p className="text-sm mt-1 whitespace-pre-wrap">{m.body}</p>
            </div>
          ))}
          {can(user.role, "register") ? <MemoComposer combinationId={d.id} isMiss={d.judge === "miss"} /> : null}
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <CardTitle>連携情報</CardTitle>
          {d.sb ? (
            <dl className="text-sm grid grid-cols-[8rem_1fr] gap-y-1.5">
              <dt className="text-ink-3">beyondページ</dt><dd>{d.sb.pageName ?? "—"}</dd>
              <dt className="text-ink-3">Version</dt><dd>{d.sb.versionName ?? "—"}</dd>
              <dt className="text-ink-3">クリエイティブ</dt><dd>{d.sb.creativeName ?? "—"}</dd>
              <dt className="text-ink-3">最終取得日時</dt><dd>{dateTime(d.sb.fetchedAt)}</dd>
            </dl>
          ) : d.dpro ? (
            <dl className="text-sm grid grid-cols-[8rem_1fr] gap-y-1.5">
              <dt className="text-ink-3">広告主</dt><dd>{d.dpro.advertiser ?? "—"}</dd>
              <dt className="text-ink-3">取得日</dt><dd>{date(d.dpro.fetchedAt)}</dd>
              <dt className="text-ink-3">元データ</dt><dd>{d.dpro.detailUrl ? <a href={d.dpro.detailUrl} target="_blank" rel="noreferrer noopener" className="underline">DProで開く</a> : "—"}</dd>
            </dl>
          ) : (
            <p className="text-sm text-ink-3">手入力・CSVの実績です</p>
          )}
        </Card>
      </div>

      <div>
        <LinkButton href={`/generate?ref=${d.id}`} variant="primary" className="md:hidden">
          この組み合わせを参考に生成
        </LinkButton>
      </div>
    </div>
  );
}

function aspect(w: number, h: number): string {
  const g = (a: number, b: number): number => (b === 0 ? a : g(b, a % b));
  const d = g(w, h);
  return `${w / d}:${h / d}`;
}

interface MediaSource {
  kind: "video" | "banner";
  r2Key: string | null;
  sourceUrl: string | null;
  width: number | null;
  height: number | null;
}

function CreativeMedia({ creative }: { creative: MediaSource }) {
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

const TARGET_FORMAT: Record<string, (v: number) => string> = { spend: (v) => yen(v), cpa: (v) => yen(v), cv: (v) => int(v), mcvr: (v) => pct(v) };

/** 判定基準（カテゴリ）の「当たり」しきい値を目標として出す。未設定なら null。 */
function target(d: CombinationDetail, metric: "spend" | "cpa" | "cv" | "mcvr"): string | null {
  const rule = d.criteria?.rules.find((r) => r.metric === metric && r.enabled);
  return rule && rule.hit !== null ? TARGET_FORMAT[metric](rule.hit) : null;
}

/** タイトル下のタグ：WHO（年代・性別・悩み）／WHAT（ベネフィット）。 */
function WhoWhat({ d }: { d: CombinationDetail }) {
  const who = [d.product.targetAge, d.product.targetGender, d.product.targetPain, ...d.tags.filter((t) => t.type === "ターゲット").map((t) => t.name)].filter((v): v is string => Boolean(v));
  const uspHead = d.product.usp?.split(/\r?\n/).map((l) => l.replace(/^[・\s]+/, "").trim()).find(Boolean)?.slice(0, 40);
  const what = [uspHead, ...d.tags.filter((t) => t.type === "訴求軸").map((t) => t.name)].filter((v): v is string => Boolean(v));
  if (who.length === 0 && what.length === 0) return null;
  const row = (label: string, items: string[]) =>
    items.length > 0 ? (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-bold text-ink-3 w-12">{label}</span>
        {[...new Set(items)].map((v) => <Chip key={v} className="!text-xs">{v}</Chip>)}
      </div>
    ) : null;
  return <div className="flex flex-col gap-1.5">{row("WHO", who)}{row("WHAT", what)}</div>;
}

/** 台本：配信金額順の上位の動画をアコーディオンで。 */
function TopVideoScripts({ videos, current }: { videos: TopVideo[]; current: CombinationDetail }) {
  const rows = videos.length > 0 ? videos : [{ id: current.id, mainCopy: current.creative.mainCopy, spend: current.totals.spend, script: current.creative.script, isSelf: true }];
  return (
    <div className="flex flex-col gap-2">
      {rows.map((v, i) => (
        <details key={v.id} className="border border-line-3 bg-white" open={v.isSelf && rows.length === 1}>
          <summary className="cursor-pointer px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 truncate"><span className="font-bold">{i + 1}位</span>　{v.mainCopy ?? "（メインコピーなし）"}{v.isSelf ? "（この組み合わせ）" : ""}</span>
            <span className="text-xs text-ink-3 shrink-0">配信金額 <b className="text-ink">{yen(v.spend)}</b></span>
          </summary>
          <div className="px-3 pb-3 pt-1 border-t border-line-3">
            {v.script.length > 0 ? (
              <ol className="flex flex-col gap-2.5">
                {v.script.map((s, j) => (
                  <li key={j} className="flex gap-3 text-sm">
                    <span className="w-16 shrink-0 text-ink-3">{s.from}〜{s.to}秒</span>
                    <span>{[s.narration, s.telop && `［テロップ］${s.telop}`, s.visual && `［映像］${s.visual}`].filter(Boolean).join(" ")}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-ink-4">台本は登録されていません</p>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

function ExtraVideoRow({ v, combinationId, productName, canEdit, canAnalyze }: { v: ExtraVideo; combinationId: string; productName: string; canEdit: boolean; canAnalyze: boolean }) {
  const kind = `動画 ${v.durationSec ? `${Math.round(v.durationSec)}秒` : ""}${v.width && v.height ? `・${aspect(v.width, v.height)}` : ""}`;
  return (
    <div className="border-t border-line-3 first:border-t-0 first:pt-0 pt-5">
      <div className="flex items-center gap-3 mb-3">
        <p className="text-sm font-bold">{v.rank}位　{kind.trim()}</p>
        {canEdit ? <RemoveVideoButton combinationId={combinationId} creativeId={v.creativeId} rank={v.rank} /> : null}
      </div>
      <div className="flex flex-col sm:flex-row gap-4">
        <CreativeMedia creative={{ kind: "video", r2Key: v.r2Key, sourceUrl: v.sourceUrl, width: v.width, height: v.height }} />
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          {v.mainCopy ? (
            <div>
              <p className="text-xs font-bold text-ink-3 mb-1">メインコピー</p>
              <p className="text-sm">{v.mainCopy}</p>
            </div>
          ) : null}
          <div>
            <p className="text-xs font-bold text-ink-3 mb-2">動画の解析（AI）</p>
            <CreativeAnalysisPanel creativeId={v.creativeId} r2Key={v.r2Key} sourceUrl={v.sourceUrl} mainCopy={v.mainCopy} productName={productName} analysis={v.analysis} hasScript={v.hasScript} canEdit={canAnalyze} />
          </div>
        </div>
      </div>
    </div>
  );
}
