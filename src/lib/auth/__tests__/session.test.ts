import { afterEach, describe, expect, it } from "bun:test";
import {
  AUTH_TOKEN_STORAGE_KEY,
  clearStoredToken,
  getStoredToken,
  storeToken,
} from "@/lib/auth/session";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

afterEach(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, "window", originalWindow);
  } else {
    delete (globalThis as { window?: unknown }).window;
  }
});

describe("sesión en sessionStorage", () => {
  it("sin window devuelve null y no falla al limpiar o guardar", () => {
    expect(getStoredToken()).toBeNull();
    expect(storeToken("token")).toBe(false);
    expect(() => clearStoredToken()).not.toThrow();
  });

  it("guarda, lee y limpia el JWT bajo la clave feria_auth_token", () => {
    const storage = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, value: string) => {
            storage.set(key, value);
          },
          removeItem: (key: string) => {
            storage.delete(key);
          },
        },
      },
    });

    expect(AUTH_TOKEN_STORAGE_KEY).toBe("feria_auth_token");
    expect(storeToken("jwt.de.prueba")).toBe(true);
    expect(storage.get("feria_auth_token")).toBe("jwt.de.prueba");
    expect(getStoredToken()).toBe("jwt.de.prueba");
    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });
});
