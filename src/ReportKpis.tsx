import { BookOpen, Users, ClipboardCheck, UserCheck, type LucideIcon } from "lucide-react";
import { useT } from "../../lib/i18n";
import { fmtPct } from "../../lib/reportMath";
import type { ReportKpis as K } from "../../hooks/useReports";

/** शीर्ष KPI कार्ड: responsive (मोबाइल १, tablet २, desktop ४) */

interface Card { label: string; value: string; hint: string; icon: LucideIcon; tone: string }

export default function ReportKpis({ k, loading }: { k: K; loading: boolean }) {
  const { tx } = useT();
  const cards: Card[] = [
    { label: tx("कुल कक्षा सञ्चालित", "Classes conducted"), value: String(k.totalClasses), hint: tx("डायरी प्रविष्टि", "Diary entries"), icon: BookOpen, tone: "bg-brand-soft text-brand" },
    { label: tx("औसत उपस्थिति", "Avg. attendance"), value: fmtPct(k.avgAttendance), hint: tx("भारित औसत", "Weighted average"), icon: Users, tone: "bg-emerald-50 text-emerald-600" },
    { label: tx("योजना स्वीकृत", "Plans approved"), value: fmtPct(k.approvedPct), hint: tx("स्वीकृत ÷ कुल", "Approved ÷ total"), icon: ClipboardCheck, tone: "bg-amber-50 text-amber-600" },
    { label: tx("सक्रिय शिक्षक", "Active teachers"), value: String(k.activeTeachers), hint: tx("दायरामा लेख्ने", "Recorded in range"), icon: UserCheck, tone: "bg-brand-soft text-brand" },
  ];
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={tx("सारांश", "Summary")}>
      {cards.map((c) => (
        <div key={c.label} className="card flex items-start gap-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${c.tone}`}><c.icon className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="helper">{c.label}</p>
            {loading ? <div className="skeleton mt-2 h-6 w-20" /> : <p className="mt-0.5 text-lg font-semibold text-slate-900 num">{c.value}</p>}
            <p className="helper truncate">{c.hint}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
