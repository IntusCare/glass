import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestApi, TEST_BASE_URL, type TestApi } from "./testing";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const ANA = "ana@intus.care";
const BEN = "ben@intus.care";

let t: TestApi;
beforeAll(async () => {
  t = await createTestApi();
});
afterAll(async () => {
  await t.close();
});

function redact(text: string, context: Record<string, unknown>, as = ANA) {
  return t.call("POST", "/phi", { as, body: { text, context } });
}

describe("redacting a selection", () => {
  test("returns a UUID v4 token and the Redaction link", async () => {
    const { status, json } = await redact("Maria Lopez", {
      text: "Called Maria Lopez about the fall.",
      address: "https://jira.example/browse/A-1",
      title: "A-1",
    });
    expect(status).toBe(201);
    expect(json.token).toMatch(UUID_V4);
    expect(json.link).toBe(`${TEST_BASE_URL}/phi/${json.token}`);
  });

  test("is refused without a signed-in user", async () => {
    const { status, json } = await t.call("POST", "/phi", {
      body: { text: "Maria Lopez", context: { text: "x" } },
    });
    expect(status).toBe(401);
    expect(json).toEqual({ error: "sign_in_required" });
  });

  test("rejects an empty selection", async () => {
    const { status } = await redact("", { text: "x" });
    expect(status).toBe(400);
  });
});

async function open(token: string, as = BEN) {
  return t.call("GET", `/phi/api/redactions/${token}`, { as });
}

describe("opening a Redaction link", () => {
  test("shows every Redaction from the same Context, oldest first", async () => {
    const page = { address: "https://jira.example/browse/B-2", title: "B-2" };
    const first = await redact("Maria Lopez", { text: "one", ...page });
    const second = await redact("03/14/1948", { text: "two", ...page }, BEN);
    const elsewhere = await redact("555-0100", {
      text: "three",
      address: "https://jira.example/browse/B-3",
    });

    const { status, json } = await open(second.json.token);

    expect(status).toBe(200);
    expect(json.opened).toBe(second.json.token);
    expect(json.context).toEqual(page);
    expect(
      json.redactions.map((r: { token: string; text: string }) => [
        r.token,
        r.text,
      ]),
    ).toEqual([
      [first.json.token, "Maria Lopez"],
      [second.json.token, "03/14/1948"],
    ]);
    expect(json.redactions[0].createdBy).toBe(ANA);
    expect(JSON.stringify(json)).not.toContain(elsewhere.json.token);
  });

  test("groups by app and window title when there is no address", async () => {
    const window = { app: "Notes", title: "Visit summary" };
    const first = await redact("Maria Lopez", { text: "a", ...window });
    const second = await redact("Ruth Alvarez", { text: "b", ...window });
    const other = await redact("Sam Poe", {
      text: "c",
      app: "Notes",
      title: "Other",
    });

    const { json } = await open(first.json.token);

    expect(json.context).toEqual({ title: "Visit summary" });
    expect(json.redactions.map((r: { token: string }) => r.token)).toEqual([
      first.json.token,
      second.json.token,
    ]);
    expect(JSON.stringify(json)).not.toContain(other.json.token);
  });

  test("never returns the Context's text", async () => {
    const created = await redact("Maria Lopez", {
      text: "Her neighbor Ruth Alvarez at 12 Oak St found her.",
      address: "https://jira.example/browse/B-4",
    });
    const { json } = await open(created.json.token);
    expect(JSON.stringify(json)).not.toContain("Ruth Alvarez");
  });

  test("is refused without a signed-in user and reveals nothing", async () => {
    const created = await redact("Maria Lopez", { text: "x" });
    const { status, json } = await t.call(
      "GET",
      `/phi/api/redactions/${created.json.token}`,
    );
    expect(status).toBe(401);
    expect(json).toEqual({ error: "sign_in_required" });
  });

  test("answers 404 for an unknown or malformed token", async () => {
    const unknown = await open("3b0c8f0e-6a55-4c0f-9d39-0a4d3c1f2b11");
    expect(unknown.status).toBe(404);
    const malformed = await open("not-a-token");
    expect(malformed.status).toBe(404);
  });
});

