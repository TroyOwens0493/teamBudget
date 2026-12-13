import { useEffect } from "react";
import { useRevalidator } from "react-router";

/**
 * Reloads the route's loader data on an interval while the tab is visible,
 * and when the user comes back to the tab. This shows bank updates that a
 * webhook saved on the server without a full page reload.
 */
export function useAutoRevalidate(intervalMs: number, enabled = true): void {
  const { revalidate, state } = useRevalidator();

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const refresh = () => {
      if (document.visibilityState === "visible" && state === "idle") {
        void revalidate();
      }
    };
    const timer = window.setInterval(refresh, intervalMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, intervalMs, revalidate, state]);
}
