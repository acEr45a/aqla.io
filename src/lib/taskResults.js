import { taskHistory } from "./checkInSummary.js";

export function latestTasks(rows, owner) {
  const latest = {};
  const owned = rows.filter(row => owner && row?.created_by_id === owner);
  for (const result of taskHistory(owned)) {
    if (!latest[result.type]) latest[result.type] = result;
  }
  return latest;
}

export async function readTasks(client, owner) {
  const { data, error } = await client.from("cognitive_tests")
    .select("created_by_id,test_type,created_at,completed_date,valid,raw_results")
    .eq("created_by_id", owner).eq("valid", true).order("completed_date", { ascending: false });
  if (error || !Array.isArray(data)) throw error || new Error("Task results unavailable");
  return latestTasks(data, owner);
}
