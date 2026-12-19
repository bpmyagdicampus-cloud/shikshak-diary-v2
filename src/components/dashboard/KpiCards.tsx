import { BookOpen, CalendarCheck, ClipboardCheck, Users, type LucideIcon } from "lucide-react";
import { useT } from "../../lib/i18n";
import type { DayKind } from "../../lib/calendarDays";

interface Props {
  isStaff: boolean;
  todayKind: DayKind;
  todayTitles: string[];
  monthDiaryCount: number;
  pendingApprovals: number;
  activeStudents: number;
  loading: boolean;
}

interface Card { key: string; label: string; value: string; hint: string; icon: LucideIcon; tone: string }

/** KPI कार्डहरू: responsive (मोबाइल १, tablet २, desktop ४) */
export default function KpiCards(p: Props) {
  const { tx } = useT();

  const todayLabel: Record<DayKind, { ne: string; en: string }> = {
    class: { ne: "नियमित कक्षा", en: "Regular class" },
    event: { ne: "कार्यक्रम", en: "Event" },
    holiday: { ne: "पठनपाठन बन्द", en: "No teaching" },
    weekly_off: { ne: "साप्ताहिक बिदा", en: "Weekly off" },
  };
  const tl = todayLabel[p.todayKind];

  const cards: Card[] = [
    { key: "today", label: tx("आजको स्थिति", "Today"), value: tx(tl.ne, tl.en), hint: p.todayTitles.join(", ") || tx("कुनै कार्यक्रम छैन", "No events"), icon: CalendarCheck, tone: p.todayKind === "holiday" ? "text-rose-600 bg-rose-50" : "text-emerald-600 bg-emerald-50" },
    { key: "diary", label: tx("यो महिनाका डायरी", "Diary this month"), value: String(p.monthDiaryCount), hint: tx("तपाईंका प्रविष्टि", "Your entries"), icon: BookOpen, tone: "text-brand bg-brand-soft" },
  ];
  if (p.isStaff) {
    cards.push(
      { key: "pending", label: tx("स्वीकृति बाँकी", "Pending approval"), value: String(p.pendingApprovals), hint: tx("एकाइ र पाठ योजना", "Units & lesson plans"), icon: ClipboardCheck, tone: "text-amber-600 bg-amber-50" },
      { key: "students", label: tx("सक्रिय विद्यार्थी", "Active students"), value: String(p.activeStudents), hint: tx("क्याम्पसभर", "Across campus"), icon: Users, tone: "text-brand bg-brand-soft" },
    );
  }

  const cols = p.isStaff ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-2";
  return (
    <section className={`grid gap-4 ${cols}`} aria-label={tx("सारांश", "Summary")}>
      {cards.map((c) => (
        <div key={c.key} className="home-box bg-white p-4 dark:bg-slate-900 flex items-start gap-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${c.tone}`}>
            <c.icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="helper">{c.label}</p>
            {p.loading ? (
              <div className="skeleton mt-2 h-6 w-20" />
            ) : (
              <p className="mt-0.5 truncate text-lg font-semibold text-slate-900 num">{c.value}</p>
            )}
            <p className="helper truncate">{c.hint}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
