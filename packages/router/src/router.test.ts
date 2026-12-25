import { beforeEach, describe, expect, test } from "bun:test";
import type { OrgName } from "./labels";
import { REJECTION_REASONS } from "./messages";
import { ROUTER_TAG, Router } from "./router";
import { StateStore } from "./state";
import {
  type Devin,
  type Issue,
  type LabelAdd,
  ModelUnavailableError,
  type NewSession,
  type Session,
  type Text,
  type Tracker,
} from "./types";

const ISSUE = "ABC-1";
const MEMBER = "member@example.com";
const OUTSIDER = "outsider@example.com";

class FakeTracker implements Tracker {
  readonly name = "jira";
  labels = new Map<string, LabelAdd | undefined>();
  comments: string[] = [];
  state: unknown;
  otherState: unknown;
  private clock = 0;

  add(label: string, email: string | undefined = MEMBER) {
    const at = new Date(Date.UTC(2026, 0, 1, 0, 0, this.clock++)).toISOString();
    this.labels.set(label, { at, ...(email ? { email } : {}) });
  }
  ids: Record<string, string> = { [ISSUE]: "10001" };
  async getIssue(ref: string): Promise<Issue> {
    return {
      id: this.ids[ref] ?? ref,
      key: ref,
      url: `https://jira.example/browse/${ref}`,
      labels: [...this.labels.keys()],
    };
  }
  async findLabelAdd(_id: string, label: string) {
    return this.labels.get(label);
  }
  async readState(_id: string, name?: string) {
    return name ? this.otherState : this.state;
  }
  async writeState(_id: string, state: unknown) {
    this.state = JSON.parse(JSON.stringify(state));
  }
  async comment(_id: string, text: Text[]) {
    this.comments.push(
      text
        .map((part) =>
          typeof part === "string" ? part : `${part.text} ${part.url}`,
        )
        .join(""),
    );
  }
  async removeLabel(_id: string, label: string) {
    this.labels.delete(label);
  }
}

class FakeDevin implements Devin {
  org: OrgName = "no-phi";
  members: Record<OrgName, string[]> = {
    "no-phi": [MEMBER, OUTSIDER],
    secure: [MEMBER],
  };
  unavailable = new Set<string>();
  created: (NewSession & { org: OrgName })[] = [];
  sent: { org: OrgName; id: string; message: string }[] = [];
  sessions: { org: OrgName; session: Session }[] = [];

  async findUserId(email: string) {
    return this.members[this.org].includes(email) ? `user:${email}` : undefined;
  }
  async createSession(session: NewSession) {
    if (this.unavailable.has(session.mode))
      throw new ModelUnavailableError(session.mode);
    this.created.push({ ...session, org: this.org });
    const id = `devin-${this.created.length}`;
    const created = {
      id,
      url: `https://devin.example/${id}`,
      userId: session.userId,
      tags: session.tags,
      stopped: false,
    };
    this.sessions.push({ org: this.org, session: created });
    return created;
  }
  async getSession(id: string) {
    const found = this.sessions.find(
      (item) => item.org === this.org && item.session.id === id,
    );
    if (!found) throw new Error(`No session ${id} in ${this.org}`);
    return found.session;
  }
  async listSessions(tag: string) {
    return this.sessions
      .filter(
        (item) => item.org === this.org && item.session.tags.includes(tag),
      )
      .map((item) => item.session);
  }
  async sendMessage(id: string, message: string) {
    this.sent.push({ org: this.org, id, message });
  }
  report(run: number, status: "running" | "needs_answer" | "finished") {
    const last = this.sessions.at(-1);
    if (last) last.session.report = { run, status };
  }
}

let tracker: FakeTracker;
let devin: FakeDevin;
let router: Router;

/** Hands the issue to one organization's router. */
function use(org: OrgName) {
  devin.org = org;
  router = new Router(
    {
      jiraSite: "https://jira.example",
      org,
      orgId: `org-${org}`,
      skills: ["eng-plan", "eng-implement", "eng-review"],
    },
    devin,
    new StateStore("test-secret"),
    { jira: tracker, linear: tracker },
  );
}

beforeEach(() => {
  tracker = new FakeTracker();
  devin = new FakeDevin();
  use("no-phi");
});

