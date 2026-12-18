/** नोट र रिमाइन्डरका category (रङ सहित) */
export type NoteCategory = "meeting" | "class" | "important" | "event" | "reminder" | "other";

export const NOTE_CATEGORIES: { key: NoteCategory; ne: string; en: string; chip: string; dot: string }[] = [
  { key: "meeting", ne: "बैठक", en: "Meeting", chip: "bg-indigo-50 text-indigo-700 ring-indigo-200", dot: "bg-indigo-500" },
  { key: "class", ne: "कक्षा", en: "Class", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  { key: "important", ne: "महत्त्वपूर्ण", en: "Important", chip: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  { key: "event", ne: "कार्यक्रम", en: "Event", chip: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  { key: "reminder", ne: "रिमाइन्डर", en: "Reminder", chip: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  { key: "other", ne: "अन्य", en: "Other", chip: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" },
];

export const catInfo = (k: NoteCategory) => NOTE_CATEGORIES.find((c) => c.key === k) ?? NOTE_CATEGORIES[5];
