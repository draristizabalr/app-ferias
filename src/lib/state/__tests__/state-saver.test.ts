import { expect, test } from "bun:test";
import {
  StateSaver,
  type SavePayload,
  type StateSaverEvent,
} from "@/lib/state/state-saver";

function payload(tag: string): SavePayload {
  return {
    catalog: [{ tag }] as unknown as SavePayload["catalog"],
    masters: [],
    decreto: { tag } as unknown as SavePayload["decreto"],
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function header(init: RequestInit | undefined, name: string): string | null {
  const headers = (init?.headers ?? {}) as Record<string, string>;
  return headers[name] ?? null;
}

test("serializa cambios rápidos y encadena la revisión sin conflicto", async () => {
  const events: StateSaverEvent[] = [];
  const seenIfMatch: string[] = [];
  const seenTags: string[] = [];
  let revisions = 1;
  const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    seenIfMatch.push(header(init, "If-Match") ?? "");
    seenTags.push(JSON.parse(String(init?.body)).decreto.tag);
    return jsonResponse({ updatedAt: `rev-${++revisions}` });
  }) as typeof fetch;

  let current = payload("p1");
  let resolveDone = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => current,
    onEvent: (event) => {
      events.push(event);
      if (events.filter((e) => e.type === "saved").length === 2) resolveDone();
    },
    fetchImpl,
  });

  saver.requestSave();
  current = payload("p2");
  saver.requestSave();
  await done;

  expect(seenIfMatch).toEqual(["rev-1", "rev-2"]);
  expect(seenTags).toEqual(["p1", "p2"]);
  expect(events.filter((e) => e.type === "conflict")).toEqual([]);
  expect(saver.currentRevision).toBe("rev-3");
});

test("ante 409 recarga el estado del servidor y destraba la revisión", async () => {
  const events: StateSaverEvent[] = [];
  const requests: Array<{ method: string; ifMatch: string | null }> = [];
  let putCount = 0;
  let resolveConflict = (_event: StateSaverEvent) => {};
  const conflict = new Promise<StateSaverEvent>((resolve) => {
    resolveConflict = resolve;
  });
  let resolveSaved = () => {};
  const saved = new Promise<void>((resolve) => {
    resolveSaved = resolve;
  });
  const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    requests.push({ method, ifMatch: header(init, "If-Match") });
    if (method === "PUT") {
      putCount++;
      if (putCount === 1) {
        return jsonResponse({ error: "Conflicto de versión" }, 409);
      }
      return jsonResponse({ updatedAt: "rev-10" });
    }
    return jsonResponse({
      catalog: [{ tag: "server" }],
      masters: [],
      decreto: { tag: "server" },
      updatedAt: "rev-9",
    });
  }) as typeof fetch;

  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("local"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "conflict") resolveConflict(event);
      if (event.type === "saved" && events.some((e) => e.type === "conflict")) {
        resolveSaved();
      }
    },
    fetchImpl,
  });

  saver.requestSave();
  const conflictEvent = await conflict;

  expect(requests[0]).toEqual({ method: "PUT", ifMatch: "rev-1" });
  expect(requests[1]).toEqual({ method: "GET", ifMatch: null });
  expect(conflictEvent).toEqual({
    type: "conflict",
    state: {
      catalog: [{ tag: "server" }] as unknown as SavePayload["catalog"],
      masters: [],
      decreto: { tag: "server" } as unknown as SavePayload["decreto"],
    },
    updatedAt: "rev-9",
  });
  expect(saver.currentRevision).toBe("rev-9");

  saver.requestSave();
  await saved;
  expect(requests[2]).toEqual({ method: "PUT", ifMatch: "rev-9" });
});

test("401 avisa sesión vencida y detiene los guardados", async () => {
  const events: StateSaverEvent[] = [];
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    return jsonResponse({ error: "No autorizado" }, 401);
  }) as unknown as typeof fetch;
  let resolveUnauthorized = () => {};
  const unauthorized = new Promise<void>((resolve) => {
    resolveUnauthorized = resolve;
  });
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "unauthorized") resolveUnauthorized();
    },
    fetchImpl,
  });

  saver.requestSave();
  await unauthorized;
  saver.requestSave();

  expect(events.map((e) => e.type)).toEqual(["saving", "unauthorized"]);
  expect(calls).toBe(1);
});

