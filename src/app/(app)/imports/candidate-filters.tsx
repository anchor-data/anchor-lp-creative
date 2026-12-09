// 取り込み候補（両タブ共通）: 検索・業種カテゴリの絞り込み・配信金額の並べ替え。GETフォームなのでURLに残り、タブを行き来しても保たれる。
import type { SpendSort } from "@/server/services/candidates";
import { FilterSelect } from "./filter-select";

export interface CommonFilters {
  q?: string;
  category?: string;
  sort?: SpendSort;
}

export const parseSort = (v: string | undefined): SpendSort | undefined => (v === "spend_desc" || v === "spend_asc" ? v : undefined);

const CONTROL = "h-10 border border-line-2 bg-white px-3 text-sm";

export function CandidateFilters({ filters, categories, defaultSortLabel }: { filters: CommonFilters; categories: { id: string; label: string }[]; defaultSortLabel: string }) {
  return (
    <>
      <div className="relative w-full sm:w-72">
        <input type="search" name="q" defaultValue={filters.q ?? ""} placeholder="商材名・広告主・ページ名で検索" aria-label="候補を検索" className={`${CONTROL} w-full pr-10`} />
        <button type="submit" aria-label="検索" title="検索" className="absolute right-0 top-0 h-10 w-10 inline-flex items-center justify-center text-ink-3 hover:text-ink">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </button>
      </div>
      <FilterSelect name="category" defaultValue={filters.category ?? ""} className={CONTROL} aria-label="業種カテゴリ">
        <option value="">カテゴリ：すべて</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </FilterSelect>
      <FilterSelect name="sort" defaultValue={filters.sort ?? ""} className={CONTROL} aria-label="並べ替え">
        <option value="">{defaultSortLabel}</option>
        <option value="spend_desc">配信金額が多い順</option>
        <option value="spend_asc">配信金額が少ない順</option>
      </FilterSelect>
    </>
  );
}
