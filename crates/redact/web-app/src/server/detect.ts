import type { DetectedSpan } from "../api/app";
import type { RedactConfig } from "./config";

/** Calls the redactor. Throws when it is not configured or does not answer. */
export function createDetect(config: RedactConfig) {
  return async function detect(text: string): Promise<DetectedSpan[]> {
    if (!config.redactorUrl || !config.redactorSecret) {
      throw new Error("The redactor is not configured");
    }
    const response = await fetch(`${config.redactorUrl}/detect`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.redactorSecret}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`Redactor answered ${response.status}`);
    const body = (await response.json()) as { spans: DetectedSpan[] };
    return body.spans;
  };
}
