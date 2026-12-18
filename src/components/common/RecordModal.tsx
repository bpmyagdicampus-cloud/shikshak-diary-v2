import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FormSlotContext } from "../../lib/formSlot";
import { useT } from "../../lib/i18n";
import { downloadExcel, downloadWord, printOrPdf, type ExportTable } from "../../lib/exporters";

/**
 * एउटा entry को view/edit मोडल।
 * - डबल क्लिक गरेपछि view खुल्छ: Edit, Delete, Print, PDF, Word, Excel, Close।
 * - Edit मा Save र Cancel। Save सफल भए view मा फर्कन्छ।
 */
export interface RecordModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  viewContent: ReactNode;
  editContent?: ReactNode;
  canEdit?: boolean;
  canDelete?: boolean;
  onDelete?: () => void;
  /** Save को कार्य; true फर्काए view मा फर्कन्छ */
  onSave?: () => Promise<boolean>;
  onCancel?: () => void;
  exportTable?: ExportTable;
  exportName?: string;
  startInEdit?: boolean;
}

export default function RecordModal({
  open, title, onClose, viewContent, editContent, canEdit = false, canDelete = false,
  onDelete, onSave, onCancel, exportTable, exportName = "record", startInEdit = false,
}: RecordModalProps) {
  const { tx } = useT();
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [busy, setBusy] = useState(false);
  const slot = useContext(FormSlotContext);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) setMode(startInEdit ? "edit" : "view");
  }, [open, startInEdit]);

  // खुल्दा पृष्ठको माथि (फारम स्लट) मा देखिने गरी स्क्रोल
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [open]);

  if (!open) return null;

  const save = async () => {
    if (!onSave) return;
    setBusy(true);
    const ok = await onSave();
    setBusy(false);
    if (ok) setMode("view");
  };

  const cancel = () => {
    onCancel?.();
    setMode("view");
  };

  const btn = "rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50";
  const primary = "rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";

  const panel = (
    <section ref={panelRef} className="scroll-mt-32" aria-label={title}>
      <div className="w-full rounded-xl border-2 border-indigo-200 bg-white shadow-lg dark:border-indigo-900 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div className="font-semibold">{title}</div>
          <div className="flex flex-wrap gap-2">
            {mode === "view" && (
              <>
                {canEdit && editContent && <button className={btn} onClick={() => setMode("edit")}>{tx("सम्पादन", "Edit")}</button>}
                {canDelete && onDelete && <button className={`${btn} text-red-600`} onClick={onDelete}>{tx("मेटाउनुहोस्", "Delete")}</button>}
                {exportTable && (
                  <>
                    <button className={btn} onClick={() => printOrPdf(exportTable)}>{tx("प्रिन्ट / PDF", "Print / PDF")}</button>
                    <button className={btn} onClick={() => downloadWord(exportTable, exportName)}>Word</button>
                    <button className={btn} onClick={() => downloadExcel(exportTable, exportName)}>Excel</button>
                  </>
                )}
              </>
            )}
            {mode === "view" && <button className={btn} onClick={onClose}>{tx("बन्द गर्नुहोस्", "Close")}</button>}
          </div>
        </div>

        <div className="p-5">
          {mode === "view" ? viewContent : editContent}
        </div>

        {mode === "edit" && (
          <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
            <button className={btn} onClick={cancel} disabled={busy}>{tx("रद्द", "Cancel")}</button>
            <button className={primary} onClick={() => void save()} disabled={busy}>{tx("सेभ गर्नुहोस्", "Save")}</button>
          </div>
        )}
      </div>
    </section>
  );

  return slot ? createPortal(panel, slot) : panel;
}
