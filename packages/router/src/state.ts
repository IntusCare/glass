import { createHmac, timingSafeEqual } from "node:crypto";
import type { OrgName } from "./labels";
import type { IssueState, Tracker } from "./types";

type Signed = { body: string; signature: string };

/** Each organization's router signs with its own secret, so they must not share stored state. */
export const stateName = (org: OrgName): string =>
  org === "secure" ? "devin-router-secure" : "devin-router";

/**
 * Anyone who can edit an issue can edit the state stored on it, so it is signed.
 * Otherwise an edit could queue a skill in a secure session without an access check.
 */
export class StateStore {
  constructor(private readonly secret: string) {
    if (!secret) throw new Error("The state secret is empty");
  }

  async read(tracker: Tracker, id: string): Promise<IssueState> {
    const stored = (await tracker.readState(id)) as Signed | undefined;
    if (!stored) return { handled: {}, runs: [], nextRun: 1 };
    const expected = Buffer.from(this.sign(tracker, id, String(stored.body)));
    const actual = Buffer.from(String(stored.signature));
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      throw new Error(
        `Router state on ${tracker.name} issue ${id} was changed outside the router`,
      );
    }
    return JSON.parse(Buffer.from(stored.body, "base64").toString());
  }

  async write(tracker: Tracker, id: string, state: IssueState): Promise<void> {
    // Linear edits stored text that looks like Markdown, links included, which breaks the signature.
    const body = Buffer.from(JSON.stringify(state)).toString("base64");
    await tracker.writeState(id, {
      body,
      signature: this.sign(tracker, id, body),
    });
  }

  private sign(tracker: Tracker, id: string, body: string): string {
    return createHmac("sha256", this.secret)
      .update(`${tracker.name}\n${id}\n${body}`)
      .digest("hex");
  }
}
