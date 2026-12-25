// Browser-only fixtures for the member switch and Story checks. Serve only
// local GET requests. Block Vite hot reload, external services and /api.
export const origin = process.env.AQLA_MEMBER_TEST_PORT === "5197"
  ? "http://127.0.0.1:5197"
  : "http://127.0.0.1:5173";
function syntheticService(role = "user") {
  const ids = ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"];
  const user = (index) => index === null ? null : ({ id: ids[index], role: index === 0 ? role : "user", email: `member${index}@example.invalid` });
  const session = () => window.account === null ? null : { user: user(window.account), access_token: "fixture-" + window.account };
  const listeners = new Set();
  window.account = role === "guest" ? null : 0;
  window.testWrites = [];
  window.switchAccount = async (index) => {
    window.account = index;
    await Promise.all([...listeners].map((notify) => notify("SIGNED_IN", session())));
  };
  const auth = {
    getSession: async () => ({ data: { session: session() } }),
    getUser: async () => ({ data: session() }),
    onAuthStateChange(notify) {
      listeners.add(notify);
      if (window.experimentRequest || window.accessTest) queueMicrotask(() => {
        if (listeners.has(notify)) notify("INITIAL_SESSION", session());
      });
      return {
        data: {
          subscription: {
            unsubscribe() {
              listeners.delete(notify);
            },
          },
        },
      };
    },
  };
  function from(table) {
    const owner = window.account;
    const test = window.accessTest;
    if (test && ["threads", "messages", "draft_history", "user_inbox_settings"].includes(table)) test.mail.push(table);
    if (table === "experiment_runs" && !window.experimentRequest) {
      // Story-only fixtures have a healthy but empty experiment history.
      const empty = {
        select: () => empty, eq: () => empty, order: () => empty,
        range: async () => ({ data: [], error: null, count: 0 }),
      };
      return empty;
    }
    if (table === "experiment_runs" && window.experimentRequest) {
      const q = { op: "list", owner: user(owner)?.id };
      const chain = {
        insert(row) { q.op = "insert"; q.row = row; return chain; },
        delete() { q.op = "delete"; return chain; },
        select() { return chain; },
        order() { return chain; },
        eq(field, value) { q[field] = value; return chain; },
        single() { return window.experimentRequest(q); },
        range() { return window.experimentRequest(q); }
      };
      return chain;
    }
    let rows = table === "profiles" ? [user(owner)] : [];
    if (test && table === "profiles" && rows[0]) {
      rows[0].admin_trusted_devices = test.trusted ? ["fixture-device"] : [];
      if (test.noRole) delete rows[0].role;
    }
    if (!window.storyRPC && table === "brain_domains" && owner === 0)
      rows = [
        {
          id: "focus",
          created_by_id: ids[0],
          domain_key: "focus",
          domain_name: "Private baseline A",
          score: 64,
          created_at: new Date().toISOString(),
        },
      ];
    let single = false;
    const query = new Proxy(
      {},
      {
        get(_, action) {
          if (action === "then" && table === "profiles" && test?.delayProfile && owner === 0)
            return resolve => test.resume.push(() => resolve({data:single ? rows[0] : rows,error:null}));
          if (action === "then")
            return (resolve) => resolve({ data: single ? rows[0] || null : rows, error: null });
          return (...args) => {
            if (action === "insert" && table === "messages") test?.saved?.push(args[0]);
            if (action === "eq") rows = rows.filter((row) => row[args[0]] === args[1]);
            if (["single", "maybeSingle"].includes(action)) single = true;
            if (["update", "upsert", "insert", "delete"].includes(action)) window.testWrites.push([table, action]);
            return query;
          };
        },
      },
    );
    return query;
  }
  async function rpc(name, { operation, payload }) {
    if (window.storyRPC) return window.storyRPC(name, { operation, payload });
    if (name !== "aqla_story" || operation !== "get") {
      window.testWrites.push([name, operation]);
      return { error: { message: "Unexpected mutation" } };
    }
    if (window.account === 1) {
      await new Promise((resolve) => {
        window.failB = resolve;
      });
      return { error: { message: "Simulated backend outage" } };
    }
    if (window.delayA)
      await new Promise((resolve) => {
        window.releaseA = resolve;
      });
    const now = new Date().toISOString();
    return {
      data: {
        status: "ready",
        serverNow: now,
        range: "today",
        activeSession: {
          id: ids[0],
          status: "paused",
          startedAt: now,
          updatedAt: now,
          finishedAt: null,
          deadlineAt: null,
          activeSeconds: 20,
          remainingSeconds: 1480,
          kind: "focus",
          durationMinutes: 25,
          label: "Private timer A",
        },
        events: [
          {
            id: ids[0],
            regionKey: "focus",
            label: "Private event A",
            source: "web_session",
            kind: "focus_completed",
            activeSeconds: 300,
            occurredAt: now,
          },
        ],
      },
    };
  }
  return { auth, from, rpc,
    channel() {
      window.accessTest?.mail.push("subscribe");
      return { on() { return this; }, subscribe() { return this; } };
    },
    removeChannel() { window.accessTest?.mail.push("unsubscribe"); },
    functions: { invoke: async (name, options) => {
      const test = window.accessTest;
      if (!test) return { data: null };
      test.calls.push(name);
      if (name === "send-email" && test.sent) {
        test.sent.push(options.body);
        return {data: test.reject ? {success:false,error:"Fixture rejection"} : {success:true}};
      }
      if (name === "sendAdminOtp") return {data:{sent:true}};
      if (name === "verifyAdminAccess") {
        if (test.delay) await new Promise(resolve => test.resume.push(resolve));
        return {data:{verified:test.allow}};
      }
      return { data: null };
    } }
  };
}

export async function openSyntheticMember(browser, width = 1366, { role = "user", globe = false } = {}) {
  const page = await browser.newPage({
    viewport: { width, height: 800 },
    serviceWorkers: "block",
    reducedMotion: globe ? "no-preference" : "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 120)));
  page.setDefaultTimeout(14000);
  page.setDefaultNavigationTimeout(60000);
  await page.routeWebSocket("**/*", (socket) => socket.close());
  await page.route("**/*", (request) => {
    const { origin: host, pathname } = new URL(request.request().url());
    if (host !== origin || pathname.startsWith("/api/") || request.request().method() !== "GET")
      return request.abort();
    if (pathname === "/src/lib/supabase.js")
      return request.fulfill({
        contentType: "application/javascript",
        body: `export const supabase = (${syntheticService.toString()})(${JSON.stringify(role)});export default supabase;`,
      });
    return request.continue();
  });
  await page.addInitScript((globe) => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...opts) {
      return !globe && type.startsWith("webgl") ? null : get.call(this, type, ...opts);
    };
    const date = new Date();
    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    for (const id of ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]) {
      localStorage.setItem("aqla-daily-check-in-prompt-" + key + "-" + id, "shown");
    }
    localStorage.setItem("aqla_tour_done_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "1");
  }, globe);

  return { page, errors };
}
