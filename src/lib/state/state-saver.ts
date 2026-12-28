import type { FeriaState } from "@/lib/feria/types";

export type SavePayload = {
  catalog: FeriaState["catalog"];
  masters: FeriaState["masters"];
  decreto: FeriaState["decreto"];
};

export type SaveContext = "drawer" | "decreto" | "other";

export type StateSaverEvent =
  | { type: "saving"; context: SaveContext; payload: SavePayload }
  | {
      type: "saved";
      updatedAt: string;
      payload: SavePayload;
      context: SaveContext;
    }
  | { type: "conflict"; state: SavePayload; updatedAt: string }
  | { type: "unauthorized" }
  | { type: "error"; message: string; context: SaveContext };

export interface StateSaverOptions {
  initialRevision: string;
  getToken: () => string | null;
  getPayload: () => SavePayload;
  onEvent: (event: StateSaverEvent) => void;
  fetchImpl?: typeof fetch;
  requestTimeoutMs?: number;
}

export const SAVE_ERROR_MESSAGE = "No se pudo guardar en el servidor.";
export const DEFAULT_REQUEST_TIMEOUT_MS = 15000;

/**
 * Sends state saves one at a time so an in-flight request is never aborted
 * after the server may have committed it. Changes that arrive while a save is
 * running are coalesced into the next request, sent with the revision returned
 * by the previous one. A 409 reloads the server state and its revision instead
 * of leaving the client stuck on a stale version.
 *
 * Each request carries the context of the form that triggered it; requests
 * coalesced while a save is running keep only the latest context so every
 * `saved`/`error` event describes the payload that was actually sent.
 */
export class StateSaver {
  private revision: string;
  private running = false;
  private pending = false;
  private stopped = false;
  private currentContext: SaveContext = "other";
  private pendingContext: SaveContext = "other";

  private readonly getToken: () => string | null;
  private readonly getPayload: () => SavePayload;
  private readonly onEvent: (event: StateSaverEvent) => void;
  private readonly fetchImpl: typeof fetch;
  private readonly requestTimeoutMs: number;

  constructor(options: StateSaverOptions) {
    this.revision = options.initialRevision;
    this.getToken = options.getToken;
    this.getPayload = options.getPayload;
    this.onEvent = options.onEvent;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.requestTimeoutMs =
      options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }

  get currentRevision(): string {
    return this.revision;
  }

  requestSave(context: SaveContext = "other"): void {
    if (this.stopped) return;
    if (this.running) {
      this.pending = true;
      this.pendingContext = context;
      return;
    }
    this.currentContext = context;
    this.pendingContext = context;
    void this.flush();
  }

  private async flush(): Promise<void> {
    this.running = true;
    let context = this.currentContext;
    try {
      do {
        this.pending = false;
        context = this.currentContext;
        await this.saveOnce(context);
        this.currentContext = this.pendingContext;
      } while (this.pending && !this.stopped);
    } catch {
      this.reportError(context);
    } finally {
      this.running = false;
    }
  }

  private async fetchWithTimeout(
    input: string,
    init: RequestInit,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.requestTimeoutMs);
    try {
      // Call fetch through the global receiver: browsers reject `window.fetch`
      // invoked with a class instance as `this` (TypeError: Illegal invocation).
      return await this.fetchImpl.call(globalThis, input, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async parseJson<T>(response: Response): Promise<T | null> {
    try {
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }

  private async saveOnce(context: SaveContext): Promise<void> {
    const token = this.getToken();
    if (!token) {
      this.stopped = true;
      this.onEvent({ type: "unauthorized" });
      return;
    }
    const payload = this.getPayload();
    this.onEvent({ type: "saving", context, payload });
    let response: Response;
    try {
      response = await this.fetchWithTimeout("/api/state", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "If-Match": this.revision,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      this.reportError(context);
      return;
    }
    if (response.status === 401) {
      this.stopped = true;
      this.onEvent({ type: "unauthorized" });
      return;
    }
    if (response.status === 409) {
      await this.recoverFromConflict(token, context);
      return;
    }
    if (!response.ok) {
      this.reportError(context);
      return;
    }
    const saved = await this.parseJson<{ updatedAt: string }>(response);
    if (!saved || typeof saved.updatedAt !== "string") {
      this.reportError(context);
      return;
    }
    this.revision = saved.updatedAt;
    this.onEvent({
      type: "saved",
      updatedAt: saved.updatedAt,
      payload,
      context,
    });
  }

  private async recoverFromConflict(
    token: string,
    context: SaveContext,
  ): Promise<void> {
    this.pending = false;
    let response: Response;
    try {
      response = await this.fetchWithTimeout("/api/state", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    } catch {
      this.reportError(context);
      return;
    }
    if (response.status === 401) {
      this.stopped = true;
      this.onEvent({ type: "unauthorized" });
      return;
    }
    if (!response.ok) {
      this.reportError(context);
      return;
    }
    const data = await this.parseJson<SavePayload & { updatedAt: string }>(
      response,
    );
    if (!data || typeof data.updatedAt !== "string") {
      this.reportError(context);
      return;
    }
    this.revision = data.updatedAt;
    this.onEvent({
      type: "conflict",
      state: {
        catalog: data.catalog,
        masters: data.masters,
        decreto: data.decreto,
      },
      updatedAt: data.updatedAt,
    });
  }

  private reportError(context: SaveContext): void {
    this.onEvent({ type: "error", message: SAVE_ERROR_MESSAGE, context });
  }
}
