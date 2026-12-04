/** 分析を始めたタブが閉じられると完了報告が来ないため、この時間を過ぎた「分析中」は止まったものとみなす。 */
export const ANALYSIS_STALE_MS = 30 * 60_000;

export function isAnalyzing(status: unknown, updatedAt: unknown, now: number = Date.now()): boolean {
  return status === "analyzing" && now - Date.parse(String(updatedAt)) < ANALYSIS_STALE_MS;
}
