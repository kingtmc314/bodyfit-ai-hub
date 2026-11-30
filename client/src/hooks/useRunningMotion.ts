import { useLayoutEffect, useRef } from "react";

const DURATION_MS = 210;
const EASING = "cubic-bezier(0.23, 1, 0.32, 1)";

type InputMode = "none" | "pointer" | "keyboard";
type MotionOptions = {
  /** Targets existing DOM surfaces, never replacement/exit layers. */
  selector?: string;
  /** A new data source cancels motion; loading pages never trigger an entrance. */
  source?: unknown;
  /** Radix reveals a selected panel in a follow-up layout commit. Content is
   * immediate; only its enhancement waits one cancellable animation frame. */
  afterPresence?: boolean;
};

/** Deliberate state changes only: do not use chart data, hover, tooltip or clock
 * values as the token. No React state, timers, deferred filtering or data writes. */
export function useRunningMotion<T extends HTMLElement>(
  token: string | boolean,
  { selector, source, afterPresence = false }: MotionOptions = {}
) {
  const ref = useRef<T>(null);
  const controller = useRef<ReturnType<
    typeof createRunningMotionController
  > | null>(null);
  const previous = useRef({ token, source });

  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const motion = createRunningMotionController(host);
    controller.current = motion;
    return () => {
      motion.dispose();
      controller.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = { token, source };
    if (!Object.is(prior.source, source)) {
      controller.current?.cancel("source-change");
      return;
    }
    if (Object.is(prior.token, token)) return;
    const host = ref.current;
    if (!host) return;
    const enter = () => {
      const targets = selector
        ? Array.from(host.querySelectorAll<HTMLElement>(selector))
        : [host];
      controller.current?.enter(targets);
    };
    if (afterPresence) {
      const motion = controller.current;
      motion?.afterPresence(enter);
      return () => motion?.cancel("replaced");
    }
    enter();
  }, [token, source, selector, afterPresence]);

  return ref;
}

