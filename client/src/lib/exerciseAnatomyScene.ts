import * as THREE from "three";
import {
  getMotionApparatus,
  getMotionPose,
  type ExerciseMotionSpec,
  type MotionPose,
  type Point3,
  type ApparatusSegment,
} from "../../../shared/exerciseMotion";
import type { AnatomicalMuscleId } from "../../../shared/exerciseMotionMuscles";

/** Original, deliberately stylized educational sculpture. Not a medical scan,
 * measured muscle activation, branded machine, or assessment of a user's form.
 * No assets, DOM, network, renderer, animation loop, or application state here.
 */
export const EXERCISE_ANATOMY_RENDER_OPTIONS = {
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 0.95,
  outputColorSpace: THREE.SRGBColorSpace,
} as const;

export interface ExerciseAnatomyScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(pose: MotionPose): void;
  setView(view: "front" | "back" | "three-quarter"): void;
  rotate(delta: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

type Profile = readonly [y: number, width: number, depth: number][];
type Role = "primary" | "secondary" | "neutral";
const TAU = Math.PI * 2;

/** Closed asymmetric ring sculpture: broad flesh, narrow insertions, and a
 * flattened anterior surface. All vertices/normals are constructed only once.
 */
function profileGeometry(profile: Profile, segments = 36, squareness = 1): THREE.BufferGeometry {
  const positions: number[] = [], indices: number[] = [];
  for (const [y, width, depth] of profile) {
    for (let j = 0; j <= segments; j++) {
      const angle = j / segments * TAU;
      const c = Math.cos(angle), s = Math.sin(angle);
      const x = Math.sign(c) * Math.pow(Math.abs(c), squareness) * width;
      const z = Math.sign(s) * Math.pow(Math.abs(s), squareness) * depth;
      positions.push(x, y, z);
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j, b = a + segments + 1;
      // Clockwise around +Y viewed from above, outward winding.
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const bottom = positions.length / 3;
  positions.push(0, profile[0][0], 0);
  const top = positions.length / 3;
  positions.push(0, profile[profile.length - 1][0], 0);
  for (let j = 0; j < segments; j++) {
    indices.push(bottom, j, j + 1);
    const a = (profile.length - 1) * (segments + 1) + j;
    indices.push(top, a + 1, a);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Fusiform muscle, not a scaled ball: tendon ends, an off-center belly and
 * fourteen shallow longitudinal grooves sculpted into the surface itself.
 */
function muscleGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], indices: number[] = [];
  const rings = 20, sides = 40;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const envelope = Math.pow(Math.sin(Math.PI * t), 0.64);
    const belly = 0.065 + envelope * (0.83 + 0.15 * t);
    for (let j = 0; j <= sides; j++) {
      const angle = TAU * j / sides;
      const ridge = 1 + 0.024 * Math.cos(14 * angle + 0.36 * Math.sin(t * Math.PI)) * envelope;
      // A slightly flatter tendon side and fuller proximal muscle belly.
      positions.push(Math.cos(angle) * belly * ridge, t - 0.5,
        Math.sin(angle) * belly * ridge * (0.96 + 0.04 * Math.sin(angle)));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j, b = a + sides + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const bottom = positions.length / 3;
  positions.push(0, -0.5, 0);
  const top = positions.length / 3;
  positions.push(0, 0.5, 0);
  for (let j = 0; j < sides; j++) {
    indices.push(bottom, j, j + 1);
    const a = rings * (sides + 1) + j;
    indices.push(top, a + 1, a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Rounded chamfered block for actual joint, jaw, palm, and upholstered-pad
 * contours. Reprojects subdivided box vertices onto a beveled cuboid.
 */
function roundedBlockGeometry(bevel = 0.18): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5);
  const p = g.getAttribute("position");
  const v = new THREE.Vector3(), core = new THREE.Vector3(), n = new THREE.Vector3();
  const edge = 0.5 - bevel;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    core.set(THREE.MathUtils.clamp(v.x, -edge, edge), THREE.MathUtils.clamp(v.y, -edge, edge), THREE.MathUtils.clamp(v.z, -edge, edge));
    n.copy(v).sub(core).normalize().multiplyScalar(bevel);
    v.copy(core).add(n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // Weld-equivalent normals across the duplicated box-face boundaries.
  g.computeVertexNormals();
  const normals = g.getAttribute("normal");
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(i); else buckets.set(key, [i]);
  }
  buckets.forEach(bucket => {
    n.set(0, 0, 0);
    for (const i of bucket) n.add(v.fromBufferAttribute(normals, i));
    n.normalize();
    for (const i of bucket) normals.setXYZ(i, n.x, n.y, n.z);
  });
  return g;
}

/** Pectoral fan converging on the humeral insertion. The medial border is wide;
 * the lateral insertion is narrow. Fibers radiate across a domed, closed slab.
 */
function pectoralGeometry(side: number): THREE.BufferGeometry {
  const positions: number[] = [], indices: number[] = [];
  const rows = 34, columns = 30;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i <= rows; i++) {
      const u = i / rows;
      for (let j = 0; j <= columns; j++) {
        const v = j / columns;
        const x = side * (0.014 + 0.221 * u);
        const medial = 0.351 + 0.188 * v;
        const y = THREE.MathUtils.lerp(medial, 0.468, Math.pow(u, 1.42))
          + 0.013 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        const dome = Math.pow(Math.sin(Math.PI * u), 0.55) * Math.pow(Math.sin(Math.PI * v), 0.45);
        const fiber = 0.0019 * Math.cos(v * TAU * 13) * dome;
        const base = 0.131 - 0.037 * Math.pow(u, 1.5);
        positions.push(x, y, layer === 0 ? base + 0.035 * dome + fiber : base - 0.025);
      }
    }
  }
  const stride = columns + 1, layerSize = (rows + 1) * stride;
  const tri = (a: number, b: number, c: number) => {
    if (side > 0) indices.push(a, b, c); else indices.push(a, c, b);
  };
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const a = i * stride + j, b = a + stride;
    tri(a, b, a + 1); tri(b, b + 1, a + 1);
    tri(a + layerSize, a + 1 + layerSize, b + layerSize);
    tri(b + layerSize, a + 1 + layerSize, b + 1 + layerSize);
  }
  const edge = (a: number, b: number) => {
    tri(a, a + layerSize, b); tri(b, a + layerSize, b + layerSize);
  };
  for (let i = 0; i < rows; i++) { edge(i * stride, (i + 1) * stride); edge((i + 1) * stride + columns, i * stride + columns); }
  for (let j = 0; j < columns; j++) { edge(j + 1, j); edge(rows * stride + j, rows * stride + j + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

/** Organic closed muscle patch, with a curved perimeter, actual relief, and
 * embedded radial fiber grooves. Posterior patches use negative Z, never a
 * translucent cutaway or a front-facing overlay.
 */
function patchGeometry(outline: readonly (readonly [number, number])[], z: number, relief: number, posterior = false, fibers = 13): THREE.BufferGeometry {
  const points = outline.map(([x, y]) => new THREE.Vector3(x, y, 0));
  const curve = new THREE.CatmullRomCurve3(points, true, "centripetal");
  const center = new THREE.Vector3();
  points.forEach(p => center.add(p)); center.divideScalar(points.length);
  const positions: number[] = [], indices: number[] = [];
  const rings = 14, sides = 64, direction = posterior ? -1 : 1;
  const v = new THREE.Vector3();
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i <= rings; i++) {
      const r = i / rings;
      for (let j = 0; j <= sides; j++) {
        curve.getPoint(j / sides, v);
        const dome = Math.pow(Math.max(0, Math.cos(r * Math.PI / 2)), 0.8);
        const groove = 0.0016 * Math.cos(j / sides * TAU * fibers + r * 0.3) * Math.sin(r * Math.PI);
        positions.push(THREE.MathUtils.lerp(center.x, v.x, r), THREE.MathUtils.lerp(center.y, v.y, r),
          z + direction * (layer === 0 ? relief * dome + groove : -0.012));
      }
    }
  }
  const stride = sides + 1, count = (rings + 1) * stride;
  // Perimeter input can be either winding, including the mirrored side.
  let area = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const flip = area * direction < 0;
  const tri = (a: number, b: number, c: number) => flip ? indices.push(a, c, b) : indices.push(a, b, c);
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * stride + j, b = a + stride;
    tri(a, b, b + 1); tri(a, b + 1, a + 1);
    tri(a + count, b + 1 + count, b + count); tri(a + count, a + 1 + count, b + 1 + count);
  }
  for (let j = 0; j < sides; j++) {
    const a = rings * stride + j;
    tri(a, a + count, a + 1); tri(a + 1, a + count, a + 1 + count);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function copyPoint(out: THREE.Vector3, p: Point3): void { out.set(p[0], p[1], p[2]); }

export function createExerciseAnatomyScene(spec: ExerciseMotionSpec, highlight: boolean): ExerciseAnatomyScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#10151c");
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40);
  const primary = new Set(spec.primary), secondary = new Set(spec.secondary);
  const roles = (id: string): Role => primary.has(id) ? "primary" : secondary.has(id) ? "secondary" : "neutral";
  const resources = { geometries: new Set<THREE.BufferGeometry>(), materials: new Set<THREE.Material>() };
  const own = <T extends THREE.BufferGeometry>(g: T): T => { resources.geometries.add(g); return g; };
  const mat = (color: string, roughness = 0.48, metalness = 0.08) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    resources.materials.add(m); return m;
  };
  const skin = mat("#bbc2cb", 0.57, 0.08);
  const neutral = mat("#e1e5eb", 0.46, 0.1);
  const primaryMat = mat("#ef4444", 0.43, 0.04);
  const secondaryMat = mat("#14b8a6", 0.43, 0.05);
  const tendon = mat("#cdd4dd", 0.56, 0.05);
  const steel = mat("#6a7785", 0.31, 0.78);
  const darkSteel = mat("#34414e", 0.36, 0.7);
  const chrome = mat("#b0bbc6", 0.24, 0.85);
  const rubber = mat("#171d26", 0.89, 0.01);
  const upholstery = mat("#242b36", 0.76, 0.02);
  const accent = mat("#708395", 0.4, 0.6);
  const muscle = own(muscleGeometry()), block = own(roundedBlockGeometry());
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const cylinder = own(new THREE.CylinderGeometry(1, 1, 1, 20));
  const torus = own(new THREE.TorusGeometry(1, 0.17, 8, 24));
  const anatomy = new THREE.Group(); anatomy.name = "anatomical-mannequin"; scene.add(anatomy);
  const machine = new THREE.Group(); machine.name = `apparatus-${spec.id}`; scene.add(machine);
  const addMesh = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, name: string, data: Record<string, unknown> = {}) => {
    const m = new THREE.Mesh(geometry, material); m.name = name;
    m.userData = { ...data }; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const sculpt = (parent: THREE.Object3D, id: AnatomicalMuscleId | "serratus" | "tibialis_anterior", name: string, x: number, y: number, z: number, w: number, length: number, depth: number, side?: number) => {
    const role = roles(id);
    const material = !highlight || role === "neutral" ? neutral : role === "primary" ? primaryMat : secondaryMat;
    const m = addMesh(parent, muscle, material, name, { anatomicalGroup: id, muscleId: id, role, highlighted: highlight && role !== "neutral", side, sculpture: "ridged-fusiform" });
    m.position.set(x, y, z); m.scale.set(w, length, depth); return m;
  };
  const patch = (parent: THREE.Object3D, id: AnatomicalMuscleId, name: string, geometry: THREE.BufferGeometry, side: number) => {
    const role = roles(id);
    return addMesh(parent, own(geometry), !highlight || role === "neutral" ? neutral : role === "primary" ? primaryMat : secondaryMat,
      name, { anatomicalGroup: id, muscleId: id, role, highlighted: highlight && role !== "neutral", side, sculpture: "closed-fiber-relief" });
  };
  const detail = (parent: THREE.Object3D, name: string, x: number, y: number, z: number, w: number, length: number, depth: number, geometry = muscle) => {
    const m = addMesh(parent, geometry, tendon, name, { anatomicalGroup: "tendon-joint", role: "neutral" });
    m.position.set(x, y, z); m.scale.set(w, length, depth); return m;
  };

  const torso = new THREE.Group(); torso.name = "live-spine-torso"; anatomy.add(torso);
  const torsoGeometry = own(profileGeometry([
    [-0.12, 0.105, 0.06], [-0.085, 0.14, 0.085], [0, 0.158, 0.10],
    [0.08, 0.142, 0.087], [0.17, 0.146, 0.098], [0.26, 0.165, 0.116],
    [0.35, 0.207, 0.127], [0.44, 0.225, 0.123], [0.515, 0.211, 0.10],
    [0.565, 0.157, 0.078], [0.60, 0.08, 0.057], [0.625, 0.057, 0.045],
  ], 48));
  addMesh(torso, torsoGeometry, skin, "tapered-ribcage-and-pelvis", { anatomicalGroup: "body-surface", role: "neutral" });
  // A subtle central sternum and linea alba emphasize separated pecs and six abs.
  detail(torso, "sternum", 0, 0.467, 0.133, 0.006, 0.18, 0.006);
  detail(torso, "linea-alba", 0, 0.219, 0.119, 0.0035, 0.23, 0.0035);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    patch(torso, "chest", `pectoralis-major-fan-${i}`, pectoralGeometry(s), i);
    const clavicle = detail(torso, `clavicle-${i}`, s * 0.105, 0.562, 0.076, 0.011, 0.18, 0.009);
    clavicle.rotation.z = s * -1.34;
    for (let row = 0; row < 3; row++) {
      const y = 0.304 - row * 0.083;
      const x = s * 0.049;
      const w = 0.034 - row * 0.001;
      patch(torso, "abs", `rectus-abdominis-${i}-${row}`, patchGeometry([
        [x - w, y - 0.032], [x + w, y - 0.030], [x + w + 0.004, y + 0.021],
        [x + w * 0.6, y + 0.034], [x - w, y + 0.030],
      ], 0.118 - row * 0.007, 0.025, false, 8), i);
    }
    const oblique = sculpt(torso, "obliques", `external-oblique-${i}`, s * 0.126, 0.187, 0.071, 0.037, 0.235, 0.036, i);
    oblique.rotation.z = s * -0.2;
    for (let j = 0; j < 3; j++) {
      const serratus = sculpt(torso, "serratus", `serratus-slip-${i}-${j}`, s * (0.163 - j * 0.009), 0.346 - j * 0.038, 0.085, 0.015, 0.075, 0.02, i);
      serratus.rotation.z = s * 0.9;
    }
    const mirror = (o: readonly (readonly [number, number])[]) => o.map(([x, y]) => [x * s, y] as [number, number]);
    patch(torso, "lats", `latissimus-dorsi-fan-${i}`, patchGeometry(mirror([
      [0.046, 0.085], [0.13, 0.115], [0.195, 0.32], [0.225, 0.43],
      [0.158, 0.458], [0.072, 0.32],
    ]), -0.105, 0.032, true), i);
    patch(torso, "back", `rhomboid-middle-trapezius-${i}`, patchGeometry(mirror([
      [0.018, 0.331], [0.09, 0.315], [0.165, 0.42], [0.137, 0.506], [0.017, 0.472],
    ]), -0.111, 0.033, true, 10), i);
    patch(torso, "traps", `upper-trapezius-${i}`, patchGeometry(mirror([
      [0.018, 0.448], [0.136, 0.511], [0.203, 0.553], [0.071, 0.615], [0.023, 0.648],
    ]), -0.100, 0.035, true, 9), i);
    sculpt(torso, "lower_back", `lumbar-erector-spinae-${i}`, s * 0.038, 0.173, -0.10, 0.022, 0.281, 0.023, i);
    detail(torso, `iliac-crest-${i}`, s * 0.112, 0.03, 0.03, 0.013, 0.13, 0.014).rotation.z = s * 1.1;
  }
  detail(torso, "posterior-spinal-groove", 0, 0.29, -0.121, 0.004, 0.43, 0.003);

  const neck = new THREE.Group(); neck.name = "neck-and-tendons"; anatomy.add(neck);
  addMesh(neck, own(profileGeometry([[-0.025, 0.057, 0.049], [0.01, 0.047, 0.041], [0.064, 0.041, 0.038], [0.105, 0.054, 0.044]])), skin,
    "sculpted-neck", { anatomicalGroup: "neck", role: "neutral" });
  for (const s of [-1, 1]) {
    const m = detail(neck, `sternocleidomastoid-${s}`, s * 0.035, 0.046, 0.027, 0.009, 0.11, 0.011);
    m.rotation.z = -s * 0.32;
  }
  const head = new THREE.Group(); head.name = "faceless-head"; anatomy.add(head);
  addMesh(head, own(profileGeometry([
    [-0.132, 0.021, 0.028], [-0.111, 0.047, 0.045], [-0.083, 0.067, 0.054],
    [-0.051, 0.086, 0.066], [-0.008, 0.093, 0.074], [0.047, 0.094, 0.078],
    [0.095, 0.082, 0.071], [0.127, 0.058, 0.054], [0.146, 0.024, 0.027], [0.15, 0.002, 0.002],
  ], 40, 0.83)), neutral, "faceless-cranium-with-tapered-jaw", { anatomicalGroup: "head", role: "neutral", faceless: true });
  for (const s of [-1, 1]) detail(head, `ear-contour-${s}`, s * 0.094, -0.017, -0.006, 0.024, 0.048, 0.021, block);

  interface Limb { group: THREE.Group; proximal: keyof MotionPose; distal: keyof MotionPose; side: number; }
  const limbs: Limb[] = [];
  const hands: THREE.Group[] = [], feet: THREE.Group[] = [], hips: THREE.Group[] = [];
  const limb = (name: string, proximal: keyof MotionPose, distal: keyof MotionPose, i: number, width: number, depth: number) => {
    const group = new THREE.Group(); group.name = `${name}-${i}`;
    group.userData = { anatomicalGroup: name, side: i, proximal, distal }; anatomy.add(group);
    // Local Y is distal -> proximal. Only the group's length transform changes.
    const base = addMesh(group, own(profileGeometry([
      [0, width * 0.52, depth * 0.55], [0.12, width * 0.64, depth * 0.65],
      [0.31, width * 0.88, depth * 0.86], [0.58, width, depth],
      [0.83, width * 0.91, depth * 0.9], [1, width * 0.63, depth * 0.64],
    ], 28)), skin, `${name}-underlying-contour-${i}`, { anatomicalGroup: "body-surface", side: i, role: "neutral" });
    base.userData.anchorSpace = "same-motion-pose";
    limbs.push({ group, proximal, distal, side: i }); return group;
  };
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    const upper = limb("upper-arm", "shoulders", "elbows", i, 0.054, 0.049);
    sculpt(upper, "biceps", `biceps-long-head-${i}`, -s * 0.015, 0.49, 0.046, 0.027, 0.68, 0.027, i);
    sculpt(upper, "biceps", `biceps-short-head-${i}`, s * 0.019, 0.47, 0.046, 0.024, 0.59, 0.027, i);
    sculpt(upper, "triceps", `triceps-long-head-${i}`, -s * 0.016, 0.53, -0.039, 0.029, 0.79, 0.03, i);
    sculpt(upper, "triceps", `triceps-lateral-head-${i}`, s * 0.031, 0.52, -0.023, 0.028, 0.68, 0.028, i);
    sculpt(upper, "triceps", `triceps-medial-head-${i}`, 0, 0.25, -0.047, 0.022, 0.33, 0.019, i);
    const deltoid = sculpt(upper, "shoulders", `deltoid-middle-cap-${i}`, s * 0.024, 0.9, 0, 0.068, 0.36, 0.061, i);
    deltoid.rotation.z = s * -0.08;
    sculpt(upper, "shoulders", `deltoid-anterior-cap-${i}`, s * 0.011, 0.87, 0.049, 0.043, 0.34, 0.031, i);
    sculpt(upper, "shoulders", `deltoid-posterior-cap-${i}`, s * 0.013, 0.88, -0.048, 0.044, 0.34, 0.029, i);
    detail(upper, `distal-biceps-tendon-${i}`, 0, 0.089, 0.037, 0.011, 0.21, 0.009);
    detail(upper, `olecranon-elbow-contour-${i}`, 0, 0.014, -0.012, 0.077, 0.14, 0.074, block);

    const forearm = limb("forearm", "elbows", "hands", i, 0.039, 0.034);
    sculpt(forearm, "forearms", `forearm-flexor-belly-${i}`, -s * 0.011, 0.59, 0.03, 0.023, 0.75, 0.022, i);
    sculpt(forearm, "forearms", `brachioradialis-${i}`, s * 0.025, 0.67, 0.006, 0.023, 0.72, 0.024, i);
    sculpt(forearm, "forearms", `forearm-extensor-belly-${i}`, -s * 0.009, 0.63, -0.027, 0.029, 0.71, 0.021, i);
    detail(forearm, `wrist-flexor-tendon-${i}`, -0.009, 0.17, 0.022, 0.006, 0.3, 0.006);
    detail(forearm, `wrist-extensor-tendon-${i}`, 0.009, 0.19, -0.023, 0.006, 0.34, 0.006);
    detail(forearm, `wrist-contour-${i}`, 0, 0.024, 0, 0.051, 0.08, 0.047, block);

    const hand = new THREE.Group(); hand.name = `gripping-hand-${i}`;
    hand.userData = { anatomicalGroup: "hand", side: i, contact: new THREE.Vector3(), anchor: "hands" }; anatomy.add(hand); hands.push(hand);
    const palm = addMesh(hand, block, neutral, `palm-${i}`, { anatomicalGroup: "hand", role: "neutral", side: i });
    palm.position.set(s * 0.019, 0.017, -0.021); palm.scale.set(0.055, 0.089, 0.036);
    // Four distinct curled digits close around the EXACT contact origin.
    for (let finger = 0; finger < 4; finger++) {
      const y = -0.019 + finger * 0.019;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.038, y, -0.018), new THREE.Vector3(s * 0.034, y, 0.015),
        new THREE.Vector3(s * 0.016, y, 0.028), new THREE.Vector3(-s * 0.008, y, 0.015),
        new THREE.Vector3(-s * 0.013, y, 0.002),
      ]);
      addMesh(hand, own(new THREE.TubeGeometry(curve, 12, 0.0065, 6, false)), neutral, `curled-finger-${i}-${finger}`, { anatomicalGroup: "hand", role: "neutral", side: i });
    }
    const thumbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.028, 0.045, -0.015), new THREE.Vector3(s * 0.004, 0.044, 0.025),
      new THREE.Vector3(-s * 0.019, 0.023, 0.012),
    ]);
    addMesh(hand, own(new THREE.TubeGeometry(thumbCurve, 10, 0.009, 7, false)), neutral, `opposing-thumb-${i}`, { anatomicalGroup: "hand", side: i, role: "neutral" });

    const hip = new THREE.Group(); hip.name = `live-hip-muscles-${i}`; anatomy.add(hip); hips.push(hip);
    sculpt(hip, "glutes", `gluteus-maximus-${i}`, -s * 0.035, -0.029, -0.076, 0.092, 0.193, 0.073, i);
    const medius = sculpt(hip, "glute_medius", `gluteus-medius-fan-${i}`, s * 0.008, 0.035, -0.018, 0.052, 0.143, 0.052, i);
    medius.rotation.z = s * 0.29;

    const thigh = limb("thigh", "hips", "knees", i, 0.078, 0.069);
    sculpt(thigh, "quads", `rectus-femoris-${i}`, 0, 0.54, 0.064, 0.037, 0.79, 0.03, i);
    sculpt(thigh, "quads", `vastus-lateralis-${i}`, s * 0.045, 0.51, 0.042, 0.039, 0.82, 0.035, i);
    sculpt(thigh, "quads", `vastus-medialis-teardrop-${i}`, -s * 0.044, 0.272, 0.051, 0.036, 0.45, 0.033, i);
    sculpt(thigh, "hamstrings", `biceps-femoris-${i}`, s * 0.028, 0.52, -0.06, 0.034, 0.83, 0.029, i);
    sculpt(thigh, "hamstrings", `semitendinosus-semimembranosus-${i}`, -s * 0.029, 0.48, -0.057, 0.032, 0.82, 0.029, i);
    const adductor = sculpt(thigh, "adductors", `adductor-longus-magnus-${i}`, -s * 0.067, 0.663, 0.004, 0.036, 0.65, 0.039, i);
    adductor.rotation.z = -s * 0.025;
    detail(thigh, `quadriceps-tendon-${i}`, 0, 0.052, 0.048, 0.022, 0.14, 0.013);
    detail(thigh, `medial-knee-tendon-${i}`, -s * 0.035, 0.034, -0.021, 0.009, 0.15, 0.009);

    const calf = limb("lower-leg", "knees", "feet", i, 0.043, 0.037);
    sculpt(calf, "calves", `gastrocnemius-medial-head-${i}`, -s * 0.022, 0.687, -0.041, 0.028, 0.48, 0.033, i);
    sculpt(calf, "calves", `gastrocnemius-lateral-head-${i}`, s * 0.022, 0.71, -0.036, 0.026, 0.43, 0.031, i);
    sculpt(calf, "calves", `soleus-${i}`, 0, 0.47, -0.026, 0.036, 0.56, 0.028, i);
    sculpt(calf, "tibialis_anterior", `tibialis-anterior-${i}`, s * 0.018, 0.565, 0.033, 0.02, 0.78, 0.016, i);
    detail(calf, `achilles-tendon-${i}`, 0, 0.166, -0.027, 0.01, 0.34, 0.014);
    detail(calf, `patella-${i}`, 0, 0.981, 0.043, 0.071, 0.143, 0.027, block);
    detail(calf, `tibial-crest-${i}`, -s * 0.008, 0.49, 0.037, 0.005, 0.75, 0.006);
    detail(calf, `ankle-malleoli-${i}`, 0, 0.018, 0, 0.068, 0.1, 0.054, block);
    const foot = new THREE.Group(); foot.name = `neutral-foot-${i}`;
    foot.userData = { anatomicalGroup: "foot", side: i, contact: new THREE.Vector3(), anchor: "feet" }; anatomy.add(foot); feet.push(foot);
    const footBody = addMesh(foot, block, neutral, `instep-and-toe-contour-${i}`, { anatomicalGroup: "foot", side: i, role: "neutral" });
    footBody.position.set(0, -0.012, 0.052); footBody.scale.set(0.092, 0.069, 0.224);
    const instep = detail(foot, `instep-tendon-${i}`, 0, 0.025, 0.024, 0.036, 0.122, 0.031);
    instep.rotation.x = 1.07;
  }

  // Equipment topology is obtained once from the authoritative apparatus model.
  // Compiled endpoint bindings below reproduce its exact moving contacts without
  // creating per-frame arrays, geometries, materials, vectors, or closures.
  const initialPose = getMotionPose(spec.id, 0);
  const initialApparatus = getMotionApparatus(spec.id, initialPose);
  interface MachinePart { segment: ApparatusSegment; object: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; updateEndpoints(p: MotionPose): void; }
  const parts: MachinePart[] = [];
  const sideIndex = (part: string) => part.endsWith("-1") ? 1 : 0;
  const point = (out: THREE.Vector3, p: Point3, dx = 0, dy = 0, dz = 0) => out.set(p[0] + dx, p[1] + dy, p[2] + dz);
  for (const segment of initialApparatus.segments) {
    const { part, kind } = segment;
    const i = sideIndex(part), s = i ? 1 : -1;
    const roller = /roller|restraint|thigh-lock|foot-lock/.test(part);
    const geometry = kind === "handle" || kind === "cable" || roller ? cylinder : kind === "pad" ? block : box;
    const material = kind === "pad" ? upholstery : kind === "handle" ? rubber : kind === "cable" ? darkSteel : kind === "footplate" ? darkSteel : kind === "lever" ? chrome : steel;
    const object = addMesh(machine, geometry, material, part, { apparatusPart: part, apparatusKind: kind, a: new THREE.Vector3(), b: new THREE.Vector3(), authoritativeSegment: true });
    const a = new THREE.Vector3(...segment.a), b = new THREE.Vector3(...segment.b);
    let updateEndpoints: (p: MotionPose) => void = () => {};
    if (part === "seat-post") updateEndpoints = p => { a.set(0, 0.03, p.hip[2]); b.set(0, p.hip[1] - 0.08, p.hip[2]); };
    else if (part === "seat") updateEndpoints = p => { a.set(-0.29, p.hip[1] - 0.04, p.hip[2]); b.set(0.29, p.hip[1] - 0.04, p.hip[2] + 0.12); };
    else if (part === "back-pad") updateEndpoints = p => { a.set(0, p.hip[1], p.hip[2] - 0.12); b.set(0, p.neck[1] - 0.09, p.neck[2] - 0.12); };
    else if (part.startsWith("hand-grip-")) updateEndpoints = p => { point(a, p.hands[i]); point(b, p.hands[i], 0, 0.07); };
    else if (part === "wide-pull-bar") updateEndpoints = p => { point(a, p.hands[0]); point(b, p.hands[1]); };
    else if (part === "overhead-cable") updateEndpoints = p => b.set(0, p.hands[0][1], p.hands[0][2]);
    else if (part.startsWith("row-cable-")) updateEndpoints = p => point(b, p.hands[i]);
    else if (part.startsWith("row-footplate-")) updateEndpoints = p => { point(a, p.feet[i], 0, -0.03); point(b, p.feet[i], 0, 0.2, 0.08); };
    else if (part.startsWith("arm-lever-") || part.startsWith("crunch-lever-")) updateEndpoints = p => point(b, p.hands[i]);
    else if (part.startsWith("fly-forearm-pad-") || part.startsWith("crunch-arm-pad-") || part.startsWith("elbow-lever-")) updateEndpoints = p => { point(a, p.elbows[i]); point(b, p.hands[i]); };
    else if (part.startsWith("upper-arm-pad-")) updateEndpoints = p => { a.set(p.shoulders[i][0], 1.3, 0.13); point(b, p.elbows[i]); };
    else if (part === "sled-footplate") updateEndpoints = p => { a.set(-0.38, p.feet[0][1], p.feet[0][2]); b.set(0.38, p.feet[1][1], p.feet[0][2]); };
    else if (part === "sled-plate-height") updateEndpoints = p => { a.set(0, p.feet[0][1] - 0.1, p.feet[0][2]); b.set(0, p.feet[0][1] + 0.25, p.feet[0][2]); };
    else if (part.startsWith("foot-contact-")) updateEndpoints = p => { point(a, p.feet[i]); point(b, p.feet[i]); };
    else if (part.startsWith("knee-pivot-")) updateEndpoints = p => { a.set(p.knees[i][0], 0.03, p.knees[i][2]); point(b, p.knees[i]); };
    else if (part.startsWith("shin-lever-")) updateEndpoints = p => { point(a, p.knees[i]); point(b, p.feet[i]); };
    else if (part.startsWith("ankle-roller-")) updateEndpoints = p => { point(a, p.feet[i]); point(b, p.feet[i], s * 0.07); };
    else if (part.startsWith("hip-swing-arm-")) updateEndpoints = p => { a.set(p.hips[i][0], 0.65, 0.03); point(b, p.knees[i]); };
    else if (part.startsWith("knee-contact-")) updateEndpoints = p => { point(a, p.knees[i]); point(b, p.knees[i], s * (spec.id === "hip-adduction" ? -0.08 : 0.08), 0.12); };
    else if (part.startsWith("hip-footrest-")) updateEndpoints = p => { point(a, p.feet[i]); point(b, p.feet[i], 0, 0, 0.15); };
    else if (part.startsWith("raise-arm-")) updateEndpoints = p => point(b, p.elbows[i]);
    else if (part.startsWith("upper-arm-lift-pad-")) updateEndpoints = p => { point(a, p.elbows[i]); point(b, p.elbows[i], 0, 0.07); };
    else if (part === "crunch-foot-lock" || part === "back-foot-rest") updateEndpoints = p => { point(a, p.feet[0]); point(b, p.feet[1]); };
    else if (part === "back-swing-lever") updateEndpoints = p => b.set(0, p.neck[1] - 0.16, p.neck[2] - 0.1);
    else if (part === "moving-back-pad") updateEndpoints = p => { a.set(-0.25, p.neck[1] - 0.16, p.neck[2] - 0.1); b.set(0.25, p.neck[1] - 0.16, p.neck[2] - 0.1); };
    parts.push({ segment, object, a, b, updateEndpoints });
    // Distinct real pivot hardware, parented to the authoritative beam so it
    // follows the moving lever without any independent pose approximation.
    if (kind === "lever") {
      const collar = addMesh(object, torus, accent, `${part}-pivot-collar`, { apparatusPart: `${part}-pivot-collar`, apparatusKind: "hardware" });
      // Compensated in update: a child of scaled beams must not become stretched.
      collar.userData.pivotCollar = true;
    }
  }
  const staticBox = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, material = steel) => {
    const m = addMesh(machine, box, material, name, { apparatusPart: name, apparatusKind: "frame-detail" });
    m.position.set(x, y, z); m.scale.set(w, h, d); return m;
  };
  for (const s of [-1, 1]) {
    staticBox(`floor-skid-${s}`, s * 0.63, 0.04, 0.24, 0.064, 0.065, 1.40, darkSteel);
    staticBox(`skid-endcap-rear-${s}`, s * 0.63, 0.04, -0.47, 0.073, 0.074, 0.053, rubber);
    staticBox(`skid-endcap-front-${s}`, s * 0.63, 0.04, 0.95, 0.073, 0.074, 0.053, rubber);
  }
  staticBox("rear-base-crossbrace", 0, 0.055, -0.36, 1.34, 0.048, 0.058);
  // Original selectorized resistance unit: twelve individual plates, two chrome
  // guides, a selector pin and a top lift plate. Cable machines get real sheaves
  // and a routing return cable, not a single floating line.
  const isCable = spec.id === "lat-pulldown" || spec.id === "seated-row";
  const stackX = -0.82, stackZ = -0.29;
  staticBox("weight-stack-base", stackX, 0.11, stackZ, 0.29, 0.10, 0.25, darkSteel);
  staticBox("weight-stack-guard-rear", stackX, 0.67, stackZ - 0.125, 0.29, 1.10, 0.025, darkSteel);
  for (const s of [-1, 1]) {
    const rail = addMesh(machine, cylinder, chrome, `stack-guide-${s}`, { apparatusPart: `stack-guide-${s}`, apparatusKind: "weightstack" });
    rail.position.set(stackX + s * 0.089, 0.78, stackZ); rail.scale.set(0.009, 1.25, 0.009);
  }
  for (let i = 0; i < 12; i++) staticBox(`weight-plate-${i}`, stackX, 0.18 + i * 0.039, stackZ, 0.25, 0.032, 0.185, i % 2 ? darkSteel : steel);
  const liftPlate = staticBox("weight-stack-lift-plate", stackX, 0.68, stackZ, 0.26, 0.04, 0.19, accent);
  const selector = addMesh(machine, cylinder, chrome, "weight-selector-pin", { apparatusPart: "weight-selector-pin", apparatusKind: "weightstack" });
  selector.position.set(stackX, 0.378, stackZ + 0.116); selector.rotation.x = Math.PI / 2; selector.scale.set(0.012, 0.07, 0.012);
  const pulley = (name: string, x: number, y: number, z: number, radius: number) => {
    const rim = addMesh(machine, torus, rubber, name, { apparatusPart: name, apparatusKind: "pulley" });
    rim.position.set(x, y, z); rim.rotation.y = Math.PI / 2; rim.scale.setScalar(radius);
    const hub = addMesh(machine, cylinder, chrome, `${name}-axle`, { apparatusPart: `${name}-axle`, apparatusKind: "hardware" });
    hub.position.copy(rim.position); hub.rotation.z = Math.PI / 2; hub.scale.set(0.018, 0.084, 0.018);
  };
  if (isCable) {
    staticBox("selector-tower-upright", stackX - 0.14, 1.08, stackZ, 0.049, 2.10, 0.049);
    staticBox("selector-tower-top", stackX, 2.12, stackZ, 0.36, 0.055, 0.068);
    pulley("weight-stack-return-pulley", stackX, 2.06, stackZ, 0.066);
    const returnCable = addMesh(machine, cylinder, darkSteel, "weight-stack-return-cable", { apparatusPart: "weight-stack-return-cable", apparatusKind: "cable-detail" });
    returnCable.position.set(stackX, 1.39, stackZ + 0.055); returnCable.scale.set(0.004, 1.34, 0.004);
    if (spec.id === "lat-pulldown") pulley("overhead-pulley", 0, 2.19, 0.15, 0.068);
    else {
      pulley("row-low-pulley", 0, 1.1, 1.05, 0.061);
      staticBox("row-cable-channel", -0.41, 0.065, 0.4, 0.84, 0.04, 0.045, darkSteel).rotation.y = -1.1;
    }
  }

  const floor = addMesh(scene, own(new THREE.PlaneGeometry(8, 8)), mat("#181f28", 0.94, 0.01), "studio-floor", { environment: true });
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.043;
  const grid = new THREE.GridHelper(6, 30, "#7e8a96", "#465260"); grid.name = "light-floor-grid"; grid.position.y = -0.041;
  const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
  gridMaterials.forEach(m => { m.transparent = true; m.opacity = 0.15; resources.materials.add(m); });
  resources.geometries.add(grid.geometry); scene.add(grid);
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: "#05080c", transparent: true, opacity: 0.33, depthWrite: false }); resources.materials.add(shadowMaterial);
  const contactShadow = addMesh(scene, own(new THREE.CircleGeometry(1, 48)), shadowMaterial, "soft-contact-ellipse", { environment: true });
  contactShadow.rotation.x = -Math.PI / 2; contactShadow.position.set(0, -0.039, 0.22); contactShadow.scale.set(1.18, 0.83, 1);
  scene.add(new THREE.HemisphereLight("#f4f7ff", "#59616d", 1.05));
  const light = (name: string, color: string, intensity: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, intensity); l.name = name; l.position.set(x, y, z); l.target.position.set(0, 0.95, 0.15); scene.add(l, l.target); return l;
  };
  const key = light("white-studio-key", "#ffffff", 2.4, 2.5, 4.5, 4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -2; key.shadow.camera.right = 2;
  key.shadow.camera.top = 2.5; key.shadow.camera.bottom = -2; key.shadow.camera.near = 0.1; key.shadow.camera.far = 12;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025;
  light("white-front-fill", "#e5edff", 1.05, -3, 2.2, 3);
  light("white-posterior-rim", "#e9f5ff", 2.3, -1, 3.2, -3);

  const direction = new THREE.Vector3(), xAxis = new THREE.Vector3(), zAxis = new THREE.Vector3();
  const torsoX = new THREE.Vector3(), torsoY = new THREE.Vector3(), torsoZ = new THREE.Vector3();
  const aTemp = new THREE.Vector3(), bTemp = new THREE.Vector3(), basis = new THREE.Matrix4();
  const worldFront = new THREE.Vector3(0, 0, 1), worldUp = new THREE.Vector3(0, 1, 0);
  // Sets a stable orthonormal basis, with front/back tied to the live torso rather
  // than to a 2D viewing plane. This preserves true foreground occlusion.
  const orient = (object: THREE.Object3D, proximal: THREE.Vector3, distal: THREE.Vector3, front: THREE.Vector3) => {
    direction.copy(proximal).sub(distal);
    const length = Math.max(0.0001, direction.length()); direction.divideScalar(length);
    zAxis.copy(front).addScaledVector(direction, -front.dot(direction));
    if (zAxis.lengthSq() < 0.00001) {
      zAxis.copy(torsoY).addScaledVector(direction, -torsoY.dot(direction));
      if (zAxis.lengthSq() < 0.00001) zAxis.copy(worldUp).addScaledVector(direction, -worldUp.dot(direction));
      if (zAxis.lengthSq() < 0.00001) zAxis.set(1, 0, 0).addScaledVector(direction, -direction.x);
    }
    zAxis.normalize(); xAxis.crossVectors(direction, zAxis).normalize(); zAxis.crossVectors(xAxis, direction).normalize();
    basis.makeBasis(xAxis, direction, zAxis); object.quaternion.setFromRotationMatrix(basis);
    return length;
  };
  const updatePart = (part: MachinePart, pose: MotionPose) => {
    part.updateEndpoints(pose);
    const { object, a, b, segment } = part;
    (object.userData.a as THREE.Vector3).copy(a); (object.userData.b as THREE.Vector3).copy(b);
    object.position.copy(a).add(b).multiplyScalar(0.5);
    const length = orient(object, b, a, worldFront);
    const name = segment.part, kind = segment.kind;
    let w = kind === "lever" ? 0.044 : 0.05, d = kind === "lever" ? 0.045 : 0.056, h = length;
    if (kind === "cable") { w = d = 0.004; }
    else if (kind === "handle") { w = d = name === "wide-pull-bar" ? 0.014 : 0.015; }
    else if (kind === "pad") {
      if (/roller|restraint|thigh-lock|foot-lock/.test(name)) { w = d = 0.057; h = Math.max(length, 0.085); }
      else { w = /back-pad/.test(name) ? 0.39 : /chest-pad/.test(name) ? 0.3 : /moving-back/.test(name) ? 0.20 : 0.145; d = 0.077; h = Math.max(length, 0.105); }
      if (name === "seat") { object.quaternion.identity(); w = 0.60; h = 0.072; d = 0.34; }
    } else if (kind === "footplate") {
      w = name === "sled-plate-height" ? 0.68 : name === "sled-footplate" ? 0.34 : name.startsWith("foot-contact") ? 0.085 : 0.18;
      d = name === "sled-plate-height" ? 0.032 : name.startsWith("foot-contact") ? 0.044 : 0.04;
      h = Math.max(length, name.startsWith("foot-contact") ? 0.14 : 0.15);
    }
    object.scale.set(w, h, d);
    // A compact circular bearing at a lever's fixed endpoint, using a world-sized
    // torus despite its parent's non-uniform transform.
    for (const child of object.children) if (child.userData.pivotCollar) {
      child.position.set(0, -0.5, 0); child.scale.set(0.052 / w, 0.052 / h, 0.052 / d);
    }
  };

  let disposed = false;
  const update = (pose: MotionPose) => {
    if (disposed) return;
    copyPoint(aTemp, pose.hip); copyPoint(bTemp, pose.neck);
    torsoY.copy(bTemp).sub(aTemp).normalize();
    torsoX.set(pose.shoulders[1][0] - pose.shoulders[0][0], pose.shoulders[1][1] - pose.shoulders[0][1], pose.shoulders[1][2] - pose.shoulders[0][2]);
    torsoX.addScaledVector(torsoY, -torsoX.dot(torsoY)).normalize();
    torsoZ.crossVectors(torsoX, torsoY).normalize(); torsoX.crossVectors(torsoY, torsoZ).normalize();
    basis.makeBasis(torsoX, torsoY, torsoZ);
    torso.position.copy(aTemp); torso.quaternion.setFromRotationMatrix(basis);
    torso.scale.set(Math.max(0.75, Math.abs(pose.shoulders[1][0] - pose.shoulders[0][0]) / 0.46), aTemp.distanceTo(bTemp) / 0.62, 1);
    neck.position.copy(bTemp); neck.quaternion.copy(torso.quaternion);
    copyPoint(head.position, pose.head); head.quaternion.copy(torso.quaternion);
    for (const item of limbs) {
      const proximal = pose[item.proximal] as [Point3, Point3], distal = pose[item.distal] as [Point3, Point3];
      copyPoint(aTemp, proximal[item.side]); copyPoint(bTemp, distal[item.side]);
      item.group.position.copy(bTemp); const length = orient(item.group, aTemp, bTemp, torsoZ); item.group.scale.set(1, length, 1);
    }
    for (let i = 0; i < 2; i++) {
      copyPoint(hands[i].position, pose.hands[i]); (hands[i].userData.contact as THREE.Vector3).copy(hands[i].position);
      hands[i].quaternion.identity();
      if (spec.id === "lat-pulldown") hands[i].rotation.z = Math.PI / 2;
      copyPoint(feet[i].position, pose.feet[i]); (feet[i].userData.contact as THREE.Vector3).copy(feet[i].position);
      feet[i].quaternion.identity(); if (spec.id === "leg-press") feet[i].rotation.x = -Math.PI / 2;
      copyPoint(hips[i].position, pose.hips[i]); hips[i].quaternion.copy(torso.quaternion);
    }
    for (const part of parts) updatePart(part, pose);
    liftPlate.position.y = 0.68 + pose.contraction * 0.10;
    scene.updateMatrixWorld(true);
  };

  const focus = new THREE.Vector3(0, 1.08, 0.30);
  let yaw = 0.58, aspect = 1;
  const moveCamera = () => {
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    // Fixed all-phase machine envelope, including 2.19m towers and the long sled.
    // Portrait devices pull back; wide devices keep the full body vertically fit.
    const vertical = 1.80 / Math.tan(halfFov);
    const horizontal = 1.60 / (Math.tan(halfFov) * aspect);
    const distance = Math.max(vertical, horizontal);
    camera.position.set(focus.x + Math.sin(yaw) * distance, focus.y + distance * 0.19, focus.z + Math.cos(yaw) * distance);
    camera.lookAt(focus); camera.updateMatrixWorld(true);
  };
  const setView = (view: "front" | "back" | "three-quarter") => { if (disposed) return; yaw = view === "front" ? 0 : view === "back" ? Math.PI : 0.58; moveCamera(); };
  const rotate = (delta: number) => { if (!disposed && Number.isFinite(delta)) { yaw = (yaw + delta) % TAU; moveCamera(); } };
  const resize = (width: number, height: number) => {
    if (disposed) return;
    aspect = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? Math.max(0.15, Math.min(8, width / height)) : 1;
    camera.aspect = aspect; camera.updateProjectionMatrix(); moveCamera();
  };
  scene.userData = {
    kind: "original-procedural-exercise-anatomy", exerciseId: spec.id, highlight,
    primaryMuscles: [...spec.primary], secondaryMuscles: spec.secondary.filter(id => !primary.has(id)),
    educationalDisclaimer: "Stylized educational muscle anatomy and generic machine; not medical geometry or measured activation.",
    rendererRecommendations: EXERCISE_ANATOMY_RENDER_OPTIONS,
    contactSpace: "world", topologyStable: true, disposed: false,
  };
  update(initialPose); moveCamera();
  const dispose = () => {
    if (disposed) return;
    disposed = true; scene.userData.disposed = true;
    // Shared resources occur on many muscles/parts. Dispose each exactly once.
    resources.geometries.forEach(g => g.dispose()); resources.materials.forEach(m => m.dispose());
    key.shadow.dispose(); scene.clear(); resources.geometries.clear(); resources.materials.clear();
  };
  return { scene, camera, update, setView, rotate, resize, dispose };
}
