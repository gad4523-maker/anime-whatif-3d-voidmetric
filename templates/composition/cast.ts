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

export class EpisodeCast {
  readonly mc: AnimePuppet2D;
  readonly guest: AnimePuppet2D;
  private blobs: Map<AnimePuppet2D, THREE.Mesh>;

  constructor(parent: THREE.Object3D) {
    this.mc = buildMCPuppet2D({ powerEyes: false, powerColor: EPISODE_POWER_COLOR });
    this.guest = buildGuestPuppet2D({ intense: false });
    this.mc.root.visible = false;
    this.guest.root.visible = false;
    parent.add(this.mc.root);
    parent.add(this.guest.root);

    this.blobs = new Map<AnimePuppet2D, THREE.Mesh>([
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
    const sx = puppet.root.scale.x < 0 ? -scale : scale;
    puppet.root.scale.set(sx, scale, scale);
    puppet.faceCamera(cam);
    const b = this.blobs.get(puppet);
    if (b && blob) {
      b.visible = true;
      b.position.set(x, y + 0.015, z);
      b.scale.set(0.88 * scale, 0.56 * scale, 1);
    }
  }

  update(_shotId: number, _f: number, _cam: THREE.PerspectiveCamera, _actorShadow: boolean) {
    this.mc.root.visible = false;
    this.guest.root.visible = false;
    for (const blob of this.blobs.values()) blob.visible = false;
    // Place, pose, and orient only the cast called for by the locked shot:
    // this.place(this.mc, x, 0, z, _cam);
    // this.mc.setPose("idle", _f / 30);
    // this.mc.setExpr("smirk", _f / 30, false);
  }
}
