import { useT } from "../../lib/i18n";

/** Draft भेटिएमा देखाइने सन्देश: Restore वा Discard छान्न */
export default function DraftBanner({ savedAt, onRestore, onDiscard }: { savedAt: number | null; onRestore: () => void; onDiscard: () => void }) {
  const { tx } = useT();
  const when = savedAt ? new Date(savedAt).toLocaleString() : "";
  return (
    <div role="status" className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
      <p>{tx("पहिलेको सत्रको सेभ नगरिएको डाटा भेटियो।", "Unsaved data from a previous session was found.")} {when && <span className="helper num">({when})</span>}</p>
      <div className="flex gap-2">
        <button type="button" onClick={onRestore} className="min-h-[40px] rounded-lg bg-amber-600 px-3 font-semibold text-white hover:bg-amber-700">{tx("डाटा पुनः लोड", "Restore data")}</button>
        <button type="button" onClick={onDiscard} className="min-h-[40px] rounded-lg border border-amber-400 px-3 font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40">{tx("हटाउनुहोस्", "Discard")}</button>
      </div>
    </div>
  );
}