describe("the Access log", () => {
  test("records each view with who opened which Redaction", async () => {
    const created = await redact("Maria Lopez", { text: "x" });
    await open(created.json.token, BEN);
    const { json } = await open(created.json.token, ANA);

    expect(
      json.accessLog.map(
        (e: { event: string; actor: string; tokens: string[] }) => [
          e.event,
          e.actor,
          e.tokens,
        ],
      ),
    ).toEqual([
      ["view", BEN, [created.json.token]],
      ["view", ANA, [created.json.token]],
    ]);
    expect(Number.isNaN(Date.parse(json.accessLog[0].at))).toBe(false);
  });

  test("records a copy with the Redactions that were copied", async () => {
    const context = { text: "x", address: "https://jira.example/browse/C-1" };
    const a = await redact("Maria Lopez", context);
    const b = await redact("03/14/1948", context);

    const copy = await t.call("POST", "/phi/api/copies", {
      as: BEN,
      body: { tokens: [a.json.token, b.json.token] },
    });
    expect(copy.status).toBe(204);

    const { json } = await open(a.json.token, ANA);
    expect(json.accessLog[0]).toMatchObject({
      event: "copy",
      actor: BEN,
      tokens: [a.json.token, b.json.token],
    });
  });

  test("rejects a copy that names an unknown Redaction", async () => {
    const copy = await t.call("POST", "/phi/api/copies", {
      as: BEN,
      body: { tokens: ["3b0c8f0e-6a55-4c0f-9d39-0a4d3c1f2b11"] },
    });
    expect(copy.status).toBe(404);
  });
});

describe("Feedback labels", () => {
  test("are shown with who set them and change nothing else", async () => {
    const created = await redact("Room 12", { text: "x" });
    const path = `/phi/api/redactions/${created.json.token}/feedback`;

    const set = await t.call("POST", path, {
      as: BEN,
      body: { label: "not_phi" },
    });
    expect(set.status).toBe(204);
    await t.call("POST", path, { as: BEN, body: { label: "not_phi" } });
    await t.call("POST", path, {
      as: ANA,
      body: { label: "should_be_automatic" },
    });

    const { json } = await open(created.json.token);
    expect(json.redactions[0].text).toBe("Room 12");
    expect(json.redactions[0].labels).toEqual([
      { label: "not_phi", by: BEN },
      { label: "should_be_automatic", by: ANA },
    ]);
  });

  test("reject an unknown label", async () => {
    const created = await redact("Room 12", { text: "x" });
    const { status } = await t.call(
      "POST",
      `/phi/api/redactions/${created.json.token}/feedback`,
      { as: BEN, body: { label: "delete_it" } },
    );
    expect(status).toBe(400);
  });
});

describe("Dematerialization", () => {
  function dematerialize(token: string, confirmation: string, as = BEN) {
    return t.call("POST", `/phi/api/redactions/${token}/dematerialization`, {
      as,
      body: { confirmation },
    });
  }

  test("removes the text for good and keeps the Access log", async () => {
    const created = await redact("Maria Lopez", { text: "x" });
    await open(created.json.token, ANA);

    const done = await dematerialize(created.json.token, "Maria Lopez");
    expect(done.status).toBe(204);

    const { json } = await open(created.json.token, ANA);
    expect(json.redactions[0].text).toBeNull();
    expect(
      json.accessLog.map((e: { event: string; actor: string }) => [
        e.event,
        e.actor,
      ]),
    ).toEqual([
      ["view", ANA],
      ["dematerialization", BEN],
    ]);
    const stored = await t.pool.query(
      "select text_enc from redactions where token = $1",
      [created.json.token],
    );
    expect(stored.rows[0].text_enc).toBeNull();
  });

  test("is refused unless the reader types the Redaction's text", async () => {
    const created = await redact("Maria Lopez", { text: "x" });
    const wrong = await dematerialize(created.json.token, "maria lopez");
    expect(wrong.status).toBe(422);
    expect(wrong.json).toEqual({ error: "confirmation_mismatch" });
    const { json } = await open(created.json.token);
    expect(json.redactions[0].text).toBe("Maria Lopez");
  });

  test("asks for only the first 40 characters of a long Redaction", async () => {
    const long =
      "Maria Lopez lives at 12 Oak Street, Springfield, with her sister.";
    const created = await redact(long, { text: "x" });
    const short = await dematerialize(created.json.token, long.slice(0, 39));
    expect(short.status).toBe(422);
    const done = await dematerialize(created.json.token, long.slice(0, 40));
    expect(done.status).toBe(204);
  });

  test("cannot be repeated", async () => {
    const created = await redact("Maria Lopez", { text: "x" });
    await dematerialize(created.json.token, "Maria Lopez");
    const again = await dematerialize(created.json.token, "Maria Lopez");
    expect(again.status).toBe(409);
  });
});

