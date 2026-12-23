// One ID for this form, including retries after an ambiguous network response.
export function createCheckInSave(client, owner) {
  let row;
  let pending;
  const fields = "id, created_by_id, date";
  const matches = saved => saved?.id === row.id && saved.created_by_id === owner && saved.date === row.date;

  async function lookup() {
    const { data, error } = await client.from("daily_check_ins").select(fields)
      .eq("created_by_id", owner).eq("id", row.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function save(values) {
    const { data, error } = await client.auth.getUser();
    if (error || !owner || data?.user?.id !== owner) throw new Error("Account changed");
    if (row) {
      const previous = await lookup();
      if (matches(previous)) return row.id;
      if (previous) throw new Error("Unexpected check-in");
    } else {
      row = { ...values, id: crypto.randomUUID(), created_by_id: owner };
    }
    try {
      const result = await client.from("daily_check_ins").insert(row).select(fields).single();
      if (!result.error && matches(result.data)) return row.id;
    } catch {
      // The insert may have committed before the connection dropped.
    }
    if (matches(await lookup())) return row.id;
    throw new Error("Unconfirmed check-in");
  }

  return values => {
    if (!pending) pending = save(values).finally(() => { pending = null; });
    return pending;
  };
}
