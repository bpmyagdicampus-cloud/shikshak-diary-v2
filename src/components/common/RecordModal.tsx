import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import { useT } from "../../lib/i18n";
import { downloadExcel, downloadWord, printOrPdf, type ExportTable } from "../../lib/exporters";

/**
 * Global reusable View/Edit Modal (v40 standard for ALL menus & submenus):
 * - Fixed Header bar (title, optional breadcrumb, actions, and close `×` button)
 * - Scrollable Middle Body ONLY (`overflow-y-auto`)
 * - Fixed Footer bar (`Save` / `Cancel` always visible regardless of scroll position)
 * - Amber "Close Form" confirmation dialog when closing/canceling with unsaved changes
 */
export interface RecordModalProps {
  open: boolean;
  title: string;
  breadcrumb?: string;
  onClose: () => void;
  viewContent: ReactNode;
  editContent?: ReactNode;
  canEdit?: boolean;
  canDelete?: boolean;
  onDelete?: () => void;
  /** Save handler; returns true on success */
  onSave?: () => Promise<boolean>;
  onCancel?: () => void;
  exportTable?: ExportTable;
  exportName?: string;
  startInEdit?: boolean;
  /** Show amber Close Form confirmation before discarding unsaved edits */
  dirty?: boolean;
  saveLabel?: string;
  cancelLabel?: string;
  saving?: boolean;
}

export default function RecordModal({
  open,
  title,
  breadcrumb,
  onClose,
  viewContent,
  editContent,
  canEdit = false,
  canDelete = false,
  onDelete,
  onSave,
  onCancel,
  exportTable,
  exportName = "record",
  startInEdit = false,
  dirty = false,
  saveLabel,
  cancelLabel,
  saving = false,
}: RecordModalProps) {
  const { tx } = useT();
  const [mode, setMode] = useState<"view" | "edit">(startInEdit ? "edit" : "view");
  const [busy, setBusy] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
    const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) {
      setMode(startInEdit ? "edit" : "view");
      setConfirmCloseOpen(false);
    }
  }, [open, startInEdit]);

  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [open]);

  if (!open) return null;

  const isBusy = busy || saving;

  const save = async () => {
    if (!onSave || isBusy) return;
    setBusy(true);
    const ok = await onSave();
    setBusy(false);
    if (ok) {
      setConfirmCloseOpen(false);
      setMode("view");
    }
  };

  const executeCancelOrClose = () => {
    setConfirmCloseOpen(false);
    if (startInEdit) {
      onCancel ? onCancel() : onClose();
    } else if (mode === "edit") {
      onCancel?.();
      setMode("view");
    } else {
      onClose();
    }
  };

  const requestClose = () => {
    if (mode === "edit" && dirty) {
      setConfirmCloseOpen(true);
      return;
    }
    executeCancelOrClose();
  };

  const btn = "btn-ghost btn-sm whitespace-nowrap";
  const primary = "btn btn-sm whitespace-nowrap";

  const panel = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 backdrop-blur-[1px] sm:p-5 print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none">
      <section ref={panelRef} className="w-full max-w-5xl print:max-w-none" aria-label={title}>
        <div className="flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white shadow-2xl sm:max-h-[calc(100dvh-3rem)] dark:border-slate-700 dark:border-t-indigo-500 dark:bg-slate-900 print:max-h-none print:rounded-none print:border-0 print:shadow-none">
        {/* FIXED HEADER */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-5 dark:border-slate-700 dark:bg-slate-900 print:hidden">
          <div className="flex min-w-0 flex-wrap items-baseline gap-2">
            <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">{title}</h2>
            {breadcrumb && (
              <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">{breadcrumb}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {mode === "view" && (
              <>
                {canEdit && editContent && (
                  <button type="button" className={btn} onClick={() => setMode("edit")}>{tx("सम्पादन", "Edit")}</button>
                )}
                {canDelete && onDelete && (
                  <button type="button" className="btn-danger btn-sm whitespace-nowrap" onClick={onDelete}>{tx("मेटाउनुहोस्", "Delete")}</button>
                )}
                {exportTable && (
                  <>
                    <button type="button" className={btn} onClick={() => printOrPdf(exportTable)}>{tx("प्रिन्ट / PDF", "Print / PDF")}</button>
                    <button type="button" className={btn} onClick={() => downloadWord(exportTable, exportName)}>Word</button>
                    <button type="button" className={btn} onClick={() => downloadExcel(exportTable, exportName)}>Excel</button>
                  </>
                )}
              </>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label={tx("बन्द गर्नुहोस्", "Close")}
              title={tx("बन्द गर्नुहोस्", "Close")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* SCROLLABLE BODY ONLY */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {mode === "view" ? viewContent : editContent}
        </div>

        {/* FIXED FOOTER */}
        {mode === "edit" && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 sm:px-5 dark:border-slate-700 dark:bg-slate-900 print:hidden">
            <button type="button" className={primary} onClick={() => void save()} disabled={isBusy}>
              {isBusy ? tx("सेभ हुँदैछ...", "Saving...") : (saveLabel ?? tx("सेभ गर्नुहोस्", "Save"))}
            </button>
            <button type="button" className={btn} onClick={requestClose} disabled={isBusy}>
              {cancelLabel ?? tx("रद्द", "Cancel")}
            </button>
          </div>
        )}
      </div>
      </section>

      {/* AMBER CLOSE FORM CONFIRMATION DIALOG */}
      {confirmCloseOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-form-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="bg-amber-500 px-5 py-3 text-white">
              <h3 id="close-form-title" className="text-base font-bold">{tx("फाराम बन्द गर्ने", "Close Form")}</h3>
            </div>
            <div className="flex items-start gap-3.5 px-5 py-5">
              <AlertTriangle className="mt-0.5 h-8 w-8 shrink-0 text-amber-500" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {tx("के तपाईं फाराम बन्द गर्न निश्चित हुनुहुन्छ? सेभ नगरिएका परिवर्तनहरू हराउनेछन्।", "Are you sure you want to close? Any unsaved changes will be lost.")}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 px-5 pb-5">
              <button
                type="button"
                onClick={() => setConfirmCloseOpen(false)}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                {tx("होइन", "No")}
              </button>
              <button
                type="button"
                onClick={executeCancelOrClose}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-rose-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
              >
                {tx("हो, बन्द गर्नुहोस्", "Yes, Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== "undefined" ? createPortal(panel, document.body) : panel;
}
