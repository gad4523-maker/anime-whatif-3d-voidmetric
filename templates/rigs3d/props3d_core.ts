// Voidmetric Zero-Hardcoding Pure 3D Hand-Bone Socket Attachment Primitives
// Sculpt 100% custom anime props/weapons/tools per episode and attach them directly inside `Hand3D`!
//
// Hand3D Local Coordinate Frame (`wrist` joint origin = [0, 0, 0]):
//   - Wrist -> Fingertips axis : -Y (palm spans y = 0 .. -0.088; fingertips reach ~ -0.17)
//   - Palm Front Normal       : +Z (back of hand faces -Z; closed fingers curl +Z -> +Y)
//   - Thumb / Index side      : -side * X (pinky sits at +side * X; side = -1 right, +1 left)
//   - Closed Fist Tunnel      : pos = [0, -0.062, +0.026] along palm X axis
//   IMPORTANT: NEVER position held props at guessed world coordinates in `cast.ts`, and ALWAYS verify
//   socket rotations (e.g. for a +Y blade shaft: positive `rot.x` around +0.55 tilts +Y forward/up over
//   a bent arm shoulder rest, while +Math.PI*0.72..0.90 points +Y out forward past the thumb-index web)!
import * as THREE from "three";
import type { HandSocket2D } from "./puppet2d_core";

export type HandLike = HandSocket2D | { root: THREE.Object3D };

/** Attach ANY custom 3D prop directly to a character's hand/socket (`hand.root`). */
export function attachToHand(
  hand: HandLike,
  prop: THREE.Object3D,
  opts: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: number; name?: string } = {}
): THREE.Group {
  const socket = new THREE.Group();
  socket.name = opts.name ?? "hand_prop_socket";
  socket.position.set(...(opts.pos ?? [0, -0.02, 0.028]));
  socket.rotation.set(...(opts.rot ?? [Math.PI * 0.5, 0, 0]));
  if (opts.scale !== undefined) socket.scale.setScalar(opts.scale);
  socket.add(prop);
  hand.root.add(socket);
  return socket;
}

/** Attach a gripped prop (handle/hilt/shaft) through the hand grip axis at `gripY` (clamped below `guardY` if provided). */
export function attachThroughGrip(
  hand: HandLike,
  prop: THREE.Object3D,
  opts: { gripY?: number; guardY?: number; pos?: [number, number, number]; rot?: [number, number, number]; scale?: number } = {}
): THREE.Group {
  const safeGripY =
    opts.guardY !== undefined ? Math.min(opts.gripY ?? 0.04, opts.guardY - 0.055) : (opts.gripY ?? 0);
  const socket = attachToHand(hand, new THREE.Group(), opts);
  const holder = socket.children[0] as THREE.Group;
  prop.position.y -= safeGripY;
  holder.add(prop);
  return socket;
}

export type GripOwner = "hand" | "world" | "released";

export type GripContactSpec = {
  id: string;
  hand: THREE.Object3D;
  prop: THREE.Object3D;
  owner: GripOwner;
  handFromGrip: THREE.Matrix4;
  propFromGrip: THREE.Matrix4;
  guardY?: number;
  minGuardClearance?: number;
  posToleranceM?: number;
  angleToleranceDeg?: number;
  maxTransferJumpM?: number;
  applyScale?: boolean;
  samplePointsLocal?: readonly [number, number, number][];
  forbiddenBoxes?: readonly THREE.Object3D[];
};

export type GripCheckSample = {
  id: string;
  owner: GripOwner;
  posErrorM: number;
  axisAngleDeg: number;
  rollAngleDeg: number;
  signedAxisDeg: number;
  signedRollDeg: number;
  guardClearanceM: number | null;
  minGuardClearance: number;
  penetrationCount: number;
  mirroredHand: boolean;
  posToleranceM: number;
  angleToleranceDeg: number;
  maxTransferJumpM: number;
  worldPos: [number, number, number];
  worldAxisY: [number, number, number];
  worldAxisZ: [number, number, number];
  pass: boolean;
  reasons: string[];
};

const _posTmp = new THREE.Vector3();
const _quatTmp = new THREE.Quaternion();
const _sclTmp = new THREE.Vector3();
const _eulerTmp = new THREE.Euler();

/** Build a clean rigid local socket matrix from position and XYZ Euler rotation. */
export function makeGripMatrix(
  pos: [number, number, number] = [0, 0, 0],
  rotEuler: [number, number, number] = [0, 0, 0]
): THREE.Matrix4 {
  _posTmp.set(pos[0], pos[1], pos[2]);
  _eulerTmp.set(rotEuler[0], rotEuler[1], rotEuler[2], "XYZ");
  _quatTmp.setFromEuler(_eulerTmp);
  _sclTmp.set(1, 1, 1);
  return new THREE.Matrix4().compose(_posTmp, _quatTmp, _sclTmp);
}

