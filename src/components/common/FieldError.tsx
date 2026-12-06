import { useT } from "../../lib/i18n";
import { ERR, type ErrCode } from "../../lib/validators";

/** फिल्ड मुनि देखिने त्रुटि सन्देश (UI_RULES §५: text-xs text-rose-600) */
export function errorText(code: string, tx: (ne: string, en: string) => string): string {
  const map: Record<ErrCode, string> = {
    [ERR.required]: tx("यो फिल्ड आवश्यक छ।", "This field is required."),
    [ERR.lhRange]: tx("LH ०.५ देखि १२ भित्र हुनुपर्छ।", "LH must be between 0.5 and 12."),
    [ERR.presentExceeds]: tx("उपस्थित + अनुपस्थित, कुल विद्यार्थी भन्दा बढी हुन सक्दैन।", "Present + absent cannot exceed total students."),
    [ERR.tooLong]: tx("सन्देश धेरै लामो छ।", "Text is too long."),
    [ERR.phone]: tx("फोन नम्बर ७–१५ अङ्कको हुनुपर्छ।", "Phone must be 7–15 digits."),
    [ERR.email]: tx("इमेल सही ढाँचामा लेख्नुहोस्।", "Enter a valid email address."),
    [ERR.pwdShort]: tx("पासवर्ड कम्तीमा ८ अक्षरको हुनुपर्छ।", "Password must be at least 8 characters."),
    [ERR.dateOrder]: tx("अन्त्य मिति सुरु मितिभन्दा पछि हुनुपर्छ।", "End date must be after the start date."),
    [ERR.negative]: tx("शून्य वा माथिको संख्या लेख्नुहोस्।", "Enter zero or a positive number."),
  };
  return (map as Record<string, string>)[code] ?? tx("मान सही छैन।", "Invalid value.");
}

export default function FieldError({ code, id }: { code?: string; id?: string }) {
  const { tx } = useT();
  if (!code) return null;
  return (
    <p id={id} className="mt-1 text-xs leading-relaxed text-rose-600" role="alert">
      {errorText(code, tx)}
    </p>
  );
}
