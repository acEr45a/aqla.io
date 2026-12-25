import { supabase } from "@/lib/supabase";
import { localDateKey } from "@/lib/dateKey";
import { PROTOCOL_FAMILIES } from "@/lib/protocols";
import { PROTOCOL_DETAILS } from "@/lib/protocolDetails";

export function planReviewDate() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return localDateKey(date);
}

const switching = new Set();

export async function activateProtocolFamily(family, replacedStatus = "paused") {
  const catalog = PROTOCOL_FAMILIES.find(plan => plan.key === family);
  if (!catalog || !["paused", "completed"].includes(replacedStatus)) throw new Error("Invalid plan.");
  const { data, error } = await supabase.auth.getUser();
  const owner = data?.user?.id;
  if (error || !owner) throw new Error("Sign in to change plans.");
  if (switching.has(owner)) throw new Error("Plan change in progress.");
  switching.add(owner);
  try {
    const list = async () => {
      const result = await supabase.from("protocols").select("*")
        .eq("created_by_id", owner).order("created_at", { ascending: false });
      if (result.error || !Array.isArray(result.data) ||
          result.data.some(row => !row?.id || row.created_by_id !== owner)) {
        throw new Error("Could not load plans.");
      }
      return result.data;
    };
    const plans = await list();
    const active = plans.filter(plan => plan.status === "active");
    if (active.length > 1) throw new Error("Multiple active plans. Review your plans first.");
    const previous = active[0];
    if (previous?.family === family && replacedStatus === "paused") return previous;
    const target = plans.find(plan => plan.family === family && plan.id !== previous?.id);
    const change = (plan, fields) => supabase.from("protocols").update(fields)
      .eq("created_by_id", owner).eq("id", plan.id).eq("status", plan.status);
    const dates = { status: "active", start_date: localDateKey(), review_date: planReviewDate(), duration_days: 14 };
    let saved;
    try {
      if (previous) {
        const result = await change(previous, { status: replacedStatus }).select("id,status").single();
        if (result.error || result.data?.id !== previous.id || result.data.status !== replacedStatus) {
          throw new Error("Could not close previous plan.");
        }
      }
      const request = target ? change(target, dates) : supabase.from("protocols").insert({
        ...dates, created_by_id: owner, family, name: `${catalog.name} 14-Day Plan`,
        objective: catalog.purpose, why_selected: "Selected by you.",
        expected_benefits: PROTOCOL_DETAILS[family]?.benefits?.join(", ") || "",
        measuring: ["Clarity", "Energy", "Stress", "Sleep quality"],
      });
      const result = await request.select("*").single();
      saved = result.data;
      if (result.error || !saved?.id || saved.created_by_id !== owner || saved.family !== family ||
          saved.status !== "active" || (target && saved.id !== target.id)) {
        throw new Error("Activation unconfirmed.");
      }
    } catch (cause) {
      // A lost response may hide a successful activation. Never blindly reactivate.
      if (previous) {
        const current = await list();
        const prior = current.find(plan => plan.id === previous.id);
        if (!current.some(plan => plan.status === "active") && prior?.status === replacedStatus) {
          const restored = await change(prior, { status: "active" }).select("id,status").single();
          if (restored.error || restored.data?.status !== "active") throw new Error("Check your current plan before retrying.");
        }
      }
      throw cause;
    }
    window.dispatchEvent(new Event("aqla:protocol-changed"));
    return saved;
  } finally {
    switching.delete(owner);
  }
}