test("un error del servidor avisa sin tocar la revisión", async () => {
  const events: StateSaverEvent[] = [];
  const ifMatches: string[] = [];
  const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    ifMatches.push(header(init, "If-Match") ?? "");
    return jsonResponse({ error: "Error interno" }, 500);
  }) as typeof fetch;
  let resolveError = () => {};
  const error = new Promise<void>((resolve) => {
    resolveError = resolve;
  });
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "error") resolveError();
    },
    fetchImpl,
  });

  saver.requestSave();
  await error;
  saver.requestSave();
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(events[0]).toMatchObject({ type: "saving", context: "other" });
  expect(events[1]).toEqual({
    type: "error",
    message: "No se pudo guardar en el servidor.",
    context: "other",
  });
  expect(saver.currentRevision).toBe("rev-1");
  expect(ifMatches).toEqual(["rev-1", "rev-1"]);
});

test("un PUT colgado agota el tiempo y no bloquea los siguientes guardados", async () => {
  const events: StateSaverEvent[] = [];
  let calls = 0;
  let resolveError = () => {};
  const error = new Promise<void>((resolve) => {
    resolveError = resolve;
  });
  let resolveSaved = () => {};
  const saved = new Promise<void>((resolve) => {
    resolveSaved = resolve;
  });
  const fetchImpl = ((_input: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    if (calls === 1) {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    }
    return Promise.resolve(jsonResponse({ updatedAt: "rev-2" }));
  }) as typeof fetch;
  const saver = new StateSaver({
    initialRevision: "rev-1",
    requestTimeoutMs: 20,
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "error") resolveError();
      if (event.type === "saved") resolveSaved();
    },
    fetchImpl,
  });

  saver.requestSave();
  const errored = await Promise.race([
    error.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 500)),
  ]);
  expect(errored).toBe(true);
  expect(events.map((e) => e.type)).toEqual(["saving", "error"]);

  saver.requestSave();
  await saved;
  expect(events.map((e) => e.type)).toEqual([
    "saving",
    "error",
    "saving",
    "saved",
  ]);
  expect(saver.currentRevision).toBe("rev-2");
});

test("una respuesta 200 sin JSON válido emite error y permite seguir guardando", async () => {
  const events: StateSaverEvent[] = [];
  let calls = 0;
  let resolveError = () => {};
  const error = new Promise<void>((resolve) => {
    resolveError = resolve;
  });
  let resolveSaved = () => {};
  const saved = new Promise<void>((resolve) => {
    resolveSaved = resolve;
  });
  const fetchImpl = (async () => {
    calls++;
    if (calls === 1) return new Response("no-es-json", { status: 200 });
    return jsonResponse({ updatedAt: "rev-2" });
  }) as unknown as typeof fetch;
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "error") resolveError();
      if (event.type === "saved") resolveSaved();
    },
    fetchImpl,
  });

  saver.requestSave();
  const errored = await Promise.race([
    error.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 500)),
  ]);
  expect(errored).toBe(true);
  expect(events.map((e) => e.type)).toEqual(["saving", "error"]);
  expect(saver.currentRevision).toBe("rev-1");

  saver.requestSave();
  await saved;
  expect(events.map((e) => e.type)).toEqual([
    "saving",
    "error",
    "saving",
    "saved",
  ]);
});

test("un GET de recuperación sin JSON válido emite error y libera la cola", async () => {
  const events: StateSaverEvent[] = [];
  const requests: string[] = [];
  let calls = 0;
  let resolveError = () => {};
  const error = new Promise<void>((resolve) => {
    resolveError = resolve;
  });
  let resolveSaved = () => {};
  const saved = new Promise<void>((resolve) => {
    resolveSaved = resolve;
  });
  const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    const method = init?.method ?? "GET";
    requests.push(method);
    if (calls === 1) return jsonResponse({ error: "Conflicto" }, 409);
    if (calls === 2) return new Response("no-es-json", { status: 200 });
    return jsonResponse({ updatedAt: "rev-5" });
  }) as typeof fetch;
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "error") resolveError();
      if (event.type === "saved") resolveSaved();
    },
    fetchImpl,
  });

  saver.requestSave();
  const errored = await Promise.race([
    error.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 500)),
  ]);
  expect(errored).toBe(true);
  expect(requests).toEqual(["PUT", "GET"]);
  expect(saver.currentRevision).toBe("rev-1");

  saver.requestSave();
  await saved;
  expect(requests).toEqual(["PUT", "GET", "PUT"]);
  expect(saver.currentRevision).toBe("rev-5");
});

