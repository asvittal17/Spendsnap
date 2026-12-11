import { useEffect, useRef } from "react";

/**
 * Calls `fn` now and then every `intervalMs` while the tab is visible.
 * Used so requests created from Claude show up in the dashboard live during a demo.
 */
export function usePolling(fn: () => void | Promise<void>, intervalMs: number, deps: unknown[] = []) {
  const saved = useRef(fn);
  saved.current = fn;

  useEffect(() => {
    let stopped = false;
    const tick = () => {
      if (!stopped && document.visibilityState === "visible") void saved.current();
    };
    tick();
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, ...deps]);
}
