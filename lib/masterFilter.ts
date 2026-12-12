export type MasterFilterItem = {
  id: string;
  name: string;
  code?: string | null;
  unit?: string | null;
  unit_price?: number | null;
  unit_weight?: number | null;
  item_type?: string | null;
  category?: string | null;
  sub_category?: string | null;
};

export function filterMaster<T extends MasterFilterItem>(
  items: T[],
  type: "material" | "labor" | "any",
  keywords: string[]
): T[] {
  return items.filter((m) => {
    if (type === "material" && m.item_type === "labor") return false;
    if (type === "labor" && m.item_type === "material") return false;

    const sub = m.sub_category || "";
    const cat = m.category || "";
    const name = m.name || "";
    const blob = `${sub} ${cat} ${name}`.toLowerCase();

    return keywords.some((k) => blob.includes(k.toLowerCase()));
  });
}

export function withFallback<T>(list: T[], all: T[]): T[] {
  return list.length > 0 ? list : all;
}