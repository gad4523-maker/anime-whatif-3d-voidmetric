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
