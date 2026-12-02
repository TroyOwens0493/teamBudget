import { afterEach, describe, expect, it, vi } from "vitest";

import { clearCachedUserData, onClearUserData } from "./clear-user-data";

function fakeCaches(names: string[]) {
  const remaining = new Set(names);
  return {
    remaining,
    api: {
      keys: async () => [...remaining],
      delete: async (name: string) => remaining.delete(name),
    },
  };
}

const unregister: (() => void)[] = [];
afterEach(() => {
  unregister.splice(0).forEach((fn) => fn());
});

describe("clearCachedUserData", () => {
  it("deletes runtime caches but keeps the app files and other sites' caches", async () => {
    const fake = fakeCaches([
      "team-budget-precache-abc",
      "team-budget-runtime-abc",
      "some-other-cache",
    ]);
    vi.stubGlobal("caches", fake.api);

    await clearCachedUserData();

    expect([...fake.remaining].sort()).toEqual([
      "some-other-cache",
      "team-budget-precache-abc",
    ]);
  });

  it("runs registered cleanups, and stops running them after unregistering", async () => {
    const cleanup = vi.fn();
    const remove = onClearUserData(cleanup);

    await clearCachedUserData();
    remove();
    await clearCachedUserData();

    expect(cleanup).toHaveBeenCalledOnce();
  });

  it("still runs every cleanup when one fails, then reports the failure", async () => {
    const good = vi.fn();
    unregister.push(
      onClearUserData(() => {
        throw new Error("IndexedDB is locked");
      }),
      onClearUserData(good),
    );

    await expect(clearCachedUserData()).rejects.toThrow(/could not be cleared/);
    expect(good).toHaveBeenCalledOnce();
  });
});
