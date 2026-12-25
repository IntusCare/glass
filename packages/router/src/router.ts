import {
  LABEL_LIST,
  MODELS,
  PROJECTS,
  parseLabel,
  type RouterLabel,
} from "./labels";
import * as messages from "./messages";
import { type StateStore, stateName } from "./state";
import {
  type Config,
  type Devin,
  type Issue,
  type IssueState,
  type LabelAdd,
  ModelUnavailableError,
  type Tracker,
  type TrackerName,
} from "./types";

export const ROUTER_TAG = "devin-router";
const ISSUE_TAG = /^devin-router:(jira|linear):([^:]+):(r-.+)$/;
const issueTag = (tracker: Tracker, id: string, project: string) =>
  `${ROUTER_TAG}:${tracker.name}:${id}:${project}`;

/** False when the label was added again since the router last handled it. */
function isHandled(
  state: IssueState,
  label: string,
  add: LabelAdd | undefined,
): boolean {
  const at = state.handled[label];
  return at !== undefined && (!add || Date.parse(add.at) <= Date.parse(at));
}

type Added = RouterLabel & { add: LabelAdd | undefined };

export class Router {
  constructor(
    private readonly config: Config,
    private readonly devin: Devin,
    private readonly store: StateStore,
    private readonly trackers: Record<TrackerName, Tracker>,
  ) {}

  /** Handles one label event, plus any other unhandled router labels on the issue. */
  async labelAdded(
    name: TrackerName,
    ref: string,
    label: string,
  ): Promise<string> {
    const tracker = this.trackers[name];
    const issue = await tracker.getIssue(ref);
    const { id } = issue;
    if (!issue.labels.includes(label))
      return "The label is no longer on the issue";
    if (issue.labels.includes(LABEL_LIST)) return "The issue only lists labels";

    const state = await this.store.read(tracker, id);
    const add = await tracker.findLabelAdd(id, label);
    if (isHandled(state, label, add)) {
      return "The label was already handled";
    }

    const mixed = issue.labels.some((other) => {
      const parsed = parseLabel(other, this.config.skills);
      return parsed?.kind === "project" && parsed.org !== this.config.org;
    });
    if (mixed) {
      await this.reject(tracker, issue, "cannot-mix-secure-and-no-phi", [
        label,
      ]);
      return `Rejected ${label}`;
    }

    const batch: Added[] = [];
    for (const other of issue.labels) {
      const parsed = parseLabel(other, this.config.skills);
      if (!parsed) continue;
      if (other === label) {
        batch.push({ ...parsed, add });
        continue;
      }
      // Jira drops labels added while the project label is off the issue, so a skill may be back.
      const mayBeBack = name === "jira" && parsed.kind === "skill";
      if (state.handled[other] && !mayBeBack) continue;
      const otherAdd = await tracker.findLabelAdd(id, other);
      if (isHandled(state, other, otherAdd)) continue;
      batch.push({ ...parsed, add: otherAdd });
    }
    batch.sort(
      (a, b) => Date.parse(a.add?.at ?? "") - Date.parse(b.add?.at ?? "") || 0,
    );

    if (await this.applyModelAndProject(tracker, issue, state, batch)) {
      for (const item of batch) {
        if (item.kind === "skill")
          await this.queueSkill(tracker, issue, state, item);
      }
      await this.advance(tracker, id, state);
    }
    return `Handled ${batch.map((item) => item.label).join(", ")}`;
  }

