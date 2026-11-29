export const demoPaths = ["/demo", "/demo/bank", "/demo/agent", "/demo/gate"];
export const demoNames = ["Presenter Stage", "Demo Bank", "Payment Assistant", "Payment Gate"];
export type State = "anonymous" | "locked" | "unlocked";

export class VisitorError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function visitor<T>(route: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/v1/visitor/" + route, {
    method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store", signal,
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new VisitorError(response.status,
    result?.error?.message || (typeof result?.detail === "string" && result.detail) ||
    "The account service is unavailable. Please try again.");
  return result;
}