test("no envía PUT hasta que se pide un guardado explícito", async () => {
  const events: StateSaverEvent[] = [];
  let calls = 0;
  let savedEvent: StateSaverEvent | null = null;
  let resolveSaved = () => {};
  const saved = new Promise<void>((resolve) => {
    resolveSaved = resolve;
  });
  const fetchImpl = (async () => {
    calls++;
    return jsonResponse({ updatedAt: "rev-2" });
  }) as unknown as typeof fetch;
  const current = payload("p1");
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => current,
    onEvent: (event) => {
      events.push(event);
      if (event.type === "saved") {
        savedEvent = event;
        resolveSaved();
      }
    },
    fetchImpl,
  });

  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(calls).toBe(0);
  expect(events).toEqual([]);

  saver.requestSave();
  await saved;
  expect(calls).toBe(1);
  expect(savedEvent).toMatchObject({ type: "saved", payload: current });
});

test("llama a fetch con el receiver global para no romper window.fetch", async () => {
  const receivers: unknown[] = [];
  let resolveSaved = () => {};
  const saved = new Promise<void>((resolve) => {
    resolveSaved = resolve;
  });
  const fetchImpl = function (this: unknown) {
    receivers.push(this);
    return Promise.resolve(jsonResponse({ updatedAt: "rev-2" }));
  } as unknown as typeof fetch;
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      if (event.type === "saved") resolveSaved();
    },
    fetchImpl,
  });

  saver.requestSave();
  await saved;

  expect(receivers).toEqual([globalThis]);
});

test("propaga el contexto del formulario y conserva el último al coalescer", async () => {
  const events: StateSaverEvent[] = [];
  let current = payload("p1");
  let releaseFirst = (_response: Response) => {};
  const firstResponse = new Promise<Response>((resolve) => {
    releaseFirst = resolve;
  });
  let calls = 0;
  let resolveDone = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const fetchImpl = (async () => {
    calls++;
    if (calls === 1) return firstResponse;
    return jsonResponse({ updatedAt: "rev-3" });
  }) as unknown as typeof fetch;

  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => current,
    onEvent: (event) => {
      events.push(event);
      if (events.filter((e) => e.type === "saved").length === 2) resolveDone();
    },
    fetchImpl,
  });

  saver.requestSave("drawer");
  current = payload("p2");
  saver.requestSave("decreto");
  saver.requestSave("other");
  releaseFirst(jsonResponse({ updatedAt: "rev-2" }));
  await done;

  const saving = events.filter((e) => e.type === "saving");
  const saved = events.filter((e) => e.type === "saved");
  expect(saving.map((e) => e.context)).toEqual(["drawer", "other"]);
  expect(saved.map((e) => e.context)).toEqual(["drawer", "other"]);
  const tagOf = (event: StateSaverEvent) =>
    event.type === "saved"
      ? (event.payload.decreto as unknown as { tag: string }).tag
      : null;
  expect(tagOf(saved[0]!)).toBe("p1");
  expect(tagOf(saved[1]!)).toBe("p2");
});

test("un error conserva el contexto del formulario que guardaba", async () => {
  const events: StateSaverEvent[] = [];
  let resolveError = () => {};
  const error = new Promise<void>((resolve) => {
    resolveError = resolve;
  });
  const fetchImpl = (async () =>
    jsonResponse({ error: "Error interno" }, 500)) as unknown as typeof fetch;
  const saver = new StateSaver({
    initialRevision: "rev-1",
    getToken: () => "tok",
    getPayload: () => payload("p1"),
    onEvent: (event) => {
      events.push(event);
      if (event.type === "error") resolveError();
    },
    fetchImpl,
  });

  saver.requestSave("drawer");
  await error;

  expect(events[1]).toEqual({
    type: "error",
    message: "No se pudo guardar en el servidor.",
    context: "drawer",
  });
});
