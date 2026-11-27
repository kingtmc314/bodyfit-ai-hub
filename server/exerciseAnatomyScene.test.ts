import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createExerciseAnatomyScene } from "../client/src/lib/exerciseAnatomyScene";
import { EXERCISE_GUIDES } from "../shared/exerciseGuides";
import { ANATOMICAL_MUSCLES } from "../shared/exerciseMotionMuscles";
import { getMotionApparatus, getMotionPose, type Point3 } from "../shared/exerciseMotion";

const phases = [0, 0.01, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.99, 1];
const vectorEquals = (actual: THREE.Vector3, expected: Point3) => {
  actual.toArray().forEach((n, i) => expect(n).toBeCloseTo(expected[i], 10));
};
const meshes = (scene: THREE.Scene): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  scene.traverse(object => { if (object instanceof THREE.Mesh) out.push(object); });
  return out;
};

describe("original procedural exercise anatomy scenes", () => {
  it.each(EXERCISE_GUIDES)("$id keeps all poses, anatomical roles and exact machine contacts synchronized", spec => {
    const api = createExerciseAnatomyScene(spec, true);
    const objects = meshes(api.scene);
    expect(objects.length).toBeLessThan(300);
    const identities = objects.map(m => [m.uuid, m.geometry.uuid, m.material]);
    const groups = new Set(objects.map(m => m.userData.muscleId).filter(Boolean));
    for (const id of Object.keys(ANATOMICAL_MUSCLES)) expect(groups.has(id)).toBe(true);
    for (const object of objects.filter(m => m.userData.muscleId)) {
      const id = object.userData.muscleId;
      const role = spec.primary.includes(id) ? "primary" : spec.secondary.includes(id) ? "secondary" : "neutral";
      expect(object.userData.role).toBe(role);
      const material = object.material as THREE.MeshStandardMaterial;
      expect(material.color.getHexString()).toBe(role === "primary" ? "ef4444" : role === "secondary" ? "14b8a6" : "e1e5eb");
      expect(object.geometry.type).toBe("BufferGeometry");
    }
    for (const phase of phases) {
      const pose = getMotionPose(spec.id, phase);
      api.update(pose);
      for (const object of objects) {
        expect(object.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        expect(object.scale.toArray().every(n => Number.isFinite(n) && n > 0)).toBe(true);
      }
      for (const part of getMotionApparatus(spec.id, pose).segments) {
        const object = api.scene.getObjectByName(part.part)!;
        expect(object).toBeDefined();
        vectorEquals(object.userData.a, part.a);
        vectorEquals(object.userData.b, part.b);
        expect(object.userData.apparatusKind).toBe(part.kind);
        const middle = new THREE.Vector3(...part.a).add(new THREE.Vector3(...part.b)).multiplyScalar(0.5);
        expect(object.getWorldPosition(new THREE.Vector3()).distanceTo(middle)).toBeLessThan(1e-9);
      }
      for (let i = 0; i < 2; i++) {
        vectorEquals(api.scene.getObjectByName(`gripping-hand-${i}`)!.position, pose.hands[i]);
        vectorEquals(api.scene.getObjectByName(`neutral-foot-${i}`)!.position, pose.feet[i]);
        for (const [name, a, b] of [
          ["upper-arm", pose.shoulders[i], pose.elbows[i]],
          ["forearm", pose.elbows[i], pose.hands[i]],
          ["thigh", pose.hips[i], pose.knees[i]],
          ["lower-leg", pose.knees[i], pose.feet[i]],
        ] as const) {
          const group = api.scene.getObjectByName(`${name}-${i}`)!;
          vectorEquals(group.localToWorld(new THREE.Vector3(0, 0, 0)), b);
          vectorEquals(group.localToWorld(new THREE.Vector3(0, 1, 0)), a);
        }
      }
    }
    expect(meshes(api.scene).map(m => [m.uuid, m.geometry.uuid, m.material])).toEqual(identities);
    api.dispose();
  });

  it("neutral thumbnails retain every major group but have no highlight or label meshes", () => {
    const api = createExerciseAnatomyScene(EXERCISE_GUIDES[0], false);
    for (const mesh of meshes(api.scene).filter(m => m.userData.muscleId)) {
      expect(mesh.userData.highlighted).toBe(false);
      expect((mesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe("e1e5eb");
    }
    expect(meshes(api.scene).some(m => /Sphere/.test(m.geometry.type))).toBe(false);
    expect(meshes(api.scene).some(m => /label|sprite/i.test(m.name))).toBe(false);
    expect(api.scene.getObjectByName("faceless-cranium-with-tapered-jaw")?.userData.faceless).toBe(true);
    api.dispose();
  });

  it("posterior anatomy really sits behind the torso and front muscles sit in front", () => {
    const api = createExerciseAnatomyScene(EXERCISE_GUIDES[0], true);
    for (const mesh of meshes(api.scene)) {
      if (["lats", "back", "traps"].includes(mesh.userData.muscleId)) {
        const attribute = mesh.geometry.getAttribute("position");
        for (let i = 0; i < attribute.count; i++) expect(attribute.getZ(i)).toBeLessThan(0);
      }
      if (mesh.userData.muscleId === "chest") {
        const attribute = mesh.geometry.getAttribute("position");
        for (let i = 0; i < attribute.count; i++) expect(attribute.getZ(i)).toBeGreaterThan(0);
      }
    }
    const abs = meshes(api.scene).filter(m => m.userData.muscleId === "abs");
    expect(abs).toHaveLength(6);
    expect(api.scene.getObjectByName("gastrocnemius-medial-head-0")).toBeDefined();
    expect(api.scene.getObjectByName("gastrocnemius-lateral-head-0")).toBeDefined();
    api.dispose();
  });

  it("has actual pulley sheaves, weight plates and box beams in cable machines", () => {
    for (const spec of EXERCISE_GUIDES.filter(s => ["lat-pulldown", "seated-row"].includes(s.id))) {
      const api = createExerciseAnatomyScene(spec, true);
      const objects = meshes(api.scene);
      expect(objects.filter(m => m.userData.apparatusKind === "pulley")).toHaveLength(2);
      expect(objects.filter(m => m.name.startsWith("weight-plate-"))).toHaveLength(12);
      expect(objects.filter(m => m.userData.apparatusKind === "frame").every(m => m.geometry.type === "BoxGeometry")).toBe(true);
      api.dispose();
    }
  });

  it("fits the entire machine/body envelope for front, back, orbit and narrow/wide aspects", () => {
    for (const spec of EXERCISE_GUIDES) {
      const api = createExerciseAnatomyScene(spec, true);
      for (const aspect of [0.45, 1, 1.78]) {
        api.resize(aspect * 600, 600);
        for (const view of ["front", "back", "three-quarter"] as const) {
          api.setView(view); api.rotate(0.12);
          for (const phase of [0, 0.5]) {
            api.update(getMotionPose(spec.id, phase));
            const bounds = new THREE.Box3().setFromObject(api.scene.getObjectByName(`apparatus-${spec.id}`)!);
            bounds.union(new THREE.Box3().setFromObject(api.scene.getObjectByName("anatomical-mannequin")!));
            for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
              const p = new THREE.Vector3(x, y, z).project(api.camera);
              expect(Math.abs(p.x)).toBeLessThan(1);
              expect(Math.abs(p.y)).toBeLessThan(1);
              expect(p.z).toBeGreaterThan(-1); expect(p.z).toBeLessThan(1);
            }
          }
        }
      }
      api.resize(0, NaN); api.rotate(Infinity);
      expect(api.camera.matrixWorld.elements.every(Number.isFinite)).toBe(true);
      api.dispose();
    }
  });

  it("disposes shared resources exactly once and ignores calls after disposal", () => {
    const api = createExerciseAnatomyScene(EXERCISE_GUIDES[0], true);
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    api.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        geometries.add(object.geometry);
        for (const m of Array.isArray(object.material) ? object.material : [object.material]) materials.add(m);
      }
    });
    const spies = [...Array.from(geometries), ...Array.from(materials)].map(resource => vi.spyOn(resource, "dispose"));
    api.dispose(); api.dispose(); api.update(getMotionPose(EXERCISE_GUIDES[0].id, 0.5)); api.resize(500, 500); api.rotate(0.4);
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    expect(api.scene.userData.disposed).toBe(true);
    expect(api.scene.children).toHaveLength(0);
  });
});
