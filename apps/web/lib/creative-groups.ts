import { groupFiles, type Ratio } from "@fahd/shared/creatives";

type File = { id: string; brandId: string; groupKey: string; ratio: string | null; fileName: string; createdAt: string };

/**
 * Library files as the creatives they are, per brand (groupFiles: only files whose
 * names say their sizes, in different sizes, pair up). Numbered oldest first so a
 * new upload never renames older ones; returned newest first.
 * `id` is unique across brands, `name` is what people see ("image (2)").
 */
export function groupLibrary<T extends File>(items: T[]): { id: string; name: string; items: T[] }[] {
  const byBrand = new Map<string, T[]>();
  for (const i of items) byBrand.set(i.brandId, [...(byBrand.get(i.brandId) ?? []), i]);
  const out: { id: string; name: string; items: T[]; newest: string }[] = [];
  for (const [brandId, list] of byBrand) {
    const oldestFirst = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    for (const g of groupFiles(oldestFirst.map((i) => ({ ...i, ratio: i.ratio as Ratio | null })))) {
      const files = g.items.map((x) => list.find((i) => i.id === x.id)!);
      out.push({ id: `${brandId}:${g.key}`, name: g.key, items: files, newest: files.map((f) => f.createdAt).sort().at(-1)! });
    }
  }
  return out.sort((a, b) => b.newest.localeCompare(a.newest)).map(({ id, name, items }) => ({ id, name, items }));
}

/** Label for a file's shape: the standard ratio, or "Other" for anything else Meta still accepts. */
export const ratioLabel = (ratio: string | null) => ratio ?? "Other";
