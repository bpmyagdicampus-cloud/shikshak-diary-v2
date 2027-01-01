import { create } from "zustand";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/* ------------------------------------------------------------------ */
/* Domain types                                                        */
/* ------------------------------------------------------------------ */

export type AppRole = "admin" | "department_head" | "teacher" | "student";

export interface UserProfile {
  id: string;
  fullName: string;
  email: string | null;
  lang: "ne" | "en";
  datePref: "bs" | "ad";
  mustChangePassword: boolean;
  avatarUrl: string | null;
  address: string;
  phone: string;
  designation: string;
  qualification: string;
  joinedOn: string | null;
}

export interface Membership {
  id: string;
  /** Tenant ID (DB: organizations.id / memberships.org_id) */
  campusId: string;
  campusName: string;
  campusNameEn: string | null;
  role: AppRole;
  departmentId: string | null;
}

export interface CampusOption {
  id: string;
  name: string;
  nameEn: string | null;
}

export interface RbacFlags {
  isSuperAdmin: boolean;
  isCampusAdmin: boolean;
  isDeptHead: boolean;
  isTeacher: boolean;
  isStudent: boolean;
}

export type AuthStatus = "idle" | "loading" | "ready" | "signed_out" | "error";

/* ------------------------------------------------------------------ */
/* Raw DB row shapes (Supabase responses)                              */
/* ------------------------------------------------------------------ */

interface ProfileRow {
  id: string;
  full_name: string;
  email: string | null;
  lang: "ne" | "en";
  date_pref: "bs" | "ad";
  must_change_password: boolean;
  avatar_url: string | null;
  address: string | null;
  phone: string | null;
  designation: string | null;
  qualification: string | null;
  joined_on: string | null;
}

interface MembershipRow {
  id: string;
  org_id: string;
  role: AppRole;
  department_id: string | null;
  /** Supabase embed कहिले object, कहिले array फर्काउँछ */
  organizations: { name: string; name_en: string | null } | { name: string; name_en: string | null }[] | null;
}

/** organizations embed लाई एउटै नाममा normalize गर्छ */
function orgName(o: MembershipRow["organizations"]): string {
  if (!o) return "";
  if (Array.isArray(o)) return o[0]?.name ?? "";
  return o.name;
}

function orgNameEn(o: MembershipRow["organizations"]): string | null {
  if (!o) return null;
  if (Array.isArray(o)) return o[0]?.name_en ?? null;
  return o.name_en;
}

interface OrgRow {
  id: string;
  name: string;
  name_en: string | null;
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

const ACTIVE_CAMPUS_KEY = "sd_active_campus";

interface AuthState {
  status: AuthStatus;
  errorMessage: string | null;
  session: Session | null;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  memberships: Membership[];
  campuses: CampusOption[];
  currentCampusId: string | null;

  /** Auth state बदलिँदा स्वतः sync गर्छ। Unsubscribe function फर्काउँछ। */
  init: () => () => void;
  /** Session अनुसार profile, super admin, membership, क्याम्पस सूची पुनः लोड गर्छ। */
  refresh: () => Promise<void>;
  setCurrentCampus: (campusId: string) => void;
  signOut: () => Promise<void>;
}

function readStoredCampus(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CAMPUS_KEY);
  } catch {
    return null;
  }
}

function writeStoredCampus(campusId: string): void {
  try {
    localStorage.setItem(ACTIVE_CAMPUS_KEY, campusId);
  } catch {
    /* storage unavailable: ignore */
  }
}

const AUTH_CACHE_KEY = "sd_auth_cache_v1";
const AUTH_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface AuthCacheSnapshot {
  uid: string;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  memberships: Membership[];
  campuses: CampusOption[];
  currentCampusId: string | null;
  savedAt: number;
}

