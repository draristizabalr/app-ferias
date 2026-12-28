import { expect, test } from "bun:test";
import { SaveFlow, type SaveFlowView } from "@/lib/state/save-flow";
import type { SavePayload } from "@/lib/state/state-saver";

function payload(tag: string): SavePayload {
  return {
    catalog: [{ tag }] as unknown as SavePayload["catalog"],
    masters: [{ id: tag }] as unknown as SavePayload["masters"],
    decreto: { numero: tag } as unknown as SavePayload["decreto"],
  };
}

function setup(initial: SavePayload) {
  const applied: SavePayload[] = [];
  const views: SaveFlowView[] = [];
  const toasts: Array<{ message: string; type: "success" | "error" }> = [];
  let redirects = 0;
  const flow = new SaveFlow(initial, {
    applyPayload: (next) => applied.push(next),
    showToast: (message, type) => toasts.push({ message, type }),
    redirectToLogin: () => {
      redirects++;
    },
    updateView: (view) => views.push(view),
  });
  return {
    flow,
    applied,
    views,
    toasts,
    redirects: () => redirects,
    lastView: () => views[views.length - 1],
    lastApplied: () => applied[applied.length - 1],
  };
}

test("cerrar el drawer sin guardar restaura el snapshot", () => {
  const initial = payload("A");
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(payload("B"));
  expect(ctx.flow.isDirty).toBe(true);

  ctx.flow.closeDrawer();

  expect(ctx.lastApplied()).toBe(initial);
  expect(ctx.flow.isDirty).toBe(false);
  expect(ctx.lastView()).toEqual({ status: "idle", isDirty: false });
});

test("cerrar durante un guardado ajeno descarta el borrador de inmediato", () => {
  const initial = payload("A");
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.handleEvent({ type: "saving", context: "other", payload: initial });
  ctx.flow.syncLocal(payload("B"));

  ctx.flow.closeDrawer();

  expect(ctx.lastApplied()).toBe(initial);
  expect(ctx.flow.isDirty).toBe(false);
  expect(ctx.lastView()).toEqual({ status: "saving", isDirty: false });

  ctx.flow.handleEvent({
    type: "saved",
    context: "other",
    payload: initial,
    updatedAt: "rev-2",
  });
  expect(ctx.lastView()).toEqual({ status: "saved", isDirty: false });
});

test("cerrar durante el guardado propio descarta solo ediciones posteriores al submit", () => {
  const initial = payload("A");
  const submitted = payload("B");
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(submitted);
  expect(ctx.flow.prepareSave()).toBe("drawer");
  ctx.flow.handleEvent({
    type: "saving",
    context: "drawer",
    payload: submitted,
  });
  ctx.flow.syncLocal(payload("C"));

  ctx.flow.closeDrawer();

  expect(ctx.lastApplied()).toBe(submitted);
  expect(ctx.lastView()).toEqual({ status: "saving", isDirty: true });

  ctx.flow.handleEvent({
    type: "saved",
    context: "drawer",
    payload: submitted,
    updatedAt: "rev-2",
  });
  expect(ctx.lastView()).toEqual({ status: "saved", isDirty: false });
});

test("si falla el guardado propio tras cerrar, vuelve al snapshot y limpia el error", () => {
  const initial = payload("A");
  const submitted = { ...initial, masters: payload("B").masters };
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(submitted);
  ctx.flow.prepareSave();
  ctx.flow.handleEvent({
    type: "saving",
    context: "drawer",
    payload: submitted,
  });
  ctx.flow.syncLocal(payload("C"));
  ctx.flow.closeDrawer();

  ctx.flow.handleEvent({
    type: "error",
    context: "drawer",
    message: "No se pudo guardar en el servidor.",
  });

  const restored = ctx.lastApplied();
  expect(restored.catalog).toBe(initial.catalog);
  expect(restored.masters).toBe(initial.masters);
  expect(restored.decreto).toBe(initial.decreto);
  expect(ctx.lastView()).toEqual({ status: "idle", isDirty: false });
  expect(ctx.toasts).toEqual([
    { message: "No se pudo guardar en el servidor.", type: "error" },
  ]);
});

test("si falla el guardado del drawer tras cerrar, revierte el drawer y conserva ediciones ajenas", () => {
  const initial = payload("A");
  const submitted = { ...initial, masters: payload("B").masters };
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(submitted);
  ctx.flow.prepareSave();
  ctx.flow.handleEvent({
    type: "saving",
    context: "drawer",
    payload: submitted,
  });
  ctx.flow.closeDrawer();
  const editedDecreto = payload("D").decreto;
  ctx.flow.syncLocal({ ...submitted, decreto: editedDecreto });

  ctx.flow.handleEvent({
    type: "error",
    context: "drawer",
    message: "No se pudo guardar en el servidor.",
  });

  const restored = ctx.lastApplied();
  expect(restored.catalog).toBe(initial.catalog);
  expect(restored.masters).toBe(initial.masters);
  expect(restored.decreto).toBe(editedDecreto);
  expect(ctx.lastView()).toEqual({ status: "idle", isDirty: true });
});

