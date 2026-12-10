// Voidmetric 2.5D — Episode Cast Controller for "What If You Woke Up As Saitama?"
// Upgraded with mromidev/claude-animated-shorts viral acting craft:
//   - Animated ON ONES (30fps smooth, zero choppy 2s, zero floaty sine-wave idle jiggle!)
//   - 4f wind-up -> 6f held coiled anticipation -> 1-FRAME SNAP STRIKES (`strikeEnvelope`)
//   - Real 3D locomotion (walking to door, sprinting down Z-City Boulevard + sonic super-leap, walking up to Bargain Mart)
//   - Natural 4-frame shaped blinks (half/shut/shut/half every 0.5-2.3s) + slow acting `headLoll`
//   - Tight dark contact shadow pool + directional sun-tail ground shadow so characters NEVER float!
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { blobMaterial } from "../bridge/cardshade";
import { makeAnimeMat, makeCanvasTex } from "./anime_mat_core";
import { AnimePuppet2D, headLoll, strikeEnvelope } from "./puppet2d_core";
import { buildMCPuppet2D } from "./puppet2d_mc";
import { buildGuestPuppet2D } from "./puppet2d_guest";
import { GripContactSpec, GripCheckSample, evaluateGripContact, makeGripMatrix, solveGripTransform } from "./props3d_core";
import {
  EPISODE_POWER_COLOR,
  ZONE1_X,
  ZONE2_X,
  ZONE3_X,
  ZONE4_X,
  clamp01,
  saitamaSprintZ,
  saitamaWalkZ,
} from "./story";

const CARD_GEO = new THREE.PlaneGeometry(1, 1);

const contactBlobTex = makeCanvasTex(128, 128, (g) => {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 56);
  gr.addColorStop(0, "rgba(42, 34, 64, 0.96)");
  gr.addColorStop(0.55, "rgba(110, 102, 140, 0.48)");
  gr.addColorStop(1, "rgba(255, 255, 255, 0.0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
});
contactBlobTex.generateMipmaps = false;
contactBlobTex.minFilter = THREE.LinearFilter;

const shadowTailTex = makeCanvasTex(128, 256, (g) => {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 256);
  const gr = g.createLinearGradient(0, 32, 0, 240);
  gr.addColorStop(0, "rgba(74, 70, 106, 0.62)");
  gr.addColorStop(0.75, "rgba(128, 124, 158, 0.25)");
  gr.addColorStop(1, "rgba(255, 255, 255, 0.0)");
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(64, 136, 40, 108, 0, 0, Math.PI * 2);
  g.fill();
});
shadowTailTex.generateMipmaps = false;
shadowTailTex.minFilter = THREE.LinearFilter;

function makeActorShadow(parent: THREE.Object3D): { contact: THREE.Mesh; tail: THREE.Mesh } {
  const contact = new THREE.Mesh(CARD_GEO, blobMaterial(contactBlobTex));
  contact.rotation.x = -Math.PI / 2;
  contact.renderOrder = 0.55;
  contact.layers.set(NOINK);
  contact.visible = false;
  parent.add(contact);

  const tail = new THREE.Mesh(CARD_GEO, blobMaterial(shadowTailTex));
  tail.rotation.x = -Math.PI / 2;
  tail.renderOrder = 0.45;
  tail.layers.set(NOINK);
  tail.visible = false;
  parent.add(tail);
  return { contact, tail };
}

/** Build a sculpted multi-part cel-outlined 3D blue-and-white morning toothbrush (grip handle at local [0,0,0]). */
function buildToothbrush3D(): THREE.Group {
  const g = new THREE.Group();
  g.name = "prop_morning_toothbrush_3d";
  const handleMat = makeAnimeMat({ color: "#28a8ff", shadowColor: "#145ea8", rimColor: "#ffffff", rimStrength: 0.45 });
  const gripMat = makeAnimeMat({ color: "#f6f8fc", shadowColor: "#b4c0d4", rimStrength: 0.30 });
  const pasteMat = makeAnimeMat({ color: "#5ef2c8", shadowColor: "#24a886", rimColor: "#ffffff", rimStrength: 0.45 });

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.28, 0.026), handleMat);
  shaft.position.set(0, 0.06, 0);
  shaft.layers.set(NOINK);
  g.add(shaft);

  const gripBand = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.09, 0.030), gripMat);
  gripBand.position.set(0, -0.01, 0);
  gripBand.layers.set(NOINK);
  g.add(gripBand);

  const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.072, 0.042), gripMat);
  bristles.position.set(0.018, 0.175, 0.022);
  bristles.layers.set(NOINK);
  g.add(bristles);

  const paste = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.038, 6, 10), pasteMat);
  paste.position.set(0.024, 0.182, 0.046);
  paste.layers.set(NOINK);
  g.add(paste);

  return g;
}

