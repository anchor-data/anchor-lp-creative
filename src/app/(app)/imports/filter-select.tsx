"use client";
// 選んだ時点で、所属するGETフォームを送信する<select>（「絞り込む」ボタンなしで反映するため）。
import type { SelectHTMLAttributes } from "react";

export function FilterSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
