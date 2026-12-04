import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth";
import { listCategoriesAdmin } from "@/server/services/admin";
import { ApiError } from "@/server/http";
import { getCombinationDetail, type CombinationDetail } from "@/server/services/combination-detail";
import { blockLabel, JUDGE_LABEL } from "@/lib/domain/constants";
import { can, canDelete } from "@/lib/domain/permissions";
import { date, dateTime, int, pct, yen } from "@/lib/format";
import { Card, CardTitle, Chip, JudgeBadge, LinkButton, MarketJudgeBadge, MediaBadge, SourceBadge, StatTile } from "@/components/ui";
import { DetailActions, JudgeBasisLine, MemoComposer } from "./detail-client";
import { ArticleAnalyzeButton } from "./media-panels";
import { VideoBlock, aspect } from "./video-block";
import { Fold } from "./fold";
import { ArticleEmbed } from "./article-embed";
import { listExtraVideos } from "@/server/services/combination-videos";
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
  const [extraVideos, cats] = await Promise.all([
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

      <div className="flex flex-col gap-2.5 min-w-0">
          <div className="flex flex-wrap gap-1.5">
            <SourceBadge origin={d.origin} long />
            {d.origin === "market" ? <MarketJudgeBadge /> : <JudgeBadge judge={d.judge} manual={Boolean(d.judgeManual) && !d.judgeManual?.reason} detail={d.judgeManual?.reason || undefined} />}
            <MediaBadge media={d.media} />
            <Chip>配信期間 {date(d.startDate)}〜{d.endDate ? date(d.endDate) : "配信中"}</Chip>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <h1 className="text-[28px] font-bold leading-tight min-w-0 flex-1">
              {d.article.title?.trim() || `${d.product.name}（${d.category.name}）`}
            </h1>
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
          <WhoWhat d={d} />
          <p className="text-sm text-ink-3">
            クライアント：{d.product.clientName}　｜　{d.product.name}　｜　
            {d.category.parentName ? `${d.category.parentName} ＞ ` : ""}
            {d.category.name}　｜　登録：{d.createdBy.name}　｜　{date(d.createdAt)}
          </p>
          {d.origin === "own" && !d.judgeManual ? <JudgeBasisLine basis={d.basis} /> : null}
          {d.autoChangedSinceManual ? <p className="text-sm text-orange font-bold">自動判定が変わりました（現在の自動判定：{d.judgeAuto ? JUDGE_LABEL[d.judgeAuto] : "—"}）</p> : null}
          {d.judgeManual ? <p className="text-xs text-ink-3">手動判定（{d.judgeManual.by ?? "—"}・{dateTime(d.judgeManual.at)}）</p> : null}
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

      <div className="grid gap-5 xl:grid-cols-2 items-start">
        <div className="flex flex-col gap-5">
          {(() => {
            const isVideo = d.creative.kind === "video";
            const nextRank = extraVideos.some((v) => v.rank === 2) ? 3 : 2;
            const addButton = isVideo && canEdit && extraVideos.length < MAX_VIDEOS - 1
              ? <div className="mt-5"><AddVideoForm combinationId={d.id} nextRank={nextRank} /></div>
              : null;
            return (
              <>
                <Card className="p-5">
                  <VideoBlock rank={1} meta={kindLabel.replace(/^動画 ?/, "")} creative={d.creative} productName={d.product.name} canAnalyze={can(user.role, "register")} spend={d.videoSpend} combinationId={d.id} canEditSpend={canEdit} />
                  {extraVideos.length === 0 ? addButton : null}
                </Card>
                {extraVideos.map((v, i) => (
                  <Card key={v.creativeId} className="p-5">
                    <VideoBlock
                      rank={v.rank}
                      meta={[v.durationSec ? `${Math.round(v.durationSec)}秒` : "", v.width && v.height ? aspect(v.width, v.height) : ""].filter(Boolean).join("・")}
                      creative={{ id: v.creativeId, kind: "video", r2Key: v.r2Key, sourceUrl: v.sourceUrl, width: v.width, height: v.height, mainCopy: v.mainCopy, script: v.script, analysis: v.analysis, analyzing: v.analyzing }}
                      productName={d.product.name}
                      canAnalyze={can(user.role, "register")}
                      spend={v.spend}
                      combinationId={d.id}
                      canEditSpend={canEdit}
                      action={canEdit ? <RemoveVideoButton combinationId={d.id} creativeId={v.creativeId} rank={v.rank} /> : null}
                    />
                    {i === extraVideos.length - 1 ? addButton : null}
                  </Card>
                ))}
              </>
            );
          })()}
        </div>

        <Card className="p-5">
          <CardTitle aside={
            <span className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm">
              <a href={d.article.url} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">記事LPを開く ↗</a>
              {d.article.finalLpUrl ? <a href={d.article.finalLpUrl} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">最終LPを開く ↗</a> : null}
              {d.article.screenshotKey ? <a href={`/api/files/${d.article.screenshotKey}`} target="_blank" rel="noreferrer" className="underline underline-offset-2">全画面を見る</a> : null}
            </span>
          }>記事LP</CardTitle>
          <div className="flex flex-col gap-4">
            <ArticleEmbed
              url={d.article.finalLpUrl ?? d.article.url}
              preview={d.article.preview}
              screenshotKey={d.article.fvKey ?? d.article.screenshotKey}
            />
            <div className="min-w-0 flex flex-col gap-3">
              <Fold title="記事の構成（AIで分解）" hint={d.article.blocks.length > 0 ? `${d.article.blocks.length}ブロック` : "未登録"}>
                <div className="flex flex-col gap-3">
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
                  {can(user.role, "register") ? <ArticleAnalyzeButton articleId={d.article.id} hasBlocks={d.article.blocks.length > 0} /> : null}
                </div>
              </Fold>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2 items-start">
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
