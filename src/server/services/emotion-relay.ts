import "server-only";
import { getRawClient } from "../db/client";
import { notFound } from "../http";
import { lightJson, material, MATERIAL_RULE } from "./ai";
import { getCombinationDetail } from "./combination-detail";

/** 「エモーションリレー総括」のAI下書き：動画の感情の動き → 記事の感情の動き → 両者のつながり。 */
export async function generateEmotionRelay(id: string): Promise<{ text: string; at: string }> {
  const d = await getCombinationDetail(id);
  const script = d.creative.script.map((s) => `${s.from}〜${s.to}秒 ${[s.narration, s.telop].filter(Boolean).join(" ")}`).join("\n");
  const a = d.creative.analysis;
  const blocks = d.article.blocks.map((b, i) => `${i + 1}. ${b.heading}${b.summary ? `（${b.summary}）` : ""}`).join("\n");
  const result = await lightJson(
    `あなたは広告の勝ちパターンを分析する担当です。${MATERIAL_RULE}\n動画と記事LPそれぞれで読者の感情がどう動くかを整理し、動画から記事へ感情がどうリレーされて成果につながったと考えられるかを、日本語で次の形式の短い文章にしてください。\n・動画：…\n・記事：…\n・エモーションリレー：…（例：不安→共感→納得→行動）\n断定できないことは「〜と考えられる」とし、資料にないことは書かないでください。JSON {"text": "..."} だけを出力してください。`,
    `${material("商材", `${d.product.name}／悩み:${d.product.targetPain ?? ""}／訴求:${d.product.usp ?? ""}`, 1000)}\n${material("動画のメインコピー", d.creative.mainCopy)}\n${material("動画の台本", script, 4000)}\n${material("動画の解析", a ? JSON.stringify(a) : "", 3000)}\n${material("記事の構成", blocks, 4000)}`,
    2000,
    "emotion-relay",
  );
  const text = typeof result === "object" && result !== null && typeof (result as { text?: unknown }).text === "string" ? (result as { text: string }).text.trim() : "";
  if (!text) throw notFound("AIの出力");
  const at = new Date().toISOString();
  await getRawClient().execute({ sql: "UPDATE combinations SET emotion_relay_ai = ?, emotion_relay_ai_at = ? WHERE id = ?", args: [text, at, id] });
  return { text, at };
}
