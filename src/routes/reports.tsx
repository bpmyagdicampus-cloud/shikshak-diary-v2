import { PeerFeedbackReport } from "@/components/reports/PeerFeedbackReport";
import { SubmitBar } from "@/components/reports/SubmitBar";
import { EvalReport } from "@/components/records/EvalReport";
import { PeerObsList } from "@/components/reports/PeerObsList";
import { SubmissionsInbox } from "@/components/reports/SubmissionsInbox";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Page, Tabs, ClassSelect, BsDate, BsMonth, PrintHead, Signatures, PrintBtn, NeedProfile } from "@/components/app/ui";
import { useTeacher, studentsOf, absentNamesOf, presentCountOf, absentCountOf } from "@/lib/store";
import { BS_MONTHS, bsKey, daysInBsMonth, fmtBs, inRange, todayBs, weekday } from "@/lib/bs";
import { lhStats, pct, totalLhDone } from "@/lib/progress";
import { HOLIDAY_TYPES, RESEARCH_CATS } from "@/lib/constants";
import { WEEKDAY_FULL, weeklyOffOf } from "@/lib/migrate";
import * as D from "@/lib/dm";

export const Route = createFileRoute("/reports")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: typeof search.tab === "string" ? search.tab : undefined,
  }) as { tab?: string },
  head: () => ({
    meta: [
      { title: "Reports — Shikshak Diary" },
      { name: "description", content: "Monthly performance report, daily report, student report and plan vs progress — all printable." },
      { property: "og:title", content: "Reports — Shikshak Diary" },
      { property: "og:description", content: "Printable monthly, daily, student and progress reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Reports,
});

type T = "month" | "day" | "student" | "progress" | "peer" | "notes" | "inbox";

const REPORT_TABS: T[] = ["month", "day", "student", "progress", "peer", "notes", "inbox"];

function Reports() {
  const { profile } = useTeacher();
  const search = Route.useSearch();
  const [tab, setTab] = useState<T>(
    REPORT_TABS.includes(search.tab as T) ? (search.tab as T) : "month",
  );
  if (!profile) return <NeedProfile />;
  return (
    <Page title="Reports" actions={<PrintBtn />}>
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          ["month", "Monthly performance"],
          ["day", "Daily report"],
          ["student", "Student report"],
          ["progress", "Plan vs progress"],
          ["peer", "Peer observation feedback"],
          ["notes", "Notes & special events"],
          ["inbox", "Submitted · जवाफ"],
        ]}
      />
      {tab === "month" && <Monthly />}
      {tab === "day" && <Daily />}
      {tab === "student" && <Student />}
      {tab === "progress" && <Progress />}
      {tab === "peer" && <PeerFeedbackReport />}
      {tab === "notes" && <NotesReport />}
      {tab === "inbox" && <SubmissionsInbox />}
    </Page>
  );
}

