import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ExerciseMotionSpec, MotionPose } from "@shared/exerciseMotion";
import { getMotionPose } from "@shared/exerciseMotion";
import type { createExerciseAnatomyScene } from "@/lib/exerciseAnatomyScene";

type AnatomyScene = ReturnType<typeof createExerciseAnatomyScene>;
export type AnatomyView = "front" | "back" | "three-quarter";
/** No canvas probing on unsupported browsers or SSR. The SVG remains a usable fallback. */
export const supportsExercise3D = () => typeof window !== "undefined" && typeof window.WebGL2RenderingContext !== "undefined";

// All cards use one short-lived renderer, never a WebGL context or animation per card.
const thumbnailCache = new Map<string, Promise<string | null>>();
let thumbnailQueue: Promise<unknown> = Promise.resolve();
let thumbnailRenderer: import("three").WebGLRenderer | undefined;
let thumbnailIdle: ReturnType<typeof setTimeout> | undefined;
export function getAnatomyThumbnail(spec: ExerciseMotionSpec): Promise<string | null> {
  const existing = thumbnailCache.get(spec.id);
  if (existing) return existing;
  const result = thumbnailQueue.then(async () => {
    let model: AnatomyScene | undefined;
    try {
      const [THREE, { createExerciseAnatomyScene }] = await Promise.all([import("three"), import("@/lib/exerciseAnatomyScene")]);
      if (thumbnailIdle) clearTimeout(thumbnailIdle);
      if (!thumbnailRenderer) {
        thumbnailRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: "low-power" });
        thumbnailRenderer.setPixelRatio(1);
        thumbnailRenderer.setSize(480, 398);
        thumbnailRenderer.outputColorSpace = THREE.SRGBColorSpace;
        thumbnailRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        thumbnailRenderer.toneMappingExposure = 0.95;
      }
      model = createExerciseAnatomyScene(spec, false);
      model.update(getMotionPose(spec.id, 0));
      model.resize(480, 398);
      thumbnailRenderer.render(model.scene, model.camera);
      return thumbnailRenderer.domElement.toDataURL("image/png");
    } catch {
      return null;
    } finally {
      model?.dispose();
      thumbnailIdle = setTimeout(() => {
        thumbnailRenderer?.dispose();
        thumbnailRenderer?.forceContextLoss();
        thumbnailRenderer = undefined;
        thumbnailIdle = undefined;
      }, 500);
    }
  });
  thumbnailQueue = result;
  thumbnailCache.set(spec.id, result);
  return result;
}

export function ExerciseAnatomyThumbnail({ spec, zh, children }: { spec: ExerciseMotionSpec; zh: boolean; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [cached, setImage] = useState<{ id: string; url: string } | null>(null);
  const image = cached?.id === spec.id ? cached.url : null;
  useEffect(() => {
    if (!supportsExercise3D()) return;
    let disposed = false;
    const load = () => { void getAnatomyThumbnail(spec).then(url => { if (!disposed && url) setImage({ id: spec.id, url }); }); };
    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); load(); }
      }, { rootMargin: "120px" });
      if (host.current) observer.observe(host.current);
    } else load();
    return () => { disposed = true; observer?.disconnect(); };
  }, [spec.id]);
  return <div ref={host} className="h-full w-full" data-anatomy-thumbnail={image ? "3d" : "fallback"}>
    {image ? <img src={image} alt={`${zh ? spec.nameZh : spec.name} — ${zh ? "灰白立體人體與匹配器械（靜態示意）" : "Gray-white 3D human and matching machine (static schematic)"}`} width={320} height={265} className="block h-auto w-full" style={{ aspectRatio: "320 / 265" }} draggable={false} /> : children}
  </div>;
}

