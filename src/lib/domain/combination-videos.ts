// 1つの事例に紐付ける動画（1位＋追加の2位・3位）。登録ウィザードと詳細画面で共有する。
import { z } from "zod";

/** 1位を含めて紐付けられる動画の本数。 */
export const MAX_VIDEOS = 3;
/** 1位のほかに追加できる本数。 */
export const MAX_EXTRA_VIDEOS = MAX_VIDEOS - 1;

const optNum = (min: number) => z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().min(min).optional());

/** 動画ごとの配信金額（円・手入力）。空なら未入力。 */
export const videoSpendSchema = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().int().min(0).max(100_000_000_000).optional());

/** 追加する動画1本。ファイル（アップロード済み）かURLのどちらかが必要。 */
export const extraVideoSchema = z
  .object({
    r2Key: z.string().optional(),
    fileSha256: z.string().optional(),
    thumbnailKey: z.string().optional(),
    sourceUrl: z.string().trim().optional(),
    durationSec: optNum(0),
    width: optNum(0),
    height: optNum(0),
    mainCopy: z.string().max(2000).optional(),
    spend: videoSpendSchema,
  })
  .refine((v) => v.r2Key || (v.sourceUrl && v.sourceUrl.length > 0), { message: "ファイルかURLのどちらかを指定してください", path: ["sourceUrl"] })
  .refine((v) => !v.sourceUrl || /^https?:\/\//.test(v.sourceUrl), { message: "URLの形式が正しくありません", path: ["sourceUrl"] });
export type ExtraVideoInput = z.infer<typeof extraVideoSchema>;

export const extraVideosSchema = z.array(extraVideoSchema).max(MAX_EXTRA_VIDEOS, `動画は1位を含めて${MAX_VIDEOS}本までです`).default([]);

/** 空いている最小の順位（2位→3位）。埋まっていれば null。 */
export function nextFreeRank(taken: readonly number[]): 2 | 3 | null {
  for (const r of [2, 3] as const) if (!taken.includes(r)) return r;
  return null;
}