function orthonormalBasis(m: THREE.Matrix4): { x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 } {
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  m.extractBasis(x, y, z);
  y.normalize();
  z.addScaledVector(y, -z.dot(y)).normalize();
  x.crossVectors(y, z).normalize();
  return { x, y, z };
}

/**
 * Constraint-based prop contact solver:
 * Evaluates `worldProp = worldFromHand * handFromGrip * inverse(propFromGrip)`.
 * When `owner === "hand"`, writes local position & quaternion (and optional scale if `applyScale: true`) into `spec.prop`.
 * Handles mirrored (`det < 0`) hand transforms via positive-handed orthonormalization.
 */
export function solveGripTransform(spec: GripContactSpec): THREE.Matrix4 {
  spec.hand.updateWorldMatrix(true, false);
  const worldProp = spec.hand.matrixWorld
    .clone()
    .multiply(spec.handFromGrip)
    .multiply(spec.propFromGrip.clone().invert());

  if (spec.owner === "hand") {
    let localProp = worldProp;
    if (spec.prop.parent) {
      spec.prop.parent.updateWorldMatrix(true, false);
      localProp = spec.prop.parent.matrixWorld.clone().invert().multiply(worldProp);
    }
    const pos = new THREE.Vector3().setFromMatrixPosition(localProp);
    const { x, y, z } = orthonormalBasis(localProp);
    const rotMat = new THREE.Matrix4().makeBasis(x, y, z);
    _quatTmp.setFromRotationMatrix(rotMat);
    spec.prop.position.copy(pos);
    spec.prop.quaternion.copy(_quatTmp);
    if (spec.applyScale) {
      localProp.decompose(_posTmp, new THREE.Quaternion(), _sclTmp);
      spec.prop.scale.set(Math.abs(_sclTmp.x), Math.abs(_sclTmp.y), Math.abs(_sclTmp.z));
    }
    spec.prop.updateMatrixWorld(true);
  }
  return worldProp;
}

