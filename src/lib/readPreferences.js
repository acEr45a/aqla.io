import { supabase } from "./supabase.js";

export async function readPreferences(owner) {
  const { data, error } = await supabase.from("profiles").select("id,preferences")
    .eq("id", owner).maybeSingle();
  const values = data?.preferences ?? {};
  if (error || data?.id !== owner || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("Profile unavailable");
  }
  return values;
}