/** Build a sculpted multi-part cel-outlined 3D Z-City Bargain Mart shopping bag with cabbage peeking out! */
function buildGroceryBag3D(): THREE.Group {
  const g = new THREE.Group();
  g.name = "prop_grocery_bag_3d";

  const bagTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#f2f4f8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e63935";
    ctx.fillRect(0, h * 0.34, w, h * 0.24);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 42px Arial Black, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("50% OFF", w * 0.5, h * 0.51);
  });
  const bagMat = makeAnimeMat({ color: "#ffffff", shadowColor: "#aeb8cc", map: bagTex, rimStrength: 0.28 });
  const handleMat = makeAnimeMat({ color: "#e8ecf4", shadowColor: "#98a4bc", rimStrength: 0.2 });
  const cabbageMat = makeAnimeMat({ color: "#68c958", shadowColor: "#2f7836", rimColor: "#d6ffc2", rimStrength: 0.35 });

  const loopA = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 18, Math.PI), handleMat);
  loopA.position.set(0, -0.048, 0.024);
  loopA.layers.set(NOINK);
  g.add(loopA);

  const loopB = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 18, Math.PI), handleMat);
  loopB.position.set(0, -0.048, -0.024);
  loopB.layers.set(NOINK);
  g.add(loopB);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.27, 0.12), bagMat);
  body.position.set(0, -0.185, 0);
  body.layers.set(NOINK);
  g.add(body);

  const cab = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), cabbageMat);
  cab.position.set(0.025, -0.055, 0);
  cab.scale.set(1.0, 0.9, 0.85);
  cab.layers.set(NOINK);
  g.add(cab);

  return g;
}

const sm = (u: number) => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};

export class EpisodeCast {
  readonly mc: AnimePuppet2D;
  readonly guest: AnimePuppet2D;
  readonly coffeeMug: THREE.Group;
  readonly groceryBag: THREE.Group;
  private shadows: Map<AnimePuppet2D, { contact: THREE.Mesh; tail: THREE.Mesh }>;
  private mugHandFromGrip = makeGripMatrix([0.0, -0.02, 0.035], [0, 0, 0.15]);
  private mugPropFromGrip = makeGripMatrix([0, 0, 0], [0, 0, 0]);
  private bagHandFromGrip = makeGripMatrix([0.0, -0.025, 0.035], [0, 0, -0.15]);
  private bagPropFromGrip = makeGripMatrix([0, 0, 0], [0, 0, 0]);
  private activeGripSpecs: GripContactSpec[] = [];

  constructor(parent: THREE.Object3D, preloadedGuest?: AnimePuppet2D) {
    this.mc = buildMCPuppet2D({ powerEyes: false, powerColor: EPISODE_POWER_COLOR });
    this.guest = preloadedGuest ?? buildGuestPuppet2D({ intense: false, heightM: 1.74 });
    this.mc.root.visible = false;
    this.guest.root.visible = false;
    parent.add(this.mc.root);
    parent.add(this.guest.root);

    this.coffeeMug = buildToothbrush3D();
    this.coffeeMug.visible = false;
    parent.add(this.coffeeMug);

    this.groceryBag = buildGroceryBag3D();
    this.groceryBag.visible = false;
    parent.add(this.groceryBag);

    this.shadows = new Map([
      [this.mc, makeActorShadow(parent)],
      [this.guest, makeActorShadow(parent)],
    ]);
  }

