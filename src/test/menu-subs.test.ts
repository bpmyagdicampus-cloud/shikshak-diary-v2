import { describe, expect, it } from "vitest";
import { MENU_ITEMS } from "@/components/app/Shell";
import { legacyParentOf } from "@/lib/access";
import { defaultTabOf, labelFor, resolveTarget } from "@/lib/open-tabs";

const allSubs = MENU_ITEMS.flatMap((m) => m.subs ?? []);
const tabsOf = (path: string) => [
  ...new Set(allSubs.filter((s) => s.to === path && s.tab).map((s) => s.tab)),
];

describe("hanging sub-menus", () => {
  it("lists every in-page tab of every page, in the order the page shows them", () => {
    expect(tabsOf("/plans")).toEqual(["annual", "plans", "lesson", "blended"]);
    expect(tabsOf("/records")).toEqual(["assess", "eval", "acts", "peer", "notes", "rem", "leave"]);
    expect(tabsOf("/reports")).toEqual([
      "month",
      "day",
      "student",
      "progress",
      "peer",
      "notes",
      "inbox",
    ]);
    expect(tabsOf("/setup")).toEqual(["classes", "teachers", "calendar", "all"]);
    expect(tabsOf("/students")).toEqual(["add", "list", "remove", "upgrade"]);
    expect(tabsOf("/years")).toEqual(["years", "new", "subjects"]);
    expect(tabsOf("/admin")).toEqual(["accounts", "campus", "weekly", "notice"]);
    expect(tabsOf("/account")).toEqual(["profile", "password", "theme"]);
  });

  it("uses one label for a page that hangs under more than one menu", () => {
    const seen = new Map<string, string>();
    for (const s of allSubs) {
      const key = `${s.to}#${s.tab ?? ""}`;
      expect(seen.get(key) ?? s.labelEn).toBe(s.labelEn);
      seen.set(key, s.labelEn);
    }
  });

  it("opens each page on the same tab that the page itself starts on", () => {
    expect(defaultTabOf(MENU_ITEMS, "/students")).toBe("add");
    expect(defaultTabOf(MENU_ITEMS, "/years")).toBe("years");
    expect(defaultTabOf(MENU_ITEMS, "/admin")).toBe("accounts");
    expect(defaultTabOf(MENU_ITEMS, "/account")).toBe("profile");
    expect(resolveTarget(MENU_ITEMS, "/students", "?tab=remove").key).toBe("/students#remove");
    expect(labelFor(MENU_ITEMS, "/students", "upgrade")).toBe("Upgrade a Whole Class");
  });

  it("keeps older saved permissions working for pages that gained tabs", () => {
    expect(legacyParentOf("/students#add")).toBe("/students");
    expect(legacyParentOf("/years#new")).toBe("/years");
    expect(legacyParentOf("/plans#annual")).toBe("");
    expect(legacyParentOf("/students")).toBe("");
  });
});
