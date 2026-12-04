// 折りたたみ。右向きの矢印が、開くと下を向く（開けることが分かるように）。
import type { ReactNode } from "react";

interface FoldProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

export function Fold({ title, hint, children }: FoldProps) {
  return (
    <details className="group border border-line-3 bg-white">
      <summary className="cursor-pointer select-none px-3 py-2 text-sm flex items-center gap-2 hover:bg-canvas [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-ink-3 text-xs transition-transform group-open:rotate-90">▶</span>
        <span className="font-bold">{title}</span>
        {hint ? <span className="ml-auto text-xs text-ink-3">{hint}</span> : null}
      </summary>
      <div className="px-3 pb-3 pt-2 border-t border-line-3">{children}</div>
    </details>
  );
}
