import type {
  SaveContext,
  SavePayload,
  StateSaverEvent,
} from "@/lib/state/state-saver";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface SaveFlowView {
  status: SaveStatus;
  isDirty: boolean;
}

export interface SaveFlowHost {
  applyPayload(payload: SavePayload): void;
  showToast(message: string, type: "success" | "error"): void;
  redirectToLogin(): void;
  updateView(view: SaveFlowView): void;
}

/**
 * Payloads are immutable snapshots: unchanged parts keep their reference, so
 * comparing them by reference is both cheap and structural for our state.
 */
export function sameSavePayload(a: SavePayload, b: SavePayload): boolean {
  return (
    a.catalog === b.catalog &&
    a.masters === b.masters &&
    a.decreto === b.decreto
  );
}

/**
 * Owns the draft/saved/dirty state and the discard snapshots of the drawer
 * and decree modal. It is independent from React so every race around an
 * in-flight save can be unit tested.
 */
export class SaveFlow {
  private payload: SavePayload;
  private savedPayload: SavePayload;
  private status: SaveStatus = "idle";
  private drawerSnapshot: SavePayload | null = null;
  private decretoSnapshot: SavePayload["decreto"] | null = null;
  private inFlight: { context: SaveContext; payload: SavePayload } | null =
    null;
  private closedDuringDrawerSave: SavePayload | null = null;
  private closedDuringDecretoSave: SavePayload["decreto"] | null = null;
  private readonly host: SaveFlowHost;

  constructor(initial: SavePayload, host: SaveFlowHost) {
    this.payload = initial;
    this.savedPayload = initial;
    this.host = host;
  }

  get currentPayload(): SavePayload {
    return this.payload;
  }

  get isDirty(): boolean {
    return !sameSavePayload(this.payload, this.savedPayload);
  }

  get currentStatus(): SaveStatus {
    return this.status;
  }

  /** Keeps the flow aligned with the current React draft. */
  syncLocal(payload: SavePayload): void {
    this.payload = payload;
    this.emitView();
  }

  openDrawer(): void {
    if (this.drawerSnapshot === null) this.drawerSnapshot = this.payload;
    this.closedDuringDrawerSave = null;
  }

  openDecreto(): void {
    if (this.decretoSnapshot === null) {
      this.decretoSnapshot = this.payload.decreto;
    }
    this.closedDuringDecretoSave = null;
  }

  forgetDrawer(): void {
    this.drawerSnapshot = null;
    this.closedDuringDrawerSave = null;
  }

  /** Resolves the context of a manual save and keeps the sent payload. */
  prepareSave(
    explicitPayload?: SavePayload,
    forcedContext?: SaveContext,
  ): SaveContext {
    this.payload = explicitPayload ?? this.payload;
    if (forcedContext) return forcedContext;
    if (this.drawerSnapshot !== null) return "drawer";
    if (this.decretoSnapshot !== null) return "decreto";
    return "other";
  }

  /** "Guardar y Cerrar": clears the discard snapshot and reports if dirty. */
  prepareDecretoSaveAndClose(): boolean {
    this.decretoSnapshot = null;
    this.closedDuringDecretoSave = null;
    return this.isDirty;
  }

  closeDrawer(): void {
    const snapshot = this.drawerSnapshot;
    this.drawerSnapshot = null;
    if (this.status === "error") this.status = "idle";
    if (this.inFlight?.context === "drawer" && snapshot !== null) {
      // The active PUT already carries this form's submitted edits: discard
      // only edits made after submit, and keep the open snapshot as fallback
      // in case the save fails.
      this.closedDuringDrawerSave = snapshot;
      this.restore(this.inFlight.payload);
      return;
    }
    if (snapshot !== null && !sameSavePayload(snapshot, this.payload)) {
      this.restore(snapshot);
      return;
    }
    this.emitView();
  }

  closeDecretoModal(): void {
    const snapshot = this.decretoSnapshot;
    this.decretoSnapshot = null;
    if (this.status === "error") this.status = "idle";
    if (this.inFlight?.context === "decreto" && snapshot !== null) {
      this.closedDuringDecretoSave = snapshot;
      const submitted = this.inFlight.payload.decreto;
      if (submitted !== this.payload.decreto) {
        this.restore({ ...this.payload, decreto: submitted });
        return;
      }
      this.emitView();
      return;
    }
    if (snapshot !== null && snapshot !== this.payload.decreto) {
      this.restore({ ...this.payload, decreto: snapshot });
      return;
    }
    this.emitView();
  }

  handleEvent(event: StateSaverEvent): void {
    if (event.type === "saving") {
      this.inFlight = { context: event.context, payload: event.payload };
      this.status = "saving";
      this.emitView();
      return;
    }
    if (event.type === "saved") {
      const saved = event.payload;
      this.savedPayload = saved;
      this.inFlight = null;
      if (event.context === "drawer") {
        this.closedDuringDrawerSave = null;
        if (this.drawerSnapshot !== null) this.drawerSnapshot = saved;
      }
      if (event.context === "decreto") {
        this.closedDuringDecretoSave = null;
        if (this.decretoSnapshot !== null) {
          this.decretoSnapshot = saved.decreto;
        }
      }
      this.status = "saved";
      this.emitView();
      return;
    }
    if (event.type === "unauthorized") {
      this.inFlight = null;
      this.closedDuringDrawerSave = null;
      this.closedDuringDecretoSave = null;
      this.status = "idle";
      this.host.redirectToLogin();
      this.emitView();
      return;
    }
    if (event.type === "error") {
      this.inFlight = null;
      this.host.showToast(event.message, "error");
      if (event.context === "drawer" && this.closedDuringDrawerSave !== null) {
        const fallback = this.closedDuringDrawerSave;
        this.closedDuringDrawerSave = null;
        this.status = "idle";
        // The drawer only edits catalog and masters: revert its discarded
        // draft while preserving unrelated edits made while waiting.
        this.restore({
          ...this.payload,
          catalog: fallback.catalog,
          masters: fallback.masters,
        });
        return;
      }
      if (
        event.context === "decreto" &&
        this.closedDuringDecretoSave !== null
      ) {
        const fallback = this.closedDuringDecretoSave;
        this.closedDuringDecretoSave = null;
        this.status = "idle";
        this.restore({ ...this.payload, decreto: fallback });
        return;
      }
      this.status = "error";
      this.emitView();
      return;
    }
    // Conflict: the server state is authoritative. Open forms refresh their
    // discard snapshots so closing them cannot restore a stale draft.
    this.inFlight = null;
    this.closedDuringDrawerSave = null;
    this.closedDuringDecretoSave = null;
    const serverPayload = event.state;
    this.payload = serverPayload;
    this.savedPayload = serverPayload;
    if (this.drawerSnapshot !== null) this.drawerSnapshot = serverPayload;
    if (this.decretoSnapshot !== null) {
      this.decretoSnapshot = serverPayload.decreto;
    }
    this.host.applyPayload(serverPayload);
    this.status = "saved";
    this.emitView();
    this.host.showToast(
      "Otro cliente guardó cambios. Se recargó el estado.",
      "error",
    );
  }

  private restore(payload: SavePayload): void {
    this.payload = payload;
    this.host.applyPayload(payload);
    this.emitView();
  }

  private emitView(): void {
    this.host.updateView({ status: this.status, isDirty: this.isDirty });
  }
}