describe("Recovery", () => {
  function recover(text: string, as = BEN) {
    return t.call("POST", "/phi/api/recoveries", { as, body: { text } });
  }

  test("puts the PHI back in place of each Redaction link and logs it", async () => {
    const context = { text: "x", address: "https://jira.example/browse/R-1" };
    const name = await redact("Maria Lopez", context);
    const dob = await redact("03/14/1948", context);

    const { status, json } = await recover(
      `Called ${name.json.link} about the fall. DOB ${dob.json.link}.`,
    );

    expect(status).toBe(200);
    expect(json.text).toBe(
      "Called Maria Lopez about the fall. DOB 03/14/1948.",
    );
    const page = await open(name.json.token, ANA);
    expect(page.json.accessLog[0]).toMatchObject({
      event: "recovery",
      actor: BEN,
      tokens: [name.json.token, dob.json.token],
    });
  });

  test("leaves dematerialized, unknown, and foreign links as they are", async () => {
    const gone = await redact("Maria Lopez", { text: "x" });
    await t.call(
      "POST",
      `/phi/api/redactions/${gone.json.token}/dematerialization`,
      {
        as: BEN,
        body: { confirmation: "Maria Lopez" },
      },
    );
    const unknown = `${TEST_BASE_URL}/phi/3b0c8f0e-6a55-4c0f-9d39-0a4d3c1f2b11`;
    const foreign = `https://elsewhere.example/phi/${gone.json.token}`;
    const text = `${gone.json.link} ${unknown} ${foreign}`;

    const { json } = await recover(text);

    expect(json.text).toBe(text);
  });

  test("recovers links minted under an earlier base URL", async () => {
    const old = await createTestApi({
      baseUrl: "https://apps.intus.care",
      formerBaseUrls: [TEST_BASE_URL],
    });
    try {
      const created = await old.call("POST", "/phi", {
        as: ANA,
        body: { text: "Maria Lopez", context: { text: "x" } },
      });
      expect(created.json.link).toStartWith("https://apps.intus.care/phi/");
      const { json } = await old.call("POST", "/phi/api/recoveries", {
        as: BEN,
        body: { text: `${TEST_BASE_URL}/phi/${created.json.token}` },
      });
      expect(json.text).toBe("Maria Lopez");
    } finally {
      await old.close();
    }
  });
});

describe("redacting a range", () => {
  test("replaces the range with a link and keeps the rest as Context", async () => {
    const text = "Called Maria Lopez about the fall.";
    const { status, json } = await t.call("POST", "/phi/api/ranges", {
      as: ANA,
      body: { text, start: 7, end: 18 },
    });

    expect(status).toBe(201);
    expect(json.text).toBe(`Called ${json.link} about the fall.`);
    const page = await open(json.token);
    expect(page.json.redactions.map((r: { text: string }) => r.text)).toEqual([
      "Maria Lopez",
    ]);
  });

  test("counts positions in characters, not UTF-16 units", async () => {
    const { json } = await t.call("POST", "/phi/api/ranges", {
      as: ANA,
      body: { text: "😀 Maria 😀", start: 2, end: 7 },
    });
    expect(json.text).toBe(`😀 ${json.link} 😀`);
  });

  test("rejects a range outside the text", async () => {
    for (const [start, end] of [
      [5, 5],
      [-1, 3],
      [3, 99],
      [4, 2],
    ]) {
      const { status } = await t.call("POST", "/phi/api/ranges", {
        as: ANA,
        body: { text: "Maria Lopez", start, end },
      });
      expect(status).toBe(400);
    }
  });
});

describe("redacting a clob", () => {
  test("replaces every span the redactor finds, under one Context", async () => {
    const text = "😀 Maria Lopez, DOB 03/14/1948, called.";
    const found = await createTestApi({
      detect: async (sent) => {
        expect(sent).toBe(text);
        // Code-point offsets, as Presidio reports them. Overlaps are merged.
        return [
          { start: 2, end: 13 },
          { start: 8, end: 13 },
          { start: 19, end: 29 },
        ];
      },
    });
    try {
      const { status, json } = await found.call("POST", "/phi/api/clobs", {
        as: ANA,
        body: { text },
      });

      expect(status).toBe(201);
      expect(json.links).toHaveLength(2);
      expect(json.text).toBe(
        `😀 ${json.links[0]}, DOB ${json.links[1]}, called.`,
      );
      const page = await found.call(
        "GET",
        `/phi/api/redactions/${json.links[0].split("/").pop()}`,
        { as: BEN },
      );
      expect(page.json.redactions.map((r: { text: string }) => r.text)).toEqual(
        ["Maria Lopez", "03/14/1948"],
      );
    } finally {
      await found.close();
    }
  });

  test("returns the text unchanged when nothing is found", async () => {
    const { status, json } = await t.call("POST", "/phi/api/clobs", {
      as: ANA,
      body: { text: "Nothing here." },
    });
    expect(status).toBe(201);
    expect(json).toEqual({ text: "Nothing here.", links: [] });
  });

  test("fails clearly when the redactor is down, and nothing else does", async () => {
    const down = await createTestApi({
      detect: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    });
    try {
      const clob = await down.call("POST", "/phi/api/clobs", {
        as: ANA,
        body: { text: "Maria Lopez" },
      });
      expect(clob.status).toBe(503);
      expect(clob.json).toEqual({ error: "redactor_unavailable" });
      const manual = await down.call("POST", "/phi", {
        as: ANA,
        body: { text: "Maria Lopez", context: { text: "x" } },
      });
      expect(manual.status).toBe(201);
    } finally {
      await down.close();
    }
  });
});

