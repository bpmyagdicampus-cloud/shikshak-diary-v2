import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { useT } from "../../lib/i18n";

export interface ReportOrgInfo {
  name: string;
  name_en: string | null;
  address: string | null;
  address_en: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  head_name: string | null;
}

export function useReportOrg(): ReportOrgInfo | null {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [org, setOrg] = useState<ReportOrgInfo | null>(null);

  useEffect(() => {
    if (!orgId) {
      setOrg(null);
      return;
    }
    let alive = true;
    supabase
      .from("organizations")
      .select("name,name_en,address,address_en,phone,email,website,logo_url,head_name")
      .eq("id", orgId)
      .maybeSingle()
      .then(({ data }) => {
        if (alive) setOrg((data as ReportOrgInfo | null) ?? null);
      });
    return () => {
      alive = false;
    };
  }, [orgId]);

  return org;
}

interface LetterheadProps {
  campusName: string;
  campusAddress?: string;
  campusPhone?: string;
  campusEmail?: string;
  campusWebsite?: string;
  campusLogo?: string;
  title: string;
  metaLine?: string;
}

export function ReportLetterhead({
  campusName,
  campusAddress,
  campusPhone,
  campusEmail,
  campusWebsite,
  campusLogo,
  title,
  metaLine,
}: LetterheadProps) {
  const { tx, lang } = useT();
  const contact = [
    campusPhone ? `${tx("फोन", "Phone")}: ${campusPhone}` : "",
    campusEmail || "",
    campusWebsite || "",
  ].filter(Boolean);

  return (
    <div
      className={`report-letterhead mb-3 border-b-2 border-slate-900 pb-2 text-center sm:mb-4 sm:pb-2.5 ${lang === "ne" ? "report-ne" : "report-en"}`}
      data-lang={lang}
    >
      <div className="flex items-center justify-center gap-2.5 sm:gap-3">
        {campusLogo && (
          <img
            src={campusLogo}
            alt={campusName}
            className="h-10 w-10 shrink-0 object-contain sm:h-14 sm:w-14 print:h-12 print:w-12"
          />
        )}
        <div className="min-w-0">
          <h1 className={lang === "ne" ? "text-[17px] font-bold leading-tight sm:text-[19pt]" : "text-base font-bold leading-tight sm:text-lg"}>
            {campusName}
          </h1>
          {campusAddress && (
            <p className={lang === "ne" ? "text-[13px] leading-snug sm:text-[12.5pt]" : "text-[11px] leading-snug"}>
              {campusAddress}
            </p>
          )}
          {contact.length > 0 && (
            <p className={lang === "ne" ? "text-[12px] leading-snug text-slate-800 sm:text-[11.5pt]" : "text-[10px] leading-snug text-slate-700 sm:text-[10.5px]"}>
              {contact.join("  |  ")}
            </p>
          )}
        </div>
      </div>
      <h2 className={`mt-2 font-bold underline ${lang === "ne" ? "text-[15px] sm:text-[15.5pt]" : "text-xs sm:text-sm"}`}>
        {title}
      </h2>
      {metaLine && (
        <p className={lang === "ne" ? "mt-1 text-[13px] sm:text-[12pt]" : "mt-1 text-[11px]"}>
          {metaLine}
        </p>
      )}
    </div>
  );
}

export interface SignatureSlot {
  role: string;
  name?: string;
}

export function ReportSignatures({ signatures }: { signatures: SignatureSlot[] }) {
  const { lang } = useT();
  const cols =
    signatures.length === 2
      ? "grid-cols-2"
      : signatures.length === 4
        ? "grid-cols-4"
        : "grid-cols-3";

  return (
    <div className={`mt-10 grid ${cols} gap-4 sm:mt-14 sm:gap-6 print:mt-10 ${lang === "ne" ? "report-ne" : "report-en"}`}>
      {signatures.map((s) => (
        <div key={s.role} className="text-center">
          <div className="mx-auto mt-8 border-t border-slate-900 pt-1 text-xs font-semibold sm:mt-10">
            {s.name || "\u00a0"}
          </div>
          <div className={lang === "ne" ? "text-[12.5px] text-slate-700 sm:text-[11.5pt]" : "text-[11px] text-slate-700"}>
            {s.role}
          </div>
        </div>
      ))}
    </div>
  );
}
