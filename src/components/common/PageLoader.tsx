import { Loader2 } from "lucide-react";
import { useT } from "../../lib/i18n";

/** पृष्ठ लोड हुँदा देखिने केन्द्रित fallback (Suspense) */
export default function PageLoader() {
  const { tx } = useT();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <Loader2 className="h-8 w-8 animate-spin text-brand" aria-hidden="true" />
      <p className="helper">{tx("लोड हुँदैछ…", "Loading…")}</p>
    </div>
  );
}
