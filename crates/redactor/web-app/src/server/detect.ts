import type { DetectedSpan } from "../api/app";
import type { RedactConfig } from "./config";

/** Calls the censor. Throws when it is not configured or does not answer. */
export function createDetect(config: RedactConfig) {
  return async function detect(text: string): Promise<DetectedSpan[]> {
    if (!config.censorUrl || !config.censorSecret) {
      throw new Error("The censor is not configured");
    }
    const response = await fetch(`${config.censorUrl}/detect`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.censorSecret}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`Censor answered ${response.status}`);
    const body = (await response.json()) as { spans: DetectedSpan[] };
    return body.spans;
  };
}