describe("signing in from the hotkey", () => {
  async function signIn(as = ANA) {
    const started = await t.call("POST", "/phi/api/device/sign-ins");
    const approved = await t.call(
      "POST",
      `/phi/api/device/sign-ins/${started.json.code}/approval`,
      { as },
    );
    const polled = await t.call("POST", "/phi/api/device/tokens", {
      body: { secret: started.json.secret },
    });
    return { started, approved, polled };
  }

  test("hands the script a token once the user approves in the browser", async () => {
    const started = await t.call("POST", "/phi/api/device/sign-ins");
    expect(started.status).toBe(201);
    expect(started.json.url).toBe(
      `${TEST_BASE_URL}/phi/device?code=${started.json.code}`,
    );

    const pending = await t.call("POST", "/phi/api/device/tokens", {
      body: { secret: started.json.secret },
    });
    expect(pending.status).toBe(202);

    const approved = await t.call(
      "POST",
      `/phi/api/device/sign-ins/${started.json.code}/approval`,
      { as: ANA },
    );
    expect(approved.status).toBe(204);

    const polled = await t.call("POST", "/phi/api/device/tokens", {
      body: { secret: started.json.secret },
    });
    expect(polled.status).toBe(200);
    const days =
      (Date.parse(polled.json.expiresAt) - Date.now()) / (24 * 3600 * 1000);
    expect(Math.round(days)).toBe(90);

    const created = await t.call("POST", "/phi", {
      bearer: polled.json.token,
      body: { text: "Maria Lopez", context: { text: "x" } },
    });
    expect(created.status).toBe(201);
    const page = await open(created.json.token);
    expect(page.json.redactions[0].createdBy).toBe(ANA);
  });

  test("gives the token out only once", async () => {
    const { started } = await signIn();
    const again = await t.call("POST", "/phi/api/device/tokens", {
      body: { secret: started.json.secret },
    });
    expect(again.status).toBe(404);
  });

  test("cannot be approved without signing in, or completed with the code alone", async () => {
    const started = await t.call("POST", "/phi/api/device/sign-ins");
    const anonymous = await t.call(
      "POST",
      `/phi/api/device/sign-ins/${started.json.code}/approval`,
    );
    expect(anonymous.status).toBe(401);
    const guess = await t.call("POST", "/phi/api/device/tokens", {
      body: { secret: started.json.code },
    });
    expect(guess.status).toBe(404);
  });

  test("expires an unapproved sign-in after ten minutes", async () => {
    const started = await t.call("POST", "/phi/api/device/sign-ins");
    await t.pool.query(
      "update device_sign_ins set created_at = now() - interval '11 minutes' where code = $1",
      [started.json.code],
    );
    const late = await t.call(
      "POST",
      `/phi/api/device/sign-ins/${started.json.code}/approval`,
      { as: ANA },
    );
    expect(late.status).toBe(404);
  });

  test("stops accepting a token once its owner leaves Intus", async () => {
    let member = true;
    const leaving = await createTestApi({ isMember: async () => member });
    try {
      const started = await leaving.call("POST", "/phi/api/device/sign-ins");
      await leaving.call(
        "POST",
        `/phi/api/device/sign-ins/${started.json.code}/approval`,
        { as: ANA },
      );
      const polled = await leaving.call("POST", "/phi/api/device/tokens", {
        body: { secret: started.json.secret },
      });
      const use = () =>
        leaving.call("POST", "/phi", {
          bearer: polled.json.token,
          body: { text: "Maria Lopez", context: { text: "x" } },
        });
      expect((await use()).status).toBe(201);
      member = false;
      expect((await use()).status).toBe(401);
    } finally {
      await leaving.close();
    }
  });

  test("rejects a revoked, expired, or made-up token", async () => {
    const { polled } = await signIn();
    const use = (bearer: string) =>
      t.call("POST", "/phi", {
        bearer,
        body: { text: "Maria Lopez", context: { text: "x" } },
      });
    expect((await use("phi_made-up")).status).toBe(401);

    const revoked = await t.call("DELETE", "/phi/api/device/tokens/current", {
      bearer: polled.json.token,
    });
    expect(revoked.status).toBe(204);
    expect((await use(polled.json.token)).status).toBe(401);

    const second = await signIn();
    await t.pool.query(
      "update device_tokens set expires_at = now() - interval '1 second' where revoked_at is null",
    );
    expect((await use(second.polled.json.token)).status).toBe(401);
  });
});

