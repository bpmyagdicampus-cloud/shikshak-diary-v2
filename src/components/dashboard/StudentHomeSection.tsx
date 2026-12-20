import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GraduationCap, BookOpen, CheckSquare, ShieldAlert, ArrowRight } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { displayDate, toNepaliDigits } from "../../lib/dates";

interface StudentContext {
  studentId: string;
  studentCode: string;
  fullName: string;
  classId: string | null;
  className: string;
  sectionId: string | null;
  sectionName: string;
  isSqcRep: boolean;
}

interface SubjectProgress {
  id: string;
  subjectName: string;
  subjectCode: string;
  taughtHours: number;
  totalHours: number;
  classesCount: number;
}

interface RecentClassLog {
  id: string;
  classDate: string;
  subjectName: string;
  topic: string;
  hours: number;
}

interface SqcItem {
  id: string;
  title: string;
  category: string;
  status: string;
  createdAt: string;
}

export default function StudentHomeSection() {
  const { tx, lang, pick } = useT();
  const navigate = useNavigate();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const [ctx, setCtx] = useState<StudentContext | null>(null);
  const [subjects, setSubjects] = useState<SubjectProgress[]>([]);
  const [recentClasses, setRecentClasses] = useState<RecentClassLog[]>([]);
  const [sqcItems, setSqcItems] = useState<SqcItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));

  useEffect(() => {
    if (!orgId || !userId) {
      setLoading(false);
      return;
    }
    let alive = true;
    (async () => {
      setLoading(true);
      // 1. Find student record linked to this logged-in user
      const stRes = await supabase
        .from("students")
        .select("id,student_code,full_name")
        .eq("org_id", orgId)
        .eq("user_id", userId)
        .maybeSingle();

      const st = stRes.data as { id: string; student_code: string; full_name: string } | null;
      if (!st) {
        if (alive) setLoading(false);
        return;
      }

      // 2. Find section / class & SQC rep flag
      const ssRes = await supabase
        .from("section_students")
        .select("section_id,is_sqc_rep")
        .eq("student_id", st.id)
        .maybeSingle();
      const ss = ssRes.data as { section_id: string; is_sqc_rep: boolean } | null;

      let classId: string | null = null;
      let className = "";
      let sectionName = "";

      if (ss?.section_id) {
        const secRes = await supabase.from("sections").select("id,name,class_id").eq("id", ss.section_id).maybeSingle();
        const sec = secRes.data as { id: string; name: string; class_id: string } | null;
        if (sec) {
          sectionName = sec.name;
          classId = sec.class_id;
          const clsRes = await supabase.from("classes").select("id,name,name_en").eq("id", sec.class_id).maybeSingle();
          const cls = clsRes.data as { id: string; name: string; name_en: string | null } | null;
          if (cls) className = pick(cls.name, cls.name_en);
        }
      }

      if (!alive) return;
      setCtx({
        studentId: st.id,
        studentCode: st.student_code,
        fullName: st.full_name,
        classId,
        className,
        sectionId: ss?.section_id ?? null,
        sectionName,
        isSqcRep: Boolean(ss?.is_sqc_rep),
      });

      // 3. Load class subjects & teacher diary progress for student's class
      if (classId) {
        const csRes = await supabase
          .from("class_subjects")
          .select("id,lecture_hours,subjects(name,name_en,code)")
          .eq("class_id", classId);

        const csRows = asRows<{ id: string; lecture_hours: number | null; subjects: { name: string; name_en: string | null; code: string | null } | null }>(csRes.data);
        const csIds = csRows.map((x) => x.id);
        const csMap = new Map(csRows.map((x) => [x.id, x]));

        let diaryRows: { id: string; class_subject_id: string; class_date: string; topic: string | null; hours: number | null }[] = [];
        if (csIds.length > 0) {
          const dRes = await supabase
            .from("diary_entries")
            .select("id,class_subject_id,class_date,topic,hours")
            .in("class_subject_id", csIds)
            .order("class_date", { ascending: false })
            .limit(300);
          diaryRows = asRows(dRes.data);
        }

        const progMap = new Map<string, { hours: number; count: number }>();
        for (const d of diaryRows) {
          const cur = progMap.get(d.class_subject_id) ?? { hours: 0, count: 0 };
          cur.hours += Number(d.hours ?? 1);
          cur.count += 1;
          progMap.set(d.class_subject_id, cur);
        }

        if (alive) {
          setSubjects(
            csRows.map((cs) => {
              const p = progMap.get(cs.id) ?? { hours: 0, count: 0 };
              return {
                id: cs.id,
                subjectName: cs.subjects ? pick(cs.subjects.name, cs.subjects.name_en) : tx("विषय", "Subject"),
                subjectCode: cs.subjects?.code ?? "",
                taughtHours: Math.round(p.hours * 10) / 10,
                totalHours: Number(cs.lecture_hours ?? 0),
                classesCount: p.count,
              };
            })
          );
          setRecentClasses(
            diaryRows.slice(0, 8).map((d) => {
              const cs = csMap.get(d.class_subject_id);
              return {
                id: d.id,
                classDate: d.class_date,
                subjectName: cs?.subjects ? pick(cs.subjects.name, cs.subjects.name_en) : tx("विषय", "Subject"),
                topic: d.topic || "—",
                hours: Number(d.hours ?? 1),
              };
            })
          );
        }
      }

      // 4. Load SQC reports visible to this student / section
      const sqcRes = await supabase
        .from("sqc_issues")
        .select("id,title,category,status,created_at,section_id")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(10);

      if (alive && !sqcRes.error) {
        const raw = asRows<{ id: string; title: string; category: string; status: string; created_at: string; section_id: string | null }>(sqcRes.data);
        const filtered = ss?.section_id ? raw.filter((x) => !x.section_id || x.section_id === ss.section_id) : raw;
        setSqcItems(filtered.slice(0, 5).map((x) => ({ id: x.id, title: x.title, category: x.category, status: x.status, createdAt: x.created_at })));
      }

      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [orgId, userId, pick, tx]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-20 w-full rounded-xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="skeleton h-40 w-full rounded-xl" />
          <div className="skeleton h-40 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Student Profile Banner */}
      <section className="home-box flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-indigo-50/80 to-white p-4 sm:p-5 dark:from-indigo-950/40 dark:to-slate-900">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {ctx?.fullName || tx("विद्यार्थी ड्यासबोर्ड", "Student Dashboard")}
              </h2>
              {ctx?.studentCode && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 num dark:bg-slate-800 dark:text-slate-200">
                  {ctx.studentCode}
                </span>
              )}
              {ctx?.isSqcRep && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-200">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("SQC प्रतिनिधि", "SQC Representative")}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {ctx?.className
                ? `${ctx.className}${ctx.sectionName ? ` · ${ctx.sectionName}` : ""}`
                : tx("कक्षा तोकिएको छैन", "No class assigned yet")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate("/sqc")}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:opacity-90"
        >
          <CheckSquare className="h-4 w-4" aria-hidden="true" />
          {ctx?.isSqcRep ? tx("SQC मा रिपोर्ट / काम गर्नुहोस्", "Open SQC to Report") : tx("SQC रिपोर्ट हेर्नुहोस्", "View SQC Reports")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>

      {/* Course Completion Progress + Recent Classes */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="home-box space-y-3 bg-white p-4 sm:p-5 lg:col-span-7 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {tx("मेरो कक्षाको पढाइ प्रगति", "My Class Course Progress")}
            </h3>
          </div>

          {subjects.length === 0 ? (
            <p className="text-xs text-slate-500">{tx("यस कक्षाका विषय वा डायरी विवरण उपलब्ध छैन।", "No subject or diary progress available yet.")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {subjects.map((sub) => {
                const pct = sub.totalHours > 0 ? Math.min(100, Math.round((sub.taughtHours / sub.totalHours) * 100)) : 0;
                return (
                  <div key={sub.id} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">{sub.subjectName}</div>
                        {sub.subjectCode && <div className="text-[11px] text-slate-500">{sub.subjectCode}</div>}
                      </div>
                      <span className="shrink-0 text-xs font-bold text-indigo-700 num dark:text-indigo-300">{fmtNum(pct)}%</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-500 num">
                      {fmtNum(sub.taughtHours)} / {fmtNum(sub.totalHours)} {tx("घण्टा", "LH")} · {fmtNum(sub.classesCount)} {tx("कक्षा", "classes")}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Classes Taught */}
        <section className="home-box space-y-3 bg-white p-4 sm:p-5 lg:col-span-5 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {tx("हालै पढाइएका कक्षाहरू", "Recent Classes Taught")}
          </h3>
          {recentClasses.length === 0 ? (
            <p className="text-xs text-slate-500">{tx("हालैका डायरी रेकर्ड छैनन्।", "No recent diary entries yet.")}</p>
          ) : (
            <ul className="space-y-2">
              {recentClasses.map((rc) => (
                <li key={rc.id} className="rounded-lg border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{rc.subjectName}</span>
                    <span className="text-[11px] text-slate-500 num">{displayDate(rc.classDate, datePref)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-slate-600 dark:text-slate-300">{rc.topic}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* SQC Reports Summary */}
      <section className="home-box space-y-3 bg-white p-4 sm:p-5 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {tx("SQC रिपोर्ट र अवस्था", "SQC Reports & Status")}
          </h3>
          <button type="button" onClick={() => navigate("/sqc")} className="text-xs font-medium text-brand hover:underline">
            {tx("सबै हेर्नुहोस्", "View all")}
          </button>
        </div>
        {sqcItems.length === 0 ? (
          <p className="text-xs text-slate-500">{tx("अहिलेसम्म कुनै SQC रिपोर्ट छैन।", "No SQC reports yet.")}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sqcItems.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => navigate("/sqc")}
                className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-left transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{q.title}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{q.category}</span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200">{q.status}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
