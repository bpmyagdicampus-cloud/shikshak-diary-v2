/** थिम (Light/Dark) र फन्ट साइज: browser मा सुरक्षित, पृष्ठ पुनः लोड भए पनि कायम */

export type Theme = "light" | "dark";
export type FontSize = "sm" | "md" | "lg";

const KEY_THEME = "sd_theme";
const KEY_FONT = "sd_font";

export function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY_THEME) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function readFont(): FontSize {
  try {
    const v = localStorage.getItem(KEY_FONT);
    return v === "sm" || v === "lg" ? v : "md";
  } catch {
    return "md";
  }
}

export function applyAppearance(theme: Theme, font: FontSize): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  root.dataset.font = font;
  try {
    localStorage.setItem(KEY_THEME, theme);
    localStorage.setItem(KEY_FONT, font);
  } catch {
    /* storage unavailable */
  }
}
