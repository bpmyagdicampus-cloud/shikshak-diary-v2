# Shikshak Diary — Global-Standard UI/UX & Frontend Rules

> **MANDATORY FOR AI ASSISTANTS (Claude / Cursor / Bolt):**
> Before writing or modifying ANY frontend code, you MUST read and strictly follow every rule in this document. Do not generate generic, unstyled, or monolithic UI. Every screen must look and feel like a modern, SaaS-grade academic platform (inspired by Linear, Notion, and Vercel) optimized for both **Mobile** and **Desktop** users in Nepal.

---

## 1. Design Philosophy & Visual Hierarchy

- **Clean & Calm Aesthetic:** Avoid visual clutter, heavy drop shadows, and harsh borders. Use generous whitespace, subtle borders, and clear visual hierarchy.
- **Surface Elevation:**
  - **App Background:** `bg-slate-50` (`#F8FAFC`) — NEVER use pure white (`#FFFFFF`) as the main page canvas.
  - **Cards, Modals & Panels:** `bg-white border border-slate-200/80 rounded-xl shadow-sm`.
  - **Subtle / Nested Containers:** `bg-slate-50/80 border border-slate-200/60 rounded-lg`.
- **Color Palette (Semantic & Consistent):**
  - **Primary Brand Action:** Indigo (`indigo-600` hover `indigo-700`, focus ring `indigo-500/20`).
  - **Text Hierarchy:**
    - Primary headings & key data: `text-slate-900`
    - Body text: `text-slate-700`
    - Secondary labels, metadata, timestamps: `text-slate-500`
    - Disabled / placeholders: `text-slate-400`
  - **Status Badges (Soft Pill Style):**
    - Success / Approved / Completed: `bg-emerald-50 text-emerald-700 border border-emerald-200`
    - Warning / Pending / In Progress: `bg-amber-50 text-amber-700 border border-amber-200`
    - Danger / Rejected / Overdue: `bg-rose-50 text-rose-700 border border-rose-200`
    - Info / Draft / Neutral: `bg-slate-100 text-slate-700 border border-slate-200`

---

## 2. Typography & Bilingual (Nepali + English) Standards

This application is bilingual (**Nepali Devanagari** and **English**). Devanagari script has top/bottom vowel marks (मात्राहरू) that clip or collide if standard English line-heights are used.

- **Font Stack:**
  - English & Numerals: `'Inter'`, `'Plus Jakarta Sans'`, sans-serif.
  - Nepali (Devanagari): `'Noto Sans Devanagari'`, `'Mukta'`, sans-serif.
- **Line Height (CRITICAL):**
  - Body text & table cells: `leading-relaxed` (`1.65` to `1.75`). NEVER use `leading-tight` or `leading-none` on Nepali text.
  - Headings (`h1`, `h2`, `h3`): `leading-snug` (`1.35` to `1.4`).
  - Badges & Buttons: Ensure at least `py-1.5` or `py-2` vertical padding so Nepali ascenders/descenders never touch borders.
- **Type Scale:**
  - Page Title (`h1`): `text-xl sm:text-2xl font-semibold tracking-tight text-slate-900`
  - Section Title (`h2`): `text-base sm:text-lg font-semibold text-slate-900`
  - Card Title (`h3`): `text-sm sm:text-base font-medium text-slate-900`
  - Body / Table Text: `text-sm text-slate-700 leading-relaxed`
  - Micro / Metadata: `text-xs text-slate-500`
- **Numerals & Dates:** Use `tabular-nums` on all statistics, roll numbers, dates (BS/AD), and financial/academic counts so columns align vertically.

---

## 3. Responsive Layout & Navigation (`Shell.tsx`)

The app MUST be effortless to use on a smartphone (one-handed) and spacious on a desktop monitor.

