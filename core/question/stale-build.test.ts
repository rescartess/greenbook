import { describe, expect, it } from "vitest";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { recoverFromStaleBuild, takePending, type StaleBuildEnv } from "./stale-build";

/** A pretend browser: storage in memory, a clock we set, and a count of reloads. */
function fakeBrowser(start = 1_000_000) {
  const data = new Map<string, string>();
  const state = { reloads: 0, time: start };
  const env: StaleBuildEnv = {
    storage: {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    },
    reload: () => void (state.reloads += 1),
    now: () => state.time,
  };
  return { env, state };
}

const stale = () => new UnrecognizedActionError('Server Action "abc" was not found on the server.');

describe("a new version published while a test is open", () => {
  it("keeps the answer that couldn't be saved and loads the new version", () => {
    const { env, state } = fakeBrowser();
    const answer = { questionId: "q1", response: { answer: "B", marked: false, eliminated: [] } };
    expect(recoverFromStaleBuild(stale(), { key: "module-1", value: answer }, env)).toBe(true);
    expect(state.reloads).toBe(1);
    // After the reload the test screen picks the answer up again, once.
    expect(takePending("module-1", env)).toEqual(answer);
    expect(takePending("module-1", env)).toBeNull();
  });

  it("leaves ordinary trouble (no connection) to the usual retry message", () => {
    const { env, state } = fakeBrowser();
    expect(recoverFromStaleBuild(new TypeError("Failed to fetch"), { key: "module-1", value: 1 }, env)).toBe(false);
    expect(state.reloads).toBe(0);
    expect(takePending("module-1", env)).toBeNull();
  });

  it("doesn't reload in a loop if the first reload didn't help", () => {
    const { env, state } = fakeBrowser();
    expect(recoverFromStaleBuild(stale(), undefined, env)).toBe(true);
    state.time += 5_000;
    expect(recoverFromStaleBuild(stale(), undefined, env)).toBe(false);
    state.time += 60_000;
    expect(recoverFromStaleBuild(stale(), undefined, env)).toBe(true);
    expect(state.reloads).toBe(2);
  });

  it("does nothing on the server or when storage is switched off", () => {
    expect(recoverFromStaleBuild(stale(), undefined, null)).toBe(false);
    expect(takePending("x", null)).toBeNull();
  });
});
