import * as THREE from "three";
import type { GripCheckSample } from "./props3d_core";

export type { GripCheckSample };

export type SceneLandmark = { node: THREE.Object3D; local?: THREE.Vector3 };
export type ReadSceneAsset = (publicPath: string) => Promise<ArrayBuffer>;
export type SkinnedRegion = { mesh: THREE.SkinnedMesh; indices: readonly number[] };
export type SceneTarget = {
  name: string;
  meshes: readonly THREE.Object3D[];
  regions?: readonly SkinnedRegion[];
  eyes?: readonly SceneLandmark[];
  contact?: readonly SceneLandmark[];
  allowBottomCrop?: boolean;
};
export type SceneFraming = {
  targets: readonly SceneTarget[];
  occluders: readonly { name: string; object: THREE.Object3D }[];
  grips?: readonly GripCheckSample[];
};

function visible(node: THREE.Object3D): boolean {
  return node.visible && (!node.parent || visible(node.parent));
}

export function skinRegion(meshes: readonly THREE.SkinnedMesh[], joint: THREE.Object3D): SkinnedRegion[] {
  const jointTree = new Set<THREE.Object3D>();
  joint.traverse((node) => jointTree.add(node));
  return meshes.flatMap((mesh) => {
    const boneNumbers = new Set(mesh.skeleton.bones.flatMap((bone, i) => jointTree.has(bone) ? [i] : []));
    const index = mesh.geometry.getAttribute("skinIndex");
    const weight = mesh.geometry.getAttribute("skinWeight");
    if (!index || !weight || !boneNumbers.size) return [];
    const indices = [];
    for (let i = 0; i < index.count; i++) {
      const lead = [0, 1, 2, 3].reduce((total, part) => total +
        (boneNumbers.has(index.getComponent(i, part)) ? weight.getComponent(i, part) : 0), 0);
      if (lead > 0.5) indices.push(i);
    }
    return indices.length ? [{mesh, indices}] : [];
  });
}

function bounds(objects: readonly THREE.Object3D[], regions: readonly SkinnedRegion[] = [], includeCorners = false) {
  const result = new THREE.Box3();
  const corners: [number, number, number][] = [];
  const point = new THREE.Vector3();
  const addBox = (box: THREE.Box3, matrix: THREE.Matrix4) => {
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      point.set(x, y, z).applyMatrix4(matrix);
      result.expandByPoint(point);
      if (includeCorners) corners.push(point.toArray());
    }
  };
  for (const object of objects) {
    if (!visible(object)) continue;
    object.traverseVisible((node) => {
      if (!(node as THREE.Mesh).isMesh) return;
      const mesh = node as THREE.Mesh;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        const skinned = mesh as THREE.SkinnedMesh;
        skinned.computeBoundingBox();
        if (skinned.boundingBox && !skinned.boundingBox.isEmpty()) addBox(skinned.boundingBox, mesh.matrixWorld);
      } else {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (mesh.geometry.boundingBox && !mesh.geometry.boundingBox.isEmpty()) addBox(mesh.geometry.boundingBox, mesh.matrixWorld);
      }
    });
  }
  const regionBounds = new THREE.Box3();
  for (const {mesh, indices} of regions) {
    if (!visible(mesh)) continue;
    regionBounds.makeEmpty();
    for (const i of indices) regionBounds.expandByPoint(mesh.getVertexPosition(i, point));
    if (!regionBounds.isEmpty()) addBox(regionBounds, mesh.matrixWorld);
  }
  return result.isEmpty() ? null : {
    min: result.min.toArray(), max: result.max.toArray(), corners: includeCorners ? corners : undefined,
  };
}

export function readSceneFraming(camera: THREE.PerspectiveCamera, bindings: SceneFraming) {
  const points = (list: readonly SceneLandmark[] = []) => list.filter(({node}) => visible(node))
    .map(({node, local}) => (local?.clone() ?? new THREE.Vector3()).applyMatrix4(node.matrixWorld).toArray());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const reference = new THREE.Vector3().crossVectors(direction, new THREE.Vector3(0, 1, 0)).normalize();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const roll = reference.lengthSq() > 0 ? Math.atan2(
    right.dot(new THREE.Vector3().crossVectors(reference, direction)), right.dot(reference),
  ) : 0;
  return {
    camera: {matrix: camera.matrixWorld.toArray(), fov: camera.fov, roll, near: camera.near, far: camera.far},
    targets: bindings.targets.flatMap(({name, meshes, regions, eyes, contact, allowBottomCrop}) => {
      const box = bounds(meshes, regions, true);
      return box ? [{name, ...box, eyes: points(eyes), contact: points(contact), allowBottomCrop}] : [];
    }),
    occluders: bindings.occluders.flatMap(({name, object}) => {
      const box = bounds([object]);
      return box ? [{name, ...box}] : [];
    }),
    grips: bindings.grips ? [...bindings.grips] : [],
  };
}

export function readPlaybackState(root: THREE.Object3D): unknown[] {
  root.updateWorldMatrix(true, true);
  const state: unknown[] = [];
  const materials = new Map<THREE.Material, number>();
  function materialState(material: THREE.Material): number {
    const seen = materials.get(material);
    if (seen !== undefined) return seen;
    const index = materials.size;
    materials.set(material, index);
    const {color, uniforms, emissiveIntensity} = material as THREE.MeshStandardMaterial & THREE.ShaderMaterial;
    const values = Object.entries(uniforms ?? {}).flatMap<[string, number | boolean | number[]]>(([name, uniform]) => {
      const value = uniform.value;
      if (typeof value === "number" || typeof value === "boolean") return [[name, value]];
      if (value instanceof THREE.Vector2 || value instanceof THREE.Vector3 || value instanceof THREE.Vector4 || value instanceof THREE.Color) {
        return [[name, value.toArray()]];
      }
      return [];
    });
    state.push(["material", index, material.visible, material.opacity, color?.toArray() ?? null, emissiveIntensity ?? null, values]);
    return index;
  }
  root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh;
    const geometry = mesh.geometry as THREE.InstancedBufferGeometry | undefined;
    const entry: unknown[] = [node.name, node.type, ...node.matrixWorld.elements];
    if (mesh.material) entry.push((Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(materialState));
    if ((node as THREE.Light).isLight) {
      const light = node as THREE.Light;
      entry.push(light.intensity, light.color.toArray());
    }
    if (mesh.morphTargetInfluences) entry.push(mesh.morphTargetInfluences.slice());
    if (geometry && (geometry.isInstancedBufferGeometry || Number.isFinite(geometry.drawRange.count))) {
      const instances = geometry.isInstancedBufferGeometry ? geometry.instanceCount : undefined;
      const {start, count} = geometry.drawRange;
      const indices = instances === undefined ? geometry.index?.array.subarray(start, start + count) : undefined;
      let vertexCount = indices ? 0 : start + count;
      if (indices) for (const i of indices) vertexCount = Math.max(vertexCount, i + 1);
      entry.push(instances ?? [start, count, indices ? Array.from(indices) : null]);
      for (const attribute of Object.values(geometry.attributes)) {
        if (attribute instanceof THREE.BufferAttribute && attribute.usage === THREE.DynamicDrawUsage) {
          const active = attribute instanceof THREE.InstancedBufferAttribute ? instances ?? 0 : vertexCount;
          entry.push(Array.from(attribute.array.subarray(0, active * attribute.itemSize)));
        }
      }
    }
    state.push(entry);
  });
  return state;
}
