import { useEffect, useRef, useState } from "react";

export function AmbientField({ intensity = 1 }: { intensity?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return;
    if (!("gpu" in navigator) || !navigator.gpu) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let active = true;
    let stopLoop: (() => void) | undefined;
    let disposeGpu: (() => void) | undefined;

    const targetMouse = { x: 0.5, y: 0.35 };
    const currentMouse = { x: 0.5, y: 0.35 };
    let targetScroll = 0;
    let currentScroll = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetMouse.x = Math.min(1, Math.max(0, e.clientX / w));
      targetMouse.y = Math.min(1, Math.max(0, e.clientY / h));
    };

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    async function boot() {
      try {
        const [{ init, surface, effect, clock, frame, frameLoop }, shaderMod] = await Promise.all([
          import("vgpu"),
          import("../shaders/ambient-aurora.wgsl"),
        ]);
        if (!active || !canvasRef.current) return;

        const gpu = await init();
        if (!active) {
          gpu.dispose();
          return;
        }
        disposeGpu = () => gpu.dispose();

        const canvasSurface = surface(gpu, canvasRef.current, {
          dpr: [1, 1.5],
          alphaMode: "opaque",
          clearColor: [0.012, 0.016, 0.027, 1],
        });

        const aurora = effect(gpu, shaderMod.default, {
          set: {
            params: {
              resolution: [canvasSurface.size[0], canvasSurface.size[1]],
              mouse: [currentMouse.x, currentMouse.y],
              time: 0,
              scroll: 0,
              intensity: intensityRef.current,
              _pad: 0,
            },
          },
        });

        const unsubscribeResize = canvasSurface.onResize((ev) => {
          aurora.set({ params: { resolution: [ev.width, ev.height] } });
        });

        if (reducedMotion) {
          frame(gpu, (f) => {
            f.pass(canvasSurface, aurora);
          });
          setReady(true);
          disposeGpu = () => {
            unsubscribeResize();
            aurora.dispose();
            canvasSurface.dispose();
            gpu.dispose();
          };
          return;
        }

        const gpuClock = clock(gpu);
        const loop = frameLoop(
          gpu,
          (f) => {
            if (document.hidden) return;
            currentMouse.x += (targetMouse.x - currentMouse.x) * 0.065;
            currentMouse.y += (targetMouse.y - currentMouse.y) * 0.065;
            currentScroll += (targetScroll - currentScroll) * 0.08;

            aurora.set({
              params: {
                resolution: [canvasSurface.size[0], canvasSurface.size[1]],
                mouse: [currentMouse.x, currentMouse.y],
                time: gpuClock.time,
                scroll: currentScroll,
                intensity: intensityRef.current,
              },
            });
            f.pass(canvasSurface, aurora);
          },
          { fps: 60 },
        );

        stopLoop = () => loop.stop();
        disposeGpu = () => {
          loop.stop();
          unsubscribeResize();
          aurora.dispose();
          canvasSurface.dispose();
          gpu.dispose();
        };
        setReady(true);
      } catch {
        // Graceful fallback to CSS ambient atmosphere when WebGPU adapter is unavailable.
      }
    }

    void boot();

    return () => {
      active = false;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      stopLoop?.();
      disposeGpu?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="ambient-field"
      data-gpu-ready={ready ? "true" : "false"}
      aria-hidden="true"
    />
  );
}
