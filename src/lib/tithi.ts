/**
 * तिथी गणना (अनुमानित खगोलीय सूत्र).
 * सूर्य र चन्द्रमाको भौगोलिक देशान्तरको फरक (elongation) बाट तिथी (१–३०) निकालिन्छ।
 * यो कम-परिशुद्धता सूत्र हो; तिथी सीमानाको नजिकको दिनमा केही घण्टाको फरक हुन सक्छ।
 * गणना नेपाल समय (UTC+5:45) को मध्यान्हमा गरिन्छ।
 */

const NEPAL_OFFSET_MIN = 5 * 60 + 45;

const rad = (d: number) => (d * Math.PI) / 180;
const norm = (d: number) => ((d % 360) + 360) % 360;

/** ISO मितिको नेपाल मध्यान्हको Julian Day */
function julianDayNepalNoon(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  // नेपाल 12:00 = UTC 06:15
  const utcMs = Date.UTC(y, m - 1, d, 12, 0, 0) - NEPAL_OFFSET_MIN * 60000;
  return utcMs / 86400000 + 2440587.5;
}

/** तिथी संख्या: 1 (शुक्ल प्रतिपदा) … 15 (पूर्णिमा), 16 (कृष्ण प्रतिपदा) … 30 (औंसी) */
export function tithiNumber(iso: string): number {
  const jd = julianDayNepalNoon(iso);
  const T = (jd - 2451545) / 36525;

  // सूर्यको भौगोलिक देशान्तर
  const L0 = 280.46646 + 36000.76983 * T;
  const Msun = 357.52911 + 35999.05029 * T;
  const sunLon = norm(L0 + (1.914602 - 0.004817 * T) * Math.sin(rad(Msun)) + 0.019993 * Math.sin(rad(2 * Msun)));

  // चन्द्रमाको भौगोलिक देशान्तर (मुख्य असमानताहरू सहित)
  const Lm = 218.3164477 + 481267.88123421 * T;
  const D = 297.8501921 + 445267.1114034 * T;
  const Mm = 134.9633964 + 477198.8675055 * T;
  const moonLon = norm(Lm + 6.289 * Math.sin(rad(Mm)) + 1.274 * Math.sin(rad(2 * D - Mm)) + 0.658 * Math.sin(rad(2 * D)));

  const elong = norm(moonLon - sunLon);
  return Math.min(30, Math.floor(elong / 12) + 1);
}

/** तिथीका नाम: शुक्ल पक्ष १–१५ र कृष्ण पक्ष (१६–३०) */
const SHUKLA: { ne: string; en: string }[] = [
  { ne: "प्रतिपदा", en: "Pratipada" }, { ne: "द्वितीया", en: "Dwitiya" }, { ne: "तृतीया", en: "Tritiya" },
  { ne: "चतुर्थी", en: "Chaturthi" }, { ne: "पञ्चमी", en: "Panchami" }, { ne: "षष्ठी", en: "Shashthi" },
  { ne: "सप्तमी", en: "Saptami" }, { ne: "अष्टमी", en: "Ashtami" }, { ne: "नवमी", en: "Navami" },
  { ne: "दशमी", en: "Dashami" }, { ne: "एकादशी", en: "Ekadashi" }, { ne: "द्वादशी", en: "Dwadashi" },
  { ne: "त्रयोदशी", en: "Trayodashi" }, { ne: "चतुर्दशी", en: "Chaturdashi" }, { ne: "पूर्णिमा", en: "Purnima" },
];
const KRISHNA: { ne: string; en: string }[] = [
  ...SHUKLA.slice(0, 14),
  { ne: "औंसी", en: "Amavasya" },
];

/** तिथीको नाम (भाषा अनुसार) */
export function tithiName(iso: string, lang: "ne" | "en"): string {
  const t = tithiNumber(iso);
  const item = t <= 15 ? SHUKLA[t - 1] : KRISHNA[t - 16];
  return lang === "ne" ? item.ne : item.en;
}
