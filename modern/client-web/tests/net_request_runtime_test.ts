import assert from "node:assert/strict";
import {
  buildRuntimeContractHeaders,
  netRequestWaitsForStepsRuntime,
  managedNetRequestOptionsRuntime,
  netJsonRequest,
  netErrorMessageRuntime,
  NetRequestErrorRuntime,
  netJsonPostInitRuntime,
  performManagedNetRequest,
  type NetJsonBody
} from "../net/request_runtime.ts";

assert.deepEqual(buildRuntimeContractHeaders({
  auth: true,
  extraHeaders: { "content-type": "application/json" },
  runtimeExtensions: ["quest_system", ""],
  runtimeProfile: "canonical_plus",
  token: "token"
}), {
  authorization: "Bearer token",
  "content-type": "application/json",
  "x-vm-runtime-extensions": "quest_system",
  "x-vm-runtime-profile": "canonical_plus"
});
assert.deepEqual(netJsonPostInitRuntime({ ok: true, count: 2 }), {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{\"ok\":true,\"count\":2}"
});
assert.equal(netErrorMessageRuntime({ error: { message: "bad request" } }), "bad request");
assert.equal(netErrorMessageRuntime({ error: { message: 3 } }), "");
assert.deepEqual(managedNetRequestOptionsRuntime({
  apiBase: " http://net ",
  auth: false,
  init: { method: "POST" },
  route: "/api/test",
  runtimeExtensions: ["inventory", "", " world "],
  runtimeProfile: "canonical_plus",
  token: "abc"
}), {
  apiBase: " http://net ",
  auth: false,
  init: { method: "POST" },
  route: "/api/test",
  runtimeExtensions: ["inventory", "world"],
  runtimeProfile: "canonical_plus",
  token: "abc"
});
assert.deepEqual(managedNetRequestOptionsRuntime({}), {
  apiBase: "",
  auth: undefined,
  init: undefined,
  route: "",
  runtimeExtensions: [],
  runtimeProfile: "",
  token: ""
});

const originalFetch = globalThis.fetch;
const requests: string[] = [];
let pulseCount = 0;

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  requests.push(`${String(input)}:${String(init?.headers && (init.headers as Record<string, string>)["x-vm-runtime-profile"] || "")}`);
  return new Response(JSON.stringify({
    items: [1, "two", true, null],
    ok: true,
    nested: { value: 3 }
  } satisfies NetJsonBody), {
    status: 200,
    statusText: "OK"
  });
}) as typeof fetch;

try {
  const out = await netJsonRequest({
    apiBase: "http://net/",
    auth: false,
    route: "/api/test",
    runtimeExtensions: [],
    runtimeProfile: "canonical_strict",
    onPulse: () => {
      pulseCount += 1;
    }
  });
  assert.equal(out.ok, true);
  assert.equal(pulseCount, 1);
  assert.deepEqual(out.body?.items, [1, "two", true, null]);
  assert.deepEqual(requests, ["http://net/api/test:canonical_strict"]);

  globalThis.fetch = (async (): Promise<Response> => new Response(JSON.stringify({
    error: { message: "bad request" }
  } satisfies NetJsonBody), {
    status: 400,
    statusText: "Bad Request"
  })) as typeof fetch;

  await assert.rejects(
    () => performManagedNetRequest({
      apiBase: "http://net",
      route: "/api/fail",
      runtimeExtensions: [],
      runtimeProfile: "canonical_strict"
    }),
    /bad request/
  );

  globalThis.fetch = (async (): Promise<Response> => new Response(JSON.stringify({
    error: { code: "no_turn", message: "Iolo fails to respond." }
  } satisfies NetJsonBody), {
    status: 409,
    statusText: "Conflict"
  })) as typeof fetch;
  await assert.rejects(
    () => performManagedNetRequest({ apiBase: "http://net", route: "/api/turn", runtimeExtensions: [], runtimeProfile: "canonical_strict" }),
    (err: unknown) => err instanceof NetRequestErrorRuntime
      && err.code === "no_turn" && err.status === 409 && err.message === "Iolo fails to respond."
  );

  globalThis.fetch = (async (): Promise<Response> => new Response(JSON.stringify({
    error: { message: 3 }
  } satisfies NetJsonBody), {
    status: 500,
    statusText: "Server Error"
  })) as typeof fetch;

  await assert.rejects(
    () => performManagedNetRequest({
      apiBase: "http://net",
      route: "/api/fallback",
      runtimeExtensions: [],
      runtimeProfile: "canonical_strict"
    }),
    /500 Server Error/
  );

  let unauthorizedCount = 0;
  globalThis.fetch = (async (): Promise<Response> => new Response(JSON.stringify({
    error: { message: "expired" }
  } satisfies NetJsonBody), {
    status: 401,
    statusText: "Unauthorized"
  })) as typeof fetch;
  await assert.rejects(
    () => performManagedNetRequest({
      apiBase: "http://net",
      route: "/api/private",
      runtimeExtensions: [],
      runtimeProfile: "canonical_strict",
      onUnauthorized: () => {
        unauthorizedCount += 1;
      }
    }),
    /expired/
  );
  assert.equal(unauthorizedCount, 1);
} finally {
  globalThis.fetch = originalFetch;
}


// World actions wait behind the steps already sent; steps, presence and reads do not.
assert.equal(netRequestWaitsForStepsRuntime("/api/world/objects/use", "POST"), true);
assert.equal(netRequestWaitsForStepsRuntime("/api/world/attack", "post"), true);
assert.equal(netRequestWaitsForStepsRuntime("/api/world/avatar/move", "POST"), false);
assert.equal(netRequestWaitsForStepsRuntime("/api/world/presence/heartbeat", "POST"), false);
assert.equal(netRequestWaitsForStepsRuntime("/api/world/avatar?actor_id=x", "GET"), false);
assert.equal(netRequestWaitsForStepsRuntime("/api/world/objects?x=1", undefined), false);
assert.equal(netRequestWaitsForStepsRuntime("/api/auth/login", "POST"), false);

console.log("net_request_runtime_test: ok");
