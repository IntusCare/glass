import type { ModelLabel, OrgName } from "./labels";

export type TrackerName = "jira" | "linear";

export type Config = {
  jiraSite: string;
  /** The one organization this router serves. Issues for the other never reach it. */
  org: OrgName;
  orgId: string;
  /** The Glass skills that had a label when the script was built. */
  skills: string[];
};

/** The automation's webhook, which a session calls to make the router check on it. */
export type Webhook = { url: string; secret: string };

export type SkillRun = {
  id: number;
  skill: string;
  status: "queued" | "running" | "needs_answer";
};

/** What the router remembers about an issue. Stored on the issue itself. */
export type IssueState = {
  model?: ModelLabel;
  project?: string;
  session?: { id: string; url: string };
  /** When each accepted label was added, so one label is never handled twice. */
  handled: Record<string, string>;
  /** Unfinished skill runs, oldest first. */
  runs: SkillRun[];
  nextRun: number;
};

/** The id never changes. A Jira key does when the issue moves to another project. */
export type Issue = { id: string; key: string; url: string; labels: string[] };
export type LabelAdd = { at: string; email?: string };
export type Text = string | { text: string; url: string };

export interface Tracker {
  name: TrackerName;
  /** Takes an id or a key. */
  getIssue(ref: string): Promise<Issue>;
  /** The most recent time the label was added, and by whom. */
  findLabelAdd(id: string, label: string): Promise<LabelAdd | undefined>;
  /** Reads this router's state, or another router's when given its name. */
  readState(id: string, name?: string): Promise<unknown>;
  writeState(id: string, state: unknown): Promise<void>;
  comment(id: string, text: Text[]): Promise<void>;
  removeLabel(id: string, label: string): Promise<void>;
}

export type Session = {
  id: string;
  url: string;
  /** The person the session runs as. */
  userId?: string;
  tags: string[];
  stopped: boolean;
  report?: { run: number; status: "running" | "needs_answer" | "finished" };
};

export type NewSession = {
  prompt: string;
  title: string;
  tags: string[];
  repo: string;
  mode: string;
  userId: string;
};

export class ModelUnavailableError extends Error {}

export interface Devin {
  findUserId(email: string): Promise<string | undefined>;
  createSession(session: NewSession): Promise<Session>;
  getSession(id: string): Promise<Session>;
  listSessions(tag: string): Promise<Session[]>;
  sendMessage(id: string, message: string): Promise<void>;
}