/** Uses the parent's one playback clock: no second RAF, no hidden-time catch-up. */
export default function ExerciseAnatomyView({ spec, pose, phase, view, zoom = 1, zh, onReady, children }: {
  spec: ExerciseMotionSpec; pose: MotionPose; phase: number; view: AnatomyView; zoom?: number; zh: boolean;
  onReady: (ready: boolean) => void; children: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<AnatomyScene | null>(null);
  const renderRef = useRef<(() => void) | null>(null);
  const currentPose = useRef(pose); currentPose.current = pose;
  const currentView = useRef(view); currentView.current = view;
  const currentZoom = useRef(zoom); currentZoom.current = zoom;
  const [ready, setReady] = useState(false);
  const currentLabel = useRef(zh); currentLabel.current = zh;
  useEffect(() => {
    if (!supportsExercise3D()) return;
    let cancelled = false;
    let renderer: import("three").WebGLRenderer | undefined;
    let model: AnatomyScene | undefined;
    let observer: ResizeObserver | undefined;
    let canvas: HTMLCanvasElement | undefined;
    let down = false, x = 0;
    const draw = () => { if (!cancelled && renderer && model) renderer.render(model.scene, model.camera); };
    const onDown = (event: PointerEvent) => { down = true; x = event.clientX; canvas?.setPointerCapture?.(event.pointerId); };
    const onMove = (event: PointerEvent) => { if (!down) return; model?.rotate((event.clientX - x) * .008); x = event.clientX; draw(); };
    const onUp = () => { down = false; };
    const cleanup = () => {
      observer?.disconnect();
      canvas?.removeEventListener("pointerdown", onDown); canvas?.removeEventListener("pointermove", onMove);
      canvas?.removeEventListener("pointerup", onUp); canvas?.removeEventListener("pointercancel", onUp);
      canvas?.removeEventListener("webglcontextlost", lost);
      model?.dispose(); renderer?.dispose(); renderer?.forceContextLoss(); canvas?.remove();
      model = undefined; renderer = undefined; sceneRef.current = null; renderRef.current = null;
    };
    const lost = (event: Event) => { event.preventDefault(); cleanup(); if (!cancelled) { setReady(false); onReady(false); } };
    void (async () => {
      try {
        const [THREE, { createExerciseAnatomyScene }] = await Promise.all([import("three"), import("@/lib/exerciseAnatomyScene")]);
        if (cancelled || !host.current) return;
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
        canvas = renderer.domElement; canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `${currentLabel.current ? spec.nameZh : spec.name} — ${currentLabel.current ? "可拖動旋轉的立體解剖動作示意" : "Draggable 3D anatomical motion schematic"}`);
        canvas.style.width = "100%"; canvas.style.height = "100%"; canvas.style.touchAction = "pan-y";
        model = createExerciseAnatomyScene(spec, true); model.camera.zoom = currentZoom.current; model.camera.updateProjectionMatrix?.(); model.setView(currentView.current); model.update(currentPose.current);
        host.current.appendChild(canvas); sceneRef.current = model; renderRef.current = draw;
        const resize = () => {
          if (cancelled || !host.current || !renderer || !model) return;
          const width = host.current.clientWidth || 320, height = host.current.clientHeight || 340;
          renderer.setSize(width, height, false); model.resize(width, height); draw();
        };
        observer = new ResizeObserver(resize); observer.observe(host.current); resize();
        canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("pointermove", onMove);
        canvas.addEventListener("pointerup", onUp); canvas.addEventListener("pointercancel", onUp); canvas.addEventListener("webglcontextlost", lost);
        setReady(true); onReady(true);
      } catch {
        cleanup(); if (!cancelled) { setReady(false); onReady(false); }
      }
    })();
    return () => { cancelled = true; cleanup(); };
  }, [spec.id, onReady]);
  useEffect(() => { sceneRef.current?.update(pose); renderRef.current?.(); }, [pose]);
  useEffect(() => { sceneRef.current?.setView(view); renderRef.current?.(); }, [view]);
  useEffect(() => { if (sceneRef.current) { sceneRef.current.camera.zoom = zoom; sceneRef.current.camera.updateProjectionMatrix?.(); renderRef.current?.(); } }, [zoom]);
  return <div className="relative h-full w-full" data-anatomy-zoom={zoom} data-anatomy-renderer={ready ? "3d" : "fallback"} data-anatomy-phase={phase.toFixed(4)}>
    <div ref={host} className="absolute inset-0" />
    {!ready && children}
  </div>;
}
