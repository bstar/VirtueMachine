export type NetRuntimeRequestOptions = {
  apiBase: string;
  route: string;
  init?: RequestInit;
  auth?: boolean;
  token?: string;
  runtimeProfile?: string;
  runtimeExtensions?: string[];
  onPulse?: () => void;
};

export function managedNetRequestOptionsRuntime(options: {
  apiBase?: unknown;
  route?: unknown;
  init?: RequestInit;
  auth?: boolean;
  token?: unknown;
  runtimeProfile?: unknown;
  runtimeExtensions?: unknown;
}): NetRuntimeRequestOptions {
  const runtimeExtensions = Array.isArray(options.runtimeExtensions)
    ? options.runtimeExtensions.map((value) => String(value || "").trim()).filter(Boolean)
    : [];
  return {
    apiBase: String(options.apiBase || ""),
    route: String(options.route || ""),
    init: options.init,
    auth: options.auth,
    token: String(options.token || ""),
    runtimeProfile: String(options.runtimeProfile || ""),
    runtimeExtensions
  };
}

export type NetJsonValue = null | boolean | number | string | NetJsonValue[] | { [key: string]: NetJsonValue };
export type NetJsonBody = { [key: string]: NetJsonValue };

export function netJsonPostInitRuntime(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  };
}

function netJsonObjectRuntime(value: NetJsonValue | undefined): NetJsonBody | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as NetJsonBody
    : null;
}

/** A refused request, carrying the server's error code ("no_turn", "object_not_found", ...). */
export class NetRequestErrorRuntime extends Error {
  readonly code: string;
  readonly status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "NetRequestErrorRuntime";
    this.code = code;
    this.status = status;
  }
}

export function netErrorCodeRuntime(body: NetJsonBody | null | undefined): string {
  const code = netJsonObjectRuntime(body?.error)?.code;
  return typeof code === "string" ? code : "";
}

export function netErrorMessageRuntime(body: NetJsonBody | null | undefined): string {
  const error = netJsonObjectRuntime(body?.error);
  const message = error?.message;
  return typeof message === "string" && message.trim() ? message : "";
}

/**
 * Build runtime contract headers for client->net requests.
 */
export function buildRuntimeContractHeaders(options: {
  runtimeProfile: string;
  runtimeExtensions: string[];
  token?: string;
  extraHeaders?: Record<string, string>;
  auth?: boolean;
}): Record<string, string> {
  const profile = String(options?.runtimeProfile || "").trim();
  const extensions = Array.isArray(options?.runtimeExtensions)
    ? options.runtimeExtensions.map((v) => String(v || "").trim()).filter(Boolean)
    : [];
  const token = String(options?.token || "").trim();
  const extra = options?.extraHeaders || {};
  const auth = options?.auth !== false;
  const headers: Record<string, string> = { ...extra };
  headers["x-vm-runtime-profile"] = profile;
  headers["x-vm-runtime-extensions"] = extensions.length ? extensions.join(",") : "none";
  if (auth && token) {
    headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Execute a net request and decode JSON response body.
 */
export async function netJsonRequest(options: NetRuntimeRequestOptions): Promise<{
  status: number;
  ok: boolean;
  body: NetJsonBody | null;
  statusText: string;
}> {
  const base = String(options?.apiBase || "").trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("Net API base URL is empty");
  }
  const init = options?.init || {};
  const inHeaders = (init.headers || {}) as Record<string, string>;
  const headers = buildRuntimeContractHeaders({
    runtimeProfile: String(options?.runtimeProfile || ""),
    runtimeExtensions: Array.isArray(options?.runtimeExtensions) ? options.runtimeExtensions : [],
    token: String(options?.token || ""),
    extraHeaders: inHeaders,
    auth: options?.auth !== false
  });
  const res = await fetch(`${base}${String(options?.route || "")}`, { ...init, headers });
  const text = await res.text();
  const body = text.trim() ? JSON.parse(text) as NetJsonBody : null;
  if (res.ok && typeof options?.onPulse === "function") {
    options.onPulse();
  }
  return {
    status: res.status,
    ok: res.ok,
    statusText: res.statusText,
    body
  };
}

export async function performManagedNetRequest(options: {
  apiBase: string;
  route: string;
  init?: RequestInit;
  auth?: boolean;
  token?: string;
  runtimeProfile?: string;
  runtimeExtensions?: string[];
  onPulse?: () => void;
  onUnauthorized?: () => void;
}): Promise<NetJsonBody> {
  const out = await netJsonRequest({
    apiBase: options.apiBase,
    route: options.route,
    init: options.init,
    auth: options.auth,
    token: options.token,
    runtimeProfile: options.runtimeProfile,
    runtimeExtensions: options.runtimeExtensions,
    onPulse: options.onPulse
  });
  if (!out.ok) {
    if (out.status === 401 && typeof options.onUnauthorized === "function") {
      options.onUnauthorized();
    }
    const msg = netErrorMessageRuntime(out.body) || `${out.status} ${out.statusText}`;
    throw new NetRequestErrorRuntime(String(msg), netErrorCodeRuntime(out.body), out.status);
  }
  return out.body || {};
}

/** Steps and presence, which keep their own order; every other world action is judged where the steps leave the character. */
const ROUTES_AHEAD_OF_STEPS: ReadonlySet<string> = new Set(["/api/world/avatar/move", "/api/world/presence/heartbeat", "/api/world/presence/leave"]);

/**
 * Whether a request must wait for the steps already sent. The client shows a
 * step at once but sends them one by one, paced by the server; an action sent
 * past them would be judged from where the character stood steps ago ("Out of
 * range!" at a door the Avatar is shown beside). Reads never wait.
 */
export function netRequestWaitsForStepsRuntime(route: string, method: string | undefined): boolean {
  if (String(method || "GET").toUpperCase() === "GET") return false;
  const path = String(route || "").split("?")[0];
  return path.startsWith("/api/world/") && !ROUTES_AHEAD_OF_STEPS.has(path);
}
