import type { IncomingMessage, ServerResponse } from "node:http";

export const DEFAULT_JSON_RESPONSE_HEADERS: Record<string, string> = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
  "access-control-allow-headers": "content-type,authorization,x-vm-runtime-profile,x-vm-runtime-extensions,x-vm-character-id"
};

export const DEFAULT_CORS_PREFLIGHT_HEADERS: Record<string, string> = {
  "access-control-allow-origin": DEFAULT_JSON_RESPONSE_HEADERS["access-control-allow-origin"],
  "access-control-allow-methods": DEFAULT_JSON_RESPONSE_HEADERS["access-control-allow-methods"],
  "access-control-allow-headers": DEFAULT_JSON_RESPONSE_HEADERS["access-control-allow-headers"],
  "access-control-max-age": "86400"
};

export type JsonResponseLike = Pick<ServerResponse, "end" | "writeHead">;
export type JsonRequestLike = Pick<IncomingMessage, "destroy" | "on">;

export type ReadJsonBodyResultRuntime<T> =
  | { ok: true; body: T }
  | { ok: false };

export function jsonResponseBodyRuntime(value: unknown): string {
  return `${JSON.stringify(value)}\n`;
}

export function sendJsonRuntime(
  res: JsonResponseLike,
  status: number,
  value: unknown
): void {
  res.writeHead(status, DEFAULT_JSON_RESPONSE_HEADERS);
  res.end(jsonResponseBodyRuntime(value));
}

export function sendErrorRuntime(
  res: JsonResponseLike,
  status: number,
  code: string,
  message: string
): void {
  sendJsonRuntime(res, status, {
    error: {
      code,
      message
    }
  });
}

export function sendCorsPreflightRuntime(res: JsonResponseLike): void {
  res.writeHead(204, DEFAULT_CORS_PREFLIGHT_HEADERS);
  res.end();
}

export type BufferedRequestBodyRuntime =
  | { ok: true; raw: string }
  | { ok: false; message: string };

/**
 * Collects a request body without parsing it. Never rejects, so callers can buffer a body
 * before the request joins the server's ordered mutation queue.
 */
export function bufferRequestBodyRuntime(
  req: JsonRequestLike,
  maxBodyBytes: number
): Promise<BufferedRequestBodyRuntime> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const settle = (result: BufferedRequestBodyRuntime) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };
    req.on("data", (chunk: Buffer | string) => {
      if (settled) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
      size += buffer.length;
      if (size > maxBodyBytes) {
        settle({ ok: false, message: "body too large" });
        req.destroy();
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => settle({ ok: true, raw: Buffer.concat(chunks).toString("utf8") }));
    req.on("error", (err: unknown) => settle({ ok: false, message: err instanceof Error ? err.message : String(err) }));
  });
}

/** Parses a buffered body: empty bodies are null, failures throw like the original reader. */
export function parseBufferedJsonBodyRuntime(buffered: BufferedRequestBodyRuntime): unknown | null {
  if (!buffered.ok) throw new Error(buffered.message);
  const raw = buffered.raw.trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_err) {
    throw new Error("invalid json");
  }
}

export async function readJsonBodyRuntime(
  req: JsonRequestLike,
  maxBodyBytes: number
): Promise<unknown | null> {
  return parseBufferedJsonBodyRuntime(await bufferRequestBodyRuntime(req, maxBodyBytes));
}

export async function readJsonBodyOrErrorRuntime<T>(args: {
  req: JsonRequestLike;
  res: JsonResponseLike;
  maxBodyBytes: number;
  coerce: (raw: unknown | null) => T;
  errorMessage?: (err: unknown) => string;
  /** A body already collected by `bufferRequestBodyRuntime`; read from `req` when absent. */
  buffered?: BufferedRequestBodyRuntime;
}): Promise<ReadJsonBodyResultRuntime<T>> {
  try {
    const raw = args.buffered
      ? parseBufferedJsonBodyRuntime(args.buffered)
      : await readJsonBodyRuntime(args.req, args.maxBodyBytes);
    return { ok: true, body: args.coerce(raw) };
  } catch (err) {
    sendErrorRuntime(args.res, 400, "bad_json", args.errorMessage ? args.errorMessage(err) : String(err));
    return { ok: false };
  }
}
