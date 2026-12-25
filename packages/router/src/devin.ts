import { HttpError, requestJson } from "./http";
import { WEBHOOK_SECRET, WEBHOOK_URL } from "./messages";
import {
  type Devin,
  ModelUnavailableError,
  type NewSession,
  type Session,
  type Webhook,
} from "./types";

const API = "https://api.devin.ai";

/** Sessions untouched for this long have nothing new to report. */
const ACTIVE_DAYS = 30;

const REPORT_SCHEMA = {
  type: "object",
  properties: {
    run: { type: "integer" },
    status: { type: "string", enum: ["running", "needs_answer", "finished"] },
  },
  required: ["run", "status"],
};

type ApiSession = {
  session_id: string;
  url: string;
  user_id?: string | null;
  tags: string[];
  status: string;
  structured_output?: Session["report"] | null;
};
type Page<T> = {
  items: T[];
  end_cursor?: string | null;
  has_next_page?: boolean;
};

export class DevinClient implements Devin {
  constructor(
    private readonly orgId: string,
    private readonly apiKey: string,
    private readonly webhook: Webhook,
  ) {}

  async findUserId(email: string): Promise<string | undefined> {
    const query = `email=${encodeURIComponent(email)}`;
    // Users who belong to an organization through an identity provider group are listed separately.
    for (const list of ["users", "idp-users"]) {
      const path = `/v3beta1/organizations/${this.orgId}/members/${list}?${query}`;
      const page =
        await this.request<Page<{ user_id: string; email: string }>>(path);
      const user = page.items.find(
        (item) => item.email.toLowerCase() === email.toLowerCase(),
      );
      if (user) return user.user_id;
    }
    return undefined;
  }

  async createSession(session: NewSession): Promise<Session> {
    try {
      return toSession(
        await this.request<ApiSession>(
          `/v3/organizations/${this.orgId}/sessions`,
          {
            prompt: session.prompt,
            title: session.title,
            tags: session.tags,
            repos: [session.repo],
            devin_mode: session.mode,
            create_as_user_id: session.userId,
            structured_output_schema: REPORT_SCHEMA,
            structured_output_required: false,
            session_secrets: [
              { key: WEBHOOK_URL, value: this.webhook.url },
              { key: WEBHOOK_SECRET, value: this.webhook.secret },
            ],
          },
        ),
      );
    } catch (error) {
      if (
        error instanceof HttpError &&
        [400, 403, 422].includes(error.status) &&
        /devin_mode|agent mode/i.test(error.body)
      ) {
        throw new ModelUnavailableError(error.message);
      }
      throw error;
    }
  }

  async getSession(id: string): Promise<Session> {
    return toSession(
      await this.request(`/v3/organizations/${this.orgId}/sessions/${id}`),
    );
  }

  async listSessions(tag: string): Promise<Session[]> {
    const updatedAfter =
      Math.floor(Date.now() / 1000) - ACTIVE_DAYS * 24 * 60 * 60;
    const sessions: Session[] = [];
    let after = "";
    while (true) {
      const query = `first=100&updated_after=${updatedAfter}&tags=${encodeURIComponent(tag)}${after}`;
      const page = await this.request<Page<ApiSession>>(
        `/v3/organizations/${this.orgId}/sessions?${query}`,
      );
      sessions.push(...page.items.map(toSession));
      if (!page.has_next_page || !page.end_cursor) return sessions;
      after = `&after=${encodeURIComponent(page.end_cursor)}`;
    }
  }

  async sendMessage(id: string, message: string): Promise<void> {
    await this.request(
      `/v3/organizations/${this.orgId}/sessions/${id}/messages`,
      {
        message,
      },
    );
  }

  private request<T>(path: string, body?: unknown): Promise<T> {
    return requestJson<T>("Devin", API + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body,
    });
  }
}

function toSession(session: ApiSession): Session {
  return {
    id: session.session_id,
    url: session.url,
    ...(session.user_id ? { userId: session.user_id } : {}),
    tags: session.tags,
    stopped: session.status === "exit" || session.status === "error",
    ...(session.structured_output ? { report: session.structured_output } : {}),
  };
}