function isTreeVisible(node: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = node;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function signedAngleAround(from: THREE.Vector3, to: THREE.Vector3, refAxis: THREE.Vector3): number {
  const cross = new THREE.Vector3().crossVectors(from, to);
  const sinA = cross.dot(refAxis);
  const cosA = THREE.MathUtils.clamp(from.dot(to), -1, 1);
  return THREE.MathUtils.radToDeg(Math.atan2(sinA, cosA));
}

/** Evaluate positional residual, primary/roll signed & unsigned orientation, guard clearance, and multi-landmark penetration. */
export function evaluateGripContact(spec: GripContactSpec): GripCheckSample {
  spec.hand.updateWorldMatrix(true, false);
  spec.prop.updateWorldMatrix(true, false);

  const mirroredHand = spec.hand.matrixWorld.determinant() < 0;
  const expectedGripWorld = spec.hand.matrixWorld.clone().multiply(spec.handFromGrip);
  const actualGripWorld = spec.prop.matrixWorld.clone().multiply(spec.propFromGrip);

  const expPos = new THREE.Vector3().setFromMatrixPosition(expectedGripWorld);
  const actPos = new THREE.Vector3().setFromMatrixPosition(actualGripWorld);

  const expB = orthonormalBasis(expectedGripWorld);
  const actB = orthonormalBasis(actualGripWorld);

  const posErrorM = expPos.distanceTo(actPos);
  const axisAngleDeg = THREE.MathUtils.radToDeg(
    Math.acos(THREE.MathUtils.clamp(expB.y.dot(actB.y), -1, 1))
  );
  const rollAngleDeg = THREE.MathUtils.radToDeg(
    Math.acos(THREE.MathUtils.clamp(expB.z.dot(actB.z), -1, 1))
  );
  const signedAxisDeg = signedAngleAround(expB.y, actB.y, expB.x);
  const signedRollDeg = signedAngleAround(expB.z, actB.z, expB.y);

  const minGuardClearance = spec.minGuardClearance ?? 0.035;
  let guardClearanceM: number | null = null;
  if (spec.guardY !== undefined) {
    const localHandGripPos = expPos
      .clone()
      .applyMatrix4(spec.prop.matrixWorld.clone().invert());
    guardClearanceM = spec.guardY - localHandGripPos.y;
  }

  let penetrationCount = 0;
  if (spec.forbiddenBoxes?.length) {
    const samplePts: THREE.Vector3[] = [];
    if (spec.samplePointsLocal?.length) {
      for (const pt of spec.samplePointsLocal) {
        samplePts.push(new THREE.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(spec.prop.matrixWorld));
      }
    } else {
      samplePts.push(actPos.clone());
      if (spec.guardY !== undefined) {
        samplePts.push(new THREE.Vector3(0, spec.guardY, 0).applyMatrix4(spec.prop.matrixWorld));
        samplePts.push(new THREE.Vector3(0, spec.guardY + 0.18, 0).applyMatrix4(spec.prop.matrixWorld));
      }
    }
    const box = new THREE.Box3();
    for (const blocker of spec.forbiddenBoxes) {
      if (!isTreeVisible(blocker)) continue;
      box.setFromObject(blocker);
      if (box.isEmpty()) continue;
      for (const pt of samplePts) {
        if (box.containsPoint(pt)) {
          penetrationCount += 1;
        }
      }
    }
  }

  const posToleranceM = spec.posToleranceM ?? 0.01;
  const angleToleranceDeg = spec.angleToleranceDeg ?? 15;
  const maxTransferJumpM = spec.maxTransferJumpM ?? 0.02;

  const finiteOk =
    Number.isFinite(posErrorM) &&
    Number.isFinite(axisAngleDeg) &&
    Number.isFinite(rollAngleDeg) &&
    Number.isFinite(actPos.x) &&
    Number.isFinite(actPos.y) &&
    Number.isFinite(actPos.z) &&
    Number.isFinite(actB.y.x) &&
    Number.isFinite(actB.y.y) &&
    Number.isFinite(actB.y.z) &&
    Number.isFinite(actB.z.x) &&
    Number.isFinite(actB.z.y) &&
    Number.isFinite(actB.z.z) &&
    (guardClearanceM === null || Number.isFinite(guardClearanceM));

  const reasons: string[] = [];
  if (!finiteOk) {
    reasons.push("nonfinite grip transform or residual");
  } else if (spec.owner !== "released") {
    if (posErrorM > posToleranceM) {
      reasons.push(`posErrorM=${posErrorM.toFixed(4)}m > ${posToleranceM.toFixed(4)}m`);
    }
    if (axisAngleDeg > angleToleranceDeg) {
      reasons.push(`axisAngleDeg=${axisAngleDeg.toFixed(2)}deg > ${angleToleranceDeg.toFixed(2)}deg`);
    }
    if (rollAngleDeg > angleToleranceDeg) {
      reasons.push(`rollAngleDeg=${rollAngleDeg.toFixed(2)}deg > ${angleToleranceDeg.toFixed(2)}deg`);
    }
    if (guardClearanceM !== null && guardClearanceM < minGuardClearance) {
      reasons.push(`guardClearanceM=${guardClearanceM.toFixed(4)}m < ${minGuardClearance.toFixed(4)}m`);
    }
    if (penetrationCount > 0) {
      reasons.push(`penetrationCount=${penetrationCount}`);
    }
  }

  return {
    id: spec.id,
    owner: spec.owner,
    posErrorM: Number.isFinite(posErrorM) ? Number(posErrorM.toFixed(5)) : Number.NaN,
    axisAngleDeg: Number.isFinite(axisAngleDeg) ? Number(axisAngleDeg.toFixed(3)) : Number.NaN,
    rollAngleDeg: Number.isFinite(rollAngleDeg) ? Number(rollAngleDeg.toFixed(3)) : Number.NaN,
    signedAxisDeg: Number.isFinite(signedAxisDeg) ? Number(signedAxisDeg.toFixed(3)) : Number.NaN,
    signedRollDeg: Number.isFinite(signedRollDeg) ? Number(signedRollDeg.toFixed(3)) : Number.NaN,
    guardClearanceM: guardClearanceM !== null && Number.isFinite(guardClearanceM) ? Number(guardClearanceM.toFixed(5)) : null,
    minGuardClearance,
    penetrationCount,
    mirroredHand,
    posToleranceM,
    angleToleranceDeg,
    maxTransferJumpM,
    worldPos: [Number(actPos.x.toFixed(5)), Number(actPos.y.toFixed(5)), Number(actPos.z.toFixed(5))],
    worldAxisY: [Number(actB.y.x.toFixed(5)), Number(actB.y.y.toFixed(5)), Number(actB.y.z.toFixed(5))],
    worldAxisZ: [Number(actB.z.x.toFixed(5)), Number(actB.z.y.toFixed(5)), Number(actB.z.z.toFixed(5))],
    pass: reasons.length === 0,
    reasons,
  };
}