async function label(name: string, email?: string) {
  tracker.add(name, email);
  return router.labelAdded("jira", ISSUE, name);
}

/** Adds every label in one edit, then delivers one event for each. */
async function labelsAtOnce(...names: string[]) {
  for (const name of names) tracker.add(name);
  for (const name of names) await router.labelAdded("jira", ISSUE, name);
}

const skillsSent = () => devin.sent.map((item) => item.message.split(" ")[1]);
const lastComment = () => tracker.comments.at(-1) ?? "";

describe("starting a session", () => {
  test("uses Normal in the no-phi organization, as the person who added the label", async () => {
    await label("r-chomp");
    expect(devin.created).toHaveLength(1);
    expect(devin.created[0]).toMatchObject({
      org: "no-phi",
      mode: "normal",
      repo: "IntusCare/chomp",
      userId: `user:${MEMBER}`,
    });
    expect(devin.sent).toEqual([]);
    expect(lastComment()).toContain("https://devin.example/devin-1");
  });

  test("uses the model added earlier", async () => {
    await label("r-ultra-fast");
    expect(devin.created).toEqual([]);
    await label("r-glass");
    expect(devin.created[0]?.mode).toBe("fast-ultra");
  });

  test("uses the secure organization for a secure label", async () => {
    use("secure");
    await label("r-carehub-secure");
    expect(devin.created[0]).toMatchObject({
      org: "secure",
      repo: "IntusCare/carehub",
    });
  });

  test("handles a model, a project and skills added in one edit, in that order", async () => {
    await labelsAtOnce("r-eng-plan", "r-chomp", "r-eng-implement", "r-ultra");
    expect(devin.created.map((item) => item.mode)).toEqual(["ultra"]);
    expect(skillsSent()).toEqual(["@skills:eng-plan"]);
    devin.report(1, "finished");
    await router.checkSessions();
    expect(skillsSent()).toEqual(["@skills:eng-plan", "@skills:eng-implement"]);
  });

  test("does not start a second session when an earlier run stopped before saving", async () => {
    await label("r-chomp");
    tracker.state = undefined;
    await router.labelAdded("jira", ISSUE, "r-chomp");
    expect(devin.created).toHaveLength(1);
  });

  test("does not use a session that someone else tagged for this issue", async () => {
    devin.sessions.push({
      org: "no-phi",
      session: {
        id: "planted",
        url: "",
        userId: `user:${OUTSIDER}`,
        tags: [ROUTER_TAG, "devin-router:jira:10001:r-chomp"],
        stopped: false,
      },
    });
    await label("r-chomp");
    await label("r-eng-plan");
    expect(devin.sent.map((item) => item.id)).toEqual(["devin-1"]);
  });

  test("ignores a repeated event and labels it does not know", async () => {
    tracker.add("bug");
    await label("r-chomp");
    await router.labelAdded("jira", ISSUE, "r-chomp");
    expect(devin.created).toHaveLength(1);
    expect(tracker.comments).toHaveLength(1);
    expect(tracker.labels.has("bug")).toBe(true);
  });
});

test("ignores the issue that only lists the router's labels", async () => {
  tracker.add("router-label-list");
  await label("r-chomp");
  expect(devin.created).toEqual([]);
  expect(tracker.comments).toEqual([]);
});

describe("running skills", () => {
  test("runs one at a time, in the order added", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    await label("r-eng-implement");
    expect(skillsSent()).toEqual(["@skills:eng-plan"]);
    await router.checkSessions();
    expect(skillsSent()).toHaveLength(1);
    devin.report(1, "finished");
    await router.checkSessions();
    expect(skillsSent()).toEqual(["@skills:eng-plan", "@skills:eng-implement"]);
  });

  test("does not take the previous run's report for the current run", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    await label("r-eng-implement");
    await label("r-eng-review");
    devin.report(1, "finished");
    await router.checkSessions();
    await router.checkSessions();
    expect(skillsSent()).toHaveLength(2);
  });

  test("runs a skill again when its label is removed and added back", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    devin.report(1, "finished");
    await router.checkSessions();
    tracker.labels.delete("r-eng-plan");
    await label("r-eng-plan");
    expect(skillsSent()).toEqual(["@skills:eng-plan", "@skills:eng-plan"]);
  });

  test("says so when the session stops before the skill finishes", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    const session = devin.sessions[0]?.session;
    if (session) session.stopped = true;
    await router.checkSessions();
    expect(lastComment()).toContain("stopped before eng-plan finished");
  });
});

