/** क्रियाकलाप प्रतिवेदन: category अनुसार योग (दैनिक/मासिक/वार्षिक प्रतिवेदनका लागि आधार) */

export interface ActivityLite { categoryId: string; categoryLabel: string; unit: "count" | "hours"; quantity: number }

export interface CategoryTotal { categoryId: string; label: string; unit: "count" | "hours"; total: number; entries: number }

export function summarizeByCategory(rows: ActivityLite[]): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const r of rows) {
    const cur = map.get(r.categoryId) ?? { categoryId: r.categoryId, label: r.categoryLabel, unit: r.unit, total: 0, entries: 0 };
    cur.total = Math.round((cur.total + r.quantity) * 100) / 100;
    cur.entries += 1;
    map.set(r.categoryId, cur);
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
}
