export class HttpError extends Error {
  constructor(
    readonly service: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(`${service} returned ${status}`);
  }
}

/** Sends JSON and returns the parsed reply, or undefined when there is none. */
export async function requestJson<T>(
  service: string,
  url: string,
  init: { method?: string; headers: Record<string, string>; body?: unknown },
): Promise<T> {
  const response = await fetch(url, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...init.headers,
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  if (!response.ok) throw new HttpError(service, response.status, text);
  return (text ? JSON.parse(text) : undefined) as T;
}
