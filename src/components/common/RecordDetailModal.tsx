import { X } from "lucide-react";
import { useT } from "../../lib/i18n";

export interface DetailField {
  label: string;
  value: string | number | null | undefined;
}

interface Props {
  title: string;
  subtitle?: string;
  isActive?: boolean;
  fields: DetailField[];
  onClose: () => void;
}

export default function RecordDetailModal({ title, subtitle, isActive, fields, onClose }: Props) {
  const { tx } = useT();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
              {typeof isActive === "boolean" && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    isActive
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  {isActive ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}
                </span>
              )}
            </div>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label={tx("बन्द गर्नुहोस्", "Close")}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="max-h-[65vh] divide-y divide-slate-100 overflow-y-auto px-5 py-2 dark:divide-slate-800">
          {fields.map((f, i) => (
            <div key={i} className="grid grid-cols-3 gap-3 py-2.5 text-sm">
              <dt className="font-medium text-slate-500 dark:text-slate-400">{f.label}</dt>
              <dd className="col-span-2 whitespace-pre-wrap break-words text-slate-900 dark:text-slate-100">
                {f.value === null || f.value === undefined || f.value === "" ? "—" : String(f.value)}
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-700">
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            {tx("बन्द गर्नुहोस्", "Close")}
          </button>
        </div>
      </div>
    </div>
  );
}
