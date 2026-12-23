import { isCompleteAssessment } from "./scoring.js";

// One immutable submission per mounted questionnaire. Never overwrite an existing row.
export function createSubmission(client, expectedOwner) {
  let row;
  let pending;
  const fields = "id, created_by_id, responses, completed_date, version";

  function confirm(saved) {
    if (saved?.id !== row.id || saved.created_by_id !== row.created_by_id ||
        saved.version !== row.version || Date.parse(saved.completed_date) !== Date.parse(row.completed_date) ||
        !isCompleteAssessment(saved.responses) ||
        !Object.keys(row.responses).every(key => saved.responses[key] === row.responses[key])) {
      throw new Error("Assessment could not be verified");
    }
    return saved.id;
  }

  async function lookup() {
    const { data, error } = await client.from("assessments").select(fields)
      .eq("created_by_id", row.created_by_id).eq("id", row.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function save(responses) {
    if (!isCompleteAssessment(responses)) throw new Error("Incomplete assessment");
    const { data, error } = await client.auth.getUser();
    const owner = data?.user?.id;
    if (error || !owner) throw new Error("Sign in required");
    if (owner !== expectedOwner) throw new Error("Account changed");
    if (row) {
      const existing = await lookup();
      if (existing) return confirm(existing);
    } else {
      row = { id: crypto.randomUUID(), created_by_id: owner, responses: { ...responses },
        completed_date: new Date().toISOString(), version: "1.0" };
    }
    try {
      const result = await client.from("assessments").insert(row).select(fields).single();
      if (result.error) throw result.error;
      return confirm(result.data);
    } catch {
      // A lost response can follow a successful commit.
      return confirm(await lookup());
    }
  }

  return (responses) => {
    if (!pending) pending = save(responses).finally(() => { pending = null; });
    return pending;
  };
}
