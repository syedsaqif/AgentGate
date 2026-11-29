import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

type RevealOptions = {
  threshold?: number;
  rootMargin?: string;
  stagger?: boolean;
};

export function useReveal<T extends HTMLElement = HTMLElement>(options: RevealOptions = {}) {
  const ref = useRef<T>(null);
  const { threshold = 0.12, rootMargin = "0px 0px -40px 0px", stagger = false } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduced || typeof IntersectionObserver === "undefined") {
      el.classList.add("reveal-visible");
      return;
    }

    const rect = el.getBoundingClientRect();
    const alreadyInView = rect.height > 0 && rect.top < window.innerHeight * 0.94;
    if (alreadyInView) {
      el.classList.add("reveal-visible");
      if (stagger) el.classList.add("reveal-stagger");
      return;
    }

    el.classList.add("reveal-hidden");
    if (stagger) el.classList.add("reveal-stagger");

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.remove("reveal-hidden");
          el.classList.add("reveal-visible");
          observer.disconnect();
        }
      },
      { threshold, rootMargin },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, rootMargin, stagger]);

  return ref;
}

export function usePointerSpotlight<T extends HTMLElement = HTMLElement>() {
  const onPointerMove = useCallback((event: ReactPointerEvent<T>) => {
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty("--mx", `${(px * 100).toFixed(2)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(2)}%`);
    el.style.setProperty("--reflection", `${(px * 6 - 3).toFixed(2)}px`);
    el.style.setProperty("--tilt-x", `${((0.5 - py) * 3.2).toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${((px - 0.5) * 3.6).toFixed(2)}deg`);
  }, []);

  const onPointerLeave = useCallback((event: ReactPointerEvent<T>) => {
    const el = event.currentTarget;
    el.style.removeProperty("--mx");
    el.style.removeProperty("--my");
    el.style.removeProperty("--reflection");
    el.style.removeProperty("--tilt-x");
    el.style.removeProperty("--tilt-y");
  }, []);

  return { onPointerMove, onPointerLeave };
}