function Monthly() {
  const { profile, data } = useTeacher();
  const [month, setMonth] = useState(todayBs().slice(0, 7));
  const [campusEvents, setCampusEvents] = useState<D.CampusAnnualEvent[]>([]);
  const [calTypes, setCalTypes] = useState<D.CampusCalType[]>([]);

  useEffect(() => {
    void Promise.all([D.loadCampusAnnualEvents(), D.loadCalTypes()]).then(([evList, tList]) => {
      setCampusEvents(evList || []);
      setCalTypes(tList || []);
    });
  }, []);

  const [y = 2083, m = 1] = month.split("-").map(Number);
  const days = Array.from({ length: daysInBsMonth(y, m - 1) }, (_, i) => bsKey(y, m - 1, i + 1));
  const cls = data.classes;
  const off = weeklyOffOf(data);
  const leave = days.filter((d) => data.leaves.some((l) => inRange(d, l.from, l.to))).length;
  const acts = data.acts.filter((a) => a.date.startsWith(month));
  const research = acts.filter((a) => RESEARCH_CATS.includes(a.category));
  const other = acts.filter((a) => !RESEARCH_CATS.includes(a.category));

  const holidayTypeSet = new Set([
    ...HOLIDAY_TYPES,
    ...calTypes.filter((t) => t.is_holiday).map((t) => t.name),
  ]);

  const isHolidayEvent = (type: string, title = "") =>
    holidayTypeSet.has(type) || /holiday|बिदा|vacation/i.test(type) || /holiday|बिदा|vacation/i.test(title);

  // Merge local calendar + Campus Annual Calendar events for holiday detection
  const allCalEvents = [
    ...campusEvents.map((e) => ({
      id: e.id,
      type: e.event_type,
      title: e.title,
      from: e.from_date,
      to: e.to_date || e.from_date,
    })),
    ...data.cal.filter(
      (c) => !campusEvents.some((ce) => ce.title === c.title && ce.from_date === c.from)
    ),
  ];

  return (
    <>
      <SubmitBar kind="monthly" periodKey={month} summary={{ lh: data.diary.filter((e) => e.date.startsWith(month)).reduce((a, e) => a + (e.lh || 0), 0), entries: data.diary.filter((e) => e.date.startsWith(month)).length }} />
      <div className="no-print mb-3 w-72">
        <BsMonth value={month} onChange={setMonth} />
      </div>
      <section className="panel overflow-x-auto print-scroll-reset">
        <PrintHead
          title={
            <>
              Teachers' monthly performance report for the month of <b>{BS_MONTHS[m - 1]} {y}</b>
            </>
          }
        />
        <div className="mb-2 text-sm">
          Name: <b>{profile!.name}</b> · {profile!.designation} {profile!.dept && `· ${profile!.dept}`}
        </div>
        <table className="rtable">
          <thead>
            <tr>
              <th rowSpan={2}>Date</th>
              <th rowSpan={2}>Day</th>
              {cls.map((c) => (
                <th key={c.id} colSpan={2}>
                  {c.code || c.subject} ({c.name})
                </th>
              ))}
              <th rowSpan={2}>Remarks</th>
            </tr>
            <tr>
              {cls.map((c) => [
                <th key={c.id + "n"}>No. of Stu</th>,
                <th key={c.id + "a"}>Activities</th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const wd = weekday(d);
              const holidaysOnDay = allCalEvents.filter(
                (e) => inRange(d, e.from, e.to || e.from) && isHolidayEvent(e.type, e.title)
              );
              const specialRemarksOnDay = data.diary
                .filter((e) => e.date === d && e.remarkInMonthly && e.remarks?.trim())
                .map((e) => e.remarks.trim());

              const holidayLabels = [
                off.includes(wd) ? WEEKDAY_FULL[wd] : "",
                ...new Set(holidaysOnDay.map((e) => e.title || e.type)),
              ].filter(Boolean);

              const rowRemarks = [...holidayLabels, ...specialRemarksOnDay].filter(Boolean).join("; ");

              return (
                <tr key={d} className={off.includes(wd) || holidaysOnDay.length > 0 ? "bg-muted" : ""}>
                  <td className="whitespace-nowrap">
                    {BS_MONTHS[m - 1]} {Number(d.slice(8))}
                  </td>
                  <td>{wd}</td>
                  {cls.map((c) => {
                    const es = data.diary.filter((e) => e.classId === c.id && e.date === d);
                    return [
                      <td key={c.id + "n"}>
                        {es.length ? es.reduce((a, e) => a + presentCountOf(e), 0) : ""}
                      </td>,
                      <td key={c.id + "a"}>
                        {es.length
                          ? [
                              es.reduce((a, e) => a + e.lh, 0) || "",
                              [...new Set(es.flatMap((e) => e.codes))].join(", "),
                              [...new Set(es.map((e) => e.notHeld).filter(Boolean))].join(" "),
                            ].filter((x) => x !== "").join(" ")
                          : ""}
                      </td>,
                    ];
                  })}
                  <td>{rowRemarks}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-1 text-[10px] text-muted-foreground">
          Activities: number = LH taken; L Lecture, ICT, D Discussion, GW Group work, P Presentation, Q Quiz, OQ Oral, CW Class Work, Dm Demonstration, PW Project, CT Class test, R Revision, F Feedback, SA Student absent, TA Teacher absent
        </div>

        <h3 className="mb-1 mt-4 font-bold">Status of Teaching Progress:</h3>
        <table className="rtable">
          <thead>
            <tr>
              <th>Classes and subject code</th>
              {cls.map((c) => (
                <th key={c.id}>
                  {c.code || c.subject} ({c.name})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Total weight in Lecture Hour (LH)", "w"],
                ["LH completed up to previous month", "prev"],
                ["LH completed for this month", "thisMonth"],
                ["Total LH completed up to this month", "total"],
                ["Course remaining (LH)", "remaining"],
              ] as const
            ).map(([l, k]) => (
              <tr key={k}>
                <td className={k === "total" || k === "w" ? "font-bold" : ""}>{l}</td>
                {cls.map((c) => {
                  const s = lhStats(data.diary, c.id, c.totalLh, month);
                  return <td key={c.id}>{k === "w" ? c.totalLh : s[k]}</td>;
                })}
              </tr>
            ))}
            <tr>
              <td>Total leave days of this month</td>
              <td colSpan={Math.max(1, cls.length)}>{leave || "nil"}</td>
            </tr>
            <tr>
              <td className="font-bold">Progress of research work</td>
              <td colSpan={Math.max(1, cls.length)}>
                {research.map((a) => `${a.category}: ${a.title}`).join("; ") || "—"}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="mt-3 text-sm">
          <b>Additional:</b> {other.map((a) => `${a.title} (${a.category})`).join("; ") || "—"}
        </p>
        <PeerObsList match={(x) => x.startsWith(month)} />
        <Signatures
          roles={[
            ["Submitted by", `${profile!.name}, ${profile!.designation}`],
            ["Checked by", profile!.hod],
            ["Approved by", profile!.chief],
          ]}
        />
      </section>
    </>
  );
}

function Daily() {
  const { profile, data } = useTeacher();
  const [d, setD] = useState(todayBs());
  const es = data.diary.filter((e) => e.date === d);
  const acts = data.acts.filter((a) => a.date === d);
  return (
    <>
      <SubmitBar kind="daily" periodKey={d} summary={{ lh: es.reduce((a, e) => a + (e.lh || 0), 0), entries: es.length, activities: acts.length }} />
      <div className="no-print mb-3 w-80">
        <BsDate value={d} onChange={setD} />
      </div>
      <section className="panel">
        <PrintHead title={<>Daily Activity Report — {fmtBs(d)} ({weekday(d)})</>} />
        <div className="mb-2 text-sm">
          Teacher: <b>{profile!.name}</b>, {profile!.designation}
        </div>
        <table className="rtable text-sm">
          <thead>
            <tr>
              <th>Class</th>
              <th>Topic / LH</th>
              <th>Attendance</th>
              <th>Methods & activities</th>
              <th>Students' activities & feedback</th>
              <th>Evaluation & Remarks</th>
            </tr>
          </thead>
          <tbody>
            {es.map((e) => {
              const c = data.classes.find((x) => x.id === e.classId);
              const p = presentCountOf(e);
              const a = absentCountOf(e);
              const absNames = absentNamesOf(e);
              return (
                <tr key={e.id}>
                  <td>
                    {c?.name}
                    <br />
                    {c?.subject}
                  </td>
                  <td>
                    {e.topic}
                    <br />
                    {e.notHeld ? e.notHeld : `${e.lh} LH`}
                  </td>
                  <td>
                    P {p} / A {a} (Total {e.total})
                    {absNames.length > 0 && <div className="text-xs">Absent: {absNames.join(", ")}</div>}
                    {e.reasons && <div className="text-xs">Remarks: {e.reasons}</div>}
                  </td>
                  <td>
                    {e.methods}
                    <div className="text-xs">{e.codes.join(", ")}</div>
                  </td>
                  <td>
                    {e.studentActs}
                    {e.feedback && <div className="text-xs">Feedback: {e.feedback}</div>}
                  </td>
                  <td>
                    {e.evaluation}
                    {e.remarks && <div className="text-xs mt-1">Special remark: {e.remarks}</div>}
                  </td>
                </tr>
              );
            })}
            {!es.length && (
              <tr>
                <td colSpan={6}>No classes recorded.</td>
              </tr>
            )}
          </tbody>
        </table>
        {acts.length > 0 && (
          <>
            <h3 className="mb-1 mt-3 font-bold">Other activities</h3>
            <ul className="list-disc pl-5 text-sm">
              {acts.map((a) => (
                <li key={a.id}>
                  <b>{a.category}:</b> {a.title} {a.details && `— ${a.details}`}
                </li>
              ))}
            </ul>
          </>
        )}
        <PeerObsList match={(x) => x === d} />
        <Signatures roles={[["Teacher", profile!.name], ["Head of Department", profile!.hod]]} />
      </section>
    </>
  );
}

function Student() {
  const { data } = useTeacher();
  const [cls, setCls] = useState("");
  const [sel, setSel] = useState("");
  const c = data.classes.find((x) => x.id === cls);
  const stu = studentsOf(c);
  const diary = data.diary.filter((e) => e.classId === cls);
  const as = data.assess.filter((a) => a.classId === cls).sort((a, b) => a.date.localeCompare(b.date));
  const regular = as.filter((a) => a.kind !== "Internal exam" && a.kind !== "Final exam");
  const exam = (k: string, s: string) =>
    as
      .filter((a) => a.kind === k)
      .map((a) => `${a.marks[s]?.m ?? "-"}/${a.max}`)
      .join(", ") || "—";
  const avg = (s: string) => {
    const xs = regular.filter((a) => a.marks[s]?.m !== undefined && a.marks[s]?.m !== "" && a.max);
    return xs.length
      ? Math.round(xs.reduce((t, a) => t + (Number(a.marks[s]!.m) / a.max) * 100, 0) / xs.length) + "%"
      : "—";
  };

  // Student-wise attendance is strictly calculated from the student names marked under Attendance
  const isStudentAbsent = (e: (typeof diary)[number], studentName: string) =>
    absentNamesOf(e).includes(studentName);

  return (
    <>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        <div className="w-72">
          <ClassSelect
            value={cls}
            onChange={(v) => {
              setCls(v);
              setSel("");
            }}
          />
        </div>
        {c && (
          <select className="field w-60" value={sel} onChange={(e) => setSel(e.target.value)}>
            <option value="">All students (summary)</option>
            {stu.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
      </div>
      {c && (
        <section className="panel">
          <PrintHead title={<>Student Report — {c.name}, {c.subject} {c.code}</>} />
          {!sel ? (
            <table className="rtable text-sm">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Student</th>
                  <th>Present days</th>
                  <th>Absent days</th>
                  <th>Assessment avg</th>
                  <th>Internal exam</th>
                  <th>Final exam</th>
                </tr>
              </thead>
              <tbody>
                {stu.map((s, i) => {
                  const a = diary.filter((e) => isStudentAbsent(e, s)).length;
                  const p = diary.length - a;
                  return (
                    <tr key={s}>
                      <td>{i + 1}</td>
                      <td>{s}</td>
                      <td>
                        {p} / {diary.length} ({pct(p, diary.length)}%)
                      </td>
                      <td>{a}</td>
                      <td>{avg(s)}</td>
                      <td>{exam("Internal exam", s)}</td>
                      <td>{exam("Final exam", s)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <>
              {(() => {
                const a = diary.filter((e) => isStudentAbsent(e, sel)).length;
                const p = diary.length - a;
                return (
                  <div className="mb-2 text-sm">
                    Student: <b>{sel}</b> · Present <b>{p}</b> of <b>{diary.length}</b> classes ({pct(p, diary.length)}%) · Absent: <b>{a}</b>
                  </div>
                );
              })()}
              <table className="rtable text-sm">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Assessment</th>
                    <th>Marks</th>
                    <th>Teacher's comment</th>
                  </tr>
                </thead>
                <tbody>
                  {as.map((a) => (
                    <tr key={a.id}>
                      <td>{fmtBs(a.date)}</td>
                      <td>
                        {a.kind} — {a.title}
                      </td>
                      <td>
                        {a.marks[sel]?.m ?? "-"} / {a.max}
                      </td>
                      <td>{a.marks[sel]?.c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 text-sm">
                Absent on:{" "}
                {diary
                  .filter((e) => isStudentAbsent(e, sel))
                  .map((e) => fmtBs(e.date))
                  .join(", ") || "—"}
              </div>
            </>
          )}
          <Signatures roles={[["Subject Teacher"], ["Head of Department"]]} />
        </section>
      )}
      {c && !sel && <div className="mt-4"><EvalReport classId={cls} /></div>}
    </>
  );
}

function Progress() {
  const { profile, data } = useTeacher();
  const [pick, setPick] = useState("all");
  const subjects = [...new Set(data.classes.map((c) => c.subject).filter(Boolean))] as string[];
  return (
    <section className="panel">
      <PrintHead title="Annual Plan vs Actual Teaching Progress" />
      <div className="mb-2 text-sm">
        Teacher: <b>{profile!.name}</b> · as of {fmtBs(todayBs())}
      </div>
        <div className="no-print mb-3 flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold">Subject · विषय</label>
          <select className="field !w-64" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="all">All subjects · सबै विषय</option>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      {[...data.classes].filter((c) => pick === "all" || c.subject === pick).map((c) => {
        const units = data.units.filter((u) => u.classId === c.id).sort((a, b) => a.from.localeCompare(b.from));
        const done = totalLhDone(data.diary, c.id);
        return (
          <div key={c.id} className="mb-4">
            <h3 className="font-bold">
              {c.name} · {c.subject} {c.code} — {done}/{c.totalLh} LH ({pct(done, c.totalLh)}%)
            </h3>
            <table className="rtable text-sm">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Planned period</th>
                  <th>Planned LH</th>
                  <th>LH taught</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const t = data.diary.filter((e) => e.unitId === u.id).reduce((a, e) => a + e.lh, 0);
                  const late = todayBs() > u.to && t < u.lh;
                  return (
                    <tr key={u.id}>
                      <td>{u.unit}</td>
                      <td>
                        {fmtBs(u.from)} – {fmtBs(u.to)}
                      </td>
                      <td>{u.lh}</td>
                      <td>{t}</td>
                      <td className={late ? "font-semibold text-destructive" : ""}>
                        {t >= u.lh ? "Completed" : late ? "Behind schedule" : t > 0 ? "In progress" : "Not started"}
                      </td>
                    </tr>
                  );
                })}
                {!units.length && (
                  <tr>
                    <td colSpan={5}>No units planned.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })}
      <Signatures roles={[["Subject Teacher", profile!.name], ["Head of Department", profile!.hod], ["Campus Chief", profile!.chief]]} />
    </section>
  );
}

/** Date-wise list of Today's notes for one BS month. Edit or delete them in Records → Today's notes. */
function NotesReport() {
  const { data } = useTeacher();
  const [month, setMonth] = useState(todayBs().slice(0, 7));
  const [y, m] = month.split("-").map(Number);
  const rows = data.notes
    .filter((n) => n.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  return (
    <>
      <div className="no-print mb-3 w-72">
        <BsMonth value={month} onChange={setMonth} />
      </div>
      <section className="panel overflow-x-auto print-scroll-reset">
        <PrintHead title={<>Notes and special events — <b>{BS_MONTHS[m - 1]} {y}</b></>} />
        <table className="rtable text-sm">
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Title</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((n) => (
              <tr key={n.id}>
                <td>{fmtBs(n.date)}</td>
                <td>{n.category}</td>
                <td>{n.title}</td>
                <td className="whitespace-pre-line">
                  {n.category === "Meeting" ? (
                    <>
                      {n.agenda && <div><b>Agenda:</b><div className="whitespace-pre-line">{n.agenda}</div></div>}
                      {n.discussion && <div className="mt-1"><b>Discussion:</b><div className="whitespace-pre-line">{n.discussion}</div></div>}
                      {n.decisions && <div className="mt-1"><b>Decisions:</b><div className="whitespace-pre-line">{n.decisions}</div></div>}
                    </>
                  ) : (
                    n.details
                  )}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={4} className="text-muted-foreground">No notes in this month.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </>
  );
}
