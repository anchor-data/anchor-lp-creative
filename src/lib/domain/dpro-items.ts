import { z } from "zod";
import type { MediaCode } from "./constants";

// Pure helpers for turning 動画広告分析Pro's `get_items` rows into dpro_candidates ingest items.
// DPro returns most numbers as display strings ("36,525", "29日", "73049942") and uses "-" for blanks.

const text = z.string().nullish();
const anyId = z.union([z.string(), z.number()]).nullish();

export const dproItemSchema = z.object({
  id: z.union([z.string(), z.number()]),
  product_name: text,
  product_type_name: text,
  genre_name: text,
  advertiser_name: text,
  account_name: text,
  app_name: text,
  media_type: text,
  ad_sentence: text,
  ad_all_sentence: text,
  narration: text,
  duration: text,
  video_shape: text,
  streaming_period: text,
  play_count: text,
  cost: text,
  thumbnail_url: text,
  transition_url: text,
  transition_url_id: anyId,
});
export type DproItem = z.infer<typeof dproItemSchema>;

export const dproSearchResultSchema = z.object({
  items: z.array(z.unknown()),
  total_count: z.number().nullish(),
  next: z.string().nullish(),
});

export interface DproCondition {
  id: string;
  categoryId: string;
  /** DPro genre_id */
  dproGenre: string | null;
  keywords: string[];
  media: string[];
  minEstSpend: number | null;
  minDays: number | null;
  topN: number;
}

export interface DproIngestItem {
  dproAdId: string;
  categoryId: string;
  conditionId: string;
  advertiser?: string;
  productName?: string;
  media?: string;
  adText?: string;
  narration?: string;
  durationSec?: number;
  aspect?: string;
  estSpend?: number;
  deliveryDays?: number;
  views?: number;
  lpUrl?: string;
  thumbnailUrl?: string;
  tags?: string[];
}

const PLACEHOLDERS = new Set(["", "-", "—", "更新中"]);

/** Trims DPro display text; "-" and "更新中" mean "no value". */
export function cleanText(v: string | null | undefined): string | undefined {
  const t = (v ?? "").replace(/^﻿/, "").trim();
  return PLACEHOLDERS.has(t) ? undefined : t;
}

/** "36,525" → 36525, "29日" → 29, "-" → undefined. */
export function parseCount(v: string | null | undefined): number | undefined {
  const digits = (v ?? "").replace(/[^\d]/g, "");
  return digits === "" ? undefined : Number(digits);
}

export function mediaFromApp(appName: string | null | undefined): MediaCode {
  const n = (appName ?? "").toLowerCase();
  if (/instagram|facebook|meta|messenger/.test(n)) return "meta";
  if (n.includes("tiktok")) return "tiktok";
  if (n.includes("line")) return "line";
  if (n.includes("youtube")) return "youtube";
  if (n.includes("yahoo")) return "yahoo";
  if (n.includes("smartnews")) return "smartnews";
  if (n === "x" || n.includes("twitter")) return "x";
  if (n.includes("google") || n.includes("gdn") || n.includes("discover")) return "google";
  return "other";
}

const httpUrl = (v: string | null | undefined): string | undefined => {
  const t = cleanText(v);
  return t && /^https?:\/\//.test(t) ? t : undefined;
};

export function toIngestItem(item: DproItem, cond: DproCondition): DproIngestItem {
  const duration = parseCount(item.duration);
  return {
    dproAdId: String(item.id),
    categoryId: cond.categoryId,
    conditionId: cond.id,
    advertiser: cleanText(item.account_name) ?? cleanText(item.advertiser_name),
    productName: cleanText(item.product_name),
    media: mediaFromApp(item.app_name),
    adText: cleanText(item.ad_sentence) ?? cleanText(item.ad_all_sentence),
    narration: cleanText(item.narration),
    durationSec: duration && duration > 0 ? duration : undefined,
    aspect: cleanText(item.video_shape),
    estSpend: parseCount(item.cost),
    deliveryDays: parseCount(item.streaming_period),
    views: parseCount(item.play_count),
    lpUrl: httpUrl(item.transition_url),
    thumbnailUrl: httpUrl(item.thumbnail_url),
    tags: [cleanText(item.genre_name)].filter((t): t is string => Boolean(t)),
  };
}

/** Arguments for get_items_by_rds_api_v1_items_get: biggest recent spenders first, filtered by the condition. */
export function buildSearchArgs(cond: DproCondition, interval = 7): Record<string, unknown> {
  const args: Record<string, unknown> = { limit: 100, interval, sort: "cost_difference-desc" };
  if (cond.minEstSpend) args.cost = `gte:${cond.minEstSpend}`;
  if (cond.minDays) args.streaming_period = `gte:${cond.minDays}`;
  if (cond.dproGenre) args.genre_id = cond.dproGenre;
  if (cond.keywords.length > 0) {
    args.keyword = `in:${cond.keywords.join(",")}`;
    args.keyword_logic = "or";
  }
  return args;
}

/** Keeps rows that match the condition's media (checked here because get_items takes a single app_id), then takes the top N. */
export function selectCandidates(rows: readonly DproItem[], cond: DproCondition): DproItem[] {
  const wanted = new Set(cond.media);
  return rows.filter((r) => wanted.size === 0 || wanted.has(mediaFromApp(r.app_name))).slice(0, cond.topN);
}

/** The ad's YouTube video id, taken from the thumbnail path (assets.douga-pro.com/youtube|shorts/<id>/...). Other media expose no playable URL. */
export function youtubeIdFromThumbnail(thumbnailUrl: string | null | undefined): string | null {
  const m = thumbnailUrl ? /\/(?:youtube|shorts)\/([\w-]{11})\//.exec(thumbnailUrl) : null;
  return m?.[1] ?? null;
}

/** Watch URL for a YouTube video id found in a creative's source URL (watch, shorts, embed or youtu.be); null for any other URL. */
export function youtubeIdFromUrl(url: string | null | undefined): string | null {
  const m = url ? /^https?:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url) : null;
  return m?.[1] ?? null;
}