function readAuthCache(uid: string): AuthCacheSnapshot | null {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthCacheSnapshot;
    if (!parsed || parsed.uid !== uid) return null;
    if (Date.now() - (parsed.savedAt ?? 0) > AUTH_CACHE_MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeAuthCache(snap: AuthCacheSnapshot): void {
  try {
    localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(snap));
  } catch {
    /* ignore */
  }
}

function clearAuthCache(): void {
  try {
    localStorage.removeItem(AUTH_CACHE_KEY);
  } catch {
    /* ignore */
  }
}

let refreshInFlight: Promise<void> | null = null;

/** सक्रिय क्याम्पस: अघिल्लो छनोट मान्य छ भने त्यही, नभए पहिलो उपलब्ध */
function resolveCampus(preferred: string | null, campuses: CampusOption[]): string | null {
  if (preferred && campuses.some((c) => c.id === preferred)) return preferred;
  return campuses[0]?.id ?? null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "idle",
  errorMessage: null,
  session: null,
  profile: null,
  isSuperAdmin: false,
  memberships: [],
  campuses: [],
  currentCampusId: null,

  init: () => {
    void get().refresh();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      set({ session });
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void get().refresh();
      }
    });
    return () => data.subscription.unsubscribe();
  },

  refresh: async () => {
    if (refreshInFlight) return refreshInFlight;
    const run = async () => {
      if (get().status !== "ready") {
        set({ status: "loading", errorMessage: null });
      }
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const session = sessionData.session;

        if (!session) {
          clearAuthCache();
          set({
            status: "signed_out",
            session: null,
            profile: null,
            isSuperAdmin: false,
            memberships: [],
            campuses: [],
            currentCampusId: null,
          });
          return;
        }

        const uid = session.user.id;
        // सुरक्षित Startup Cache: पहिलेकै सेसन भए तुरुन्त UI देखाएर पछाडिबाट Supabase बाट ताजा प्रमाणित गर्ने
        if (get().status !== "ready") {
          const cached = readAuthCache(uid);
          if (cached) {
            set({
              status: "ready",
              session,
              profile: cached.profile,
              isSuperAdmin: cached.isSuperAdmin,
              memberships: cached.memberships,
              campuses: cached.campuses,
              currentCampusId: resolveCampus(readStoredCampus() ?? cached.currentCampusId, cached.campuses),
            });
          }
        }
      const [profileRes, superRes, membershipRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,full_name,email,lang,date_pref,must_change_password,avatar_url,address,phone,designation,qualification,joined_on")
          .eq("id", uid)
          .maybeSingle(),
        supabase.from("platform_roles").select("user_id").eq("user_id", uid).maybeSingle(),
        supabase
          .from("memberships")
          .select("id,org_id,role,department_id,organizations(name,name_en)")
          .eq("user_id", uid)
          .eq("is_active", true),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (membershipRes.error) throw membershipRes.error;

      const profileRow = (profileRes.data as unknown) as ProfileRow | null;
      const isSuperAdmin = !!superRes.data;

      const profile: UserProfile | null = profileRow
        ? {
            id: profileRow.id,
            fullName: profileRow.full_name,
            email: profileRow.email,
            lang: profileRow.lang,
            datePref: profileRow.date_pref,
            mustChangePassword: profileRow.must_change_password,
            avatarUrl: profileRow.avatar_url,
            address: profileRow.address ?? "",
            phone: profileRow.phone ?? "",
            designation: profileRow.designation ?? "",
            qualification: profileRow.qualification ?? "",
            joinedOn: profileRow.joined_on,
          }
        : null;

      const memberRows = ((membershipRes.data ?? []) as unknown) as MembershipRow[];
      const memberships: Membership[] = memberRows.map((m) => ({
        id: m.id,
        campusId: m.org_id,
        campusName: orgName(m.organizations),
        campusNameEn: orgNameEn(m.organizations),
        role: m.role,
        departmentId: m.department_id,
      }));

      // Super admin: सबै क्याम्पस; अरू: सदस्यता भएका क्याम्पस
      let campuses: CampusOption[];
      if (isSuperAdmin) {
        const { data: orgs, error: orgErr } = await supabase
          .from("organizations")
          .select("id,name,name_en")
          .is("archived_at", null)
          .order("name");
        if (orgErr) throw orgErr;
        const orgRows = ((orgs ?? []) as unknown) as OrgRow[];
        campuses = orgRows.map((o) => ({ id: o.id, name: o.name, nameEn: o.name_en }));
      } else {
        const unique = new Map<string, { name: string; nameEn: string | null }>();
        memberships.forEach((m) => unique.set(m.campusId, { name: m.campusName, nameEn: m.campusNameEn }));
        campuses = [...unique.entries()].map(([id, v]) => ({ id, name: v.name, nameEn: v.nameEn }));
      }

        const resolvedCampus = resolveCampus(readStoredCampus(), campuses);
        writeAuthCache({
          uid,
          profile,
          isSuperAdmin,
          memberships,
          campuses,
          currentCampusId: resolvedCampus,
          savedAt: Date.now(),
        });
        set({
          status: "ready",
          session,
          profile,
          isSuperAdmin,
          memberships,
          campuses,
          currentCampusId: resolvedCampus,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown auth error";
        if (get().status !== "ready") {
          set({ status: "error", errorMessage: message });
        }
      }
    };
    refreshInFlight = run().finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  },

  setCurrentCampus: (campusId) => {
    if (!get().campuses.some((c) => c.id === campusId)) return;
    writeStoredCampus(campusId);
    set({ currentCampusId: campusId });
  },

  signOut: async () => {
    clearAuthCache();
    const { error } = await supabase.auth.signOut();
    if (error) {
      set({ errorMessage: error.message });
      return;
    }
    set({ status: "signed_out", session: null, profile: null, memberships: [], campuses: [], currentCampusId: null, isSuperAdmin: false });
  },
}));

/* ------------------------------------------------------------------ */
/* Selectors (components इन्हीँबाट पढ्ने; logic store बाहिर नगर्ने)      */
/* ------------------------------------------------------------------ */

/** सक्रिय क्याम्पसका सदस्यताहरू */
export const selectCurrentMemberships = (s: AuthState): Membership[] =>
  s.memberships.filter((m) => m.campusId === s.currentCampusId);

/** सक्रिय क्याम्पसमा RBAC भूमिका (super admin ले सबै क्याम्पसमा) */
export const selectRbac = (s: AuthState): RbacFlags => {
  const current = selectCurrentMemberships(s);
  const has = (role: AppRole) => current.some((m) => m.role === role);
  return {
    isSuperAdmin: s.isSuperAdmin,
    isCampusAdmin: s.isSuperAdmin || has("admin"),
    isDeptHead: s.isSuperAdmin || has("department_head"),
    isTeacher: has("teacher"),
    isStudent: has("student"),
  };
};
