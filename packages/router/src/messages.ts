import type { OrgName } from "./labels";
import type { Text } from "./types";

const DOCS =
  "https://github.com/IntusCare/glass/blob/main/packages/router/README.md";

/** Given to each session as environment variables, so they stay out of its messages. */
export const WEBHOOK_URL = "ROUTER_WEBHOOK_URL";
export const WEBHOOK_SECRET = "ROUTER_WEBHOOK_SECRET";

const REJECTIONS = {
  "model-already-set": "This issue already has a model, and it is locked.",
  "model-added-after-the-project":
    "The session has already started, so its model is fixed.",
  "project-already-set": "This issue already has a project, and it is locked.",
  "cannot-mix-secure-and-no-phi":
    "This label cannot be used with the labels already on the issue, or in this Linear team, because one is for secure work and the other is not.",
  "two-models-or-two-projects-at-once":
    "More than one model or more than one project was added at once, so nothing was started.",
  "model-not-available":
    "Devin does not offer that model in this organization.",
  "no-project-yet": "Add a project label before adding a skill.",
  "no-access-to-the-secure-organization":
    "The person who added this label has no access to the secure organization.",
  "no-matching-devin-account":
    "No Devin account in the organization matches the person who added this label.",
  "cannot-tell-who-added-the-label":
    "The router could not tell who added this label.",
};

/** Each reason is also the anchor of its section in the README. */
export type RejectionReason = keyof typeof REJECTIONS;
export const REJECTION_REASONS = Object.keys(REJECTIONS) as RejectionReason[];

export function rejection(reason: RejectionReason, labels: string[]): Text[] {
  return [
    `Removed ${labels.join(", ")}. ${REJECTIONS[reason]} `,
    { text: "How to fix this", url: `${DOCS}#${reason}` },
  ];
}

const link = (url: string): Text => ({ text: "Open the Devin session", url });

export const sessionStarted = (project: string, url: string): Text[] => [
  `Started a session for ${project}. Add a skill label to give it work. `,
  link(url),
];
export const skillStarted = (skill: string, url: string): Text[] => [
  `Running ${skill}. `,
  link(url),
];
export const needsAnswer = (skill: string, url: string): Text[] => [
  `${skill} needs your answer. `,
  link(url),
];
export const skillFinished = (skill: string, url: string): Text[] => [
  `${skill} finished. `,
  link(url),
];
export const sessionStopped = (skill: string, url: string): Text[] => [
  `The session stopped before ${skill} finished. To try again, remove its label and add it back. `,
  link(url),
];

export function sessionPrompt(
  issueUrl: string,
  repo: string,
  org: OrgName,
): string {
  const output =
    org === "secure"
      ? "This session may handle PHI. Never write to the issue, or to any other issue: no comments, edits, attachments or links. Give questions and results only in this session."
      : "Post any question that blocks you, and the final result of each skill, as a comment on the issue. Do not post progress updates.";
  return [
    `You are working on ${issueUrl} in the ${repo} repository.`,
    "Read the issue, then wait. Do not change any code until a message in this session asks you to run a skill.",
    output,
    "Each request has a run number. Keep your structured output up to date with that number: set status to running when you start or resume, needs_answer when you are waiting for a person, and finished when the skill is done.",
    `Each time you change that status, tell the router by running this command exactly as written, after you update the structured output:\n\ncurl -fsS -X POST "$${WEBHOOK_URL}" -H "X-Webhook-Secret: $${WEBHOOK_SECRET}" -H "Content-Type: application/json" -d "{}"\n\nNever add anything to the request. The router then starts the next skill. If the command still fails after three tries, say so in this session.`,
  ].join("\n\n");
}

export const skillPrompt = (skill: string, run: number): string =>
  `Run @skills:${skill} on the issue. This is run ${run}.`;
