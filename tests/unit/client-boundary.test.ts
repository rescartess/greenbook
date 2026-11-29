import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A page made on the server can't read a plain value (a number, a text, a helper) that lives in a
 * "use client" file: on the server it is only a pointer to the browser's copy. Doing sums with it
 * crashes the page. Found 30 Nov 2026: the break page added BREAK_MS (from the browser-only
 * BreakScreen file) to a time and failed with "Invalid time value" for every student.
 * This test reads the source and fails if a server file imports such a value again.
 */
const ROOT = process.cwd();
const FOLDERS = ["app", "core", "features"];

/** Values that are only handed on to the browser untouched, which is safe. */
const PASSED_THROUGH = new Set(["THEME_SCRIPT"]);

function sourceFiles(): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out[path] = readFileSync(path, "utf8");
    }
  };
  for (const folder of FOLDERS) walk(join(ROOT, folder));
  return out;
}

const src = sourceFiles();
const isClient = (file: string) => /^\s*["']use client["']/.test(src[file].replace(/^(\s*\/\/.*\n|\s*\/\*[\s\S]*?\*\/\s*)*/, ""));

/** Plain values a browser-only file exports: camelCase helpers and ALL_CAPS constants (not components, not hooks). */
function plainExports(file: string): string[] {
  return [...src[file].matchAll(/export\s+(?:const|let|function|async function)\s+([A-Za-z0-9_]+)/g)]
    .map((m) => m[1])
    .filter((n) => (/^[a-z]/.test(n) && !/^use[A-Z]/.test(n)) || /^[A-Z0-9_]+$/.test(n));
}

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  return [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((c) => src[c] !== undefined) ?? null;
}

/** The browser-only file a name really comes from, following index files that pass it on. */
function clientOrigin(file: string, name: string, seen = new Set<string>()): string | null {
  if (seen.has(file)) return null;
  seen.add(file);
  if (isClient(file)) return plainExports(file).includes(name) ? file : null;
  for (const m of src[file].matchAll(/export\s+(?:\{([^}]*)\}|\*)\s+from\s+["']([^"']+)["']/g)) {
    const target = resolveImport(file, m[2]);
    if (!target) continue;
    const passesIt = !m[1] || m[1].split(",").some((s) => s.trim().split(/\s+as\s+/).pop() === name);
    const found = passesIt ? clientOrigin(target, name, seen) : null;
    if (found) return found;
  }
  return null;
}

describe("server and browser files", () => {
  it("server files never import a plain value from a browser-only file", () => {
    const problems: string[] = [];
    for (const file of Object.keys(src)) {
      if (isClient(file)) continue;
      for (const m of src[file].matchAll(/import\s+(?!type\b)(?:[A-Za-z0-9_]+\s*,\s*)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g)) {
        const target = resolveImport(file, m[2]);
        if (!target) continue;
        for (const raw of m[1].split(",")) {
          const part = raw.trim();
          if (!part || part.startsWith("type ")) continue;
          const name = part.split(/\s+as\s+/)[0];
          if (PASSED_THROUGH.has(name)) continue;
          const origin = clientOrigin(target, name);
          if (origin) problems.push(`${file.replace(`${ROOT}/`, "")} imports ${name} from ${origin.replace(`${ROOT}/`, "")}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
