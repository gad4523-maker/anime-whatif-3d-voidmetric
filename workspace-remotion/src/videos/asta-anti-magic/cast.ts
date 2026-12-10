// Bespoke 3D Cast Controller for `asta-anti-magic`
// Hosts locked Channel MC (1.74 m), custom Asta (1.55 m Base + Black Asta), and custom Liebe (~1.50 m).
// Zero canned clips on Asta/Liebe; selective stepped sakuga timing (`stepPoseFrame`) ONLY on combat impacts S07 & S11.
// Narration is 100% off-screen (`talk = false`).
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { blobMaterial } from "../bridge/cardshade";
import { AnimeRig3D, makeCanvasTex, clamp01 } from "./rig3d_core";
const smStep = (u: number) => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};
import { buildMCRig3D } from "./rig3d_mc";
import { buildGuestRig3D, AstaAnimeRig3D } from "./rig3d_guest";
import { buildLiebeRig3D } from "./rig3d_liebe";
import {
  applyPoseSnapshot,
  blendPoseSnapshots,
  createPose,
  stepPoseFrame,
  PoseSnapshot,
} from "./anim3d_core";
import {
  attachThroughGrip,
  evaluateGripContact,
  GripCheckSample,
  GripContactSpec,
} from "./props3d_core";
import {
  ASTA_GRIP_LEDGER,
  buildDemonSlayerSword3D,
  buildFiveLeafGrimoire3D,
  createAstaGripContactSpec,
  createMcGripContactSpec,
  DEMON_SLAYER_GUARD_Y,
  DEMON_SLAYER_GRIP_Y,
} from "./props3d_asta";
import type { SceneTarget } from "./scene_framing";

const CARD_GEO = new THREE.PlaneGeometry(1, 1);

const contactBlobTex = makeCanvasTex(128, 128, (g) => {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 58);
  gr.addColorStop(0, "rgba(72, 58, 92, 0.95)");
  gr.addColorStop(0.65, "rgba(150, 140, 170, 0.45)");
  gr.addColorStop(1, "rgba(255, 255, 255, 0.0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
});
contactBlobTex.generateMipmaps = false;
contactBlobTex.minFilter = THREE.LinearFilter;

function makeActorBlob(parent: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(CARD_GEO, blobMaterial(contactBlobTex));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 0.5;
  m.layers.set(NOINK);
  m.visible = false;
  parent.add(m);
  return m;
}

// Reusable Channel MC Pose Snapshots (94 cm base hip height)
const MC_EMPTY_PALMS: PoseSnapshot = createPose(
  0.94,
  {
    spine: [0.05, -0.05, 0],
    head: [0.06, 0.06, 0],
    shoulderR: [-0.92, -0.1, -0.18],
    elbowR: [-0.38, 0, 0],
    shoulderL: [-0.9, 0.1, 0.18],
    elbowL: [-0.4, 0, 0],
    thighL: [-0.06, 0, 0.06],
    kneeL: [0.1, 0, 0],
    thighR: [0.06, 0, -0.06],
    kneeR: [0.1, 0, 0],
  },
  { handR: "open", handL: "open" }
);

const MC_GRIMOIRE_SHOCK: PoseSnapshot = createPose(
  0.91,
  {
    spine: [-0.04, -0.16, 0],
    head: [0.02, -0.26, 0],
    shoulderR: [-0.74, 0.12, -0.22],
    elbowR: [-0.52, 0, 0],
    shoulderL: [-0.58, -0.12, 0.24],
    elbowL: [-0.66, 0, 0],
    thighL: [-0.12, -0.06, 0.09],
    kneeL: [0.22, 0, 0],
    thighR: [0.12, 0.06, -0.09],
    kneeR: [0.2, 0, 0],
  },
  { handR: "open", handL: "open" }
);

