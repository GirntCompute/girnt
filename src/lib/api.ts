import { useWorkspaceStore } from "./store";

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = useWorkspaceStore.getState().sessionToken;
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
  });

  const json = (await res.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: { code?: string; message?: string } }
    | null;

  if (!res.ok || !json || json.ok === false) {
    const code =
      (json && "error" in json && json.error?.code) || `HTTP_${res.status}`;
    const msg =
      (json && "error" in json && json.error?.message) ||
      `Request failed with status ${res.status}`;
    throw new ApiClientError(res.status, code, msg);
  }

  return json.data;
}

export function trackProductEvent(
  eventName: string,
  properties?: Record<string, unknown>
): void {
  apiFetch("/api/v1/events", {
    method: "POST",
    body: JSON.stringify({ eventName, properties }),
  }).catch(() => {});
}
