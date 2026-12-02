import { CACHE_PREFIX } from "./cache-policy";

type Cleanup = () => void | Promise<void>;

const cleanups = new Set<Cleanup>();

/**
 * Registers work to run when a user signs out, such as clearing Firestore's
 * offline data. Returns a function that removes the registration.
 */
export function onClearUserData(cleanup: Cleanup): () => void {
  cleanups.add(cleanup);
  return () => {
    cleanups.delete(cleanup);
  };
}

/**
 * Deletes data saved in this browser for the signed-in user. Call it on sign
 * out, and before a different user signs in on the same device.
 *
 * The service worker never caches pages or API responses, so the cached app
 * files hold no user data. This clears the runtime cache anyway, in case a
 * future change caches something personal, and runs every registered cleanup.
 */
export async function clearCachedUserData(): Promise<void> {
  const tasks: Promise<unknown>[] = [...cleanups].map(async (cleanup) => cleanup());

  if (typeof caches !== "undefined") {
    tasks.push(
      caches.keys().then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                name.startsWith(CACHE_PREFIX) &&
                !name.startsWith(`${CACHE_PREFIX}precache-`),
            )
            .map((name) => caches.delete(name)),
        ),
      ),
    );
  }

  const results = await Promise.allSettled(tasks);
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length > 0) {
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      "Some saved user data could not be cleared.",
    );
  }
}