const MC_SWORD_GRAB_DRAG: PoseSnapshot = createPose(
  0.86,
  {
    spine: [0.22, -0.1, 0],
    chest: [0.1, 0, 0],
    head: [-0.16, 0.1, 0],
    shoulderR: [-0.54, 0.1, -0.28],
    elbowR: [-0.3, 0, 0],
    wristR: [0.08, 0, 0],
    shoulderL: [-0.42, -0.18, 0.22],
    elbowL: [-0.46, 0, 0],
    thighL: [-0.34, -0.08, 0.1],
    kneeL: [0.52, 0, 0],
    thighR: [0.14, 0.08, -0.1],
    kneeR: [0.46, 0, 0],
  },
  { handR: "grip_blade", handL: "grip_blade" }
);

const MC_KNEE_BUCKLE: PoseSnapshot = createPose(
  0.76,
  {
    spine: [0.28, -0.12, 0],
    chest: [0.14, 0, 0],
    head: [-0.2, 0.14, 0],
    shoulderR: [-0.52, 0.16, -0.32],
    elbowR: [-0.24, 0, 0],
    wristR: [0.16, 0, 0],
    shoulderL: [-0.38, -0.2, 0.2],
    elbowL: [-0.48, 0, 0],
    thighL: [-0.68, -0.12, 0.14],
    kneeL: [0.96, 0, 0],
    thighR: [0.2, 0.1, -0.12],
    kneeR: [1.14, 0, 0],
  },
  { handR: "grip_blade", handL: "fist" }
);

const MC_SWORD_STUCK_STRAIN: PoseSnapshot = createPose(
  0.88,
  {
    spine: [0.18, -0.06, 0],
    chest: [0.08, 0, 0],
    head: [-0.14, 0.08, 0],
    shoulderR: [-0.72, 0.08, -0.22],
    elbowR: [-0.46, 0, 0],
    shoulderL: [-0.64, -0.1, 0.22],
    elbowL: [-0.54, 0, 0],
    thighL: [-0.24, -0.06, 0.08],
    kneeL: [0.36, 0, 0],
    thighR: [0.18, 0.06, -0.08],
    kneeR: [0.32, 0, 0],
  },
  { handR: "grip_blade", handL: "fist" }
);

const MC_FINALE_LOOK: PoseSnapshot = createPose(
  0.94,
  {
    spine: [0.03, 0.08, 0],
    head: [0.02, -0.22, 0],
    shoulderL: [0.06, -0.05, 0.16],
    elbowL: [-0.24, 0, 0],
    shoulderR: [0.08, 0.05, -0.16],
    elbowR: [-0.22, 0, 0],
    thighL: [-0.04, -0.06, 0.06],
    kneeL: [0.08, 0, 0],
    thighR: [0.04, 0.06, -0.06],
    kneeR: [0.08, 0, 0],
  },
  { handR: "relaxed", handL: "relaxed" }
);

export class EpisodeCast {
  readonly mc: AnimeRig3D;
  readonly asta: AstaAnimeRig3D;
  readonly liebe: AnimeRig3D;
  readonly mcSword: THREE.Group;
  readonly mcSwordSocket: THREE.Group;
  readonly worldGrimoire: THREE.Group;
  private blobs: Map<AnimeRig3D, THREE.Mesh>;
  private activeGripSpecs: GripContactSpec[] = [];

  constructor(parent: THREE.Object3D) {
    this.mc = buildMCRig3D({ powerEyes: false, powerColor: "#ff2344" });
    this.asta = buildGuestRig3D({ blackForm: false, expr: "grin", withSword: true, withGrimoire: false });
    this.liebe = buildLiebeRig3D({ expr: "smirk" });

    this.mcSword = buildDemonSlayerSword3D({ antiMagicGlow: false });
    this.mcSword.scale.setScalar(0.94);
    const dragEntry = ASTA_GRIP_LEDGER.sword_drag;
    this.mcSwordSocket = attachThroughGrip(this.mc.handR, this.mcSword, {
      gripY: DEMON_SLAYER_GRIP_Y,
      guardY: DEMON_SLAYER_GUARD_Y,
      pos: dragEntry.handSocketPos,
      rot: dragEntry.handSocketRot,
    });
    this.mcSwordSocket.name = "mc_sword_socket";
    this.mcSwordSocket.visible = false;

    this.worldGrimoire = buildFiveLeafGrimoire3D({ openAmount: 0.85, auraGlow: true });
    this.worldGrimoire.scale.setScalar(1.08);
    this.worldGrimoire.visible = false;

    this.mc.root.visible = false;
    this.asta.root.visible = false;
    this.liebe.root.visible = false;

    parent.add(this.mc.root, this.asta.root, this.liebe.root, this.worldGrimoire);

    this.blobs = new Map<AnimeRig3D, THREE.Mesh>([
      [this.mc, makeActorBlob(parent)],
      [this.asta, makeActorBlob(parent)],
      [this.liebe, makeActorBlob(parent)],
    ]);
  }