describe("review fixes", () => {
  test("reloading the page soon after does not log a second view", async () => {
    const created = await redact("Maria Lopez", {
      text: "x",
      address: "https://jira.example/browse/RELOAD-1",
    });
    const open = () =>
      t.call("GET", `/phi/api/redactions/${created.json.token}`, { as: ANA });
    await open();
    expect((await open()).json.accessLog).toHaveLength(1);

    await t.pool.query(
      "update access_log set at = at - interval '6 minutes' where event = 'view'",
    );
    expect((await open()).json.accessLog).toHaveLength(2);
  });

  test("a Redaction added after a recent view is logged when it is shown", async () => {
    const context = { text: "x", address: "https://jira.example/browse/ADD-1" };
    const first = await redact("Maria Lopez", context);
    const open = () =>
      t.call("GET", `/phi/api/redactions/${first.json.token}`, { as: ANA });
    await open();
    const added = await redact("03/14/1948", context);

    const views = (await open()).json.accessLog.filter(
      (e: { event: string }) => e.event === "view",
    );
    expect(views).toHaveLength(2);
    expect(
      views.some(
        (e: { tokens: string[] }) =>
          e.tokens.length === 1 && e.tokens[0] === added.json.token,
      ),
    ).toBe(true);
    expect((await open()).json.accessLog).toHaveLength(2);
  });

  test("a view is logged for every Redaction the page shows", async () => {
    const context = { text: "x", address: "https://jira.example/browse/V-1" };
    const a = await redact("Maria Lopez", context);
    const b = await redact("03/14/1948", context);
    const { json } = await t.call(
      "GET",
      `/phi/api/redactions/${b.json.token}`,
      { as: BEN },
    );
    expect(json.accessLog.at(-1)).toMatchObject({
      event: "view",
      actor: BEN,
      tokens: [a.json.token, b.json.token],
    });
  });

  test("separate agent texts never share a Context", async () => {
    const range = (text: string, as: string) =>
      t.call("POST", "/phi/api/ranges", {
        as,
        body: { text, start: 0, end: 5 },
      });
    const first = await range("Maria fell.", ANA);
    const second = await range("Ruth called.", BEN);
    const page = await t.call(
      "GET",
      `/phi/api/redactions/${second.json.token}`,
      { as: BEN },
    );
    expect(page.json.redactions.map((r: { token: string }) => r.token)).toEqual(
      [second.json.token],
    );
    expect(first.json.token).not.toBe(second.json.token);
  });

  test("Dematerialization also removes the text kept in the Context", async () => {
    const created = await redact("Maria Lopez", {
      text: "Called Maria Lopez about the fall.",
      address: "https://jira.example/browse/E-9",
    });
    await t.call(
      "POST",
      `/phi/api/redactions/${created.json.token}/dematerialization`,
      { as: ANA, body: { confirmation: "Maria Lopez" } },
    );
    const { rows } = await t.pool.query(
      `select c.body_enc from contexts c join redactions r on r.context_id = c.id
       where r.token = $1`,
      [created.json.token],
    );
    // An encrypted empty string has no ciphertext after the last dot.
    expect(rows[0].body_enc.endsWith(".")).toBe(true);
  });

  test("an approved sign-in cannot be collected after it expires", async () => {
    const started = await t.call("POST", "/phi/api/device/sign-ins");
    await t.call(
      "POST",
      `/phi/api/device/sign-ins/${started.json.code}/approval`,
      { as: ANA },
    );
    await t.pool.query(
      "update device_sign_ins set created_at = now() - interval '11 minutes' where code = $1",
      [started.json.code],
    );
    const polled = await t.call("POST", "/phi/api/device/tokens", {
      body: { secret: started.json.secret },
    });
    expect(polled.status).toBe(404);
    expect(polled.json.token).toBeUndefined();
  });
});
