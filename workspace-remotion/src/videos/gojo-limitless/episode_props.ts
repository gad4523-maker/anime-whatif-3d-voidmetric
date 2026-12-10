import * as THREE from "three";
import { applyTwoBoneIK } from "./anim3d_core";
import { evaluateGripContact, makeGripMatrix, solveGripTransform } from "./props3d_core";
import { addPart, AnimeRig3D, loftRings, makeAnimeMat, sculptCurveTube, sculptGarmentShell } from "./rig3d_core";

type Vec = [number, number, number];
const BLINDFOLD_PINCH: Vec = [-0.085, 0.158, 0.063];
const GLASSES_PINCH: Vec = [-0.086, 0.007, -0.006];

function curvedTrim(points: Vec[], width: number, segments = 28) {
  return sculptCurveTube(points.map((p) => new THREE.Vector3(...p)), () => [width, width],
    { tubularSegs: segments, radialSegs: 8, capStart: true, capEnd: true });
}

export function fitGojoBlindfold(rig: AnimeRig3D, lifted = false) {
  const band = new THREE.Group();
  band.name = "gojo_blindfold";
  rig.joints.head.add(band);
  const fabric = makeAnimeMat({
    color: "#262733", shadowColor: "#171926", rimColor: "#7e89ac", rimStrength: 0.25,
    specStrength: 0.035, outlineColor: "#12141d",
  });
  const seam = makeAnimeMat({ color: "#39394b", shadowColor: "#252538", rimStrength: 0.08 });

  const position = (a: number, v: number) => {
    const x = Math.cos(a);
    const front = Math.sin(a);
    const lift = lifted ? 0.074 * Math.pow(Math.max(0, -x * 0.80 + front * 0.54), 2) : 0;
    const fold = 0.0014 * Math.cos(3 * a - v * 2.7) + 0.0009 * Math.sin(8 * a + v * 8.2);
    const bottom = 0.088 + 0.010 * Math.pow(1 - Math.abs(x), 6) * Math.max(0, front) + lift;
    const top = 0.149 + 0.005 * Math.sin(2 * a + 0.3) + lift * 0.62;
    const y = THREE.MathUtils.lerp(bottom, top, v) + fold;
    const rx = 0.099 - 0.005 * (1 - v);
    const rz = front > 0 ? 0.109 - 0.007 * v : 0.111;
    return new THREE.Vector3(rx * x, y, rz * front - 0.005 + fold);
  };
  const points: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = i / 64 * Math.PI * 2;
    for (let j = 0; j <= 8; j++) points.push(...position(a, j / 8).toArray());
    if (i === 64) continue;
    for (let j = 0; j < 8; j++) {
      const k = i * 9 + j;
      indices.push(k, k + 1, k + 9, k + 1, k + 10, k + 9);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  fabric.side = THREE.DoubleSide;
  addPart(band, mesh, fabric, { outline: 0, name: "wrapped_fabric" });
  for (const [v, label] of [[0.012, "lower"], [0.985, "upper"]] as const) {
    const edge = Array.from({length: 49}, (_, i) => position(i / 48 * Math.PI * 2, v).toArray() as Vec);
    addPart(band, curvedTrim(edge, 0.0016, 60), seam, { outline: 0, name: label + "_fold" });
  }
  const gatherAt = new THREE.Vector3(-0.077, 0.147 + (lifted ? 0.029 : 0), 0.060);
  if (lifted) {
    // Bring a tiny gathered fold out to the pinched fabric edge.
    addPart(band, curvedTrim([gatherAt.toArray() as Vec,
      [-0.086, 0.170, 0.058], BLINDFOLD_PINCH, [-0.069, 0.156, 0.080]], 0.003, 15), fabric,
      { outline: 0, name: "pinch_fold" });
  }
  return band;
}

export function fitMCSunglasses(rig: AnimeRig3D, lowered = false) {
  const regular = rig.root.getObjectByName("mc_glasses");
  if (regular) regular.visible = false;
  const glasses = new THREE.Group();
  glasses.name = "round_blackout_sunglasses";
  glasses.position.set(0, lowered ? 0.083 : 0.133, lowered ? 0.141 : 0.130);
  glasses.rotation.x = lowered ? -0.18 : 0;
  rig.joints.head.add(glasses);
  const frame = makeAnimeMat({
    color: "#252735", shadowColor: "#141621", rimColor: "#9fa6c5", rimStrength: 0.30,
    specStrength: 0.21, specSize: 0.87, outlineColor: "#0e111a",
  });
  const glass = makeAnimeMat({
    color: "#1d2330", shadowColor: "#141622", rimColor: "#7887a6", rimStrength: 0.16,
    specStrength: 0.04, specSize: 0.91, outlineColor: "#14141f",
  });

  for (const side of [-1, 1]) {
    const centerX = side * 0.047;
    const ring = addPart(glasses, new THREE.TorusGeometry(0.032, 0.00275, 10, 42), frame, {
      pos: [centerX, 0, -0.003], rot: [0, side * 0.16, 0], outline: 0.0006, name: "rim",
    });
    addPart(ring, new THREE.SphereGeometry(0.031, 32, 16), glass, {
      scale: [1, 1, 0.065], pos: [0, 0, -0.001], outline: 0, name: "blackout_lens",
    });
    addPart(glasses, curvedTrim([[side*0.077, 0.006, 0], [side*0.087, 0.008, -0.009],
      [side*0.107, 0.012, -0.080], [side*0.108, 0.002, -0.132],
      [side*0.103, -0.014, -0.148]], 0.0027), frame, { outline: 0, name: "temple_and_ear_hook" });
    addPart(glasses, new THREE.SphereGeometry(0.0033, 12, 8), frame,
      { pos: [side*0.086, 0.007, -0.006], outline: 0, name: "hinge" });
  }
  addPart(glasses, curvedTrim([[-0.016, 0.004, -0.0005], [0, 0.012, -0.003], [0.016, 0.004, -0.0005]], 0.0023),
    frame, { outline: 0, name: "nose_bridge" });
  return glasses;
}

export function solveEyewearPinch(rig: AnimeRig3D, prop: THREE.Group, style: "blindfold" | "glasses") {
  const hand = rig.handR;
  hand.setGesture("relaxed");
  const [thumb, index, middle, ring, pinky] = hand.fingers;
  thumb[0].rotation.set(-0.77, 0.10, -0.308);
  thumb[1].rotation.set(-0.015, 0, 0);
  thumb[2].rotation.set(-0.129, 0, 0);
  index[0].rotation.set(-1.184, 0, 0.014);
  index[1].rotation.set(-1.172, 0, 0);
  index[2].rotation.set(-0.687, 0, 0);
  middle[0].rotation.set(0.33, 0, -0.09);
  ring[0].rotation.set(0.46, 0, -0.19);
  pinky[0].rotation.set(0.55, 0, -0.27);
  rig.root.updateMatrixWorld(true);

  const thumbTip = hand.root.worldToLocal(thumb[2].localToWorld(new THREE.Vector3(0, -0.0144, 0)));
  const indexTip = hand.root.worldToLocal(index[2].localToWorld(new THREE.Vector3(0, -0.01344, 0)));
  const palmCenter = thumbTip.clone().lerp(indexTip, 0.5);
  const propFromGrip = makeGripMatrix(style === "blindfold" ? BLINDFOLD_PINCH : GLASSES_PINCH);
  const propWorldGrip = prop.matrixWorld.clone().multiply(propFromGrip);
  const center = new THREE.Vector3().setFromMatrixPosition(propWorldGrip);

  const facing = rig.root.getWorldQuaternion(new THREE.Quaternion());
  const y = new THREE.Vector3(-0.36, -0.93, 0.09).normalize();
  const x = new THREE.Vector3(-0.18, 0, 1);
  x.addScaledVector(y, -x.dot(y)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  const attitude = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  attitude.premultiply(facing);
  const wristTarget = center.clone().sub(palmCenter.clone().applyQuaternion(attitude));
  const elbowPole = new THREE.Vector3(-0.88, -0.51, 0.22).normalize().applyQuaternion(facing);
  const {shoulderR, elbowR, wristR} = rig.joints;
  applyTwoBoneIK(shoulderR, elbowR, wristR, wristTarget, elbowPole);
  const wristParent = wristR.parent!.getWorldQuaternion(new THREE.Quaternion());
  wristR.quaternion.copy(wristParent.invert().multiply(attitude));
  rig.root.updateMatrixWorld(true);

  // Position comes from the physical midpoint of the two distal pads. The prop's authored
  // attitude follows the bridge/temple fit and remains stable while the hand takes contact.
  const palmWorld = hand.root.localToWorld(palmCenter);
  propWorldGrip.setPosition(palmWorld);
  const handFromGrip = hand.root.matrixWorld.clone().invert().multiply(propWorldGrip);
  const spec = {
    id: style, hand: hand.root, prop, owner: "hand" as const, propFromGrip, handFromGrip,
    posToleranceM: 0.01, angleToleranceDeg: 15,
  };
  solveGripTransform(spec);
  const contact = evaluateGripContact(spec);
  return { center: palmWorld, contact, seatedDisplacementM: center.distanceTo(palmWorld),
    padSeparationM: thumbTip.distanceTo(indexTip) };
}

export function buildTakeawayCup() {
  const root = new THREE.Group();
  root.name = "takeaway_coffee_cup";
  const paper = makeAnimeMat({ color: "#e7d5b8", shadowColor: "#9f7c70", rimColor: "#fff0cc", rimStrength: 0.35 });
  const kraft = makeAnimeMat({ color: "#ad6244", shadowColor: "#6d413d", rimColor: "#ffd19b", rimStrength: 0.24 });
  const lid = makeAnimeMat({ color: "#292629", shadowColor: "#171722", rimColor: "#8288a2",
    rimStrength: 0.30, specStrength: 0.16 });
  const coffee = makeAnimeMat({ color: "#774027", shadowColor: "#4b251c", rimColor: "#ffce99",
    rimStrength: 0.44, specStrength: 0.30 });
  addPart(root, sculptGarmentShell([
    { y: -0.056, rx: 0.030, rz: 0.030 }, { y: -0.049, rx: 0.032, rz: 0.032 },
    { y: 0.038, rx: 0.041, rz: 0.041 }, { y: 0.053, rx: 0.044, rz: 0.044 },
  ], { rSegs: 48, thickness: 0.0018 }), paper, { outline: 0.0016, name: "tapered_paper_body" });
  addPart(root, loftRings([
    { y: -0.040, rx: 0.0335, rz: 0.0335 }, { y: -0.016, rx: 0.037, rz: 0.037 },
    { y: 0.010, rx: 0.040, rz: 0.040 },
  ], 48, { capBottom: false, capTop: false }), kraft, { outline: 0.0009, name: "kraft_sleeve" });
  addPart(root, new THREE.CylinderGeometry(0.031, 0.030, 0.004, 36), paper,
    { pos: [0, -0.054, 0], outline: 0.0006, name: "base_disc" });
  for (const y of [0.052, -0.050]) addPart(root,
    new THREE.TorusGeometry(y > 0 ? 0.043 : 0.031, 0.0021, 8, 48), paper,
    { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], outline: 0.0007, name: "rolled_paper_edge" });
  const lidPart = new THREE.Group();
  lidPart.name = "carry_lid";
  lidPart.position.set(0.005, 0.061, -0.004);
  root.add(lidPart);
  addPart(lidPart, loftRings([
    { y: -0.002, rx: 0.046, rz: 0.046 }, { y: 0.001, rx: 0.046, rz: 0.046 },
    { y: 0.0035, rx: 0.043, rz: 0.043 }, { y: 0.008, rx: 0.036, rz: 0.036 },
  ], 48), lid, { outline: 0.001, name: "stepped_lid" });
  addPart(lidPart, new THREE.SphereGeometry(0.012, 16, 8), lid, {
    pos: [0, 0.0078, 0.024], scale: [1.1, 0.23, 0.55], outline: 0, name: "sip_lip",
  });
  addPart(root, new THREE.CylinderGeometry(0.040, 0.040, 0.003, 38), coffee,
    { pos: [0, 0.035, 0], outline: 0, name: "coffee_surface" });
  return { root, lid: lidPart };
}

