// @vitest-environment jsdom
import React, { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXERCISE_MOTIONS,
  getMotionPose,
  type ExerciseMotionSpec,
  type MotionPose,
} from "../shared/exerciseMotion";

type MockScene = {
  scene: object;
  camera: { zoom: number; updateProjectionMatrix: ReturnType<typeof vi.fn> };
  update: ReturnType<typeof vi.fn>;
  setView: ReturnType<typeof vi.fn>;
  rotate: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
};
type MockRenderer = {
  domElement: HTMLCanvasElement;
  render: ReturnType<typeof vi.fn>;
  setSize: ReturnType<typeof vi.fn>;
  setPixelRatio: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
  forceContextLoss: ReturnType<typeof vi.fn>;
};
const gpu = vi.hoisted(() => ({
  renderer: vi.fn(),
  createScene: vi.fn(),
  renderers: [] as MockRenderer[],
  scenes: [] as MockScene[],
}));
vi.mock("three", () => ({
  WebGLRenderer: gpu.renderer,
  SRGBColorSpace: "srgb",
  ACESFilmicToneMapping: 4,
}));
// Vitest resolves this to the same module as the component's dynamic @/ import.
vi.mock("../client/src/lib/exerciseAnatomyScene", () => ({
  createExerciseAnatomyScene: gpu.createScene,
}));

type AnatomyModule =
  typeof import("../client/src/components/ExerciseAnatomyView");
let AnatomyView: AnatomyModule["default"];
let AnatomyThumbnail: AnatomyModule["ExerciseAnatomyThumbnail"];
let supportsExercise3D: AnatomyModule["supportsExercise3D"];
let root: Root;
let host: HTMLDivElement;
let rootUnmounted: boolean;
let resizeObservers: MockResizeObserver[];
let intersectionObservers: MockIntersectionObserver[];
let onReady: ReturnType<typeof vi.fn>;
let originalWebGL2: PropertyDescriptor | undefined;
let originalPixelRatio: PropertyDescriptor | undefined;

class MockResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  constructor(readonly callback: ResizeObserverCallback) {
    resizeObservers.push(this);
  }
  resize() {
    this.callback([], this as unknown as ResizeObserver);
  }
}
class MockIntersectionObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit
  ) {
    intersectionObservers.push(this);
  }
  visible(isIntersecting = true) {
    this.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

const spec = EXERCISE_MOTIONS.find(item => item.id === "lat-pulldown")!;
const otherSpec = EXERCISE_MOTIONS.find(item => item.id === "leg-curl")!;
const thumbnailUrl = "data:image/png;base64,anatomy-test-image";
const fallback = (key = "fallback") =>
  React.createElement(
    "svg",
    {
      "data-test-fallback": key,
      role: "img",
      "aria-label": "Local SVG fallback",
    },
    React.createElement("path", { d: "M0 0L1 1" })
  );
function enableWebGL(enabled: boolean) {
  Object.defineProperty(window, "WebGL2RenderingContext", {
    configurable: true,
    writable: true,
    value: enabled ? function MockWebGL2RenderingContext() {} : undefined,
  });
}
function restoreProperty(
  name: string,
  descriptor: PropertyDescriptor | undefined
) {
  if (descriptor) Object.defineProperty(window, name, descriptor);
  else Reflect.deleteProperty(window, name);
}

beforeEach(async () => {
  vi.resetModules(); // Isolate the module-owned thumbnail cache/queue between tests.
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  originalWebGL2 = Object.getOwnPropertyDescriptor(
    window,
    "WebGL2RenderingContext"
  );
  originalPixelRatio = Object.getOwnPropertyDescriptor(
    window,
    "devicePixelRatio"
  );
  enableWebGL(true);
  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    value: 3,
  });
  gpu.renderers.length = 0;
  gpu.scenes.length = 0;
  resizeObservers = [];
  intersectionObservers = [];
  onReady = vi.fn();
  vi.stubGlobal("ResizeObserver", MockResizeObserver);
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn(() => 1)
  );
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  gpu.renderer.mockImplementation(function () {
    const canvas = document.createElement("canvas");
    canvas.toDataURL = vi.fn(() => thumbnailUrl);
    canvas.setPointerCapture = vi.fn();
    const renderer: MockRenderer = {
      domElement: canvas,
      render: vi.fn(),
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      dispose: vi.fn(),
      forceContextLoss: vi.fn(),
    };
    gpu.renderers.push(renderer);
    return renderer;
  });
  gpu.createScene.mockImplementation(() => {
    const scene: MockScene = {
      scene: {},
      camera: { zoom: 1, updateProjectionMatrix: vi.fn() },
      update: vi.fn(),
      setView: vi.fn(),
      rotate: vi.fn(),
      resize: vi.fn(),
      dispose: vi.fn(),
    };
    gpu.scenes.push(scene);
    return scene;
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  rootUnmounted = false;
  const module = await import("../client/src/components/ExerciseAnatomyView");
  AnatomyView = module.default;
  AnatomyThumbnail = module.ExerciseAnatomyThumbnail;
  supportsExercise3D = module.supportsExercise3D;
});