describe("what reaches the issue", () => {
  test("a secure session is told not to write, and only fixed messages are posted", async () => {
    use("secure");
    await label("r-chomp-secure");
    await label("r-eng-plan");
    expect(devin.created[0]?.prompt).toContain("Never write to the issue");
    devin.report(1, "needs_answer");
    await router.checkSessions();
    await router.checkSessions();
    devin.report(1, "finished");
    await router.checkSessions();
    const url = "https://devin.example/devin-1";
    expect(tracker.comments.slice(1)).toEqual([
      `Running eng-plan. Open the Devin session ${url}`,
      `eng-plan needs your answer. Open the Devin session ${url}`,
      `eng-plan finished. Open the Devin session ${url}`,
    ]);
  });

  test("a no-phi session posts its own questions and results", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    expect(devin.created[0]?.prompt).toContain("as a comment on the issue");
    devin.report(1, "needs_answer");
    await router.checkSessions();
    devin.report(1, "finished");
    await router.checkSessions();
    expect(tracker.comments).toHaveLength(2);
  });
});

describe("rejections", () => {
  const cases: Record<
    string,
    { run: () => Promise<unknown>; removed: string[] }
  > = {
    "model-already-set": {
      run: async () => {
        await label("r-ultra");
        await label("r-fusion");
      },
      removed: ["r-fusion"],
    },
    "model-added-after-the-project": {
      run: async () => {
        await label("r-chomp");
        await label("r-ultra");
      },
      removed: ["r-ultra"],
    },
    "project-already-set": {
      run: async () => {
        await label("r-chomp");
        tracker.labels.delete("r-chomp");
        await label("r-glass");
      },
      removed: ["r-glass"],
    },
    "cannot-mix-secure-and-no-phi": {
      run: async () => {
        use("secure");
        await label("r-chomp");
      },
      removed: ["r-chomp"],
    },
    "two-models-or-two-projects-at-once": {
      run: () => labelsAtOnce("r-chomp", "r-glass", "r-eng-plan"),
      removed: ["r-chomp", "r-glass", "r-eng-plan"],
    },
    "model-not-available": {
      run: async () => {
        devin.unavailable.add("fast-ultra");
        await label("r-ultra-fast");
        await label("r-chomp");
      },
      removed: ["r-ultra-fast", "r-chomp"],
    },
    "no-project-yet": {
      run: () => label("r-eng-plan"),
      removed: ["r-eng-plan"],
    },
    "no-access-to-the-secure-organization": {
      run: () => {
        use("secure");
        return label("r-chomp-secure", OUTSIDER);
      },
      removed: ["r-chomp-secure"],
    },
    "no-matching-devin-account": {
      run: () => label("r-chomp", "stranger@example.com"),
      removed: ["r-chomp"],
    },
    "cannot-tell-who-added-the-label": {
      run: async () => {
        use("secure");
        tracker.labels.set("r-chomp-secure", { at: "2026-01-01T00:00:00Z" });
        await router.labelAdded("jira", ISSUE, "r-chomp-secure");
      },
      removed: ["r-chomp-secure"],
    },
  };

  test("every reason has a case", () => {
    expect(Object.keys(cases).sort()).toEqual([...REJECTION_REASONS].sort());
  });

  for (const [reason, { run, removed }] of Object.entries(cases)) {
    test(reason, async () => {
      await run();
      expect(
        tracker.comments.filter((text) => text.includes("Removed")),
      ).toHaveLength(1);
      expect(lastComment()).toContain(`README.md#${reason}`);
      for (const name of removed) expect(tracker.labels.has(name)).toBe(false);
    });
  }

  test("the no-phi router starts nothing on an issue with a secure label", async () => {
    tracker.add("r-chomp-secure");
    await label("r-chomp");
    await label("r-eng-plan");
    expect(devin.created).toEqual([]);
    expect(lastComment()).toContain("#cannot-mix-secure-and-no-phi");
    expect([...tracker.labels.keys()]).toEqual(["r-chomp-secure"]);
  });

  test("the secure router leaves an issue's no-phi project alone", async () => {
    await label("r-chomp");
    use("secure");
    tracker.state = undefined; // Its state has a separate name.
    await label("r-glass-secure");
    expect(devin.created).toHaveLength(1);
    expect([...tracker.labels.keys()]).toEqual(["r-chomp"]);
  });

  test.each([
    ["no-phi", "r-chomp-secure", "secure"],
    ["secure", "r-chomp", "no-phi"],
  ] as const)(
    "an issue started in %s cannot switch to %s",
    async (from, next, to) => {
      use(from);
      await label(from === "secure" ? "r-chomp-secure" : "r-chomp");
      tracker.labels.clear();
      tracker.otherState = tracker.state;
      tracker.state = undefined;
      use(to);
      await label(next);
      expect(devin.created).toHaveLength(1);
      expect(lastComment()).toContain("#project-already-set");
    },
  );

  test("a locked project's label can be added back", async () => {
    await label("r-chomp");
    tracker.labels.delete("r-chomp");
    await label("r-chomp");
    await label("r-eng-plan");
    expect(tracker.labels.has("r-chomp")).toBe(true);
    expect(devin.created).toHaveLength(1);
    expect(skillsSent()).toEqual(["@skills:eng-plan"]);
  });

  test("a skill added back before its project runs again", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    devin.report(1, "finished");
    await router.checkSessions();
    tracker.labels.clear();
    tracker.add("r-eng-plan"); // Jira drops this event.
    await label("r-chomp");
    expect(skillsSent()).toEqual(["@skills:eng-plan", "@skills:eng-plan"]);
  });

  test("a rejected project is not locked", async () => {
    use("secure");
    await label("r-chomp-secure", OUTSIDER);
    expect(devin.created).toEqual([]);
    use("no-phi");
    await label("r-chomp", OUTSIDER);
    expect(devin.created.map((item) => item.org)).toEqual(["no-phi"]);
  });

  test("a model that is not available is unlocked", async () => {
    devin.unavailable.add("fast-ultra");
    await label("r-ultra-fast");
    await label("r-chomp");
    await label("r-ultra");
    await label("r-chomp");
    expect(devin.created.map((item) => item.mode)).toEqual(["ultra"]);
  });

  test("a skill in a secure session needs access from the person adding it", async () => {
    use("secure");
    await label("r-chomp-secure");
    await label("r-eng-plan", OUTSIDER);
    expect(devin.sent).toEqual([]);
    expect(lastComment()).toContain("#no-access-to-the-secure-organization");
  });
});

