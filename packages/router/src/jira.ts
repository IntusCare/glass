import { HttpError, requestJson } from "./http";
import type { Issue, LabelAdd, Text, Tracker } from "./types";

type Change = {
  created: string;
  author?: { emailAddress?: string };
  items: {
    field: string;
    fromString: string | null;
    toString: string | null;
  }[];
};

const words = (value: unknown) =>
  typeof value === "string" ? value.split(" ") : [];

export class JiraTracker implements Tracker {
  readonly name = "jira";

  constructor(
    private readonly site: string,
    private readonly email: string,
    private readonly token: string,
    private readonly stateName: string,
  ) {}

  async getIssue(id: string): Promise<Issue> {
    const issue = await this.request<{
      id: string;
      key: string;
      fields: { labels: string[] };
    }>(`/issue/${id}?fields=labels`);
    return {
      id: issue.id,
      key: issue.key,
      url: `${this.site}/browse/${issue.key}`,
      labels: issue.fields.labels,
    };
  }

  async findLabelAdd(id: string, label: string): Promise<LabelAdd | undefined> {
    let latest: Change | undefined;
    for (let startAt = 0; ; ) {
      const page = await this.request<{ values: Change[]; isLast?: boolean }>(
        `/issue/${id}/changelog?maxResults=100&startAt=${startAt}`,
      );
      for (const change of page.values) {
        const added = change.items.some(
          (item) =>
            item.field === "labels" &&
            words(item.toString).includes(label) &&
            !words(item.fromString).includes(label),
        );
        if (
          added &&
          (!latest || Date.parse(change.created) >= Date.parse(latest.created))
        ) {
          latest = change;
        }
      }
      startAt += page.values.length;
      if (page.isLast !== false || page.values.length === 0) break;
    }
    if (!latest) return undefined;
    const email = latest.author?.emailAddress;
    return { at: latest.created, ...(email ? { email } : {}) };
  }

  async readState(id: string, name = this.stateName): Promise<unknown> {
    try {
      const property = await this.request<{ value: unknown }>(
        `/issue/${id}/properties/${name}`,
      );
      return property.value;
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return undefined;
      throw error;
    }
  }

  async writeState(id: string, state: unknown): Promise<void> {
    await this.request(
      `/issue/${id}/properties/${this.stateName}`,
      "PUT",
      state,
    );
  }

  async comment(id: string, text: Text[]): Promise<void> {
    const body = text
      .map((part) =>
        typeof part === "string" ? part : `[${part.text}|${part.url}]`,
      )
      .join("");
    await this.request(`/issue/${id}/comment`, "POST", { body });
  }

  async removeLabel(id: string, label: string): Promise<void> {
    await this.request(`/issue/${id}`, "PUT", {
      update: { labels: [{ remove: label }] },
    });
  }

  private request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const credentials = Buffer.from(`${this.email}:${this.token}`).toString(
      "base64",
    );
    // Version 2 takes comments as wiki text; version 3 needs a document tree.
    return requestJson<T>("Jira", `${this.site}/rest/api/2${path}`, {
      method,
      headers: { Authorization: `Basic ${credentials}` },
      body,
    });
  }
}
