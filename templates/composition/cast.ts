// Voidmetric 2.5D — Episode Cast Controller (Layered Nano Banana 3 SVG Puppets inside Painted 3D Worlds!)
// Poses & animates articulated 2.5D puppets (`buildMCPuppet2D`/`loadMCPuppet2D`, `buildGuestPuppet2D`/`loadGuestPuppet2D`),
// synced to scene light (`CHAR` + `ANIME_LIGHT`), with real-time `faceCamera`, `setExpr`, `setForm`, `setSaturation`,
// and `backSocket` / `handR` / `handL` 3D hero signature prop mounts!
import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { blobMaterial } from "../bridge/cardshade";
import { makeCanvasTex } from "./anime_mat_core";
import { AnimePuppet2D } from "./puppet2d_core";
import { buildMCPuppet2D } from "./puppet2d_mc";
import { buildGuestPuppet2D } from "./puppet2d_guest";
import { EPISODE_POWER_COLOR } from "./story";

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

function makeActorBlob(parent: THREE.Object3D): { contact: THREE.Mesh; tail: THREE.Mesh } {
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

export class EpisodeCast {
  readonly mc: AnimePuppet2D;
  readonly guest: AnimePuppet2D;
  private blobs: Map<AnimePuppet2D, { contact: THREE.Mesh; tail: THREE.Mesh }>;

  constructor(parent: THREE.Object3D, preloadedGuest?: AnimePuppet2D) {
    this.mc = buildMCPuppet2D({ powerEyes: false, powerColor: EPISODE_POWER_COLOR });
    this.guest = preloadedGuest ?? buildGuestPuppet2D({ intense: false });
    this.mc.root.visible = false;
    this.guest.root.visible = false;
    parent.add(this.mc.root);
    parent.add(this.guest.root);

    this.blobs = new Map([
      [this.mc, makeActorBlob(parent)],
      [this.guest, makeActorBlob(parent)],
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
    puppet.faceCamera(cam);
    const sh = this.blobs.get(puppet);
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

  update(_shotId: number, _f: number, _cam: THREE.PerspectiveCamera, _actorShadow: boolean) {
    this.mc.root.visible = false;
    this.guest.root.visible = false;
    for (const sh of this.blobs.values()) {
      sh.contact.visible = false;
      sh.tail.visible = false;
    }
    // Place, pose, and orient only the cast called for by the locked shot:
    // this.place(this.mc, x, 0, z, _cam);
    // this.mc.setPose("idle", _f / 30);
    // this.mc.setExpr("smirk", _f / 30, false);
  }
}
