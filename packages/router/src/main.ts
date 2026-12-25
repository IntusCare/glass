import { readFileSync, writeFileSync } from "node:fs";
import { DevinClient } from "./devin";
import { JiraTracker } from "./jira";
import { LinearTracker } from "./linear";
import { WEBHOOK_SECRET, WEBHOOK_URL } from "./messages";
import { Router } from "./router";
import { StateStore, stateName } from "./state";
import type { Config } from "./types";

/** Filled in by build.ts. */
declare const ROUTER_CONFIG: Config;

type Event =
  | {
      event_type: "jira:label_added";
      payload: { addedLabel: string; data: { key: string } };
    }
  | {
      event_type: "linear:label_added";
      payload: { addedLabel: { name: string }; data: { id: string } };
    }
  | { event_type: "webhook:incoming" };

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const state = stateName(ROUTER_CONFIG.org);
const router = new Router(
  ROUTER_CONFIG,
  new DevinClient(ROUTER_CONFIG.orgId, env("ROUTER_DEVIN_API_KEY"), {
    url: env(WEBHOOK_URL),
    secret: env(WEBHOOK_SECRET),
  }),
  new StateStore(env("ROUTER_STATE_SECRET")),
  {
    jira: new JiraTracker(
      ROUTER_CONFIG.jiraSite,
      env("ROUTER_JIRA_EMAIL"),
      env("ROUTER_JIRA_TOKEN"),
      state,
    ),
    linear: new LinearTracker(env("ROUTER_LINEAR_API_KEY"), state),
  },
);

function handle(event: Event): Promise<string> {
  switch (event.event_type) {
    case "jira:label_added":
      return router.labelAdded(
        "jira",
        event.payload.data.key,
        event.payload.addedLabel,
      );
    case "linear:label_added":
      return router.labelAdded(
        "linear",
        event.payload.data.id,
        event.payload.addedLabel.name,
      );
    // The call only means "check now". Its body is ignored, because any session can send one.
    case "webhook:incoming":
      return router.checkSessions();
  }
}

try {
  const reason = await handle(
    JSON.parse(readFileSync(env("EVENT_FILE"), "utf8")),
  );
  writeFileSync(env("OUTPUT_FILE"), JSON.stringify({ run: false, reason }));
} catch (error) {
  // Print messages only. A full error includes the service's reply, which could hold issue text.
  for (const item of error instanceof AggregateError ? error.errors : [error]) {
    console.error(item instanceof Error ? item.message : "Unknown error");
  }
  process.exitCode = 1;
}
