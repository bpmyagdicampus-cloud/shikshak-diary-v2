/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Primary brand = Indigo (UI_RULES.md §1). पुराना `brand` नाम कायम: सबै पृष्ठ नबिग्रिन।
        brand: {
          DEFAULT: "#4f46e5",   // indigo-600
          hover: "#4338ca",     // indigo-700
          soft: "#eef2ff",      // indigo-50
          ring: "#6366f1",      // indigo-500
        },
      },
      fontFamily: {
        sans: ["Inter", "'Plus Jakarta Sans'", "'Noto Sans Devanagari'", "Mukta", "system-ui", "sans-serif"],
        nepali: ["'Noto Sans Devanagari'", "Mukta", "sans-serif"],
      },
      fontVariantNumeric: {
        tabular: "tabular-nums",
      },
    },
  },
  plugins: [],
};