describe("stored state", () => {
  test("refuses state edited outside the router", async () => {
    use("secure");
    await label("r-chomp-secure");
    const stored = tracker.state as { body: string };
    const state = JSON.parse(Buffer.from(stored.body, "base64").toString());
    state.runs = [{ id: 1, skill: "x", status: "queued" }];
    stored.body = Buffer.from(JSON.stringify(state)).toString("base64");
    await expect(router.checkSessions()).rejects.toThrow();
    expect(devin.sent).toEqual([]);
  });

  test("holds nothing Linear could rewrite as Markdown", async () => {
    await label("r-chomp");
    const stored = tracker.state as { body: string };
    expect(stored.body).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });

  test("refuses state copied from another issue", async () => {
    use("secure");
    await label("r-chomp-secure");
    await expect(
      router.labelAdded("jira", "ABC-2", "r-chomp-secure"),
    ).rejects.toThrow("changed outside the router");
  });

  test("keeps working after Jira gives the issue a new key", async () => {
    await label("r-chomp");
    tracker.ids["XYZ-9"] = "10001";
    tracker.add("r-eng-plan");
    await router.labelAdded("jira", "XYZ-9", "r-eng-plan");
    expect(skillsSent()).toEqual(["@skills:eng-plan"]);
  });

  test("one broken issue does not stop the check on others", async () => {
    await label("r-chomp");
    await label("r-eng-plan");
    await label("r-eng-implement");
    devin.report(1, "finished");
    devin.sessions.unshift({
      org: "no-phi",
      session: {
        id: "x",
        url: "",
        tags: [ROUTER_TAG, "devin-router:jira:ABC-2:r-chomp"],
        stopped: false,
      },
    });
    await expect(router.checkSessions()).rejects.toThrow("1 issue(s) failed");
    expect(skillsSent()).toHaveLength(2);
  });
});
