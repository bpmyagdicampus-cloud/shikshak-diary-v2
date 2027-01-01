import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  NotebookPen,
  Video,
  Link2,
  MapPin,
  CheckCircle2,
  ExternalLink,
  CalendarRange,
  X,
  Check,
  Radio,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";
import { asRows } from "../../lib/crud";
import { todayIso } from "../../lib/calendarDays";
import { toNepaliDigits } from "../../lib/dates";
import { entryMatchesDay } from "../../lib/routineDays";

interface ScheduledClassItem {
  id: string;
  timeRange: string;
  slotOrder: number;
  program: string;
  yearLabel: string;
  groupLabel: string;
  subjectName: string;
  codeNo: string;
  roomNo: string;
  teacherName: string;
  classSubjectId: string | null;
  onlineLink: string;
  diaryDoneToday: boolean;
}

const LOCAL_LINKS_KEY = "sd_online_class_links_v1";

function readLocalLinks(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_LINKS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalLink(entryId: string, url: string): void {
  const map = readLocalLinks();
  if (url) map[entryId] = url;
  else delete map[entryId];
  try {
    localStorage.setItem(LOCAL_LINKS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

/** Parse "6:30 - 7:15" or "10:15-11:00 AM" into start/end minutes since midnight */
function parseTimeMinutes(range: string): { start: number; end: number } | null {
  const cleaned = range.replace(/[–—]/g, "-");
  const matches = cleaned.match(/(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm)?/gi);
  if (!matches || matches.length < 2) return null;

  const toMin = (token: string, fallbackPm = false, inheritMer?: "am" | "pm"): number => {
    const m = token.match(/(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm)?/i);
    if (!m) return 0;
    let h = Number(m[1]);
    const min = Number(m[2]);
    const mer = (m[3]?.toLowerCase() as "am" | "pm" | undefined) ?? inheritMer;
    if (mer === "pm" && h < 12) h += 12;
    else if (mer === "am" && h === 12) h = 0;
    else if (!mer && fallbackPm && h >= 1 && h <= 5) h += 12;
    return h * 60 + min;
  };

  const startHasMer = /(am|pm)/i.test(matches[0]);
  const endIsPm = /pm/i.test(matches[1]);
  const endIsAm = /am/i.test(matches[1]);
  const sh = Number((matches[0].match(/(\d{1,2})/) ?? [])[1] ?? 0);
  const eh = Number((matches[1].match(/(\d{1,2})/) ?? [])[1] ?? 0);
  const inherit = !startHasMer && sh <= eh && (endIsPm || endIsAm) ? (endIsPm ? "pm" : "am") : undefined;

  const start = toMin(matches[0], false, inherit);
  const end = toMin(matches[1], start >= 11 * 60);
  return { start, end: end < start ? end + 12 * 60 : end };
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function TodayClassCard() {
  const { tx, lang } = useT();
  const { profile, can } = useAuth();
  const navigate = useNavigate();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const isStaff = can.campusAdmin || can.deptHead;
  const isStudentOnly = can.student && !can.teacher && !isStaff;
  const canEditLink = can.teacher || isStaff || can.superAdmin;

  const [items, setItems] = useState<ScheduledClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState("");
  const [savingLink, setSavingLink] = useState(false);

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));

  useEffect(() => {
    if (!orgId || !userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    let alive = true;
    (async () => {
      setLoading(true);
      const rtRes = await supabase
        .from("daily_routines")
        .select("id,program_name")
        .eq("org_id", orgId)
        .eq("is_active", true);

      if (rtRes.error || !rtRes.data?.length) {
        if (alive) {
          setItems([]);
          setLoading(false);
        }
        return;
      }

      const routines = asRows<{ id: string; program_name: string }>(rtRes.data);
      const rIds = routines.map((r) => r.id);
      const rMap = new Map(routines.map((r) => [r.id, r.program_name]));

      // Try selecting online_link + days_of_week; gracefully fallback while preserving days_of_week
      const baseCols = "id,routine_id,row_id,slot_id,class_subject_id,subject_name,code_no,room_no,teacher_name,teacher_user_id";
      const firstRes = await supabase
        .from("daily_routine_entries")
        .select(`${baseCols},online_link,days_of_week`)
        .in("routine_id", rIds);

      let rawEntries: unknown = firstRes.data;
      let hasErr = Boolean(firstRes.error);

      if (hasErr) {
        const fbDays = await supabase
          .from("daily_routine_entries")
          .select(`${baseCols},days_of_week`)
          .in("routine_id", rIds);
        if (!fbDays.error) {
          rawEntries = fbDays.data;
          hasErr = false;
        } else {
          const fbRes = await supabase
            .from("daily_routine_entries")
            .select(baseCols)
            .in("routine_id", rIds);
          rawEntries = fbRes.data;
          hasErr = Boolean(fbRes.error);
        }
      }

      if (hasErr || !Array.isArray(rawEntries) || rawEntries.length === 0) {
        if (alive) {
          setItems([]);
          setLoading(false);
        }
        return;
      }

      type EntryRow = {
        id: string;
        routine_id: string;
        row_id: string;
        slot_id: string;
        class_subject_id: string | null;
        subject_name: string;
        code_no: string;
        room_no: string;
        teacher_name: string;
        teacher_user_id?: string | null;
        online_link?: string | null;
        days_of_week?: number[] | null;
      };

      const allValidEntries = asRows<EntryRow>(rawEntries).filter((e) => e.subject_name.trim().length > 0);
      const allRowIds = Array.from(new Set(allValidEntries.map((e) => e.row_id)));

      const [allRowRes, studentRes, myCsRes] = await Promise.all([
        allRowIds.length
          ? supabase.from("daily_routine_rows").select("id,year_label,group_label,class_id,section_id").in("id", allRowIds)
          : Promise.resolve({ data: [], error: null }),
        isStudentOnly
          ? supabase
              .from("students")
              .select("class_id,section_id")
              .eq("org_id", orgId)
              .eq("user_id", userId)
              .is("archived_at", null)
          : Promise.resolve({ data: [], error: null }),
        !isStudentOnly
          ? supabase
              .from("class_subjects")
              .select("id")
              .eq("teacher_user_id", userId)
              .is("archived_at", null)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const rowMap = new Map(
        asRows<{ id: string; year_label: string; group_label: string; class_id?: string | null; section_id?: string | null }>(allRowRes.data).map((r) => [r.id, r])
      );

      const todayDow = new Date().getDay();
      let entries = allValidEntries.filter((e) => entryMatchesDay(e.days_of_week, todayDow));

      if (isStudentOnly) {
        // विद्यार्थीले केवल आफ्नै कक्षा (र सेक्सन) को आजको तालिका मात्र देख्ने
        const stuRows = asRows<{ class_id: string | null; section_id: string | null }>(studentRes.data);
        const myClassIds = new Set(stuRows.map((x) => x.class_id).filter((x): x is string => Boolean(x)));
        const mySectionIds = new Set(stuRows.map((x) => x.section_id).filter((x): x is string => Boolean(x)));

        let myClassNames = new Set<string>();
        if (myClassIds.size > 0) {
          const clsRes = await supabase
            .from("classes")
            .select("id,name,name_en")
            .in("id", Array.from(myClassIds));
          asRows<{ id: string; name: string; name_en: string | null }>(clsRes.data).forEach((c) => {
            if (c.name) myClassNames.add(c.name.trim().toLowerCase());
            if (c.name_en) myClassNames.add(c.name_en.trim().toLowerCase());
          });
        }

        if (myClassIds.size === 0) {
          entries = [];
        } else {
          entries = entries.filter((e) => {
            const rw = rowMap.get(e.row_id);
            if (!rw) return false;
            if (rw.class_id) {
              if (!myClassIds.has(rw.class_id)) return false;
              if (rw.section_id && mySectionIds.size > 0 && !mySectionIds.has(rw.section_id)) return false;
              return true;
            }
            // पुरानो class_id नभएको पङ्क्तिका लागि कक्षाको नामबाट मिलाउने
            const yl = rw.year_label.trim().toLowerCase();
            return Array.from(myClassNames).some((cn) => yl === cn || yl.startsWith(`${cn} `));
          });
        }
      } else {
        // शिक्षक (वा पढाउने एडमिन/विभागीय प्रमुख) ले आज आफ्नै तोकिएको पिरियड मात्र देख्ने
        const myName = (profile?.full_name ?? "").trim().toLowerCase();
        const myCsIds = new Set(asRows<{ id: string }>(myCsRes.data).map((c) => c.id));
        const isMyEntry = (e: EntryRow) =>
          e.teacher_user_id === userId ||
          (Boolean(e.class_subject_id) && myCsIds.has(e.class_subject_id as string)) ||
          (myName.length >= 3 && e.teacher_name.trim().toLowerCase().includes(myName));

        const teachesAnyDay = myCsIds.size > 0 || allValidEntries.some(isMyEntry);
        if (teachesAnyDay || !isStaff) {
          entries = entries.filter(isMyEntry);
        }
      }

      if (entries.length === 0) {
        if (alive) {
          setItems([]);
          setLoading(false);
        }
        return;
      }

      const slotIds = Array.from(new Set(entries.map((e) => e.slot_id)));

      const [sRes, diaryRes] = await Promise.all([
        supabase.from("daily_routine_slots").select("id,time_range,slot_order,is_break").in("id", slotIds),
        !isStudentOnly
          ? supabase
              .from("diary_entries")
              .select("class_subject_id")
              .eq("teacher_user_id", userId)
              .eq("entry_date", todayIso())
          : Promise.resolve({ data: [], error: null }),
      ]);

      const sMap = new Map(
        asRows<{ id: string; time_range: string; slot_order: number; is_break?: boolean }>(sRes.data).map((s) => [s.id, s])
      );
      const doneCs = new Set(
        asRows<{ class_subject_id: string }>(diaryRes.data).map((d) => d.class_subject_id)
      );
      const localLinks = readLocalLinks();

      const built: ScheduledClassItem[] = entries
        .filter((e) => !sMap.get(e.slot_id)?.is_break)
        .map((e) => {
          const sl = sMap.get(e.slot_id);
          const rw = rowMap.get(e.row_id);
          return {
            id: e.id,
            timeRange: sl?.time_range ?? "—",
            slotOrder: sl?.slot_order ?? 99,
            program: rMap.get(e.routine_id) ?? "",
            yearLabel: rw?.year_label ?? "",
            groupLabel: rw?.group_label ?? "",
            subjectName: e.subject_name,
            codeNo: e.code_no,
            roomNo: e.room_no,
            teacherName: e.teacher_name,
            classSubjectId: e.class_subject_id,
            onlineLink: (e.online_link ?? "").trim() || localLinks[e.id] || "",
            diaryDoneToday: Boolean(e.class_subject_id && doneCs.has(e.class_subject_id)),
          };
        })
        .sort((a, b) => a.slotOrder - b.slotOrder)
        .slice(0, 8);

      if (alive) {
        setItems(built);
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [orgId, userId, profile?.full_name, isStaff, isStudentOnly]);

  const nowMin = useMemo(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }, []);

  const openLinkEditor = (item: ScheduledClassItem) => {
    setEditingId(item.id);
    setLinkDraft(item.onlineLink);
  };

  const handleSaveLink = async (entryId: string) => {
    const normalized = normalizeUrl(linkDraft);
    setSavingLink(true);
    saveLocalLink(entryId, normalized);

    const { error } = await supabase
      .from("daily_routine_entries")
      .update({ online_link: normalized })
      .eq("id", entryId);

    setItems((prev) =>
      prev.map((x) => (x.id === entryId ? { ...x, onlineLink: normalized } : x))
    );
    setSavingLink(false);
    setEditingId(null);

    if (error) {
      toast.success(tx("अनलाइन लिंक यो डिभाइसमा सेभ भयो (सबैका लागि देखाउन v33 SQL रन गर्नुहोस्)।", "Online link saved locally (run v33 SQL to share campus-wide)."));
    } else {
      toast.success(
        normalized
          ? tx("अनलाइन कक्षा लिंक सेभ भयो।", "Online class link saved.")
          : tx("अनलाइन कक्षा लिंक हटाइयो।", "Online class link removed.")
      );
    }
  };

  const loggedCount = items.filter((i) => i.diaryDoneToday).length;

  return (
    <section className="home-box overflow-hidden bg-white dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-sky-50/60 px-4 py-3.5 sm:px-5 dark:border-slate-800 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Clock className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
              {tx("आजको कक्षा तालिका · Today's Classes", "Today's Classes")}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isStudentOnly
                ? tx("दैनिक रुटिन र प्रत्यक्ष अनलाइन कक्षा लिंक", "Daily timetable & direct online class links")
                : tx("रुटिनबाट एकै क्लिकमा डायरी लेख्नुहोस् वा अनलाइन कक्षा जोइन गर्नुहोस्", "One-click diary logging & online class links from your routine")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && !isStudentOnly && (
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 num ring-1 ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-200 dark:ring-indigo-700/50">
              {fmtNum(loggedCount)}/{fmtNum(items.length)} {tx("डायरी", "logged")}
            </span>
          )}
          <button
            type="button"
            onClick={() => navigate("/department/routine")}
            className="btn-ghost btn-sm whitespace-nowrap"
          >
            <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("पूरा रुटिन", "Full routine")}
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center dark:border-slate-700">
            <CalendarRange className="mb-2 h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {tx("आज तपाईंको कुनै कक्षा तोकिएको छैन।", "No classes scheduled for you today.")}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {tx("पूरै हप्ताको तालिका हेर्न माथिको 'पूरा रुटिन' बटनमा क्लिक गर्नुहोस्।", "Click 'Full routine' above to view the full weekly timetable.")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => {
              const span = parseTimeMinutes(item.timeRange);
              const isLive = span ? nowMin >= span.start && nowMin <= span.end : false;
              const isPast = span ? nowMin > span.end : false;
              const isEditing = editingId === item.id;

              return (
                <div
                  key={item.id}
                  className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 transition-all ${
                    isLive
                      ? "border-emerald-400 bg-emerald-50/40 shadow-md ring-1 ring-emerald-300/60 dark:border-emerald-500/60 dark:bg-emerald-950/25"
                      : "border-slate-200/90 bg-slate-50/40 hover:border-indigo-300 hover:bg-white hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <div>
                    {/* Top badges row */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 num dark:bg-indigo-950/70 dark:text-indigo-200">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {item.timeRange}
                      </span>

                      <div className="flex items-center gap-1">
                        {isLive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Radio className="h-2.5 w-2.5 animate-pulse" aria-hidden="true" />
                            {tx("अहिले", "LIVE")}
                          </span>
                        )}
                        {!isLive && item.diaryDoneToday && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            {tx("डायरी भयो", "Logged")}
                          </span>
                        )}
                        {!isLive && !item.diaryDoneToday && isPast && (
                          <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            {tx("सकियो", "Done")}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Subject & class info */}
                    <h3 className="mt-2.5 line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                      {item.subjectName}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {[item.program, item.yearLabel, item.groupLabel ? `(${item.groupLabel})` : ""]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {item.roomNo && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
                          {tx(`कोठा ${item.roomNo}`, `Room ${item.roomNo}`)}
                        </span>
                      )}
                      {item.teacherName && isStudentOnly && (
                        <span className="truncate">{item.teacherName}</span>
                      )}
                    </div>
                  </div>

                  {/* Inline Online Link Editor */}
                  {isEditing ? (
                    <div className="mt-3 space-y-2 rounded-xl border border-indigo-200 bg-white p-2.5 shadow-sm dark:border-indigo-800 dark:bg-slate-900">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {tx("Zoom / Google Meet लिंक", "Zoom / Google Meet link")}
                      </label>
                      <input
                        type="url"
                        value={linkDraft}
                        onChange={(e) => setLinkDraft(e.target.value)}
                        placeholder="https://meet.google.com/..."
                        className="field min-h-[34px] py-1 text-xs"
                        autoFocus
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="btn-ghost btn-sm"
                          disabled={savingLink}
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                          {tx("रद्द", "Cancel")}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveLink(item.id)}
                          className="btn btn-sm"
                          disabled={savingLink}
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          {tx("सेभ", "Save")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Action buttons row */
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5 dark:border-slate-700/70">
                      {!isStudentOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              item.classSubjectId
                                ? `/diary?cs=${encodeURIComponent(item.classSubjectId)}&new=1`
                                : "/diary"
                            )
                          }
                          className="btn btn-sm flex-1 whitespace-nowrap"
                        >
                          <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.diaryDoneToday
                            ? tx("डायरी हेर्नुहोस्", "View diary")
                            : tx("डायरी लेख्नुहोस्", "Write diary")}
                        </button>
                      )}

                      {item.onlineLink ? (
                        <a
                          href={item.onlineLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                        >
                          <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          {tx("अनलाइन जोइन", "Join Online")}
                          <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                        </a>
                      ) : isStudentOnly ? (
                        <span className="text-[11px] text-slate-400">
                          {tx("भौतिक कक्षा", "In-person class")}
                        </span>
                      ) : null}

                      {canEditLink && (
                        <button
                          type="button"
                          onClick={() => openLinkEditor(item)}
                          title={
                            item.onlineLink
                              ? tx("अनलाइन लिंक सम्पादन गर्नुहोस्", "Edit online class link")
                              : tx("अनलाइन कक्षा लिंक थप्नुहोस्", "Add online class link")
                          }
                          aria-label={tx("अनलाइन कक्षा लिंक", "Online class link")}
                          className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500"
                        >
                          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
