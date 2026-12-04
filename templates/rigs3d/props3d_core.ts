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
import { Hand3D } from "./rig3d_core";

/** Attach ANY custom 3D prop directly to a character's `Hand3D` palm/grip socket (`hand.root`). */
export function attachToHand(
  hand: Hand3D,
  prop: THREE.Object3D,
  opts: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: number; name?: string } = {}
): THREE.Group {
  const socket = new THREE.Group();
  socket.name = opts.name ?? "hand_prop_socket";
  socket.position.set(...(opts.pos ?? [0, -0.062, 0.026]));
  socket.rotation.set(...(opts.rot ?? [Math.PI * 0.5, 0, 0]));
  if (opts.scale !== undefined) socket.scale.setScalar(opts.scale);
  socket.add(prop);
  hand.root.add(socket);
  return socket;
}

/** Attach a gripped prop (handle/hilt/shaft) through the closed palm axis at `gripY` (clamped below `guardY` if provided). */
export function attachThroughGrip(
  hand: Hand3D,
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
  forbiddenBoxes?: readonly THREE.Object3D[];
};

export type GripCheckSample = {
  id: string;
  owner: GripOwner;
  posErrorM: number;
  axisAngleDeg: number;
  rollAngleDeg: number;
  guardClearanceM: number | null;
  minGuardClearance: number;
  penetrationCount: number;
  posToleranceM: number;
  angleToleranceDeg: number;
  maxTransferJumpM: number;
  worldPos: [number, number, number];
  worldAxisY: [number, number, number];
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

/**
 * Constraint-based prop contact solver:
 * Evaluates `worldProp = worldFromHand * handFromGrip * inverse(propFromGrip)`.
 * When `owner === "hand"`, writes local position & quaternion into `spec.prop` so it tracks the evaluated hand cleanly.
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
    localProp.decompose(_posTmp, _quatTmp, _sclTmp);
    spec.prop.position.copy(_posTmp);
    spec.prop.quaternion.copy(_quatTmp);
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

/** Evaluate positional residual, primary/roll axis agreement, guard clearance, and forbidden penetration in world space. */
export function evaluateGripContact(spec: GripContactSpec): GripCheckSample {
  spec.hand.updateWorldMatrix(true, false);
  spec.prop.updateWorldMatrix(true, false);

  const expectedGripWorld = spec.hand.matrixWorld.clone().multiply(spec.handFromGrip);
  const actualGripWorld = spec.prop.matrixWorld.clone().multiply(spec.propFromGrip);

  const expPos = new THREE.Vector3().setFromMatrixPosition(expectedGripWorld);
  const actPos = new THREE.Vector3().setFromMatrixPosition(actualGripWorld);

  const expX = new THREE.Vector3();
  const expY = new THREE.Vector3();
  const expZ = new THREE.Vector3();
  expectedGripWorld.extractBasis(expX, expY, expZ);
  expY.normalize();
  expZ.normalize();

  const actX = new THREE.Vector3();
  const actY = new THREE.Vector3();
  const actZ = new THREE.Vector3();
  actualGripWorld.extractBasis(actX, actY, actZ);
  actY.normalize();
  actZ.normalize();

  const posErrorM = expPos.distanceTo(actPos);
  const axisAngleDeg = THREE.MathUtils.radToDeg(
    Math.acos(THREE.MathUtils.clamp(expY.dot(actY), -1, 1))
  );
  const rollAngleDeg = THREE.MathUtils.radToDeg(
    Math.acos(THREE.MathUtils.clamp(expZ.dot(actZ), -1, 1))
  );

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
    const box = new THREE.Box3();
    for (const blocker of spec.forbiddenBoxes) {
      if (!isTreeVisible(blocker)) continue;
      box.setFromObject(blocker);
      if (!box.isEmpty() && box.containsPoint(actPos)) {
        penetrationCount += 1;
      }
    }
  }

  const posToleranceM = spec.posToleranceM ?? 0.01;
  const angleToleranceDeg = spec.angleToleranceDeg ?? 15;
  const maxTransferJumpM = spec.maxTransferJumpM ?? 0.02;

  const reasons: string[] = [];
  if (spec.owner !== "released") {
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
    posErrorM: Number(posErrorM.toFixed(5)),
    axisAngleDeg: Number(axisAngleDeg.toFixed(3)),
    rollAngleDeg: Number(rollAngleDeg.toFixed(3)),
    guardClearanceM: guardClearanceM !== null ? Number(guardClearanceM.toFixed(5)) : null,
    minGuardClearance,
    penetrationCount,
    posToleranceM,
    angleToleranceDeg,
    maxTransferJumpM,
    worldPos: [Number(actPos.x.toFixed(5)), Number(actPos.y.toFixed(5)), Number(actPos.z.toFixed(5))],
    worldAxisY: [Number(actY.x.toFixed(5)), Number(actY.y.toFixed(5)), Number(actY.z.toFixed(5))],
    pass: reasons.length === 0,
    reasons,
  };
}
