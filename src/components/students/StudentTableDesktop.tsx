import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Columns3,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  Pencil,
  User,
  Users,
} from "lucide-react";
import { useT } from "../../lib/i18n";
import { todayIso } from "../../lib/calendarDays";
import ItemMenu from "../ItemMenu";
import type { StudentAction, StudentRow } from "./studentTypes";

interface Props {
  rows: StudentRow[];
  actionsFor: (r: StudentRow) => StudentAction[];
  onOpen: (r: StudentRow) => void;
}

type ColKey =
  | "photo"
  | "code"
  | "emisCode"
  | "name"
  | "roll"
  | "regNo"
  | "symbolNo"
  | "gender"
  | "dobBs"
  | "dobAd"
  | "bloodGroup"
  | "ethnicity"
  | "address"
  | "tempAddress"
  | "phone"
  | "email"
  | "fatherName"
  | "fatherPhone"
  | "motherName"
  | "motherPhone"
  | "guardianName"
  | "guardianPhone"
  | "classLabel"
  | "sectionLabel"
  | "status";

interface ColDef {
  key: ColKey;
  group: "IDENTITY" | "PERSONAL" | "CONTACT & ADDRESS" | "GUARDIAN" | "ACADEMIC";
  ne: string;
  en: string;
  defaultOn: boolean;
  value: (r: StudentRow) => string;
}

const COLS: ColDef[] = [
  { key: "photo", group: "IDENTITY", ne: "फोटो", en: "Photo", defaultOn: true, value: () => "" },
  { key: "code", group: "IDENTITY", ne: "कोड नं.", en: "Code Number", defaultOn: true, value: (r) => r.code },
  { key: "emisCode", group: "IDENTITY", ne: "EMIS कोड", en: "EMIS Code", defaultOn: false, value: (r) => r.emisCode ?? "" },
  { key: "name", group: "IDENTITY", ne: "पूरा नाम", en: "Full Name", defaultOn: true, value: (r) => r.name },
  { key: "roll", group: "IDENTITY", ne: "रोल नं.", en: "Roll No", defaultOn: false, value: (r) => r.roll },
  { key: "regNo", group: "IDENTITY", ne: "रजिस्ट्रेसन नं.", en: "Reg. No.", defaultOn: false, value: (r) => r.regNo ?? "" },
  { key: "symbolNo", group: "IDENTITY", ne: "सिम्बोल नं.", en: "Symbol No.", defaultOn: false, value: (r) => r.symbolNo ?? "" },
  { key: "gender", group: "PERSONAL", ne: "लिङ्ग", en: "Gender", defaultOn: true, value: (r) => r.gender ?? "" },
  { key: "dobBs", group: "PERSONAL", ne: "जन्म मिति (BS)", en: "DOB (BS)", defaultOn: true, value: (r) => r.dobBs ?? "" },
  { key: "dobAd", group: "PERSONAL", ne: "जन्म मिति (AD)", en: "DOB (AD)", defaultOn: true, value: (r) => r.dobAd ?? "" },
  { key: "bloodGroup", group: "PERSONAL", ne: "रक्त समूह", en: "Blood Group", defaultOn: false, value: (r) => r.bloodGroup ?? "" },
  { key: "ethnicity", group: "PERSONAL", ne: "जातजाति", en: "Ethnicity", defaultOn: false, value: (r) => r.ethnicity ?? "" },
  { key: "address", group: "CONTACT & ADDRESS", ne: "स्थायी ठेगाना", en: "Permanent Address", defaultOn: true, value: (r) => r.address },
  { key: "tempAddress", group: "CONTACT & ADDRESS", ne: "अस्थायी ठेगाना", en: "Temp. Address", defaultOn: true, value: (r) => r.tempAddress || r.address },
  { key: "phone", group: "CONTACT & ADDRESS", ne: "मोबाइल", en: "Mobile", defaultOn: true, value: (r) => r.phone },
  { key: "email", group: "CONTACT & ADDRESS", ne: "विद्यार्थीको इमेल", en: "Email", defaultOn: true, value: (r) => r.email ?? "" },
  { key: "fatherName", group: "GUARDIAN", ne: "बुवाको नाम", en: "Father Name", defaultOn: false, value: (r) => r.fatherName ?? "" },
  { key: "fatherPhone", group: "GUARDIAN", ne: "बुवाको फोन", en: "Father Phone", defaultOn: false, value: (r) => r.fatherPhone ?? "" },
  { key: "motherName", group: "GUARDIAN", ne: "आमाको नाम", en: "Mother Name", defaultOn: false, value: (r) => r.motherName ?? "" },
  { key: "motherPhone", group: "GUARDIAN", ne: "आमाको फोन", en: "Mother Phone", defaultOn: false, value: (r) => r.motherPhone ?? "" },
  { key: "guardianName", group: "GUARDIAN", ne: "स्थानीय अभिभावक", en: "Local Guardian", defaultOn: false, value: (r) => r.localGuardianName || r.guardianName },
  { key: "guardianPhone", group: "GUARDIAN", ne: "अभिभावकको फोन", en: "Guardian Phone", defaultOn: false, value: (r) => r.localGuardianPhone || r.guardianPhone },
  { key: "classLabel", group: "ACADEMIC", ne: "कक्षा", en: "Class", defaultOn: false, value: (r) => r.classLabel },
  { key: "sectionLabel", group: "ACADEMIC", ne: "सेक्सन", en: "Section", defaultOn: false, value: (r) => r.sectionLabel },
  { key: "status", group: "ACADEMIC", ne: "स्थिति", en: "Status", defaultOn: true, value: (r) => (r.active ? "Studying" : "Inactive") },
];

