import { validRun } from "./experimentModel.js";

const fields = "id,user_id,kind,protocol,input_method,completed_at,summary";
function ensure(ok) {
  if (!ok) throw new Error("Could not confirm the private experiment record.");
}
function equalSummary(a, b) {
  if (a === b) return true;
  return (
    !!a &&
    !!b &&
    typeof a === "object" &&
    typeof b === "object" &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => equalSummary(a[k], b[k]))
  );
}

export function experimentStore(db) {
  async function verify(owner) {
    const { data, error } = await db.auth.getUser();
    ensure(owner && !error && data?.user?.id === owner);
  }
  const table = () => db.from("experiment_runs");
  return {
    async save(row) {
      const owner = row.user_id;
      ensure(validRun(row, owner));
      await verify(owner);
      let result = await table().insert(row).select(fields).single();
      if (result.error?.code === "23505") {
        result = await table()
          .select(fields)
          .eq("user_id", owner)
          .eq("id", row.id)
          .single();
      }
      await verify(owner);
      const saved = result.data;
      ensure(
        !result.error &&
          validRun(saved, owner) &&
          saved.id === row.id &&
          saved.kind === row.kind &&
          saved.input_method === row.input_method &&
          Date.parse(saved.completed_at) === Date.parse(row.completed_at) &&
          equalSummary(saved.summary, row.summary),
      );
      return saved;
    },
    async list(owner) {
      await verify(owner);
      const rows = [];
      let total;
      do {
        const { data, error, count } = await table()
          .select(fields, { count: "exact" })
          .eq("user_id", owner)
          .order("completed_at", { ascending: false })
          .order("id", { ascending: false })
          .range(rows.length, rows.length + 99);
        ensure(
          !error &&
            Array.isArray(data) &&
            data.every((row) => validRun(row, owner)) &&
            Number.isInteger(count) &&
            (total === undefined || count === total) &&
            (data.length || !count),
        );
        total = count;
        rows.push(...data);
      } while (rows.length < total);
      await verify(owner);
      ensure(
        new Set(rows.map((row) => row.id)).size === total &&
          rows.length === total,
      );
      return rows;
    },
    async remove(owner, id) {
      await verify(owner);
      const { data, error } = await table()
        .delete()
        .eq("user_id", owner)
        .eq("id", id)
        .select("id")
        .single();
      await verify(owner);
      ensure(!error && data?.id === id);
    },
  };
}

const store = async () =>
  experimentStore((await import("./supabase.js")).supabase);
export const saveExperimentRun = async (row) => (await store()).save(row);
export const listExperimentRuns = async (owner) => (await store()).list(owner);
export const deleteExperimentRun = async (owner, id) =>
  (await store()).remove(owner, id);
