import { z } from "zod";
import { MEDIA } from "./constants";

// A-04: one row = one search J-06 runs against 動画広告分析Pro (see dpro-items.ts buildSearchArgs).

const mediaCodes = MEDIA.map((m) => m.code) as [string, ...string[]];
const optionalInt = z.number().int("整数で入力してください").min(0, "0以上で入力してください").max(2_000_000_000).nullable();

export const dproConditionSchema = z.object({
  categoryId: z.string().min(1, "業種カテゴリを選んでください"),
  dproGenre: z.string().trim().regex(/^\d+$/, "ジャンルIDは数字で入力してください").nullable(),
  keywords: z.array(z.string().trim().min(1).max(30)).max(10, "キーワードは10個までです"),
  media: z.array(z.enum(mediaCodes)),
  minEstSpend: optionalInt,
  minDays: optionalInt,
  topN: z.number().int("整数で入力してください").min(1, "1以上で入力してください").max(100, "100以下で入力してください"),
  isActive: z.boolean(),
});
export type DproConditionInput = z.infer<typeof dproConditionSchema>;
export const dproConditionPatchSchema = dproConditionSchema.partial();

/** "洗顔, 泡 洗顔料、美容液" → ["洗顔","泡 洗顔料","美容液"]. Commas and line breaks separate terms; DPro treats a space inside a term as one phrase, so spaces are kept. */
export function parseKeywords(input: string): string[] {
  return [...new Set(input.split(/[,、，\n]+/).map((k) => k.trim()).filter(Boolean))];
}