  protected place(
    puppet: AnimePuppet2D,
    x: number,
    y: number,
    z: number,
    cam: THREE.Camera,
    scale = 1.0,
    blob = true
  ) {
    puppet.root.visible = true;
    puppet.root.position.set(x, y, z);
    puppet.setSquash(scale, scale);
    puppet.faceCamera(cam, "yaw");
    const sh = this.shadows.get(puppet);
    if (sh && blob) {
      const airFade = Math.max(0.25, 1.0 - Math.max(0, y) * 1.15);
      sh.contact.visible = true;
      sh.contact.position.set(x, 0.018, z);
      sh.contact.scale.set(0.68 * scale * airFade, 0.42 * scale * airFade, 1);

      sh.tail.visible = y < 0.35;
      sh.tail.position.set(x + 0.16 * scale, 0.014, z - 0.42 * scale);
      sh.tail.rotation.z = -0.32;
      sh.tail.scale.set(0.62 * scale * airFade, 1.25 * scale * airFade, 1);
    }
  }

  getActiveGripSamples(): GripCheckSample[] {
    return this.activeGripSpecs.map((spec) => evaluateGripContact(spec));
  }

  update(shotId: number, f: number, cam: THREE.PerspectiveCamera, _actorShadow: boolean) {
    const t = f / 30;
    this.mc.root.visible = false;
    this.guest.root.visible = false;
    this.coffeeMug.visible = false;
    this.groceryBag.visible = false;
    this.activeGripSpecs = [];
    for (const sh of this.shadows.values()) {
      sh.contact.visible = false;
      sh.tail.visible = false;
    }

    const s = this.guest;
    const mc = this.mc;
    s.setSaturation(1.0);
    s.setTint("#ffffff");
    s.setFlipX(false);
    s.setHandPose("R", "default");
    s.setHandPose("L", "default");
    s.setGaze(0, 0);
    mc.setSaturation(1.0);
    mc.setTint("#ffffff");

    if (shotId === 1) {
      // S01_door_shatter (0..124): Walk toward door (f0..31) -> reach knob (f32..50) -> 6f tense hold (f55..60) -> 1-FRAME SNAP SHATTER (f61) + recoil!
      const walkU = sm((f - 2) / 28);
      const strike = strikeEnvelope(f, 61, 4, 6);
      if (!strike.struck) {
        const px = ZONE1_X + 0.28 * (1 - walkU) - 0.18 * walkU;
        this.place(s, px, 0, 0, cam, 1.0);
        const isWalking = f < 30;
        const reach = sm((f - 26) / 14);
        s.setExpr("deadpan", t, false, true);
        s.setGaze(-0.62 * Math.max(walkU, reach), -0.05);
        s.setPose(isWalking ? "walk" : "idle", t);
        if (!isWalking) {
          // Asymmetric reach + 6f tense clench before door explodes!
          const tense = strike.wind;
          s.joints.torso.rotation.z = -0.07 * reach + 0.04 * tense;
          s.joints.head.rotation.z = 0.06 * reach - 0.04 * tense;
          s.joints.armR.rotation.z = -0.15 - 0.98 * reach - 0.12 * tense;
          s.joints.elbowR.rotation.z = -0.30 + 0.18 * reach - 0.22 * tense;
          s.joints.armL.rotation.z = 0.12 + 0.10 * tense;
          s.joints.elbowL.rotation.z = 0.26 + 0.20 * tense;
          s.setHandPose("R", tense > 0.5 ? "fist" : reach > 0.35 ? "open" : "default");
        }
      } else {
        // 1-FRAME SNAP recoil backward + bent-elbow cartoon panic!
        const recU = sm(strike.post / 8);
        const hop = Math.sin(Math.min(1, strike.post / 10) * Math.PI) * 0.14;
        const px = ZONE1_X - 0.18 + 0.36 * recU;
        this.place(s, px, hop, 0, cam, 1.0);
        s.setExpr("shock", t, false, false);
        s.setGaze(-0.52, 0.14);
        s.setPose("shock", t);
        s.setHandPose("R", "open");
        s.setHandPose("L", "open");
        s.joints.torso.rotation.z = 0.08 * (1 - recU * 0.5);
        s.joints.armR.rotation.z = -0.34;
        s.joints.elbowR.rotation.z = -1.46;
        s.joints.armL.rotation.z = 0.34;
        s.joints.elbowL.rotation.z = 1.46;
        s.joints.legR.rotation.z = -0.22;
        s.joints.kneeR.rotation.z = 0.38;
        s.joints.legL.rotation.z = 0.20;
        s.joints.kneeL.rotation.z = -0.34;
      }
    } else if (shotId === 2) {
      // S02_apt_fragile (124..324):
      //   Beat 1 (f124..163): 4f lift + 6f hold + 1-FRAME STOMP at f138 cracking concrete!
      //   Beat 2 (f164..178): Raise 3D morning toothbrush, 6f tense clench -> 1-FRAME VAPORIZE at f179!
      //   Beat 3 (f179..253): Deadpan/wince staring at empty red glove!
      //   Beat 4 (f254..324): 4f inhale + 6f coiled hold -> 1-FRAME EXPLOSIVE SNEEZE at f264!
      this.place(s, ZONE1_X, 0, 0, cam, 1.0);
      if (f < 179) {
        const stompEnv = strikeEnvelope(f, 138, 4, 6);
        const popEnv = strikeEnvelope(f, 179, 4, 6);
        s.setExpr(popEnv.wind > 0.4 ? "wince" : "deadpan", t, false, true);
        s.setGaze(-0.48, f < 164 ? -0.38 : -0.10);
        s.setPose("idle", t);
        // Right arm holds 3D morning toothbrush casually up near chest/shoulder!
        s.joints.armR.rotation.z = -0.24 - popEnv.wind * 0.14;
        s.joints.elbowR.rotation.z = -1.28 - popEnv.wind * 0.24;
        s.joints.armL.rotation.z = 0.16;
        s.joints.elbowL.rotation.z = 0.32;
        if (!stompEnv.struck && stompEnv.wind > 0) {
          // Foot lifted high right before f138 casual stomp!
          s.joints.legR.rotation.z = -0.36 * stompEnv.wind;
          s.joints.kneeR.rotation.z = 0.72 * stompEnv.wind;
          s.joints.torso.rotation.z = 0.05 * stompEnv.wind;
        } else if (stompEnv.struck && stompEnv.post < 8) {
          // 1-FRAME SNAP stomp jolt into concrete!
          const k = 1 - stompEnv.post / 8;
          s.joints.hips.position.y -= 0.05 * k;
          s.joints.legR.rotation.z = -0.14 * k;
          s.joints.kneeR.rotation.z = 0.24 * k;
        }
        s.root.updateMatrixWorld(true);
        this.coffeeMug.visible = true;
        const mugSpec: GripContactSpec = {
          id: "mug_grip",
          hand: s.joints.handR.root,
          prop: this.coffeeMug,
          owner: "hand",
          handFromGrip: this.mugHandFromGrip,
          propFromGrip: this.mugPropFromGrip,
          posToleranceM: 0.04,
          angleToleranceDeg: 18,
        };
        solveGripTransform(mugSpec);
        this.activeGripSpecs.push(mugSpec);
      } else if (f < 252) {
        // 1-FRAME VAPORIZE recoil -> deadpan dismay staring at empty open right glove!
        const popAge = f - 179;
        const snap = popAge < 8 ? 1 - popAge / 8 : 0;
        s.setExpr(popAge < 36 ? "wince" : "deadpan", t, false, true);
        s.setGaze(-0.62, -0.12);
        s.setPose("idle", t);
        s.setHandPose("R", "open");
        s.joints.head.rotation.z = -0.10 - 0.05 * snap;
        s.joints.torso.rotation.z = 0.05 * snap;
        s.joints.armR.rotation.z = -0.38 - 0.10 * snap;
        s.joints.elbowR.rotation.z = -1.32;
        s.joints.armL.rotation.z = 0.22;
        s.joints.elbowL.rotation.z = 0.56;
      } else {
        // 4f inhale + 6f held sneeze coil -> 1-FRAME EXPLOSIVE SNEEZE FORWARD at f264!
        const sn = strikeEnvelope(f, 264, 4, 6);
        if (!sn.struck) {
          s.setExpr("wince", t, false, false);
          s.setPose("idle", t);
          s.joints.torso.rotation.z = 0.11 * sn.wind;
          s.joints.head.rotation.z = 0.16 * sn.wind;
          s.joints.armR.rotation.z = -0.18 - 0.26 * sn.wind;
          s.joints.elbowR.rotation.z = -0.95 - 0.45 * sn.wind;
          s.joints.armL.rotation.z = 0.18 + 0.26 * sn.wind;
          s.joints.elbowL.rotation.z = 0.95 + 0.45 * sn.wind;
        } else {
          const rec = Math.exp(-sn.post * 0.12);
          s.setExpr(sn.post < 14 ? "wince" : "deadpan", t, false, true);
          s.setPose("idle", t);
          s.setHandPose("R", "open");
          s.setHandPose("L", "open");
          s.joints.torso.rotation.z = -0.11 * rec;
          s.joints.head.rotation.z = -0.12 * rec;
          s.joints.armR.rotation.z = -0.38 - 0.14 * rec;
          s.joints.elbowR.rotation.z = -1.25;
          s.joints.armL.rotation.z = 0.38 + 0.14 * rec;
          s.joints.elbowL.rotation.z = 1.25;
          s.joints.cloakBack.rotation.z = 0.30 * rec;
        }
      }
    } else if (shotId === 3) {
      // S03_cabbage_dash (324..470): Real 3D sprint forward ON ONES + 1-frame sonic super-leap at f426!
      const sz = saitamaSprintZ(f);
      const leap = strikeEnvelope(f, 426, 4, 4);
      let yPos = 0;
      if (!leap.struck && leap.wind > 0) {
        // 4f crouch + 4f held spring coil right before super-leap!
        this.place(s, ZONE2_X, 0, sz, cam, 1.0);
        s.setExpr("serious", t, false, false);
        s.setGaze(0.25, 0.10);
        s.setPose("crouch", t);
        s.setHandPose("R", "fist");
      } else if (leap.struck) {
        // Explosive 1-frame launch arc across 3 city blocks!
        const lu = clamp01(leap.post / 38);
        yPos = Math.sin(lu * Math.PI) * 0.52;
        this.place(s, ZONE2_X, yPos, sz, cam, 1.0);
        s.setExpr("serious", t, false, false);
        s.setGaze(-0.20, 0.12);
        s.setPose("jump", t);
        s.setHandPose("R", "fist");
        s.joints.torso.rotation.z = -0.14;
        s.joints.cloakBack.rotation.z = 0.28 + Math.sin(t * 18) * 0.06;
      } else {
        // Athletic 30fps ON ONES sprint (5% bob + 7deg lean + 10f snappy step cycle built into applyPuppetPose2D!)
        this.place(s, ZONE2_X, 0, sz, cam, 1.0);
        s.setExpr("serious", t, false, false);
        s.setGaze(0.32 - clamp01((f - 324) / 100) * 0.55, 0.05);
        s.setPose("run", t);
        s.setHandPose("R", "fist");
      }
      // Keep left arm gripping 3D grocery bag cleanly!
      s.joints.armL.rotation.z = 0.34;
      s.joints.elbowL.rotation.z = 0.52;
      s.root.updateMatrixWorld(true);
      this.groceryBag.visible = true;
      const bagSpec: GripContactSpec = {
        id: "bag_grip",
        hand: s.joints.handL.root,
        prop: this.groceryBag,
        owner: "hand",
        handFromGrip: this.bagHandFromGrip,
        propFromGrip: this.bagPropFromGrip,
        posToleranceM: 0.04,
        angleToleranceDeg: 18,
      };
      solveGripTransform(bagSpec);
      this.activeGripSpecs.push(bagSpec);
    } else if (shotId === 4) {
      // S04_titan_drop (470..608): Channel MC jumps in 1-frame terror at f476 while Saitama calmly tilts head up!
      this.place(s, ZONE2_X - 0.42, 0, 0.15, cam, 1.0);
      s.setExpr("deadpan", t, false, true);
      s.setGaze(0.28, 0.52);
      s.setPose("idle", t);
      s.joints.head.rotation.z = -0.07;
      s.joints.armR.rotation.z = -0.14;
      s.joints.elbowR.rotation.z = -0.28;
      s.joints.cloakBack.rotation.z = 0.16 + Math.sin(t * 14) * 0.05;

      const mcShock = f >= 476;
      const mcHop = mcShock ? Math.sin(Math.min(1, (f - 476) / 9) * Math.PI) * 0.22 : 0;
      const tremble = mcShock && f > 485 ? Math.sin(f * 2.1) * 0.014 : 0;
      this.place(mc, ZONE2_X + 0.54 + tremble, mcHop, -0.25, cam, 0.94);
      mc.setExpr(mcShock ? "shock" : "neutral", t, false, !mcShock);
      mc.setPose(mcShock ? "shock" : "idle", t);
    } else if (shotId === 5) {
      // S05_blast_tank (608..728): Zero-blink deadpan Saitama (gaze tracks incoming blast -> locks straight to lens at f695!)
      this.place(s, ZONE3_X, 0, 0, cam, 1.0);
      s.setExpr("deadpan", t, false, false); // Literally "You do not even blink."
      const lockLens = sm((f - 688) / 8);
      s.setGaze(0.45 * (1 - lockLens), 0.10 * (1 - lockLens));
      s.setPose("idle", t);
      s.joints.head.rotation.z = 0.03 * (1 - lockLens);
      s.joints.cloakBack.rotation.z = 0.24 + Math.sin(t * 18) * 0.07;
      s.joints.cloakBack.scale.set(1.15, 1, 1);
    } else if (shotId === 6) {
      // S06_serious_punch (728..868): 4f crouch + 6f ROCK-STILL coiled hold (f749..754) -> 1-FRAME EXPLOSIVE SNAP PUNCH at f755!
      const punch = strikeEnvelope(f, 755, 6, 6);
      if (!punch.struck) {
        const w = Math.max(sm((f - 728) / 14), punch.wind);
        this.place(s, ZONE3_X + 0.12 * w, 0, 0, cam, 1.0);
        s.setGaze(-0.55 * w, 0.04);
        s.setExpr("intense", t, false, false);
        s.setPose("idle", t);
        s.setHandPose("R", "fist");
        s.setHandPose("L", "fist");
        s.joints.hips.position.y -= 0.08 * w;
        s.joints.torso.rotation.z = 0.10 * w;
        s.joints.head.rotation.z = -0.04 * w;
        s.joints.armR.rotation.z = -0.42 * w;
        s.joints.elbowR.rotation.z = -1.05 * w;
        s.joints.armL.rotation.z = 0.44 * w;
        s.joints.elbowL.rotation.z = 0.88 * w;
        s.joints.legR.rotation.z = -0.24 * w;
        s.joints.kneeR.rotation.z = 0.42 * w;
        s.joints.legL.rotation.z = 0.22 * w;
        s.joints.kneeL.rotation.z = -0.38 * w;
      } else {
        // 1-FRAME EXPLOSIVE SERIOUS PUNCH SNAP + lunging follow-through ON ONES!
        const lunge = sm(punch.post / 3);
        const px = ZONE3_X + 0.12 - 0.26 * lunge;
        this.place(s, px, 0, 0, cam, 1.0);
        s.setGaze(-0.75, 0.08);
        s.setExpr(f < 774 ? "shout" : "intense", t, false, false);
        s.setPose("punch", 0.5);
        s.setHandPose("R", "fist");
        s.setHandPose("L", "fist");
        s.joints.torso.rotation.z = -0.14;
        s.joints.head.rotation.z = 0.07;
        s.joints.armR.rotation.z = -1.20;
        s.joints.elbowR.rotation.z = 0.0;
        s.joints.armL.rotation.z = 0.42;
        s.joints.elbowL.rotation.z = 1.12;
        s.joints.legR.rotation.z = -0.26;
        s.joints.kneeR.rotation.z = 0.40;
        s.joints.legL.rotation.z = 0.24;
        s.joints.kneeL.rotation.z = -0.36;
        s.joints.cloakBack.rotation.z = 0.28 + Math.sin(t * 20) * 0.06;
      }
    } else if (shotId === 7) {
      // S07_zero_effort (868..964): Calm fist lower -> MC jaw-drop -> Saitama checks unmarked red glove at f936!
      this.place(s, ZONE3_X - 0.22, 0, 0.12, cam, 1.0);
      const checkGlove = sm((f - 934) / 6);
      s.setExpr("deadpan", t, false, true);
      s.setGaze(-0.56 * checkGlove + 0.15 * (1 - checkGlove), -0.45 * checkGlove);
      s.setPose("idle", t);
      s.joints.head.rotation.z = 0.04 - 0.12 * checkGlove;
      s.joints.armR.rotation.z = -0.12 - 0.26 * checkGlove;
      s.joints.elbowR.rotation.z = -0.22 - 1.08 * checkGlove;
      if (checkGlove > 0.4) s.setHandPose("R", "open");

      const tremble = f >= 903 ? Math.sin(f * 2.2) * 0.01 : 0;
      this.place(mc, ZONE3_X + 0.36 + tremble, 0, -0.45, cam, 0.90);
      mc.setExpr("shock", t, false, false);
      mc.setPose("shock", t);
    } else if (shotId === 8) {
      // S08_twist_silence (964..1104): Utterly still monochrome solitude + subtle mromidev headLoll droop!
      const drain = clamp01((f - 972) / 58);
      this.place(s, ZONE3_X, 0, 0, cam, 1.0);
      s.setSaturation(1.0 - drain * 0.92);
      s.setExpr("deadpan", t, false, true);
      s.setGaze(0, -0.52 * drain);
      s.setPose("slump", t);
      s.joints.head.rotation.z = -0.06 - headLoll(f, 1020, 11);
      s.joints.cloakBack.rotation.z = Math.sin(t * 1.8) * 0.03;
    } else if (shotId === 9) {
      // S09_limiter_curse (1104..1298): Dusk rooftop contemplation, natural 4f blinks + subtle melancholy headLoll!
      const warm = clamp01((f - 1130) / 140);
      this.place(s, ZONE4_X, 0, 0, cam, 1.0);
      s.setSaturation(0.12 + warm * 0.76);
      s.setExpr("deadpan", t, false, true);
      s.setGaze(0.32 - warm * 0.48, -0.22);
      s.setPose("idle", t);
      s.joints.head.rotation.z = 0.04 - headLoll(f, 1185, 9);
      s.joints.cloakBack.rotation.z = 0.09 + Math.sin(t * 3.0) * 0.04;
    } else {
      // S10_missed_sale (1298..1482):
      //   f1298..1399: Real 30fps walk-up carrying 3D cabbage bag!
      //   f1400..1407: "SALE ENDED" flickers ON -> 6-FRAME COMEDIC DEADPAN STUN FREEZE!
      //   f1408..1482: 1-FRAME CARTOON PANIC ERUPTION + peak jump dead-on "sale" (f1460)!
      const wz = saitamaWalkZ(f);
      const isWalking = f < 1396;
      const isStun = f >= 1396 && f < 1408;
      const isPanic = f >= 1408;
      let yPos = 0;
      if (isPanic) {
        const jumpA = Math.sin(Math.min(1, (f - 1408) / 10) * Math.PI) * 0.20;
        const jumpB = f >= 1458 ? Math.sin(Math.min(1, (f - 1458) / 10) * Math.PI) * 0.22 : 0;
        yPos = Math.max(jumpA, jumpB);
      }
      this.place(s, ZONE4_X, yPos, wz, cam, 1.0);
      s.setSaturation(1.0);
      if (isWalking) {
        s.setExpr("deadpan", t, false, true);
        s.setGaze(0.15, 0.28);
        s.setPose("walk", t);
        s.joints.armL.rotation.z = 0.24;
        s.joints.elbowL.rotation.z = 0.36;
      } else if (isStun) {
        // 6-frame deadpan comedic stun freeze staring straight up at "SALE ENDED"!
        s.setExpr("deadpan", t, false, false);
        s.setGaze(0.0, 0.65);
        s.setPose("idle", t);
        s.joints.head.rotation.z = 0.0;
        s.joints.armL.rotation.z = 0.22;
        s.joints.elbowL.rotation.z = 0.34;
      } else {
        // 1-FRAME CARTOON PANIC ERUPTION ON ONES!
        const jitter = Math.sin(f * 2.4) * 0.04;
        s.setExpr("shock", t, false, false);
        s.setGaze(0.0, 0.26);
        s.setPose("shock", t);
        s.setHandPose("R", "open");
        s.joints.armR.rotation.z = -0.34 + jitter;
        s.joints.elbowR.rotation.z = -1.46 - jitter;
        s.joints.armL.rotation.z = 0.36 - jitter;
        s.joints.elbowL.rotation.z = 1.24 + jitter;
        s.joints.legR.rotation.z = -0.22;
        s.joints.kneeR.rotation.z = 0.38;
        s.joints.legL.rotation.z = 0.22;
        s.joints.kneeL.rotation.z = -0.38;
      }
      s.root.updateMatrixWorld(true);
      this.groceryBag.visible = true;
      const bagSpec: GripContactSpec = {
        id: "bag_grip",
        hand: s.joints.handL.root,
        prop: this.groceryBag,
        owner: "hand",
        handFromGrip: this.bagHandFromGrip,
        propFromGrip: this.bagPropFromGrip,
        posToleranceM: 0.04,
        angleToleranceDeg: 18,
      };
      solveGripTransform(bagSpec);
      this.activeGripSpecs.push(bagSpec);
    }
  }
}
