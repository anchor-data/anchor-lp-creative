// 取り込み候補（Version × 媒体）を、記事LPのVersionごとにまとめる。

export interface VersionGroup<T> {
  versionId: string;
  items: T[];
}

/** Version ごとにまとめる。グループの順は最初に出た候補の順、グループ内も元の順を保つ。 */
export function groupByVersion<T extends { versionId: string }>(items: readonly T[]): VersionGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const list = groups.get(item.versionId);
    if (list) list.push(item);
    else groups.set(item.versionId, [item]);
  }
  return [...groups].map(([versionId, list]) => ({ versionId, items: list }));
}
