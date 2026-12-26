import { requestJson } from "./http";
import type { Issue, LabelAdd, Text, Tracker } from "./types";

type Label = { id: string; name: string };

/** Linear updates the attachment with this URL instead of adding a second one. */
const stateUrl = (stateName: string, id: string) =>
  `https://github.com/IntusCare/glass/tree/main/packages/router${stateName === "devin-router" ? "" : `?state=${stateName}`}#${id}`;

export class LinearTracker implements Tracker {
  readonly name = "linear";

  constructor(
    private readonly apiKey: string,
    private readonly stateName: string,
  ) {}

  async getIssue(id: string): Promise<Issue> {
    const { issue } = await this.query<{
      issue: { id: string; url: string; identifier: string };
    }>("query($id: String!) { issue(id: $id) { id url identifier } }", { id });
    return {
      id: issue.id,
      key: issue.identifier,
      url: issue.url,
      labels: (await this.labels(id)).map((label) => label.name),
    };
  }

  async findLabelAdd(id: string, label: string): Promise<LabelAdd | undefined> {
    type Entry = {
      updatedAt: string;
      actor: { email: string } | null;
      addedLabels: Label[] | null;
    };
    let latest: Entry | undefined;
    let after: string | null = null;
    do {
      const data: {
        issue: {
          history: {
            nodes: Entry[];
            pageInfo: { hasNextPage: boolean; endCursor: string | null };
          };
        };
      } = await this.query(
        `query($id: String!, $after: String) { issue(id: $id) { history(first: 100, after: $after) {
          nodes { updatedAt actor { email } addedLabels { id name } }
          pageInfo { hasNextPage endCursor }
        } } }`,
        { id, after },
      );
      const { nodes, pageInfo } = data.issue.history;
      for (const entry of nodes) {
        const added = entry.addedLabels?.some((item) => item.name === label);
        if (
          added &&
          (!latest ||
            Date.parse(entry.updatedAt) > Date.parse(latest.updatedAt))
        ) {
          latest = entry;
        }
      }
      after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
    } while (after);
    if (!latest) return undefined;
    return {
      at: latest.updatedAt,
      ...(latest.actor ? { email: latest.actor.email } : {}),
    };
  }

  async readState(id: string, name = this.stateName): Promise<unknown> {
    const { attachmentsForURL } = await this.query<{
      attachmentsForURL: {
        nodes: { metadata: unknown; issue: { id: string } }[];
      };
    }>(
      "query($url: String!) { attachmentsForURL(url: $url) { nodes { metadata issue { id } } } }",
      { url: stateUrl(name, id) },
    );
    return attachmentsForURL.nodes.find((node) => node.issue.id === id)
      ?.metadata;
  }

  async writeState(id: string, state: unknown): Promise<void> {
    await this.query(
      "mutation($input: AttachmentCreateInput!) { attachmentCreate(input: $input) { success } }",
      {
        input: {
          issueId: id,
          title: "Devin router",
          url: stateUrl(this.stateName, id),
          metadata: state,
        },
      },
    );
  }

  async comment(id: string, text: Text[]): Promise<void> {
    const body = text
      .map((part) =>
        typeof part === "string" ? part : `[${part.text}](${part.url})`,
      )
      .join("");
    await this.query(
      "mutation($input: CommentCreateInput!) { commentCreate(input: $input) { success } }",
      { input: { issueId: id, body } },
    );
  }

  async removeLabel(id: string, label: string): Promise<void> {
    const labelId = (await this.labels(id)).find(
      (item) => item.name === label,
    )?.id;
    if (!labelId) return;
    await this.query(
      "mutation($id: String!, $labelId: String!) { issueRemoveLabel(id: $id, labelId: $labelId) { success } }",
      { id, labelId },
    );
  }

  private async labels(id: string): Promise<Label[]> {
    const { issue } = await this.query<{
      issue: { labels: { nodes: Label[] } };
    }>(
      "query($id: String!) { issue(id: $id) { labels(first: 250) { nodes { id name } } } }",
      { id },
    );
    return issue.labels.nodes;
  }

  private async query<T>(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<T> {
    const reply = await requestJson<{
      data?: T;
      errors?: { message: string }[];
    }>("Linear", "https://api.linear.app/graphql", {
      method: "POST",
      headers: { Authorization: this.apiKey },
      body: { query, variables },
    });
    if (reply.errors?.length || !reply.data) {
      throw new Error(
        `Linear: ${reply.errors?.map((error) => error.message).join("; ")}`,
      );
    }
    return reply.data;
  }
}
