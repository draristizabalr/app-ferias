import { describe, expect, it } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "../../../..");
const SRC = path.join(ROOT, "src");
const GLOBALS_CSS_PATH = path.join(SRC, "app", "globals.css");
const GLOBALS_CSS = readFileSync(GLOBALS_CSS_PATH, "utf8");

const TYPE_SCALE = [
  ["xs", "0.75rem"],
  ["sm", "0.875rem"],
  ["base", "1rem"],
  ["lg", "1.125rem"],
  ["xl", "1.25rem"],
  ["2xl", "1.5rem"],
  ["3xl", "1.875rem"],
] as const;

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") continue;
      files.push(...listSourceFiles(full));
      continue;
    }
    if (/\.(tsx?|css)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function findViolations(pattern: RegExp): string[] {
  const violations: string[] = [];
  for (const file of listSourceFiles(SRC)) {
    const content = readFileSync(file, "utf8");
    for (const match of content.matchAll(pattern)) {
      const line = content.slice(0, match.index).split("\n").length;
      violations.push(`${path.relative(ROOT, file)}:${line} → ${match[0]}`);
    }
  }
  return violations;
}

describe("regresión de tokens de diseño", () => {
  it("define la escala tipográfica 12-30 px en globals.css", () => {
    const css = stripCssComments(GLOBALS_CSS);
    for (const [token, value] of TYPE_SCALE) {
      expect(css).toContain(`--text-${token}: ${value};`);
    }
  });

  it("expone tokens unificados de radios y sombras", () => {
    const css = stripCssComments(GLOBALS_CSS);
    expect(css).toContain("--radius-control:");
    expect(css).toContain("--radius-surface:");
    expect(css).toContain("--shadow-surface:");
    expect(css).toContain("--shadow-raised:");
    expect(css).toContain("--shadow-overlay:");
  });

  it("no usa tamaños de texto arbitrarios ni radios/sombras heredados en componentes", () => {
    const fontViolations = findViolations(
      /\btext-\[\d+(?:\.\d+)?(?:px|rem|em)\]/g,
    );
    const radiusViolations = findViolations(
      /\brounded-(?:lg|md|xl|2xl|3xl)\b/g,
    );
    const shadowViolations = findViolations(/\bshadow-(?:sm|md|lg|xl|2xl)\b/g);
    expect([
      ...fontViolations,
      ...radiusViolations,
      ...shadowViolations,
    ]).toEqual([]);
  });

  it("no conserva estilos .dark ni el variant dark", () => {
    const css = stripCssComments(GLOBALS_CSS);
    expect(css).not.toMatch(/(?:^|[^\w-])\.dark\b/);
    expect(css).not.toContain("@custom-variant dark");
    expect(findViolations(/\bdark:/g)).toEqual([]);
  });

  it("neutraliza el movimiento con prefers-reduced-motion y motion-safe en componentes", () => {
    const css = stripCssComments(GLOBALS_CSS);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".loading-spinner::after");
    expect(css).toMatch(/animation:\s*none\s*!important/);
    expect(findViolations(/\bmotion-safe:/g).length).toBeGreaterThan(0);
  });
});