/** Exported for focused native-animation tests. The hook owns and disposes it. */
export function createRunningMotionController(host: HTMLElement) {
  const document = host.ownerDocument;
  const window = document.defaultView;
  let mode: InputMode = "none";
  let disposed = false;
  let pendingFrame: number | null = null;
  const active = new Map<HTMLElement, Animation>();
  const preference = window?.matchMedia?.("(prefers-reduced-motion: reduce)");
  host.dataset.motionInput = mode;

  const mark = (element: HTMLElement, state: string, reason: string) => {
    element.dataset.motionState = state;
    element.dataset.motionReason = reason;
  };
  const stop = (element: HTMLElement, reason: string) => {
    const animation = active.get(element);
    if (animation) {
      // Disconnect callbacks before cancellation so a superseded finish cannot
      // clear a newer animation or leave a rejected finished promise behind.
      animation.onfinish = null;
      animation.oncancel = null;
      animation.cancel();
      active.delete(element);
    }
    observer?.unobserve(element);
    mark(element, "idle", reason);
  };
  const cancel = (reason: string) => {
    if (reason === "source-change") {
      // A source's existing follow-up state reset is not another user action.
      // A fresh pointer event can re-enable motion for the next real change.
      mode = "none";
      host.dataset.motionInput = mode;
    }
    if (pendingFrame !== null) {
      window?.cancelAnimationFrame(pendingFrame);
      pendingFrame = null;
    }
    for (const element of Array.from(active.keys())) stop(element, reason);
  };
  const visible = (element: HTMLElement) => {
    if (
      !window ||
      document.hidden ||
      !element.isConnected ||
      element.closest('[hidden], [data-state="inactive"]')
    )
      return false;
    const bounds = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      bounds.width > 0 &&
      bounds.height > 0 &&
      bounds.bottom > 0 &&
      bounds.right > 0 &&
      bounds.top < window.innerHeight &&
      bounds.left < window.innerWidth
    );
  };
  const observer = window?.IntersectionObserver
    ? new window.IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting)
            stop(entry.target as HTMLElement, "offscreen");
        }
      })
    : null;
  const checkVisibility = () => {
    if (document.hidden) {
      cancel("offscreen");
      return;
    }
    for (const element of Array.from(active.keys())) {
      if (!visible(element)) stop(element, "offscreen");
    }
  };
  const pointer = () => {
    mode = "pointer";
    host.dataset.motionInput = mode;
  };
  const keyboard = () => {
    mode = "keyboard";
    host.dataset.motionInput = mode;
    cancel("keyboard");
  };
  const click = (event: MouseEvent) => {
    // Keyboard/assistive activation produces detail=0; a prior pointer event
    // must not make a later synthetic keyboard click look pointer-initiated.
    if (event.detail === 0) keyboard();
    else pointer();
  };
  const preferenceChange = () => {
    if (preference?.matches) cancel("reduced-motion");
  };
  document.addEventListener("pointerdown", pointer, true);
  document.addEventListener("mousedown", pointer, true);
  document.addEventListener("keydown", keyboard, true);
  document.addEventListener("click", click, true);
  document.addEventListener("scroll", checkVisibility, true);
  document.addEventListener("visibilitychange", checkVisibility);
  window?.addEventListener("resize", checkVisibility);
  if (preference?.addEventListener)
    preference.addEventListener("change", preferenceChange);
  else preference?.addListener?.(preferenceChange);

  return {
    cancel,
    afterPresence(enter: () => void) {
      cancel("replaced");
      if (disposed) return;
      // Keyboard/reduced motion must never even wait for a motion frame.
      if (
        mode !== "pointer" ||
        preference?.matches ||
        !window?.requestAnimationFrame
      ) {
        enter();
        return;
      }
      pendingFrame = window.requestAnimationFrame(() => {
        pendingFrame = null;
        enter();
      });
    },
    enter(targets: HTMLElement[]) {
      if (disposed) return;
      for (const element of Array.from(active.keys())) {
        if (!targets.includes(element)) stop(element, "replaced");
      }
      for (const element of targets) {
        const reason = preference?.matches
          ? "reduced-motion"
          : mode !== "pointer"
            ? mode
            : typeof element.animate !== "function"
              ? "unavailable"
              : !visible(element)
                ? "offscreen"
                : null;
        if (reason) {
          stop(element, reason);
          continue;
        }
        // Continue from the current visual pose during rapid updates rather
        // than flashing back to the start. Final data is already committed.
        const current = active.has(element)
          ? window?.getComputedStyle(element)
          : null;
        const from = current
          ? { opacity: current.opacity, transform: current.transform }
          : { opacity: "0.88", transform: "translateY(5px)" };
        stop(element, "replaced");
        try {
          const animation = element.animate(
            [from, { opacity: "1", transform: "translateY(0px)" }],
            { duration: DURATION_MS, easing: EASING, fill: "none" }
          );
          animation.id = "bodyfit-running-motion";
          active.set(element, animation);
          mark(element, "running", "pointer");
          observer?.observe(element);
          animation.onfinish = () => {
            if (active.get(element) !== animation) return;
            stop(element, "finished");
          };
          animation.oncancel = () => {
            if (active.get(element) !== animation) return;
            active.delete(element);
            observer?.unobserve(element);
            mark(element, "idle", "cancelled");
          };
        } catch {
          // WAAPI is enhancement-only. No initial CSS hiding or inline styles.
          stop(element, "unavailable");
        }
      }
    },
    dispose() {
      disposed = true;
      cancel("unmount");
      observer?.disconnect();
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("mousedown", pointer, true);
      document.removeEventListener("keydown", keyboard, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("scroll", checkVisibility, true);
      document.removeEventListener("visibilitychange", checkVisibility);
      window?.removeEventListener("resize", checkVisibility);
      if (preference?.removeEventListener)
        preference.removeEventListener("change", preferenceChange);
      else preference?.removeListener?.(preferenceChange);
    },
  };
}