const GROUPS: ColDef["group"][] = ["IDENTITY", "PERSONAL", "CONTACT & ADDRESS", "GUARDIAN", "ACADEMIC"];

export default function StudentTableDesktop({ rows, actionsFor, onOpen }: Props) {
  const { tx } = useT();
  const [visibleKeys, setVisibleKeys] = useState<Set<ColKey>>(
    () => new Set(COLS.filter((c) => c.defaultOn).map((c) => c.key)),
  );
  const [colsOpen, setColsOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setColsOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const kpis = useMemo(() => {
    let male = 0;
    let female = 0;
    let other = 0;
    let studying = 0;
    rows.forEach((r) => {
      const g = (r.gender ?? "").toLowerCase();
      if (g === "male") male += 1;
      else if (g === "female") female += 1;
      else if (g) other += 1;
      if (r.active) studying += 1;
    });
    return { total: rows.length, male, female, other, studying };
  }, [rows]);

  const activeCols = useMemo(() => COLS.filter((c) => visibleKeys.has(c.key)), [visibleKeys]);

  const toggleCol = (key: ColKey) => {
    setVisibleKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key) && next.size > 1) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const exportVisible = async () => {
    const XLSX = await import("xlsx");
    const exportCols = activeCols.filter((c) => c.key !== "photo");
    const data = rows.map((r) => {
      const obj: Record<string, string> = {};
      exportCols.forEach((c) => {
        obj[c.en] = c.value(r);
      });
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, `students-directory-${todayIso()}.xlsx`);
  };

  const content = (
    <div className={fullscreen ? "fixed inset-0 z-50 flex flex-col gap-3 overflow-auto bg-white p-4 dark:bg-slate-950" : "hidden space-y-3 md:block"}>
      {/* KPI Summary Strip + Export Button */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 dark:border-indigo-900 dark:bg-indigo-950/40">
            <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <div>
              <div className="text-sm font-bold leading-none text-indigo-700 num">{kpis.total}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{tx("जम्मा", "TOTAL")}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 dark:border-blue-900 dark:bg-blue-950/40">
            <User className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <div>
              <div className="text-sm font-bold leading-none text-blue-700 num">{kpis.male}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{tx("पुरुष", "MALE")}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-pink-200 bg-pink-50/70 px-3 py-1.5 dark:border-pink-900 dark:bg-pink-950/40">
            <User className="h-4 w-4 text-pink-600" aria-hidden="true" />
            <div>
              <div className="text-sm font-bold leading-none text-pink-700 num">{kpis.female}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{tx("महिला", "FEMALE")}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-1.5 dark:border-purple-900 dark:bg-purple-950/40">
            <User className="h-4 w-4 text-purple-600" aria-hidden="true" />
            <div>
              <div className="text-sm font-bold leading-none text-purple-700 num">{kpis.other}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{tx("अन्य", "OTHER")}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 dark:border-emerald-900 dark:bg-emerald-950/40">
            <BookOpen className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <div>
              <div className="text-sm font-bold leading-none text-emerald-700 num">{kpis.studying}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{tx("अध्ययनरत", "STUDYING")}</div>
            </div>
          </div>
        </div>

        <button type="button" onClick={exportVisible} disabled={rows.length === 0} className="btn-ghost btn-sm h-9 border-slate-300 font-semibold">
          <Download className="h-4 w-4" aria-hidden="true" />
          {tx("Excel मा Export", "Export to Excel")}
        </button>
      </div>

      {/* Toolbar: Fullscreen + Columns Picker + Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setFullscreen((v) => !v)} className="btn-ghost btn-sm h-8">
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
            {fullscreen ? tx("सामान्य", "Exit Fullscreen") : tx("फुलस्क्रिन", "Fullscreen")}
          </button>

          <div ref={menuRef} className="relative">
            <button type="button" onClick={() => setColsOpen((v) => !v)} className="btn-ghost btn-sm h-8">
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("कदम / कोलमहरू", "Columns")}
            </button>
            {colsOpen && (
              <div className="absolute left-0 top-10 z-40 max-h-96 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {GROUPS.map((grp) => (
                  <div key={grp} className="mb-3 last:mb-0">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">{grp}</div>
                    <div className="space-y-1">
                      {COLS.filter((c) => c.group === grp).map((c) => (
                        <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">
                          <input
                            type="checkbox"
                            checked={visibleKeys.has(c.key)}
                            onChange={() => toggleCol(c.key)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>{tx(c.ne, c.en)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 num dark:bg-slate-800 dark:text-slate-300">
          {tx(`${rows.length} विद्यार्थी भेटिए`, `${rows.length} students found`)}
        </span>
      </div>

      {/* Royal-Blue Header ERP Data Table */}
      <div className={`overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 ${fullscreen ? "flex-1" : "max-h-[65vh]"}`}>
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-indigo-600 text-white">
            <tr>
              {activeCols.map((c) => (
                <th key={c.key} className="whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide">
                  {tx(c.ne, c.en)}
                </th>
              ))}
              <th className="whitespace-nowrap px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide">
                {tx("कार्य", "ACTIONS")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => {
              const acts = actionsFor(r);
              const editAct = acts.find((a) => a.key === "edit");
              const moreActs = acts.filter((a) => a.key !== "view" && a.key !== "edit");
              return (
                <tr key={r.id} onDoubleClick={() => onOpen(r)} className="transition-colors hover:bg-indigo-50/40 dark:hover:bg-slate-800/60">
                  {activeCols.map((c) => {
                    if (c.key === "photo") {
                      return (
                        <td key={c.key} className="px-3 py-2">
                          {r.photoDataUrl ? (
                            <img src={r.photoDataUrl} alt="" className="h-7 w-7 rounded-full border border-slate-200 object-cover" />
                          ) : (
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-600">
                              {(r.name || "S").charAt(0).toUpperCase()}
                            </span>
                          )}
                        </td>
                      );
                    }
                    if (c.key === "name") {
                      return (
                        <td key={c.key} className="whitespace-nowrap px-3 py-2">
                          <button type="button" onClick={() => onOpen(r)} className="font-semibold uppercase text-indigo-700 hover:underline dark:text-indigo-300">
                            {r.name}
                          </button>
                        </td>
                      );
                    }
                    if (c.key === "status") {
                      return (
                        <td key={c.key} className="whitespace-nowrap px-3 py-2">
                          <span className={r.active ? "badge badge-success" : "badge badge-danger"}>
                            {r.active ? tx("अध्ययनरत", "Studying") : tx("निष्क्रिय", "Inactive")}
                          </span>
                        </td>
                      );
                    }
                    const val = c.value(r);
                    return (
                      <td key={c.key} className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-200">
                        {val || "—"}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpen(r)}
                        title={tx("हेर्नुहोस्", "View")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {editAct && (
                        <button
                          type="button"
                          onClick={editAct.onClick}
                          title={tx("सम्पादन", "Edit")}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {moreActs.length > 0 && (
                        <ItemMenu actions={moreActs} />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return content;
}
