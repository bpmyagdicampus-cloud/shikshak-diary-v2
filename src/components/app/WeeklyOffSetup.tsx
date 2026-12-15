import { updateData, useTeacher } from "@/lib/store";
import { weeklyOffOf } from "@/lib/migrate";

const DAYS: [string, string][] = [
  ["Sun", "Sunday · आइतबार"],
  ["Mon", "Monday · सोमबार"],
  ["Tue", "Tuesday · मंगलबार"],
  ["Wed", "Wednesday · बुधबार"],
  ["Thu", "Thursday · बिहीबार"],
  ["Fri", "Friday · शुक्रबार"],
  ["Sat", "Saturday · शनिबार"],
];

/** Weekly holidays (days shaded as holidays in reports). Shown under Admin. */
export function WeeklyOffSetup({ canEdit }: { canEdit: boolean }) {
  const { data } = useTeacher();
  const off = weeklyOffOf(data);
  const toggle = (d: string) =>
    canEdit &&
    updateData((x) => {
      const cur = weeklyOffOf(x);
      x.settings = {
        ...x.settings,
        weeklyOff: cur.includes(d) ? cur.filter((y) => y !== d) : [...cur, d],
      };
    });
  return (
    <section className="panel no-print mb-4">
      <h2 className="mb-1 text-lg font-bold">Weekly holidays</h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Selected days are shaded as holidays in the monthly report and warned about when saving a
        diary entry. {canEdit ? "" : "Only the administrator can change these."}
      </p>
      <div className="flex flex-wrap gap-2">
        {DAYS.map(([k, l]) => (
          <label
            key={k}
            className={off.includes(k) ? "chip-on cursor-pointer" : "chip cursor-pointer"}
          >
            <input
              type="checkbox"
              className="mr-1.5"
              checked={off.includes(k)}
              disabled={!canEdit}
              onChange={() => toggle(k)}
            />
            {l}
          </label>
        ))}
      </div>
    </section>
  );
}