test("un guardado iniciado antes de abrir el drawer no pisa su snapshot", () => {
  const initial = payload("S");
  const local = payload("A");
  const ctx = setup(initial);
  ctx.flow.syncLocal(local);
  ctx.flow.handleEvent({ type: "saving", context: "other", payload: initial });
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(payload("B"));

  ctx.flow.handleEvent({
    type: "saved",
    context: "other",
    payload: initial,
    updatedAt: "rev-2",
  });
  ctx.flow.closeDrawer();

  expect(ctx.lastApplied()).toBe(local);
  expect(ctx.flow.isDirty).toBe(true);
});

test("un guardado del header con el drawer abierto avanza el snapshot", () => {
  const initial = payload("A");
  const saved = payload("B");
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(saved);
  expect(ctx.flow.prepareSave()).toBe("drawer");
  ctx.flow.handleEvent({ type: "saving", context: "drawer", payload: saved });
  ctx.flow.handleEvent({
    type: "saved",
    context: "drawer",
    payload: saved,
    updatedAt: "rev-2",
  });
  ctx.flow.syncLocal(payload("C"));

  ctx.flow.closeDrawer();

  expect(ctx.lastApplied()).toBe(saved);
  expect(ctx.flow.isDirty).toBe(false);
});

test("cerrar el modal del decreto restaura solo el decreto y conserva el resto", () => {
  const initial = payload("A");
  const ctx = setup(initial);
  ctx.flow.openDecreto();
  const editedDecreto = payload("D2");
  const editedBoth: SavePayload = {
    ...initial,
    masters: payload("M2").masters,
    decreto: editedDecreto.decreto,
  };
  ctx.flow.syncLocal(editedBoth);

  ctx.flow.closeDecretoModal();

  const restored = ctx.lastApplied();
  expect(restored.decreto).toBe(initial.decreto);
  expect(restored.masters).toBe(editedBoth.masters);
  expect(ctx.flow.isDirty).toBe(true);
});

test("descartar tras un error limpia el estado de error obsoleto", () => {
  const initial = payload("A");
  const submitted = payload("B");
  const ctx = setup(initial);
  ctx.flow.openDrawer();
  ctx.flow.syncLocal(submitted);
  ctx.flow.prepareSave();
  ctx.flow.handleEvent({
    type: "saving",
    context: "drawer",
    payload: submitted,
  });
  ctx.flow.handleEvent({
    type: "error",
    context: "drawer",
    message: "No se pudo guardar en el servidor.",
  });
  expect(ctx.lastView()).toEqual({ status: "error", isDirty: true });

  ctx.flow.closeDrawer();

  expect(ctx.lastApplied()).toBe(initial);
  expect(ctx.lastView()).toEqual({ status: "idle", isDirty: false });
});

test("un conflicto actualiza el snapshot del decreto abierto", () => {
  const initial = payload("A");
  const server = payload("S");
  const ctx = setup(initial);
  ctx.flow.openDecreto();
  ctx.flow.syncLocal(payload("B"));

  ctx.flow.handleEvent({
    type: "conflict",
    state: server,
    updatedAt: "rev-9",
  });

  expect(ctx.lastApplied()).toBe(server);
  expect(ctx.flow.isDirty).toBe(false);
  expect(ctx.lastView()).toEqual({ status: "saved", isDirty: false });

  ctx.flow.closeDecretoModal();
  expect(ctx.flow.currentPayload.decreto).toBe(server.decreto);
  expect(ctx.lastApplied()).toBe(server);
});

test("Guardar y Cerrar del decreto devuelve suciedad y limpia el snapshot", () => {
  const initial = payload("A");
  const ctx = setup(initial);
  ctx.flow.openDecreto();
  expect(ctx.flow.prepareDecretoSaveAndClose()).toBe(false);

  const edited = payload("B");
  ctx.flow.openDecreto();
  ctx.flow.syncLocal(edited);
  expect(ctx.flow.prepareDecretoSaveAndClose()).toBe(true);
  expect(ctx.flow.prepareSave(undefined, "decreto")).toBe("decreto");
  ctx.flow.closeDecretoModal();
  expect(ctx.lastApplied()).toBeUndefined();
});

test("una sesión vencida redirige y vuelve el estado a idle", () => {
  const ctx = setup(payload("A"));
  ctx.flow.handleEvent({ type: "unauthorized" });
  expect(ctx.redirects()).toBe(1);
  expect(ctx.lastView()).toEqual({ status: "idle", isDirty: false });
});
