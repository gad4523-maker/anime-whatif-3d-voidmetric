// Voidmetric v6.5 Pure 3D Hand-Bone Socket Attachment Primitives (ZERO Hardcoded Prop Presets!)
// Sculpt custom anime props/weapons/fruits/orbs per episode and socket them anatomically inside `Hand3D`!
import * as THREE from "three";
import { Hand3D } from "./rig3d_core";

export type WeaponGripStance =
  | "combat_forward"
  | "thrust_aim"
  | "shoulder_rest"
  | "low_ready"
  | "reverse_grip";

export type WeaponGripController = {
  socket: THREE.Group;
  holder: THREE.Group;
  setStance: (stance: WeaponGripStance, customRot?: [number, number, number]) => void;
};

/** Attach ANY custom 3D prop directly to a character's `Hand3D` palm/grip socket. */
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

/** Attach a gripped prop (handle/hilt/shaft) through the closed palm axis at exact `gripY` offset. */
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

function weaponStanceRot(side: -1 | 1, stance: WeaponGripStance): [number, number, number] {
  // Calibrated to Hand3D local axes: fingertips = -Y, palm front = +Z, thumb/index = -side*X.
  // Assumed weapon mesh has hilt along Y and blade extending along +Y past guardY.
  switch (stance) {
    case "shoulder_rest":
      return [0.55, 0, -side * 0.20];
    case "thrust_aim":
      return [Math.PI * 0.90, 0, -side * 0.08];
    case "low_ready":
      return [Math.PI * 0.58, 0, -side * 0.14];
    case "reverse_grip":
      return [-Math.PI * 0.28, 0, -side * 0.10];
    case "combat_forward":
    default:
      return [Math.PI * 0.72, 0, -side * 0.14];
  }
}

/**
 * Anatomically calibrated weapon/sword/staff socket (`attachWeaponGrip`):
 * Prevents reversed blades, tsuba-swallowed hands, and guessed Euler offsets across arm poses.
 * Call `.setStance("shoulder_rest" | "combat_forward" | "thrust_aim" | ...)` per shot!
 */
export function attachWeaponGrip(
  hand: Hand3D,
  prop: THREE.Object3D,
  side: -1 | 1,
  opts: {
    gripY?: number;
    guardY?: number;
    stance?: WeaponGripStance;
    pos?: [number, number, number];
    rot?: [number, number, number];
    scale?: number;
    setGesture?: boolean;
  } = {}
): WeaponGripController {
  const stance = opts.stance ?? "combat_forward";
  const rot = opts.rot ?? weaponStanceRot(side, stance);
  const pos: [number, number, number] = opts.pos ?? [-side * 0.003, -0.062, 0.028];
  const socket = attachThroughGrip(hand, prop, {
    gripY: opts.gripY ?? 0.04,
    guardY: opts.guardY,
    pos,
    rot,
    scale: opts.scale,
  });
  if (opts.setGesture !== false) hand.setGesture("grip_blade");
  const holder = socket.children[0] as THREE.Group;
  return {
    socket,
    holder,
    setStance(nextStance, customRot) {
      socket.rotation.set(...(customRot ?? weaponStanceRot(side, nextStance)));
    },
  };
}

/**
 * Anchor fruits, glowing orbs, Mes heart-cubes, or palm-blades directly inside a hand bone!
 * Eliminates floating chest/air props caused by manual world-space positioning in `cast.ts`.
 */
export function attachPalmProp(
  hand: Hand3D,
  prop: THREE.Object3D,
  opts: {
    mode?: "palm_rest" | "energy_blade";
    offset?: [number, number, number];
    rot?: [number, number, number];
    scale?: number;
  } = {}
): THREE.Group {
  const mode = opts.mode ?? "palm_rest";
  if (mode === "energy_blade") {
    return attachToHand(hand, prop, {
      name: "hand_energy_blade_socket",
      pos: opts.offset ?? [0, -0.10, 0.014],
      rot: opts.rot ?? [Math.PI, 0, 0],
      scale: opts.scale,
    });
  }
  return attachToHand(hand, prop, {
    name: "hand_palm_prop_socket",
    pos: opts.offset ?? [0, -0.056, 0.068],
    rot: opts.rot ?? [0, 0, 0],
    scale: opts.scale,
  });
}