  /** Checks on every issue with an unfinished skill run. */
  async checkSessions(): Promise<string> {
    const errors: unknown[] = [];
    let checked = 0;
    for (const session of await this.devin.listSessions(ROUTER_TAG)) {
      const match = session.tags
        .map((tag) => ISSUE_TAG.exec(tag))
        .find(Boolean);
      if (!match) continue;
      const tracker = this.trackers[match[1] as TrackerName];
      const id = match[2] as string;
      try {
        const state = await this.store.read(tracker, id);
        if (state.session?.id !== session.id || state.runs.length === 0)
          continue;
        await this.advance(tracker, id, state);
        checked++;
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0)
      throw new AggregateError(errors, `${errors.length} issue(s) failed`);
    return `Checked ${checked} issue(s)`;
  }

  /** Returns false when a label was rejected, which also rejects the rest of the batch. */
  private async applyModelAndProject(
    tracker: Tracker,
    issue: Issue,
    state: IssueState,
    batch: Added[],
  ): Promise<boolean> {
    const models = batch.filter((item) => item.kind === "model");
    const projects = batch.filter((item) => item.kind === "project");
    const rejectAll = async (
      reason: messages.RejectionReason,
      extra: string[] = [],
    ) => {
      await this.reject(tracker, issue, reason, [
        ...extra,
        ...batch.map((item) => item.label),
      ]);
      return false;
    };
    if (models.length > 1 || projects.length > 1) {
      return rejectAll("two-models-or-two-projects-at-once");
    }

    const model = models[0];
    if (model) {
      if (state.model) return rejectAll("model-already-set");
      if (state.project) return rejectAll("model-added-after-the-project");
    }

    let project = projects[0];
    if (project?.add && project.label === state.project) {
      // In Jira, the label must stay on the issue for its other labels to arrive.
      state.handled[project.label] = project.add.at;
      await this.store.write(tracker, issue.id, state);
      project = undefined;
    }
    if (project) {
      if (state.project) return rejectAll("project-already-set");
      // Swapping a plain label for a secure one, or back, must not start a second session.
      const other = this.config.org === "secure" ? "no-phi" : "secure";
      if (await tracker.readState(issue.id, stateName(other)))
        return rejectAll("project-already-set");
      if (!project.add?.email)
        return rejectAll("cannot-tell-who-added-the-label");
      const userId = await this.devin.findUserId(project.add.email);
      if (!userId) return rejectAll(this.noAccess());

      const modelLabel = model?.label ?? state.model ?? "r-normal";
      const repo = PROJECTS[project.project] as string;
      const tag = issueTag(tracker, issue.id, project.label);
      try {
        // A session already exists when an earlier run stopped before saving its state.
        // Anyone in the organization can tag a session, so it must also run as this person.
        const existing = (await this.devin.listSessions(tag)).find(
          (item) => item.userId === userId,
        );
        const session =
          existing ??
          (await this.devin.createSession({
            prompt: messages.sessionPrompt(issue.url, repo, this.config.org),
            title: `Router: ${issue.key}`,
            tags: [ROUTER_TAG, tag],
            repo,
            mode: MODELS[modelLabel].mode,
            userId,
          }));
        state.session = { id: session.id, url: session.url };
      } catch (error) {
        if (!(error instanceof ModelUnavailableError)) throw error;
        const locked = state.model;
        if (locked) {
          delete state.model;
          delete state.handled[locked];
          await this.store.write(tracker, issue.id, state);
        }
        return rejectAll("model-not-available", locked ? [locked] : []);
      }
      state.project = project.label;
      state.handled[project.label] = project.add.at;
    }

    if (model) {
      state.model = model.label;
      state.handled[model.label] = model.add?.at ?? new Date().toISOString();
    }
    if (model || project) await this.store.write(tracker, issue.id, state);
    if (project && state.session) {
      await tracker.comment(
        issue.id,
        messages.sessionStarted(project.project, state.session.url),
      );
    }
    return true;
  }

  private async queueSkill(
    tracker: Tracker,
    issue: Issue,
    state: IssueState,
    item: Extract<Added, { kind: "skill" }>,
  ): Promise<void> {
    const reject = (reason: messages.RejectionReason) =>
      this.reject(tracker, issue, reason, [item.label]);
    if (!state.session) return reject("no-project-yet");
    if (!item.add?.email) return reject("cannot-tell-who-added-the-label");
    if (!(await this.devin.findUserId(item.add.email))) {
      return reject(this.noAccess());
    }
    state.runs.push({
      id: state.nextRun++,
      skill: item.skill,
      status: "queued",
    });
    state.handled[item.label] = item.add.at;
    await this.store.write(tracker, issue.id, state);
  }

  /** Records what the session reported, then starts the next skill if it is free. */
  private async advance(
    tracker: Tracker,
    id: string,
    state: IssueState,
  ): Promise<void> {
    const run = state.runs[0];
    if (!run || !state.session) return;
    const { org } = this.config;
    const { url, id: sessionId } = state.session;

    if (run.status !== "queued") {
      const { report, stopped } = await this.devin.getSession(sessionId);
      const status = report?.run === run.id ? report.status : "running";
      if (status === "finished" || stopped) {
        state.runs.shift();
        await this.store.write(tracker, id, state);
        if (status !== "finished") {
          await tracker.comment(id, messages.sessionStopped(run.skill, url));
        } else if (org === "secure") {
          await tracker.comment(id, messages.skillFinished(run.skill, url));
        }
        return this.advance(tracker, id, state);
      }
      if (status !== run.status) {
        run.status = status;
        await this.store.write(tracker, id, state);
        if (status === "needs_answer" && org === "secure") {
          await tracker.comment(id, messages.needsAnswer(run.skill, url));
        }
      }
      return;
    }

    await this.devin.sendMessage(
      sessionId,
      messages.skillPrompt(run.skill, run.id),
    );
    run.status = "running";
    await this.store.write(tracker, id, state);
    await tracker.comment(id, messages.skillStarted(run.skill, url));
  }

  private async reject(
    tracker: Tracker,
    issue: Issue,
    reason: messages.RejectionReason,
    labels: string[],
  ): Promise<void> {
    for (const label of labels) await tracker.removeLabel(issue.id, label);
    await tracker.comment(issue.id, messages.rejection(reason, labels));
  }

  private noAccess(): messages.RejectionReason {
    return this.config.org === "secure"
      ? "no-access-to-the-secure-organization"
      : "no-matching-devin-account";
  }
}
