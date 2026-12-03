// S-03 「編集」: what a registered combination's detail page lets people change.
import { z } from "zod";
import { MEDIA } from "./constants";
import { httpsUrl, judgeReasonSchema } from "./registration";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日付の形式が正しくありません");

/** "auto" leaves the judgment to the criteria; anything else is a manual judgment. */
export const EDIT_JUDGES = ["auto", "hit", "fair", "miss"] as const;
export type EditJudge = (typeof EDIT_JUDGES)[number];

const count = (label: string) => z.number({ message: `${label}は数字で入れてください` }).int(`${label}は整数で入れてください`).min(0, `${label}は0以上にしてください`);
const rate = (label: string) => z.number({ message: `${label}は数字で入れてください` }).min(0, `${label}は0〜100で入れてください`).max(100, `${label}は0〜100で入れてください`);
const optText = (label: string, max: number) => z.string().trim().max(max, `${label}は${max}文字以内にしてください`);

/** 手入力の実績（登録ウィザードSTEP4と同じ項目）。連携データの事例では送らない。 */
export const manualMetricsEditSchema = z.object({
  spend: count("配信金額"),
  imp: count("表示回数").nullable(),
  click: count("クリック数").nullable(),
  pv: count("PV数").nullable(),
  cv: count("CV数"),
  mcv: count("mCV数").nullable(),
  fsver: rate("FSVER").nullable(),
  oar: rate("OAR").nullable(),
});
export type ManualMetricsEdit = z.infer<typeof manualMetricsEditSchema>;

/** 商材の詳細（同じ商材の全事例に反映される）。空文字は「未設定」に戻す。 */
export const productDetailsEditSchema = z.object({
  clientName: optText("クライアント名", 100).min(1, "クライアント名を入れてください"),
  targetGender: optText("ターゲット性別", 20),
  targetAge: optText("ターゲット年代", 100),
  targetPain: optText("ターゲットの悩み", 500),
  priceRange: optText("価格帯", 100),
  offer: optText("オファー", 500),
  usp: optText("強み（USP）", 1000),
});
export type ProductDetailsEdit = z.infer<typeof productDetailsEditSchema>;

export const combinationEditSchema = z
  .object({
    updatedAt: z.string().min(1),
    productName: z.string().trim().min(1, "商材名を入れてください").max(100, "商材名は100文字以内にしてください"),
    categoryId: z.string().min(1, "業種カテゴリを選んでください"),
    articleTitle: z.string().trim().max(200, "記事タイトルは200文字以内にしてください"),
    media: z.enum(MEDIA.map((m) => m.code) as [string, ...string[]], { message: "媒体を選んでください" }),
    startDate: isoDate,
    endDate: isoDate.nullable(),
    targetCpa: z.number().int("目標CPAは整数で入れてください").min(0, "目標CPAは0以上にしてください").nullable(),
    judge: z.enum(EDIT_JUDGES),
    judgeReason: judgeReasonSchema,
    /** 以下は省略可（省略した項目は変更しない）。 */
    metrics: manualMetricsEditSchema.optional(),
    product: productDetailsEditSchema.optional(),
    mainCopy: optText("メインコピー", 2000).optional(),
    finalLpUrl: z.union([httpsUrl, z.literal("")]).optional(),
  })
  .refine((v) => v.endDate === null || v.endDate >= v.startDate, { message: "配信終了日は開始日以降にしてください", path: ["endDate"] });

export type CombinationEdit = z.infer<typeof combinationEditSchema>;

export interface ManualJudgeState {
  judge: "hit" | "fair" | "miss" | null;
  reason: string | null;
  by: string | null;
  at: string | null;
}

/**
 * The manual-judgment columns after an edit. Who/when only move when the judgment or its reason
 * actually changed, so saving other fields does not re-stamp an old manual judgment.
 */
export function nextManualJudge(current: ManualJudgeState, judge: EditJudge, reason: string, userId: string, now: string): ManualJudgeState {
  if (judge === "auto") return { judge: null, reason: null, by: null, at: null };
  const nextReason = reason || null;
  if (current.judge === judge && current.reason === nextReason) return current;
  return { judge, reason: nextReason, by: userId, at: now };
}