  private place(rig: AnimeRig3D, x: number, y: number, z: number, yaw: number, blob = true) {
    rig.root.visible = true;
    rig.root.position.set(x, y, z);
    rig.root.rotation.set(0, yaw, 0);
    rig.root.scale.setScalar(1);
    const b = this.blobs.get(rig);
    if (b && blob && y <= 0.12) {
      b.visible = true;
      b.position.set(x, 0.015, z);
      b.scale.set(0.95, 0.62, 1);
    }
  }

  update(shotId: number, f: number, _cam: THREE.PerspectiveCamera, actorShadow: boolean, presentationFrame = f) {
    this.mc.root.visible = false;
    this.asta.root.visible = false;
    this.liebe.root.visible = false;
    this.mcSwordSocket.visible = false;
    this.worldGrimoire.visible = false;
    this.asta.setBlackForm(false);
    this.asta.setSwordStance("none");
    this.activeGripSpecs = [];
    for (const blob of this.blobs.values()) blob.visible = false;

    const t = f / 30;
    const pf = presentationFrame;

    // Shot 1 (0..54): MC in Hage Grimoire Tower casting zero-mana palms; closed grimoire waits on plinth
    if (shotId === 1) {
      this.place(this.mc, 0, 0, 0, 0.12, actorShadow);
      const wave = Math.sin(t * 5.0) * 0.05;
      const pose = createPose(
        0.94,
        {
          ...MC_EMPTY_PALMS.rot,
          shoulderR: [-0.94 + wave, -0.08, -0.18],
          shoulderL: [-0.92 - wave, 0.08, 0.18],
        },
        { handR: "open", handL: "open" }
      );
      applyPoseSnapshot(this.mc, pose);
      this.mc.setExpr?.("shock", -1, false);
      this.worldGrimoire.visible = true;
      this.worldGrimoire.position.set(-0.78, 1.02, -0.85);
      this.worldGrimoire.rotation.set(-0.28, 0.42, 0.04);
      this.worldGrimoire.scale.setScalar(0.95);
    }

    // Shot 2 (54..215): Grimoire snaps open at f54 -> MC reaches & grabs heavy Demon-Slayer Sword at f84 (lowered hip/drag grip, zero face overlap)
    else if (shotId === 2) {
      this.place(this.mc, 0, 0, 0, 0.16, actorShadow);
      this.worldGrimoire.visible = true;
      if (f < 84) {
        const uShock = smStep(clamp01((f - 54) / 14));
        const uReach = smStep(clamp01((f - 70) / 14));
        const shockPose = blendPoseSnapshots(MC_EMPTY_PALMS, MC_GRIMOIRE_SHOCK, uShock);
        applyPoseSnapshot(this.mc, blendPoseSnapshots(shockPose, MC_SWORD_GRAB_DRAG, uReach));
        this.mc.setExpr?.("shock", -1, false);
        this.worldGrimoire.position.set(-0.56, 1.18 + uShock * 0.1, -0.25 + uShock * 0.42);
        this.worldGrimoire.rotation.set(-0.2, 0.45, 0.06);
        this.worldGrimoire.scale.setScalar(0.95 + 0.25 * uShock);
      } else {
        const strain = Math.sin((f - 84) * 0.22) * 0.03;
        const dragPose = blendPoseSnapshots(MC_SWORD_GRAB_DRAG, MC_SWORD_STUCK_STRAIN, 0.25);
        dragPose.rot.shoulderR = [dragPose.rot.shoulderR[0] + strain, dragPose.rot.shoulderR[1], dragPose.rot.shoulderR[2]];
        applyPoseSnapshot(this.mc, dragPose);
        this.mc.setExpr?.("pain", -1, false);
        this.mcSwordSocket.visible = true;
        this.worldGrimoire.position.set(-0.75, 1.26, -0.35);
        this.worldGrimoire.rotation.set(-0.18, 0.55 + Math.sin(t * 2.2) * 0.08, 0.06);
        this.worldGrimoire.scale.setScalar(1.08);
        if (pf >= 84 && pf < 215) {
          this.activeGripSpecs.push(
            createMcGripContactSpec("sword_drag", this.mc.joints, this.mc.handR.root, this.mcSword, "hand")
          );
        }
      }
    }

    // Shot 3 (215..319): Asta in Hage light shaft — golden mana bounces off zero-mana mutation
    else if (shotId === 3) {
      this.place(this.asta, 0, 0, 0, 0.08, actorShadow);
      this.asta.setPose("idle", t);
      this.asta.joints.shoulderL.rotation.set(-0.32, 0.12, 0.34 + Math.sin(t * 3.0) * 0.04);
      this.asta.joints.elbowL.rotation.set(-0.62, 0, 0);
      this.asta.joints.shoulderR.rotation.set(-0.28, -0.1, -0.3 + Math.cos(t * 2.8) * 0.04);
      this.asta.joints.elbowR.rotation.set(-0.56, 0, 0);
      this.asta.setExpr?.("determined", t, false);
    }

    // Shot 4 (319..449): Heavy iron Demon-Slayer drags MC arms downward inside Hage Tower
    else if (shotId === 4) {
      this.place(this.mc, 0, 0, 0, 0.22, actorShadow);
      const u = smStep(clamp01((f - 319) / 28));
      const strain = Math.sin(t * 8.5) * 0.018;
      const dragPose = blendPoseSnapshots(MC_SWORD_GRAB_DRAG, MC_KNEE_BUCKLE, u * 0.45);
      dragPose.rot.shoulderR = [dragPose.rot.shoulderR[0] + strain, dragPose.rot.shoulderR[1], dragPose.rot.shoulderR[2]];
      applyPoseSnapshot(this.mc, dragPose);
      this.mc.setExpr?.("pain", -1, false);
      this.mcSwordSocket.visible = true;
      this.activeGripSpecs.push(
        createMcGripContactSpec("sword_drag", this.mc.joints, this.mc.handR.root, this.mcSword, "hand")
      );
    }

    // Shot 5 (449..544): Black Bulls courtyard contrast — foreground MC knees buckle while background Asta does one-arm pushups
    else if (shotId === 5) {
      this.place(this.mc, -0.22, 0, 0.26, 0.24, actorShadow);
      const u = smStep(clamp01((f - 449) / 36));
      applyPoseSnapshot(this.mc, blendPoseSnapshots(MC_SWORD_GRAB_DRAG, MC_KNEE_BUCKLE, 0.45 + 0.55 * u));
      this.mc.setExpr?.("pain", -1, false);
      this.mcSwordSocket.visible = true;
      this.activeGripSpecs.push(
        createMcGripContactSpec("sword_drag", this.mc.joints, this.mc.handR.root, this.mcSword, "hand")
      );

      // Background Asta doing horizontal one-arm handstand/plank push-ups in courtyard
      const pump = Math.sin(t * 7.2) * 0.5 + 0.5;
      this.asta.root.visible = true;
      this.asta.root.position.set(0.32, 0.34 + pump * 0.14, -1.24);
      this.asta.root.rotation.set(Math.PI * 0.44, -0.28, 0);
      this.asta.setPose("idle", t);
      this.asta.joints.shoulderR.rotation.set(-1.35 + pump * 0.38, 0, -0.1);
      this.asta.joints.elbowR.rotation.set(-0.2 - (1 - pump) * 0.95, 0, 0);
      this.asta.joints.shoulderL.rotation.set(0.45, 0, 0.55);
      this.asta.setExpr?.("grin", t, false);
    }

    // Shot 6 (544..649): Insert close-up on Asta's gripped sword crossguard draining blue mana motes
    else if (shotId === 6) {
      this.place(this.asta, 0, 0, 0, -0.18, actorShadow);
      this.asta.setPose("sword_block", t);
      this.asta.setExpr?.("determined", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_block", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }
    }

    // Shot 7 (649..740): Rocky battlefield stepped sakuga cleave splitting incoming spell projectile!
    else if (shotId === 7) {
      const sf = stepPoseFrame(f, { shotStart: 649, step: 2 });
      const u = clamp01((sf - 649) / 48);
      this.place(this.asta, -0.35 + u * 0.72, 0, 0.4 - u * 0.35, Math.PI * 0.72 + u * 0.16, actorShadow);
      this.asta.setPose("sword_slash", sf / 30);
      const swing = smStep(clamp01((u - 0.18) / 0.52));
      this.asta.joints.spine.rotation.set(0.18, -0.58 + swing * 1.15, 0);
      this.asta.joints.shoulderR.rotation.set(-1.62 + swing * 1.48, 0.3 - swing * 0.65, -0.45);
      this.asta.joints.elbowR.rotation.set(-0.34, 0, 0);
      this.asta.setExpr?.("shout", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_slash", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }
    }

    // Shot 8 (740..856): Tight crimson-lit pre-twist tension push on Asta holding sword guard (facing camera!)
    else if (shotId === 8) {
      this.place(this.asta, 0, 0, 0, Math.PI * 0.80, actorShadow);
      this.asta.setPose("sword_block", t);
      this.asta.joints.head.rotation.set(-0.04, -0.06 + Math.sin(t * 1.6) * 0.04, 0);
      this.asta.setExpr?.("determined", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_block", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }
    }

    // Shot 9 (856..1003): Twist Silence Inner Void reveal — Liebe grinning directly at camera in front of bat wings!
    else if (shotId === 9) {
      const hover = Math.sin(t * 2.1) * 0.08;
      this.place(this.liebe, 0, 0.28 + hover, 0, Math.PI - 0.12, false);
      this.liebe.setPose("void_hover", t);
      this.liebe.setExpr?.("grin", t, false);
      this.worldGrimoire.visible = true;
      this.worldGrimoire.position.set(0.38, 0.96 + Math.cos(t * 1.9) * 0.05, -0.32);
      this.worldGrimoire.rotation.set(-0.18, -0.42 + t * 0.14, 0.06);
      this.worldGrimoire.scale.setScalar(1.2);
    }

    // Shot 10 (1003..1100): Liebe channels crimson tendrils cleanly into Asta while repelling MC
    else if (shotId === 10) {
      const hover = Math.sin(t * 2.2) * 0.06;
      this.place(this.liebe, -0.82, 0.34 + hover, -0.55, -Math.PI * 0.78, false);
      this.liebe.setPose("void_hover", t);
      this.liebe.joints.shoulderR.rotation.set(-0.88, -0.22, -0.28);
      this.liebe.setExpr?.("smirk", t, false);

      this.place(this.asta, 0.55, 0, 0.25, -Math.PI * 0.88, actorShadow);
      this.asta.setPose("idle", t);
      this.asta.joints.shoulderL.rotation.set(-0.42, 0, 0.28);
      this.asta.joints.shoulderR.rotation.set(-0.36, 0, -0.24);
      this.asta.setExpr?.("determined", t, false);

      this.worldGrimoire.visible = true;
      this.worldGrimoire.position.set(-0.12, 1.38 + hover * 0.6, -0.32);
      this.worldGrimoire.rotation.set(-0.12, 0.25, 0);
      this.worldGrimoire.scale.setScalar(1.22);
    }

    // Shot 11 (1100..1208): Black Form erupts on battlefield! Facing camera 3/4 so horn, crimson eye, and single wing read cleanly
    else if (shotId === 11) {
      const sf = stepPoseFrame(f, { shotStart: 1100, step: 2 });
      const blackOn = pf >= 1110;
      this.asta.setBlackForm(blackOn);
      this.place(this.asta, 0, 0, 0, -Math.PI * 0.72, actorShadow);
      this.asta.setPose("sword_slash", sf / 30);
      this.asta.joints.spine.rotation.set(-0.08, -0.24, 0);
      this.asta.joints.shoulderR.rotation.set(-1.58, 0.22, -0.34);
      this.asta.joints.elbowR.rotation.set(-0.35, 0, 0);
      this.asta.setExpr?.(blackOn ? "snarl" : "shout", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_slash", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }
    }

    // Shot 12 (1208..1318): Tight 3/4 Black Asta grimace facing camera — zero wing occlusion!
    else if (shotId === 12) {
      this.asta.setBlackForm(true);
      const tremor = Math.sin(t * 28.0) * 0.018;
      this.place(this.asta, tremor, 0, 0, -Math.PI * 0.56, actorShadow);
      this.asta.setPose("sword_block", t);
      this.asta.joints.head.rotation.set(0.06, -0.14, 0.03);
      this.asta.setExpr?.("pain", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_block", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }
    }

    // Shot 13 (1318..1415): Black Form fades at f1323; Asta drops to one knee facing 3/4 toward camera
    else if (shotId === 13) {
      this.asta.setBlackForm(pf < 1323);
      const u = smStep(clamp01((f - 1318) / 48));
      this.place(this.asta, 0, 0, 0, -0.68, actorShadow);
      this.asta.setPose("recoil_drop", t);
      this.asta.setSwordStance("sword_drag");
      this.asta.joints.hips.position.y = 0.82 - u * 0.28;
      this.asta.joints.thighL.rotation.set(-0.2 - u * 0.92, -0.14 * u, 0.16);
      this.asta.joints.kneeL.rotation.set(0.32 + u * 1.04, 0, 0);
      this.asta.joints.thighR.rotation.set(0.08 + u * 0.16, 0.12 * u, -0.12);
      this.asta.joints.kneeR.rotation.set(0.28 + u * 1.24, 0, 0);
      this.asta.joints.shoulderR.rotation.set(-0.46, 0.1, -0.24);
      this.asta.joints.elbowR.rotation.set(-0.32, 0, 0);
      this.asta.handR.setGesture("grip_blade");
      this.asta.setExpr?.("pain", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_drag", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }
    }

    // Shot 14 (1415..1490): Inner Void equal-pact fist bump between Asta & Liebe, brief MC contrast side
    else if (shotId === 14) {
      this.place(this.asta, -0.24, 0, 0.08, 1.1, actorShadow);
      this.asta.setPose("idle", t);
      this.asta.joints.shoulderR.rotation.set(-1.12, 0.14, -0.18);
      this.asta.joints.elbowR.rotation.set(-0.62, 0, 0);
      this.asta.handR.setGesture("fist");
      this.asta.setExpr?.("grin", t, false);

      this.place(this.liebe, 0.34, 0.08 + Math.sin(t * 2.4) * 0.03, 0.04, -1.14, false);
      this.liebe.setPose("idle", t);
      this.liebe.joints.shoulderL.rotation.set(-1.1, -0.14, 0.18);
      this.liebe.joints.elbowL.rotation.set(-0.56, 0, 0);
      this.liebe.handL.setGesture("fist");
      this.liebe.setExpr?.("grin", t, false);

      this.worldGrimoire.visible = true;
      this.worldGrimoire.position.set(0, 1.48, -0.58);
      this.worldGrimoire.rotation.set(-0.1, 0, 0);
      this.worldGrimoire.scale.setScalar(1.08);
    }

    // Shot 15 (1490..1595): Hero finale — 1.55 m Asta with sword on shoulder beside 1.74 m Channel MC
    else {
      this.place(this.asta, -0.36, 0, 0.18, 0.14, actorShadow);
      this.asta.setPose("sword_shoulder", t);
      this.asta.setExpr?.("grin", t, false);
      if (this.asta.swordProp) {
        this.activeGripSpecs.push(
          createAstaGripContactSpec("sword_shoulder", this.asta.joints, this.asta.handR.root, this.asta.swordProp, "hand")
        );
      }

      this.place(this.mc, 0.48, 0, -0.16, -0.18, actorShadow);
      applyPoseSnapshot(this.mc, MC_FINALE_LOOK);
      this.mc.setExpr?.("power", -1, false);

      this.worldGrimoire.visible = true;
      this.worldGrimoire.position.set(-0.88, 1.15 + Math.sin(t * 2.0) * 0.04, -0.18);
      this.worldGrimoire.rotation.set(-0.18, 0.42, 0.04);
      this.worldGrimoire.scale.setScalar(0.95);
    }
  }

  evaluateGrips(): GripCheckSample[] {
    return this.activeGripSpecs.map((spec) => evaluateGripContact(spec));
  }

  framingTargets(shotId: number): SceneTarget[] {
    const out: SceneTarget[] = [];
    const pushRig = (
      name: string,
      rig: AnimeRig3D,
      eyeLocal: THREE.Vector3,
      allowBottomCrop: boolean,
      extraMeshes: THREE.Object3D[] = []
    ) => {
      if (!rig.root.visible) return;
      out.push({
        name,
        meshes: [rig.root, ...extraMeshes],
        eyes: [{ node: rig.joints.head, local: eyeLocal }],
        allowBottomCrop,
      });
    };

    const isCrop = shotId === 1 || shotId === 3 || shotId === 6 || shotId === 8 || shotId === 9 || shotId === 11 || shotId === 12 || shotId === 14;
    const isTightHeadshot = shotId === 8 || shotId === 12;
    if (shotId === 6) {
      // Macro insert focuses on Asta's gripped sword crossguard & hand contact
      if (this.asta.swordProp) {
        const hiltParts: THREE.Object3D[] = [];
        for (const n of ["pommel", "hilt_grip", "crossguard"]) {
          const found = this.asta.swordProp.getObjectByName(n);
          if (found) hiltParts.push(found);
        }
        out.push({
          name: "demon_slayer_hilt",
          meshes: hiltParts.length ? hiltParts : [this.asta.swordProp],
          contact: [{ node: this.asta.handR.root, local: new THREE.Vector3(0, -0.055, 0.026) }],
          allowBottomCrop: true,
        });
      }
      return out;
    }

    if (this.mc.root.visible) {
      pushRig("channel_mc", this.mc, new THREE.Vector3(0, 0.1, 0.085), isCrop);
    }
    if (this.asta.root.visible) {
      if (isTightHeadshot) {
        out.push({
          name: "asta",
          meshes: [this.asta.joints.head],
          eyes: [{ node: this.asta.joints.head, local: new THREE.Vector3(0, 0.085, 0.08) }],
          allowBottomCrop: true,
        });
      } else {
        pushRig("asta", this.asta, new THREE.Vector3(0, 0.085, 0.08), isCrop);
      }
    }
    if (this.liebe.root.visible) {
      if (shotId === 14) {
        out.push({
          name: "liebe",
          meshes: [this.liebe.root],
          allowBottomCrop: true,
        });
      } else {
        pushRig("liebe", this.liebe, new THREE.Vector3(0, 0.085, 0.08), isCrop);
      }
    }
    if (this.worldGrimoire.visible && (shotId === 2 || shotId === 9 || shotId === 14)) {
      out.push({
        name: "five_leaf_grimoire",
        meshes: [this.worldGrimoire],
        allowBottomCrop: true,
      });
    }
    return out;
  }
}
