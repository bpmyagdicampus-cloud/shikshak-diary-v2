import { supabase } from "@/integrations/supabase/client";

// Popup notices shown to everyone (active one) and managed by admins. Behaviour is unchanged.
// The table is not in the generated types yet, so the client is used untyped.
const sb = supabase as any;

export const selectActiveNotice = () =>
  sb.from("popup_notices").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
/** Every active notice (newest first); the app picks the ones meant for the signed-in person. */
export const selectActiveNotices = () =>
  sb.from("popup_notices").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(20);
export const selectAllNotices = () => sb.from("popup_notices").select("*").order("created_at", { ascending: false });
export const insertNotice = (row: Record<string, any>) => sb.from("popup_notices").insert(row);
export const updateNotice = (id: string, patch: Record<string, any>) => sb.from("popup_notices").update(patch).eq("id", id);
export const setNoticeActive = (id: string, active: boolean) => sb.from("popup_notices").update({ is_active: active }).eq("id", id);
export const deleteNotice = (id: string) => sb.from("popup_notices").delete().eq("id", id);
