/**
 * \u0938\u093e\u0927\u093e\u0930\u0923 \u0924\u093e\u0932\u093f\u0915\u093e-\u0938\u094d\u092a\u0947\u0915 (table spec)\u0964
 *
 * \u0928\u092f\u093e\u0901 \u092e\u0921\u094d\u092f\u0941\u0932 (\u0930\u093f\u092e\u093e\u0907\u0928\u094d\u0921\u0930, \u092c\u093f\u0926\u093e, \u091f\u093f\u092a\u094d\u092a\u0923\u0940, \u0935\u093f\u092d\u093e\u0917\u0915\u094b \u092f\u094b\u091c\u0928\u093e \u0906\u0926\u093f) \u0915\u094b \u0932\u093e\u0917\u093f
 * \u092a\u0943\u0937\u094d\u0920 \u092a\u091f\u0915\u0930 \u0932\u0947\u0916\u094d\u0928\u0941\u092a\u0930\u094d\u0926\u0948\u0902 \u092f\u0939\u0940\u0901 \u092b\u093f\u0932\u094d\u0921\u0939\u0930\u0942\u0915\u094b \u0935\u0930\u094d\u0923\u0928 \u0926\u093f\u090f\u0930 `DataSection` \u0932\u093e\u0908 \u0926\u093f\u0928\u0941\u092a\u0930\u094d\u091b\u0964
 * \u092f\u0938\u0932\u0947 \u0938\u0942\u091a\u0940, \u0925\u092a\u094d\u0928\u0947/\u0938\u092e\u094d\u092a\u093e\u0926\u0928 \u092b\u093e\u0930\u092e, \u092e\u0947\u091f\u093e\u0909\u0928\u0947, \u092e\u094b\u092c\u093e\u0907\u0932 \u0915\u093e\u0930\u094d\u0921 \u0938\u092c\u0948 \u0938\u094d\u0935\u0924\u0903 \u092c\u0928\u094d\u091b\u0964
 */

export type FieldType = "text" | "textarea" | "number" | "date" | "select" | "checkbox";

export interface SelectOption {
  value: string;
  ne: string;
  en: string;
}

export interface FieldSpec {
  /** \u0921\u093e\u091f\u093e\u092c\u0947\u0938\u0915\u094b column \u0928\u093e\u092e (\u0938\u094d\u0928\u0947\u0915\u094d\u0915\u0947\u0938) */
  key: string;
  ne: string;
  en: string;
  type: FieldType;
  options?: SelectOption[];
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  /** \u092b\u093e\u0930\u092e\u092e\u093e \u0915\u0924\u093f \u0915\u0932\u092e \u0913\u0917\u091f\u094d\u091b (1 \u0935\u093e 2) */
  span?: 1 | 2;
  /** \u0938\u0942\u091a\u0940\u092e\u093e \u0928\u0926\u0947\u0916\u093e\u0909\u0928\u0947 */
  hideInList?: boolean;
  defaultValue?: string | number | boolean;
  hintNe?: string;
  hintEn?: string;
}

export interface TableSpec {
  /** Supabase table \u0928\u093e\u092e */
  table: string;
  ne: string;
  en: string;
  fields: FieldSpec[];
  /** \u0938\u0942\u091a\u0940\u092e\u093e \u0926\u0947\u0916\u093e\u0907\u0928\u0947 column \u0915\u094d\u0930\u092e */
  listKeys: string[];
  orderBy?: { column: string; ascending?: boolean };
  /** \u0925\u092a\u094d\u0926\u093e \u0938\u094d\u0935\u0924\u0903 \u092d\u0930\u093f\u0928\u0947 column (\u091c\u0938\u094d\u0924\u0948 user_id) */
  ownerColumn?: string;
  /** \u0925\u092a\u094d\u0926\u093e \u0938\u094d\u0935\u0924\u0903 \u092d\u0930\u093f\u0928\u0947 \u0925\u092a \u092e\u093e\u0928 */
  extraDefaults?: Record<string, unknown>;
  /** \u092e\u093f\u0924\u093f \u092e\u093e\u0928 \u092d\u090f\u0915\u093e column \u2014 BS/AD \u0905\u0928\u0941\u0938\u093e\u0930 \u0926\u0947\u0916\u093e\u0907\u0928\u094d\u091b */
  dateKeys?: string[];
  /** \u0926\u0947\u0916\u093e\u0909\u0928\u0947 \u0905\u0927\u093f\u0915\u093e\u0930 */
  canManage: boolean;
  emptyNe: string;
  emptyEn: string;
  /** \u0938\u0942\u091a\u0940\u092e\u093e \u0925\u092a\u094d\u0928 \u092e\u093f\u0932\u094d\u0928\u0947 \u0939\u094b \u0915\u093f \u0939\u094b\u0907\u0928 */
  canCreate?: boolean;
}

export type Row = Record<string, unknown>;

/** \u092b\u093f\u0932\u094d\u0921\u0915\u094b \u0921\u093f\u092b\u094b\u0932\u094d\u091f \u092e\u093e\u0928 */
export function defaultValues(spec: TableSpec): Row {
  const out: Row = {};
  for (const f of spec.fields) {
    if (f.defaultValue !== undefined) out[f.key] = f.defaultValue;
    else if (f.type === "checkbox") out[f.key] = false;
    else if (f.type === "number") out[f.key] = "";
    else out[f.key] = "";
  }
  return out;
}

/** \u092e\u093f\u0924\u093f \u092e\u093e\u0928 \u092c\u093e\u091f \u0926\u0947\u0916\u093e\u0909\u0928\u0947 \u0932\u0947\u0916 */
export function cellText(spec: TableSpec, key: string, value: unknown, lang: "ne" | "en"): string {
  if (value === null || value === undefined || value === "") return "\u2014";
  const field = spec.fields.find((f) => f.key === key);
  if (field?.type === "checkbox") return value ? (lang === "ne" ? "\u0939\u094b" : "Yes") : lang === "ne" ? "\u0939\u094b\u0907\u0928" : "No";
  if (field?.type === "select" && field.options) {
    const opt = field.options.find((o) => o.value === String(value));
    if (opt) return lang === "ne" ? opt.ne : opt.en;
  }
  return String(value);
}