- **Desktop (`>= 1024px / lg`):**
  - Left collapsible **Sidebar** (`w-64` expanded, `w-16` collapsed) with grouped navigation items and clear active state (`bg-indigo-50 text-indigo-700 font-medium`).
  - Top sticky **Header** (`h-14` or `h-16`) with Page Title/Breadcrumbs on the left, and Organization Switcher, Language Toggle (नेपाली/EN), and User Profile Menu on the right.
  - Main content container: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6`.
- **Mobile (`< 768px / md`):**
  - Fixed **Bottom Navigation Bar** (`h-16 bg-white border-t border-slate-200`) with 4–5 core destinations (e.g., Dashboard, Diary, Plans, Students, More/Menu).
  - Add `pb-20 md:pb-6` to main content so the bottom bar never covers the last item.
  - **Touch Targets:** All interactive buttons, inputs, and links on mobile MUST have a minimum height/width of `44px` (`min-h-[44px]`).

---

## 4. Tables & Data Display (Desktop Table ↔ Mobile Card)

NEVER force mobile users to horizontally scroll wide data tables.

- **Desktop View (`hidden md:block`):**
  - Wrap tables in `bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm`.
  - Table Header (`thead`): `bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500`. Use sticky headers for long lists.
  - Table Rows (`tbody tr`): `border-b border-slate-100 last:border-0 hover:bg-slate-50/80 transition-colors`.
  - Cell Padding: `px-4 py-3.5 align-middle`.
  - Right-align numeric columns and action menus (`...`).
- **Mobile View (`block md:hidden`):**
  - Render each row as a clean stacked **Card** (`bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 shadow-sm`).
  - Top row of card: Primary title (left) + Status badge & Action menu (right).
  - Middle: 2-column grid for key metadata (e.g., Date, Class, Subject) with muted labels.
- **Toolbar & Filters:**
  - Place Search input, Filter dropdowns (Academic Year, Department, Class), and Primary CTA ("+ Add New") in a responsive flex/grid bar above the table (`flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center`).

---

## 5. Forms, Modals & Inputs

- **Component Consistency:** Use `shadcn/ui` primitives (or standardized Tailwind components) and `lucide-react` icons (`w-4 h-4` inside buttons/inputs, `w-5 h-5` for navigation).
- **Input Styling:**
  - Height: `h-10` (or `h-11` on mobile), `rounded-lg border border-slate-300 bg-white px-3 text-sm`.
  - Focus state: `focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500`.
- **Form Layout:**
  - Use a 1-column layout on mobile and a 2-column grid (`grid-cols-1 sm:grid-cols-2 gap-4`) on desktop for medium/large forms.
  - Always pair every input with a visible `<label>` (`text-sm font-medium text-slate-700 mb-1.5 block`).
  - Show inline validation errors (`text-xs text-rose-600 mt-1`) using `Zod` schemas.
- **Nepali Date Support:** Always use the existing `BsDateInput` component for Bikram Sambat dates.
- **Modals / Drawers:**
  - Keep modal headers sticky, body scrollable (`max-h-[75vh] overflow-y-auto`), and footer sticky with Cancel (secondary) and Save (primary with loading spinner) buttons.

---

## 6. Required UI States (Never Skip)

Every data-driven page or widget MUST handle all 4 states gracefully:
1. **Loading State:** Use Skeleton loaders (`animate-pulse bg-slate-200 rounded`) matching the shape of the cards/table—do NOT show a plain `"Loading..."` text.
2. **Empty State:** Centered icon, clear message explaining why it's empty, and a primary CTA button to create the first record.
3. **Error State:** Clear, friendly alert banner (`bg-rose-50 border-rose-200 text-rose-700`) with a "Retry" button.
4. **Feedback Toasts:** Show non-blocking toast notifications for every Create, Update, Delete, or Export action.

---

## 7. Code Architecture & AI Execution Rules

1. **No Monolithic Files:** Never create or grow a single `.tsx` file beyond **300–350 lines**. Split large pages (like `Plans.tsx`, `Students.tsx`) into sub-components (e.g., `PlanFilters.tsx`, `PlanTable.tsx`, `PlanMobileCards.tsx`, `PlanFormModal.tsx`).
2. **No Duplicate Files:** Always place pages in `src/pages/`, reusable UI in `src/components/`, and hooks in `src/hooks/`. Never create duplicate files in the project root.
3. **i18n Compliance:** Never hardcode user-facing strings; use the project's `i18n` helper and follow `docs/LANGUAGE_RULES.md`.
4. **Plan Before Coding:** Before implementing a new feature or redesigning a page, briefly outline the component structure and responsive behavior for user approval, then write clean, typed TypeScript code.