afterEach(async () => {
  try {
    if (!rootUnmounted) await act(async () => root.unmount());
    // Import completion may take more than one microtask in Vite. Do not assume
    // a fixed sleep is enough, and drain shared thumbnail disposal timers too.
    await settleImports();
    await act(async () => {
      if (vi.isFakeTimers()) await vi.runOnlyPendingTimersAsync();
    });
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect(
      gpu.scenes.every(scene => scene.dispose.mock.calls.length === 1)
    ).toBe(true);
    expect(
      gpu.renderers.every(renderer => renderer.dispose.mock.calls.length === 1)
    ).toBe(true);
    expect(
      gpu.renderers.every(
        renderer => renderer.forceContextLoss.mock.calls.length === 1
      )
    ).toBe(true);
  } finally {
    host.remove();
    restoreProperty("WebGL2RenderingContext", originalWebGL2);
    restoreProperty("devicePixelRatio", originalPixelRatio);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

async function settleImports() {
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}
function fullView(
  overrides: Partial<{
    spec: ExerciseMotionSpec;
    pose: MotionPose;
    phase: number;
    view: "front" | "back" | "three-quarter";
    zh: boolean;
    zoom: number;
  }> = {}
) {
  const phase = overrides.phase ?? 0.25;
  const selectedSpec = overrides.spec ?? spec;
  return React.createElement(AnatomyView, {
    spec: selectedSpec,
    phase,
    pose: overrides.pose ?? getMotionPose(selectedSpec.id, phase),
    view: "front",
    zh: false,
    onReady,
    children: fallback(),
    ...overrides,
  });
}
function thumbnail(selectedSpec = spec, zh = false, key = selectedSpec.id) {
  return React.createElement(AnatomyThumbnail, {
    key,
    spec: selectedSpec,
    zh,
    children: fallback(key),
  });
}
async function render(element: ReactNode) {
  await act(async () => root.render(element));
}
async function mountFull(overrides: Parameters<typeof fullView>[0] = {}) {
  await render(fullView(overrides));
  await settleImports();
}
async function unmount() {
  await act(async () => root.unmount());
  rootUnmounted = true;
}
function pointer(canvas: HTMLCanvasElement, type: string, clientX: number) {
  // jsdom does not consistently provide PointerEvent. These native events still
  // exercise the canvas listeners with the pointer fields used by the component.
  const event = new MouseEvent(type, { bubbles: true, clientX });
  Object.defineProperty(event, "pointerId", { value: 7 });
  canvas.dispatchEvent(event);
}

describe("ExerciseAnatomyView progressive enhancement", () => {
  it("keeps both usable SVG fallbacks without probing or allocating GPU resources when unsupported", async () => {
    enableWebGL(false);
    expect(supportsExercise3D()).toBe(false);
    const probe = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    await render(
      React.createElement(React.Fragment, null, fullView(), thumbnail())
    );
    await settleImports();
    expect(
      host.querySelector("[data-anatomy-renderer=fallback]")
    ).not.toBeNull();
    expect(
      host.querySelector("[data-anatomy-thumbnail=fallback]")
    ).not.toBeNull();
    expect(host.querySelectorAll("[data-test-fallback]")).toHaveLength(2);
    expect(host.querySelector("canvas, img")).toBeNull();
    expect(probe).not.toHaveBeenCalled();
    expect(gpu.renderer).not.toHaveBeenCalled();
    expect(gpu.createScene).not.toHaveBeenCalled();
    expect(resizeObservers).toHaveLength(0);
    expect(intersectionObservers).toHaveLength(0);
    expect(onReady).not.toHaveBeenCalled();
  });

  it("retains fallback during imports, then renders the highlighted scene at the parent's initial pose", async () => {
    expect(supportsExercise3D()).toBe(true);
    const pose = getMotionPose(spec.id, 0.37);
    // A synchronous act commits effects without resolving the dynamic imports.
    act(() => root.render(fullView({ pose, phase: 0.37 })));
    expect(host.querySelector("[data-test-fallback]")).not.toBeNull();
    expect(gpu.renderer).not.toHaveBeenCalled();
    await settleImports();
    const renderer = gpu.renderers[0];
    const scene = gpu.scenes[0];
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(gpu.createScene).toHaveBeenCalledWith(spec, true);
    expect(scene.update).toHaveBeenCalledWith(pose);
    expect(scene.update.mock.calls[0][0]).toBe(pose);
    expect(scene.setView).toHaveBeenCalledWith("front");
    expect(renderer.render).toHaveBeenCalledWith(scene.scene, scene.camera);
    expect(renderer.setSize).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      false
    );
    expect(renderer.setPixelRatio.mock.calls[0][0]).toBeGreaterThan(0);
    expect(renderer.setPixelRatio.mock.calls[0][0]).toBeLessThanOrEqual(1.5);
    expect(host.querySelector("[data-anatomy-renderer=3d]")).not.toBeNull();
    expect(
      host
        .querySelector("[data-anatomy-phase]")
        ?.getAttribute("data-anatomy-phase")
    ).toBe("0.3700");
    expect(host.querySelector("[data-test-fallback]")).toBeNull();
    expect(renderer.domElement.getAttribute("role")).toBe("img");
    expect(renderer.domElement.getAttribute("aria-label")).toContain(spec.name);
    expect(renderer.domElement.getAttribute("aria-label")).toContain(
      "Draggable 3D anatomical motion schematic"
    );
    expect(onReady.mock.calls).toEqual([[true]]);
  });

  it("zooms for muscle inspection without recreating the model or a playback clock", async () => {
    await mountFull({ zoom: 1.6 });
    const scene = gpu.scenes[0];
    expect(scene.camera.zoom).toBe(1.6);
    expect(scene.camera.updateProjectionMatrix).toHaveBeenCalled();
    await render(fullView({ zoom: 1 }));
    expect(scene.camera.zoom).toBe(1);
    expect(gpu.createScene).toHaveBeenCalledTimes(1);
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it("uses the latest parent pose, view and language if props change before imports finish", async () => {
    const latestPose = getMotionPose(spec.id, 0.62);
    act(() => root.render(fullView({ phase: 0.1 })));
    act(() =>
      root.render(
        fullView({ phase: 0.62, pose: latestPose, view: "back", zh: true })
      )
    );
    expect(gpu.renderer).not.toHaveBeenCalled();
    await settleImports();
    expect(gpu.createScene).toHaveBeenCalledTimes(1);
    expect(gpu.scenes[0].update.mock.calls[0][0]).toBe(latestPose);
    expect(gpu.scenes[0].setView).toHaveBeenLastCalledWith("back");
    expect(gpu.renderers[0].domElement.getAttribute("aria-label")).toContain(
      spec.nameZh
    );
    expect(
      host
        .querySelector("[data-anatomy-phase]")
        ?.getAttribute("data-anatomy-phase")
    ).toBe("0.6200");
  });

  it("reuses one renderer and scene across equivalent specs and parent phase/front-back updates without a private RAF", async () => {
    await mountFull();
    const canvas = host.querySelector("canvas");
    const scene = gpu.scenes[0];
    const renderer = gpu.renderers[0];
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = getMotionPose(spec.id, phase);
      const view = phase < 0.5 ? "front" : "back";
      await render(fullView({ spec: { ...spec }, pose, phase, view }));
      expect(scene.update).toHaveBeenLastCalledWith(pose);
      expect(scene.update.mock.calls.at(-1)![0]).toBe(pose);
      expect(scene.setView).toHaveBeenLastCalledWith(view);
      expect(renderer.render).toHaveBeenLastCalledWith(
        scene.scene,
        scene.camera
      );
      expect(
        host
          .querySelector("[data-anatomy-phase]")
          ?.getAttribute("data-anatomy-phase")
      ).toBe(phase.toFixed(4));
      expect(host.querySelector("canvas")).toBe(canvas);
    }
    await render(fullView({ spec: { ...spec }, view: "three-quarter" }));
    expect(scene.setView).toHaveBeenLastCalledWith("three-quarter");
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(gpu.createScene).toHaveBeenCalledTimes(1);
    expect(resizeObservers).toHaveLength(1);
    expect(onReady.mock.calls).toEqual([[true]]);
    expect(scene.dispose).not.toHaveBeenCalled();
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });

  it("resizes camera and renderer together and ignores an already-queued resize after unmount", async () => {
    await mountFull();
    const renderer = gpu.renderers[0];
    const scene = gpu.scenes[0];
    const canvasHost = renderer.domElement.parentElement!;
    expect(resizeObservers[0].observe).toHaveBeenCalledWith(canvasHost);
    Object.defineProperty(canvasHost, "clientWidth", {
      configurable: true,
      value: 640,
    });
    Object.defineProperty(canvasHost, "clientHeight", {
      configurable: true,
      value: 420,
    });
    await act(async () => resizeObservers[0].resize());
    expect(renderer.setSize).toHaveBeenLastCalledWith(640, 420, false);
    expect(scene.resize).toHaveBeenLastCalledWith(640, 420);
    const renderCount = renderer.render.mock.calls.length;
    await unmount();
    expect(resizeObservers[0].disconnect).toHaveBeenCalledTimes(1);
    expect(scene.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    await act(async () => resizeObservers[0].resize());
    expect(renderer.render).toHaveBeenCalledTimes(renderCount);
    expect(renderer.domElement.isConnected).toBe(false);
  });

  it("rotates only during pointer dragging, redraws immediately and removes listeners on unmount", async () => {
    await mountFull();
    const renderer = gpu.renderers[0];
    const scene = gpu.scenes[0];
    const canvas = renderer.domElement;
    pointer(canvas, "pointermove", 100);
    expect(scene.rotate).not.toHaveBeenCalled();
    const rendersBeforeDrag = renderer.render.mock.calls.length;
    pointer(canvas, "pointerdown", 100);
    pointer(canvas, "pointermove", 125);
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(7);
    expect(scene.rotate.mock.calls.at(-1)![0]).toBeGreaterThan(0);
    pointer(canvas, "pointermove", 110);
    expect(scene.rotate.mock.calls.at(-1)![0]).toBeLessThan(0);
    expect(renderer.render.mock.calls.length).toBe(rendersBeforeDrag + 2);
    pointer(canvas, "pointerup", 110);
    pointer(canvas, "pointermove", 200);
    expect(scene.rotate).toHaveBeenCalledTimes(2);
    pointer(canvas, "pointerdown", 200);
    pointer(canvas, "pointercancel", 200);
    pointer(canvas, "pointermove", 300);
    expect(scene.rotate).toHaveBeenCalledTimes(2);
    await unmount();
    pointer(canvas, "pointerdown", 100);
    pointer(canvas, "pointermove", 300);
    expect(scene.rotate).toHaveBeenCalledTimes(2);
    expect(renderer.render.mock.calls.length).toBe(rendersBeforeDrag + 2);
  });

  it("returns to fallback on WebGL context loss and cleans resources exactly once, including later unmount", async () => {
    await mountFull();
    const renderer = gpu.renderers[0];
    const scene = gpu.scenes[0];
    const event = new Event("webglcontextlost", { cancelable: true });
    await act(async () => {
      renderer.domElement.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(
      host.querySelector(
        "[data-anatomy-renderer=fallback] [data-test-fallback]"
      )
    ).not.toBeNull();
    expect(host.querySelector("canvas")).toBeNull();
    expect(onReady.mock.calls).toEqual([[true], [false]]);
    const rendersAfterLoss = renderer.render.mock.calls.length;
    await render(fullView({ phase: 0.75, view: "back" }));
    await unmount();
    await act(async () => {
      renderer.domElement.dispatchEvent(
        new Event("webglcontextlost", { cancelable: true })
      );
      resizeObservers[0].resize();
    });
    expect(scene.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    // Observer disconnect is idempotent; only GPU disposal must occur once.
    expect(resizeObservers[0].disconnect).toHaveBeenCalled();
    expect(renderer.render).toHaveBeenCalledTimes(rendersAfterLoss);
    expect(onReady.mock.calls).toEqual([[true], [false]]);
  });

  it("does not allocate a scene, renderer or observer if unmounted before async imports resolve", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    act(() => root.render(fullView()));
    expect(gpu.renderer).not.toHaveBeenCalled();
    act(() => root.unmount());
    rootUnmounted = true;
    await settleImports();
    expect(gpu.renderer).not.toHaveBeenCalled();
    expect(gpu.createScene).not.toHaveBeenCalled();
    expect(resizeObservers).toHaveLength(0);
    expect(onReady).not.toHaveBeenCalled();
    expect(host.childElementCount).toBe(0);
    expect(errors).not.toHaveBeenCalled();
  });

  it("keeps fallback if renderer construction fails", async () => {
    gpu.renderer.mockImplementationOnce(function () {
      throw new Error("WebGL unavailable");
    });
    await mountFull();
    expect(
      host.querySelector(
        "[data-anatomy-renderer=fallback] [data-test-fallback]"
      )
    ).not.toBeNull();
    expect(host.querySelector("canvas")).toBeNull();
    expect(gpu.createScene).not.toHaveBeenCalled();
    expect(onReady.mock.calls).toEqual([[false]]);
  });

  it("disposes a renderer allocated before a scene-construction failure without leaking on unmount", async () => {
    gpu.createScene.mockImplementationOnce(() => {
      throw new Error("Scene unavailable");
    });
    await mountFull();
    expect(host.querySelector("[data-test-fallback]")).not.toBeNull();
    expect(host.querySelector("canvas")).toBeNull();
    await unmount();
    expect(gpu.renderers[0].dispose).toHaveBeenCalledTimes(1);
    expect(gpu.renderers[0].forceContextLoss).toHaveBeenCalledTimes(1);
    expect(onReady.mock.calls).toEqual([[false]]);
  });
});

describe("ExerciseAnatomyThumbnail static shared rendering", () => {
  beforeEach(() => vi.useFakeTimers());

  it("loads lazily, deduplicates the same spec and presents gray images with accessible alt text and fixed aspect, not card controls", async () => {
    await render(
      React.createElement(
        React.Fragment,
        null,
        thumbnail(spec, false, "english"),
        thumbnail({ ...spec }, true, "chinese")
      )
    );
    expect(intersectionObservers).toHaveLength(2);
    for (const observer of intersectionObservers) {
      expect(observer.observe).toHaveBeenCalledWith(expect.any(HTMLDivElement));
      expect(observer.options?.rootMargin).toBeTruthy();
      observer.visible(false);
    }
    await settleImports();
    expect(gpu.renderer).not.toHaveBeenCalled();
    expect(host.querySelectorAll("[data-test-fallback]")).toHaveLength(2);
    await act(async () => {
      intersectionObservers.forEach(observer => observer.visible());
    });
    await settleImports();
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(gpu.createScene).toHaveBeenCalledTimes(1);
    expect(gpu.createScene).toHaveBeenCalledWith(spec, false);
    expect(gpu.scenes[0].update).toHaveBeenCalledWith(
      getMotionPose(spec.id, 0)
    );
    expect(gpu.scenes[0].dispose).toHaveBeenCalledTimes(1);
    const images = [...host.querySelectorAll("img")];
    expect(images).toHaveLength(2);
    expect(images[0].alt).toContain(spec.name);
    expect(images[0].alt).toContain(
      "Gray-white 3D human and matching machine (static schematic)"
    );
    expect(images[1].alt).toContain(spec.nameZh);
    expect(images[1].alt).toContain("灰白立體人體與匹配器械（靜態示意）");
    for (const image of images) {
      expect(image.getAttribute("src")).toBe(thumbnailUrl);
      expect(image.width / image.height).toBeCloseTo(320 / 265);
      expect(image.style.aspectRatio).toBe("320 / 265");
      expect(image.draggable).toBe(false);
    }
    expect(host.querySelectorAll("[data-anatomy-thumbnail=3d]")).toHaveLength(
      2
    );
    expect(
      host.querySelector(
        "canvas, button, input, select, label, text, foreignObject, [data-motion-muscle-id]"
      )
    ).toBeNull();
    expect(host.textContent).toBe("");
    expect(resizeObservers).toHaveLength(0);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
    await unmount();
    expect(
      intersectionObservers.every(
        observer => observer.disconnect.mock.calls.length > 0
      )
    ).toBe(true);
  });

  it("serializes distinct specs through one temporary renderer and reuses cached images after idle GPU disposal", async () => {
    await render(
      React.createElement(
        React.Fragment,
        null,
        thumbnail(spec),
        thumbnail(otherSpec)
      )
    );
    await act(async () =>
      intersectionObservers.forEach(observer => observer.visible())
    );
    await settleImports();
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(
      gpu.createScene.mock.calls.map(([selected, highlight]) => [
        selected.id,
        highlight,
      ])
    ).toEqual([
      [spec.id, false],
      [otherSpec.id, false],
    ]);
    expect(host.querySelectorAll("img")).toHaveLength(2);
    for (const [index, selected] of [spec, otherSpec].entries()) {
      expect(gpu.scenes[index].update).toHaveBeenCalledWith(
        getMotionPose(selected.id, 0)
      );
      expect(gpu.renderers[0].render).toHaveBeenCalledWith(
        gpu.scenes[index].scene,
        gpu.scenes[index].camera
      );
      expect(gpu.scenes[index].dispose).toHaveBeenCalledTimes(1);
    }
    expect(gpu.renderers[0].dispose).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(gpu.renderers[0].dispose).toHaveBeenCalledTimes(1);
    expect(gpu.renderers[0].forceContextLoss).toHaveBeenCalledTimes(1);
    await render(null);
    await render(thumbnail({ ...spec }, false, "remounted-cached-card"));
    await act(async () => intersectionObservers.at(-1)!.visible());
    await settleImports();
    expect(host.querySelector("img")?.getAttribute("src")).toBe(thumbnailUrl);
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(gpu.createScene).toHaveBeenCalledTimes(2);
  });

  it("does not recreate the thumbnail observer or GPU job on equivalent-spec rerenders", async () => {
    await render(thumbnail());
    await render(thumbnail({ ...spec }));
    expect(intersectionObservers).toHaveLength(1);
    expect(gpu.renderer).not.toHaveBeenCalled();
    await act(async () => intersectionObservers[0].visible());
    await settleImports();
    const image = host.querySelector("img");
    await render(thumbnail({ ...spec }));
    expect(host.querySelector("img")).toBe(image);
    expect(intersectionObservers).toHaveLength(1);
    expect(gpu.renderer).toHaveBeenCalledTimes(1);
    expect(gpu.createScene).toHaveBeenCalledTimes(1);
  });

  it("loads a static gray thumbnail when IntersectionObserver is unavailable", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    await render(thumbnail());
    await settleImports();
    expect(host.querySelector("img")?.getAttribute("src")).toBe(thumbnailUrl);
    expect(gpu.createScene).toHaveBeenCalledWith(spec, false);
    expect(intersectionObservers).toHaveLength(0);
    expect(
      host.querySelector("canvas, button, select, input, label")
    ).toBeNull();
  });

  it("disconnects an offscreen card on unmount without starting a rendering job", async () => {
    await render(thumbnail());
    await unmount();
    await settleImports();
    expect(intersectionObservers[0].disconnect).toHaveBeenCalledTimes(1);
    expect(gpu.renderer).not.toHaveBeenCalled();
    expect(gpu.createScene).not.toHaveBeenCalled();
  });

  it("ignores async thumbnail completion after unmount while releasing the shared rendering job's resources", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    act(() => root.render(thumbnail()));
    act(() => intersectionObservers[0].visible());
    expect(gpu.renderer).not.toHaveBeenCalled();
    act(() => root.unmount());
    rootUnmounted = true;
    await settleImports();
    expect(intersectionObservers[0].disconnect).toHaveBeenCalled();
    expect(host.childElementCount).toBe(0);
    expect(host.querySelector("img")).toBeNull();
    expect(gpu.createScene).toHaveBeenCalledWith(spec, false);
    expect(gpu.scenes[0].dispose).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(gpu.renderers[0].dispose).toHaveBeenCalledTimes(1);
    expect(gpu.renderers[0].forceContextLoss).toHaveBeenCalledTimes(1);
    expect(errors).not.toHaveBeenCalled();
  });

  it("retains fallback and releases resources when image generation fails", async () => {
    await render(thumbnail());
    const rendererImplementation = gpu.renderer.getMockImplementation()!;
    gpu.renderer.mockImplementationOnce(function (...args: unknown[]) {
      const renderer = rendererImplementation(...args) as MockRenderer;
      renderer.domElement.toDataURL = vi.fn(() => {
        throw new Error("Canvas export unavailable");
      });
      return renderer;
    });
    await act(async () => intersectionObservers[0].visible());
    await settleImports();
    expect(
      host.querySelector(
        "[data-anatomy-thumbnail=fallback] [data-test-fallback]"
      )
    ).not.toBeNull();
    expect(host.querySelector("img, canvas")).toBeNull();
    expect(gpu.scenes[0].dispose).toHaveBeenCalledTimes(1);
  });
});
