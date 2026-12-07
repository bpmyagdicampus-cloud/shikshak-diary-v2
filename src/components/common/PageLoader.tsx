import { Loader2 } from "lucide-react";
import { useT } from "../../lib/i18n";

/** पृष्ठ लोड हुँदा: पृष्ठको आकारसँग मिल्ने skeleton (layout हाम्फाल्दैन) + सानो spinner */
export default function PageLoader() {
  const { tx } = useT();
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{tx("लोड हुँदैछ…", "Loading…")}</span>
      <div className="flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden="true" />
        <div className="skeleton h-7 w-56" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="card h-24"><div className="skeleton h-4 w-24" /><div className="skeleton mt-3 h-6 w-16" /></div>)}
      </div>
      <div className="card space-y-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-10 w-full" />)}
      </div>
    </div>
  );
}
