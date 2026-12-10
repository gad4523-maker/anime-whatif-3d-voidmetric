// Bespoke 4-Zone Painted Cel-Outlined 3D Z-City World for "What If You Woke Up As Saitama?"
// Zone 1 (x=0): Z-City Apartment Interior (exploding wood door splinters + cracked tile + bargain poster + chabudai)
// Zone 2 (x=30): Sunlit Z-City Boulevard (painted asphalt, anime shops, cabbage banner, towering sculpted 3D Dragon-Level Titan!)
// Zone 3 (x=60): Shattered Battle Crater (blast basin, plasma sphere, 3D Serious Punch shockwave rings, splitting 3D cloud deck!)
// Zone 4 (x=90): Dusk Z-City Rooftop & Bargain Mart Storefront (twilight skyline + flickering glowing "SALE ENDED" neon marquee!)
import * as THREE from "three";
import { TONE, CHAR, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { blendEpisodeLight } from "./lights";
import type { ResolvedEpisodeLight } from "./lights";
import { camAt, lightForShot, saitamaSprintZ, ZONE1_X, ZONE2_X, ZONE3_X, ZONE4_X } from "./story";
import * as story from "./story";
import type { LightBlend } from "./lights";
import { EpisodeCast } from "./cast";
import { ANIME_LIGHT, makeAnimeMat, makeCanvasTex } from "./anime_mat_core";
import { AnimePuppet2D, createAnimeHUDCard, createComicImpactCard } from "./puppet2d_core";
import { readPlaybackState, readSceneFraming, type ReadSceneAsset, type SceneFraming } from "./scene_framing";

const rad = (d: number) => (d * Math.PI) / 180;
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export class EpisodeWorld {
  root = new THREE.Group();
  vfxRoot = new THREE.Group();
  readonly cast: EpisodeCast;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyU: {
    c0: THREE.IUniform<THREE.Color>;
    c1: THREE.IUniform<THREE.Color>;
    c2: THREE.IUniform<THREE.Color>;
    c3: THREE.IUniform<THREE.Color>;
    c4: THREE.IUniform<THREE.Color>;
    e: THREE.IUniform<number[]>;
    sunDir: THREE.IUniform<THREE.Vector3>;
    sunDisc: THREE.IUniform<THREE.Color>;
  };
  private fog = new THREE.Fog("#d0e6fc", 24, 280);

  // Interactive Zone 1 Apartment elements
  private aptDoorIntact: THREE.Group;
  private aptSplinters: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; ry: number; p0: THREE.Vector3 }> = [];
  private aptFloorCrack: THREE.Mesh;
  private aptWallBack: THREE.Mesh;
  private mugBurstPuffs: THREE.Mesh[] = [];

  // Interactive Zone 1 Apartment
  private sneezeRing: THREE.Mesh;
  // Interactive Zone 2 Boulevard + Sculpted 3D Dragon-Level Titan
  private titanRoot: THREE.Group;
  private titanArmL: THREE.Mesh;
  private titanArmR: THREE.Mesh;
  private titanCore: THREE.Mesh;
  private dashDust: THREE.Mesh[] = [];

  // Interactive Zone 3 Shattered Crater + Plasma Blast + Serious Punch 3D Shockwave + Splitting 3D Clouds
  private plasmaRoot: THREE.Group;
  private punchFxRoot: THREE.Group;
  private shockRingA: THREE.Mesh;
  private shockRingB: THREE.Mesh;
  private shockRingC: THREE.Mesh;
  private impactStar: THREE.Mesh;
  private cloudLeft: THREE.Group;
  private cloudRight: THREE.Group;
  private hudCard: THREE.Mesh;

  // Interactive Zone 4 Dusk Rooftop & Bargain Mart Storefront
  private zone4Rooftop: THREE.Group;
  private zone4Storefront: THREE.Group;
  private saleSignMat: THREE.MeshBasicMaterial;
  private saleStar: THREE.Mesh;

  constructor(preloadedGuest?: AnimePuppet2D) {
    this.cast = new EpisodeCast(this.root, preloadedGuest);

    this.skyU = {
      c0: { value: new THREE.Color() },
      c1: { value: new THREE.Color() },
      c2: { value: new THREE.Color() },
      c3: { value: new THREE.Color() },
      c4: { value: new THREE.Color() },
      e: { value: [0, 3, 7, 14, 26] },
      sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5) },
      sunDisc: { value: new THREE.Color("#000000") },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyU,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 c0, c1, c2, c3, c4, sunDir, sunDisc; uniform float e[5]; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float deg = degrees(asin(clamp(d.y, -1.0, 1.0)));
          vec3 col = mix(c0, c1, smoothstep(e[0], e[1], deg));
          col = mix(col, c2, smoothstep(e[1], e[2], deg));
          col = mix(col, c3, smoothstep(e[2], e[3], deg));
          col = mix(col, c4, smoothstep(e[3], e[4], deg));
          float sunLum = dot(sunDisc, vec3(0.299, 0.587, 0.114));
          if (sunLum > 0.01) {
            float mu = max(dot(d, normalize(sunDir)), 0.0);
            float halo = pow(mu, 14.0) * 0.44 + pow(mu, 64.0) * 0.55;
            float disc = smoothstep(0.9964, 0.9986, mu);
            col += sunDisc * halo + sunDisc * disc * 2.15;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(650, 28, 18), skyMat);
    this.sky.layers.set(NOINK);
    this.root.add(this.sky);

    this.hemi = new THREE.HemisphereLight("#e2f0ff", "#baa282", 0.68);
    this.root.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff4df", 2.75);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.root.add(this.sun);
    this.root.add(this.sun.target);

    this.vfxRoot.name = "episode_vfx_root";
    this.root.add(this.vfxRoot);

    // =========================================================================
    // ZONE 1 (x = 0): Z-CITY APARTMENT INTERIOR (S01, S02)
    // =========================================================================
    const z1 = new THREE.Group();
    z1.position.set(ZONE1_X, 0, 0);
    this.root.add(z1);

    const tatamiTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#d8c49a";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ccb484";
      for (let i = 0; i < 40; i++) {
        ctx.fillRect(0, i * 13, w, 3);
      }
      ctx.strokeStyle = "#5a4e38";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
    });
    tatamiTex.wrapS = tatamiTex.wrapT = THREE.RepeatWrapping;
    tatamiTex.repeat.set(3, 3);
    const z1Floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      makeAnimeMat({ color: "#e8d8b5", shadowColor: "#9c8868", map: tatamiTex, rimStrength: 0.14 })
    );
    z1Floor.rotation.x = -Math.PI / 2;
    z1.add(z1Floor);

    const wallTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#f2eadb";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#d8ccb6";
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = "#8a6242";
      ctx.fillRect(0, h * 0.77, w, 12);
      // Bargain flyer poster centered cleanly inside 9:16 frame above Saitama!
      ctx.fillStyle = "#ffea54";
      ctx.fillRect(w * 0.54, h * 0.16, w * 0.22, h * 0.28);
      ctx.strokeStyle = "#181420";
      ctx.lineWidth = 6;
      ctx.strokeRect(w * 0.54, h * 0.16, w * 0.22, h * 0.28);
      ctx.fillStyle = "#e02c28";
      ctx.font = "900 30px Arial Black, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SALE!", w * 0.65, h * 0.29);
      ctx.fillStyle = "#181420";
      ctx.font = "900 20px Arial Black, sans-serif";
      ctx.fillText("CABBAGE", w * 0.65, h * 0.37);
    });
    this.aptWallBack = new THREE.Mesh(
      new THREE.BoxGeometry(10, 4.6, 0.28),
      makeAnimeMat({ color: "#f6efe2", shadowColor: "#a89d8a", map: wallTex, rimStrength: 0.16 })
    );
    this.aptWallBack.position.set(0, 2.3, -2.4);
    z1.add(this.aptWallBack);

    // Apartment low wooden chabudai table + vintage CRT TV on right
    const woodMat = makeAnimeMat({ color: "#9c683d", shadowColor: "#54321c", rimStrength: 0.22 });
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.10, 0.95), woodMat);
    tableTop.position.set(1.65, 0.44, -1.25);
    z1.add(tableTop);
    for (const [lx, lz] of [[-0.62, -0.36], [0.62, -0.36], [-0.62, 0.36], [0.62, 0.36]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.10), woodMat);
      leg.position.set(1.65 + lx, 0.22, -1.25 + lz);
      z1.add(leg);
    }

    // Wooden apartment entry door & brass doorknob on viewer-left (explodes into visible spinning splinters at f61!)
    this.aptDoorIntact = new THREE.Group();
    this.aptDoorIntact.position.set(-1.12, 1.15, -0.68);
    this.aptDoorIntact.rotation.y = 0.28;
    const doorSlab = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 2.25, 0.12),
      makeAnimeMat({ color: "#b67e4a", shadowColor: "#633d20", rimStrength: 0.24 })
    );
    this.aptDoorIntact.add(doorSlab);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 10),
      makeAnimeMat({ color: "#f2c244", shadowColor: "#8c6514", rimStrength: 0.4 })
    );
    knob.position.set(0.36, -0.08, 0.10);
    this.aptDoorIntact.add(knob);
    z1.add(this.aptDoorIntact);

    // 14 deterministic cel-outlined wood splinters bursting right across the 9:16 apartment frame at f61!
    const splinterMat = makeAnimeMat({ color: "#c2864f", shadowColor: "#694122", rimStrength: 0.28 });
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(0.20 + hash01(i * 3) * 0.34, 0.09 + hash01(i * 7) * 0.16, 0.08),
        splinterMat
      );
      sp.visible = false;
      const p0 = new THREE.Vector3(-0.98 + (hash01(i * 11) - 0.5) * 0.55, 0.45 + hash01(i * 13) * 1.45, -0.58);
      sp.position.copy(p0);
      z1.add(sp);
      this.aptSplinters.push({
        mesh: sp,
        vx: 0.4 + (hash01(i * 17) - 0.28) * 3.4,
        vy: 1.5 + hash01(i * 19) * 3.2,
        vz: -0.35 + hash01(i * 23) * 0.35,
        rx: (hash01(i * 29) - 0.5) * 14,
        ry: (hash01(i * 31) - 0.5) * 14,
        p0,
      });
    }

    // Dynamic radial concrete crack decal on Zone 1 floor (f138+)
    const crackTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "#181520";
      ctx.lineWidth = 7;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2;
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2);
        ctx.lineTo(w / 2 + Math.cos(a) * 54, h / 2 + Math.sin(a) * 54);
        ctx.lineTo(w / 2 + Math.cos(a + 0.22) * 112, h / 2 + Math.sin(a + 0.22) * 112);
        ctx.stroke();
      }
    });
    this.aptFloorCrack = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false })
    );
    this.aptFloorCrack.rotation.x = -Math.PI / 2;
    this.aptFloorCrack.position.set(0, 0.02, 0.12);
    this.aptFloorCrack.layers.set(NOINK);
    this.aptFloorCrack.visible = false;
    z1.add(this.aptFloorCrack);

    // Plastic/ceramic dust burst puffs for f179 prop pop + sneeze wind gust ring at f264!
    const puffMat = new THREE.MeshBasicMaterial({ color: "#e8f6ff", transparent: true, opacity: 0.92 });
    for (let i = 0; i < 8; i++) {
      const pf = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 + (i % 3) * 0.02, 0), puffMat);
      pf.layers.set(NOINK);
      pf.visible = false;
      this.vfxRoot.add(pf);
      this.mugBurstPuffs.push(pf);
    }
    this.sneezeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.024, 10, 32),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 })
    );
    this.sneezeRing.layers.set(NOINK);
    this.sneezeRing.visible = false;
    this.vfxRoot.add(this.sneezeRing);

    // =========================================================================
    // ZONE 2 (x = 30): SUNLIT Z-CITY BOULEVARD + SCULPTED 3D TITAN (S03, S04)
    // =========================================================================
    const z2 = new THREE.Group();
    z2.position.set(ZONE2_X, 0, 0);
    this.root.add(z2);

    const roadTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#7c8696";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#6c7686";
      for (let i = 0; i < 28; i++) {
        ctx.fillRect((i * 89) % w, (i * 127) % h, 42, 16);
      }
      ctx.fillStyle = "#f2f5fa";
      ctx.fillRect(w * 0.47, 22, w * 0.06, 98);
      ctx.fillRect(w * 0.47, 194, w * 0.06, 98);
      ctx.fillRect(w * 0.47, 368, w * 0.06, 98);
    });
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(6, 6);
    const z2Floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      makeAnimeMat({ color: "#adb6c7", shadowColor: "#545d6e", map: roadTex, rimStrength: 0.14 })
    );
    z2Floor.rotation.x = -Math.PI / 2;
    z2.add(z2Floor);

    const shopTex = makeCanvasTex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = "#e6ebf4";
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillStyle = "#52789e";
          ctx.fillRect(24 + c * 74, 34 + r * 62, 50, 38);
          ctx.fillStyle = "#a8daf8";
          ctx.fillRect(28 + c * 74, 38 + r * 62, 18, 16);
        }
      }
    });
    const shopMatA = makeAnimeMat({ color: "#eef2f8", shadowColor: "#7888a4", map: shopTex, rimStrength: 0.28 });
    const shopMatB = makeAnimeMat({ color: "#f6dfca", shadowColor: "#947464", map: shopTex, rimStrength: 0.30 });
    for (const [bx, bz, bw, bh, bd, idx] of [
      [-6.2, -9.5, 4.2, 8.8, 3.8, 0],
      [6.4, -10.0, 4.4, 9.6, 4.0, 1],
      [-10.8, -13.5, 4.8, 7.6, 4.0, 1],
      [10.8, -14.0, 5.0, 8.2, 4.0, 0],
      [0.0, -17.5, 6.8, 11.2, 4.4, 0],
    ]) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), idx === 0 ? shopMatA : shopMatB);
      bm.position.set(bx, bh * 0.5, bz);
      z2.add(bm);
    }

    // Overhead Z-City Bargain Street Banner ("HALF-OFF CABBAGE!")
    const bannerTex = makeCanvasTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = "#ffdf38";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#181420";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = "#e02826";
      ctx.font = "900 44px Arial Black, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("50% OFF CABBAGE!", w * 0.5, h * 0.65);
    });
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.85, 0.12),
      makeAnimeMat({ color: "#ffffff", shadowColor: "#a89854", map: bannerTex, rimStrength: 0.25 })
    );
    banner.position.set(0, 4.25, -5.5);
    z2.add(banner);

    // Sculpted Multi-Part 3D Dragon-Level Street Titan (slams down at f476!)
    this.titanRoot = new THREE.Group();
    this.titanRoot.name = "dragon_level_titan_3d";
    this.titanRoot.position.set(0.18, 0, -4.3);
    this.titanRoot.scale.setScalar(1.08);
    const titanArmor = makeAnimeMat({ color: "#442248", shadowColor: "#1d0c24", rimColor: "#ff5c38", rimStrength: 0.65 });
    const titanSkin = makeAnimeMat({ color: "#782c42", shadowColor: "#361120", rimColor: "#ff8548", rimStrength: 0.52 });
    const titanGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.65, 0.25) });

    const tTorso = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.72, 1.85, 8), titanArmor);
    tTorso.position.y = 2.05;
    this.titanRoot.add(tTorso);
    const tHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), titanSkin);
    tHead.position.set(0, 3.22, 0.15);
    this.titanRoot.add(tHead);
    // Curved Titan horns + glowing crimson eyes + chest core!
    for (const sgn of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.82, 7), titanArmor);
      horn.position.set(sgn * 0.44, 3.68, 0.08);
      horn.rotation.z = -sgn * 0.45;
      this.titanRoot.add(horn);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), titanGlow);
      eye.position.set(sgn * 0.20, 3.28, 0.62);
      eye.layers.set(NOINK);
      this.titanRoot.add(eye);
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), titanArmor);
      pauldron.position.set(sgn * 1.25, 2.75, 0);
      this.titanRoot.add(pauldron);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.25, 8), titanSkin);
      leg.position.set(sgn * 0.52, 0.62, 0);
      this.titanRoot.add(leg);
    }
    this.titanArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.35, 6, 10), titanSkin);
    this.titanArmL.position.set(1.55, 1.95, 0.25);
    this.titanArmL.rotation.z = 0.28;
    this.titanRoot.add(this.titanArmL);
    this.titanArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.35, 6, 10), titanSkin);
    this.titanArmR.position.set(-1.55, 1.95, 0.25);
    this.titanArmR.rotation.z = -0.28;
    this.titanRoot.add(this.titanArmR);
    this.titanCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), titanGlow);
    this.titanCore.position.set(0, 2.15, 0.92);
    this.titanCore.layers.set(NOINK);
    this.titanRoot.add(this.titanCore);
    this.titanRoot.visible = false;
    z2.add(this.titanRoot);

    // Supersonic dash dust clouds in Zone 2
    const dustMat = new THREE.MeshBasicMaterial({ color: "#f8f4e8", transparent: true, opacity: 0.78 });
    for (let i = 0; i < 10; i++) {
      const dm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.08, 0), dustMat);
      dm.layers.set(NOINK);
      dm.visible = false;
      this.vfxRoot.add(dm);
      this.dashDust.push(dm);
    }

    // =========================================================================
    // ZONE 3 (x = 60): SHATTERED BATTLE CRATER + SPLIT CLOUDS + SHOCKWAVE (S05..S08)
    // =========================================================================
    const z3 = new THREE.Group();
    z3.position.set(ZONE3_X, 0, 0);
    this.root.add(z3);

    const craterTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#848c9c";
      ctx.fillRect(0, 0, w, h);
      const rg = ctx.createRadialGradient(w / 2, h / 2, 24, w / 2, h / 2, w * 0.48);
      rg.addColorStop(0, "#505664");
      rg.addColorStop(0.55, "#747c8c");
      rg.addColorStop(1, "#98a0b0");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#262934";
      ctx.lineWidth = 5;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2);
        ctx.lineTo(w / 2 + Math.cos(a) * 235, h / 2 + Math.sin(a) * 235);
        ctx.stroke();
      }
    });
    const z3Floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      makeAnimeMat({ color: "#aeb6c8", shadowColor: "#505868", map: craterTex, rimStrength: 0.18 })
    );
    z3Floor.rotation.x = -Math.PI / 2;
    z3.add(z3Floor);

    // Upturned cel-outlined crater concrete slabs ringing ONLY the background & side arc (NEVER blocking foreground camera!)
    const slabMat = makeAnimeMat({ color: "#9ba3b4", shadowColor: "#484e5e", rimColor: "#ffbb7a", rimStrength: 0.35 });
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 1.08 + (i / 9) * (Math.PI * 0.84); // 195deg..345deg strictly behind z <= -1.2m!
      const dist = 4.2 + (i % 3) * 1.4;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.35 + (i % 2) * 0.45, 0.34, 1.15), slabMat);
      slab.position.set(Math.cos(a) * dist, 0.34, Math.sin(a) * dist - 1.2);
      slab.rotation.set(0.48, -a, 0.22);
      z3.add(slab);
    }

    // Splitting 3D Horizon Cloud Deck (prominent in upper 9:16 sky, parts wide across the sky at f803!)
    const cloudMat = makeAnimeMat({ color: "#f6f8ff", shadowColor: "#a2b4d6", rimColor: "#ffdfa8", rimStrength: 0.45 });
    this.cloudLeft = new THREE.Group();
    this.cloudRight = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const cL = new THREE.Mesh(new THREE.SphereGeometry(1.75 + (i % 2) * 0.55, 12, 10), cloudMat);
      cL.position.set(-1.35 - i * 1.7, 4.35 + (i % 2) * 0.45, -12.8 - i * 0.5);
      cL.scale.set(1.5, 0.62, 0.9);
      this.cloudLeft.add(cL);
      const cR = new THREE.Mesh(new THREE.SphereGeometry(1.75 + (i % 2) * 0.55, 12, 10), cloudMat);
      cR.position.set(1.35 + i * 1.7, 4.35 + (i % 2) * 0.45, -12.8 - i * 0.5);
      cR.scale.set(1.5, 0.62, 0.9);
      this.cloudRight.add(cR);
    }
    z3.add(this.cloudLeft);
    z3.add(this.cloudRight);

    // Blazing 3D Plasma Blast Sphere (hurled toward Saitama in S05!)
    this.plasmaRoot = new THREE.Group();
    const plasmaCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 16, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 1.65, 0.38) })
    );
    plasmaCore.layers.set(NOINK);
    this.plasmaRoot.add(plasmaCore);
    const plasmaShell = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 12, 36),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.45, 0.22), transparent: true, opacity: 0.85 })
    );
    plasmaShell.layers.set(NOINK);
    this.plasmaRoot.add(plasmaShell);
    this.plasmaRoot.visible = false;
    this.vfxRoot.add(this.plasmaRoot);

    // Real 3D Serious Punch Shockwave Rings mounted cleanly on Saitama's clenched right fist!
    this.punchFxRoot = new THREE.Group();
    this.punchFxRoot.position.set(-0.08, -0.02, 0.06);
    const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.7, 1.1), transparent: true, opacity: 0.95 });
    const redRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.38, 0.24), transparent: true, opacity: 0.92 });
    const goldRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.35, 0.35), transparent: true, opacity: 0.92 });
    const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), coreMat);
    fCore.layers.set(NOINK);
    this.punchFxRoot.add(fCore);
    this.shockRingA = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.020, 12, 40), redRingMat);
    this.shockRingA.layers.set(NOINK);
    this.punchFxRoot.add(this.shockRingA);
    this.shockRingB = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 12, 40), goldRingMat);
    this.shockRingB.layers.set(NOINK);
    this.punchFxRoot.add(this.shockRingB);
    this.shockRingC = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 10, 32), coreMat);
    this.shockRingC.layers.set(NOINK);
    this.punchFxRoot.add(this.shockRingC);
    this.punchFxRoot.visible = false;
    this.cast.guest.joints.handR.root.add(this.punchFxRoot);

    // 2.5D Comic Impact Starburst + Hero Association HUD Card
    this.impactStar = createComicImpactCard({ size: 1.75, coreColor: "#fff8dc", outerColor: "#ff3b30", spikes: 16 });
    this.impactStar.position.set(ZONE3_X - 0.25, 1.12, -0.35);
    this.impactStar.visible = false;
    this.vfxRoot.add(this.impactStar);

    this.hudCard = createAnimeHUDCard(
      "LIMITER LOG // Z-CITY",
      [
        { label: "THREAT", status: "DRAGON", dotColor: "#ff3b30" },
        { label: "EFFORT", status: "0.0%", dotColor: "#ffd84d" },
        { label: "SALE", status: "ENDING", dotColor: "#38f2ff" },
      ],
      { widthM: 0.48, heightM: 0.54, accentColor: "#ff4b3e" }
    );
    this.hudCard.position.set(ZONE3_X + 0.24, 2.08, -0.15);
    this.hudCard.visible = false;
    this.vfxRoot.add(this.hudCard);

    // =========================================================================
    // ZONE 4 (x = 90): DUSK ROOFTOP (S09) & BARGAIN MART STOREFRONT (S10)
    // =========================================================================
    const z4 = new THREE.Group();
    z4.position.set(ZONE4_X, 0, 0);
    this.root.add(z4);

    // Concrete rooftop / dusk sidewalk base
    const z4Floor = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      makeAnimeMat({ color: "#9ba2b2", shadowColor: "#484d62", map: roadTex, rimStrength: 0.16 })
    );
    z4Floor.rotation.x = -Math.PI / 2;
    z4.add(z4Floor);

    // S09 Dusk Rooftop Parapet + Steel Railing + Illuminated Twilight Z-City Skyline Towers!
    this.zone4Rooftop = new THREE.Group();
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(10, 0.88, 0.34),
      makeAnimeMat({ color: "#8c94a8", shadowColor: "#42485e", rimColor: "#ffb878", rimStrength: 0.42 })
    );
    parapet.position.set(0, 0.44, -2.0);
    this.zone4Rooftop.add(parapet);
    const railMat = makeAnimeMat({ color: "#525872", shadowColor: "#242838", rimColor: "#ffc48a", rimStrength: 0.45 });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(10, 0.055, 0.06), railMat);
    topRail.position.set(0, 1.32, -2.0);
    this.zone4Rooftop.add(topRail);
    for (let p = -4; p <= 4; p++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.06), railMat);
      post.position.set(p * 1.15, 1.10, -2.0);
      this.zone4Rooftop.add(post);
    }

    const duskWinTex = makeCanvasTex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = "#2d2848";
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 11; r++) {
        for (let c = 0; c < 4; c++) {
          const lit = hash01(r * 13 + c * 7) > 0.38;
          ctx.fillStyle = lit ? (hash01(r * 5 + c * 11) > 0.3 ? "#ffd37a" : "#8ae0ff") : "#1b1730";
          ctx.fillRect(20 + c * 56, 22 + r * 43, 36, 26);
        }
      }
    });
    const skylineMat = makeAnimeMat({ color: "#544c7a", shadowColor: "#252042", map: duskWinTex, rimColor: "#ffaa68", rimStrength: 0.65 });
    for (const [tx, tz, tw, th] of [
      [-6.8, -11.5, 2.8, 7.2],
      [-3.9, -13.0, 2.5, 8.8],
      [-1.3, -14.2, 2.4, 6.2],
      [1.2, -13.8, 2.6, 8.2],
      [3.9, -12.4, 2.8, 9.4],
      [6.8, -11.2, 3.0, 7.6],
    ]) {
      const twr = new THREE.Mesh(new THREE.BoxGeometry(tw, th, 2.8), skylineMat);
      twr.position.set(tx, th * 0.5 - 2.6, tz);
      this.zone4Rooftop.add(twr);
    }
    // Warm golden sunset horizon glow band behind the towers!
    const sunsetBand = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 9.5),
      new THREE.MeshBasicMaterial({ color: "#ff9b6a", transparent: true, opacity: 0.42, depthWrite: false })
    );
    sunsetBand.position.set(0, 2.2, -18.5);
    sunsetBand.layers.set(NOINK);
    this.zone4Rooftop.add(sunsetBand);
    z4.add(this.zone4Rooftop);

    // S10 Bargain Mart Dusk Storefront + Glowing Flickering "SALE ENDED" Neon Marquee (100% framed above Saitama!)
    this.zone4Storefront = new THREE.Group();
    const storeFront = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 4.4, 2.2),
      makeAnimeMat({ color: "#dce2ee", shadowColor: "#6e7894", map: shopTex, rimStrength: 0.25 })
    );
    storeFront.position.set(0, 2.2, -3.4);
    this.zone4Storefront.add(storeFront);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.44, 1.15),
      makeAnimeMat({ color: "#d83834", shadowColor: "#781c22", rimStrength: 0.3 })
    );
    awning.position.set(0, 2.02, -2.25);
    awning.rotation.x = 0.22;
    this.zone4Storefront.add(awning);

    const signTex = makeCanvasTex(512, 160, (ctx, w, h) => {
      ctx.fillStyle = "#180b1c";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#ff4438";
      ctx.lineWidth = 12;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = "#ffde42";
      ctx.font = "900 58px Arial Black, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SALE ENDED", w * 0.5, h * 0.64);
    });
    this.saleSignMat = new THREE.MeshBasicMaterial({ map: signTex, color: new THREE.Color(1.8, 1.6, 1.4) });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.72), this.saleSignMat);
    signMesh.position.set(0, 2.48, -2.05);
    signMesh.layers.set(NOINK);
    this.zone4Storefront.add(signMesh);
    this.zone4Storefront.visible = false;
    z4.add(this.zone4Storefront);

    this.saleStar = createComicImpactCard({ size: 1.55, coreColor: "#fff8d6", outerColor: "#ffd84d", spikes: 14 });
    this.saleStar.position.set(ZONE4_X, 1.25, -0.42);
    this.saleStar.visible = false;
    this.vfxRoot.add(this.saleStar);
  }

  private applyLight(L: ResolvedEpisodeLight, cam: THREE.PerspectiveCamera, look: THREE.Vector3, scene: THREE.Scene) {
    TONE.uLitCol.value.set(...L.lit);
    TONE.uShadeCol.value.set(...L.shade);
    TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert;
    TONE.uSideK.value = L.sideK;
    TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...L.bounce);
    TONE.uSat.value = L.sat;
    CHAR.uCharTint.value.set(...L.charTint);
    CHAR.uCharShade.value = L.charShade;
    CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad;
    CHAR.uSideTint.value.set(...L.sideTint);
    untone(L.skyStops.c[0], this.skyU.c0.value);
    untone(L.skyStops.c[1], this.skyU.c1.value);
    untone(L.skyStops.c[2], this.skyU.c2.value);
    untone(L.skyStops.c[3], this.skyU.c3.value);
    untone(L.skyStops.c[4], this.skyU.c4.value);
    this.skyU.e.value = L.skyStops.e;
    untone(L.sunDisc, this.skyU.sunDisc.value);
    untone(L.fog, this.fog.color);
    this.fog.near = L.fogNear;
    this.fog.far = L.fogFar;
    scene.fog = L.fogFar > 0 ? this.fog : null;

    const fwd = new THREE.Vector3().subVectors(look, cam.position);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const az = rad(L.az), el = rad(L.el);
    const sDir = new THREE.Vector3()
      .addScaledVector(fwd, Math.cos(az) * Math.cos(el))
      .addScaledVector(right, Math.sin(az) * Math.cos(el))
      .setY(Math.sin(el))
      .normalize();
    this.skyU.sunDir.value.copy(sDir);
    this.sun.position.copy(look).addScaledVector(sDir, 36);
    this.sun.target.position.copy(look);
    this.sun.color.set(L.sunCol);
    this.sun.intensity = L.sunI;
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;
    this.hemi.color.set(L.sky);
    this.hemi.groundColor.set(L.ground);
    this.hemi.intensity = L.hemiI;

    const toCam = new THREE.Vector3().subVectors(cam.position, look).normalize();
    const camRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toCam).normalize();
    const heroLight = toCam.clone().multiplyScalar(0.72).addScaledVector(camRight, 0.46).add(new THREE.Vector3(0, 0.56, 0)).normalize();
    const camBias = THREE.MathUtils.clamp((story as { CHAR_LIGHT_CAMERA_BIAS?: number }).CHAR_LIGHT_CAMERA_BIAS ?? 0.35, 0, 1);
    ANIME_LIGHT.uLightDir.value.copy(sDir).lerp(heroLight, camBias).normalize();
    ANIME_LIGHT.uKeyColor.value.setRGB(...L.charTint);
    ANIME_LIGHT.uAmbientTint.value.setRGB(...L.charAmbient);
    ANIME_LIGHT.uRimTint.value.set(L.charRimTint);
    ANIME_LIGHT.uRimBoost.value = L.charRimBoost;
    return L;
  }

  update(shotId: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene, presentationFrame = f, vfxDisabled = false) {
    // CRITICAL RSI FIX: Ensure NOINK layer (layer 1) is ALWAYS enabled on the camera so 2.5D SVG puppets & VFX render!
    cam.layers.enable(NOINK);

    const C = camAt(shotId, f, presentationFrame);
    cam.position.set(...C.pos);
    cam.up.set(0, 1, 0);
    const look = new THREE.Vector3(...C.look);
    cam.lookAt(look);
    cam.rotateZ(C.roll);
    cam.fov = C.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    this.vfxRoot.visible = !vfxDisabled;
    this.sky.position.copy(cam.position);
    const lightBlendAt = (story as { lightBlendAt?: (id: number, f: number) => LightBlend | undefined }).lightBlendAt;
    const light = blendEpisodeLight(lightForShot(shotId, presentationFrame), lightBlendAt?.(shotId, presentationFrame));
    const L = this.applyLight(light, cam, look, scene);
    this.cast.update(shotId, f, cam, L.actorShadow);

    const t = f / 30;

    // 1. Zone 1 Apartment Door Shatter + Floor Crack + Mug Dust + Wall Sneeze Bend
    const doorBroken = f >= 61;
    this.aptDoorIntact.visible = !doorBroken;
    const dtDoor = Math.max(0, (f - 61) / 30);
    for (const sp of this.aptSplinters) {
      sp.mesh.visible = doorBroken && shotId === 1;
      if (sp.mesh.visible) {
        sp.mesh.position.set(
          sp.p0.x + sp.vx * dtDoor,
          Math.max(0.08, sp.p0.y + sp.vy * dtDoor - 4.8 * dtDoor * dtDoor),
          sp.p0.z + sp.vz * dtDoor
        );
        sp.mesh.rotation.set(sp.rx * dtDoor, sp.ry * dtDoor, sp.rx * 0.5 * dtDoor);
      }
    }
    this.aptFloorCrack.visible = shotId === 2 && f >= 138;
    const sneezeWave = shotId === 2 && f >= 264 ? Math.exp(-(f - 264) * 0.12) * Math.sin((f - 264) * 0.9) : 0;
    this.aptWallBack.scale.set(1, 1, 1 + Math.abs(sneezeWave) * 0.8);
    this.aptWallBack.position.z = -2.4 - Math.abs(sneezeWave) * 0.35;

    const sneezeAge = f - 264;
    this.sneezeRing.visible = shotId === 2 && sneezeAge >= 0 && sneezeAge < 20;
    if (this.sneezeRing.visible) {
      const u = sneezeAge / 20;
      this.sneezeRing.position.set(ZONE1_X, 1.38, -0.25 - u * 1.4);
      this.sneezeRing.scale.setScalar(0.6 + u * 2.8);
    }

    const mugPopAge = f - 179;
    this.mugBurstPuffs.forEach((pf, i) => {
      pf.visible = shotId === 2 && mugPopAge >= 0 && mugPopAge < 22;
      if (pf.visible) {
        const u = mugPopAge / 22;
        const a = (i / this.mugBurstPuffs.length) * Math.PI * 2;
        pf.position.set(ZONE1_X - 0.35 + Math.cos(a) * (0.08 + u * 0.42), 1.15 + Math.sin(a) * (0.08 + u * 0.38), 0.25);
        pf.scale.setScalar(Math.max(0.01, (1 - u) * 1.4));
      }
    });

    // 2. Zone 2 Supersonic Dash Dust tracking Saitama's real 3D forward sprint!
    const sz3 = saitamaSprintZ(f);
    this.dashDust.forEach((dm, i) => {
      dm.visible = shotId === 3;
      if (dm.visible) {
        const ph = (t * 3.4 + i * 0.33) % 1.0;
        dm.position.set(ZONE2_X - 0.35 + (hash01(i * 5) - 0.5) * 1.4, 0.14 + ph * 0.42, sz3 - 0.65 - ph * 2.4);
        dm.scale.setScalar((1 - ph) * 1.15 + 0.2);
      }
    });
    this.titanRoot.visible = shotId === 4 && f >= 470;
    if (this.titanRoot.visible) {
      const dropU = Math.min(1, Math.max(0, (f - 470) / 8));
      const dropY = (1 - dropU * dropU) * 6.5;
      this.titanRoot.position.set(0.25, dropY, -4.2);
      this.titanArmL.rotation.z = 0.28 + Math.sin(t * 4.2) * 0.14;
      this.titanArmR.rotation.z = -0.28 - Math.sin(t * 4.2) * 0.14;
      this.titanCore.rotation.set(t * 3.5, t * 4.2, 0);
    }

    // 3. Zone 3 Plasma Blast + Serious Punch 3D Shockwave + Splitting Clouds + Starburst + HUD!
    const plasmaOn = shotId === 5 && f >= 611 && f < 706;
    this.plasmaRoot.visible = plasmaOn;
    if (plasmaOn) {
      const u = Math.min(1, (f - 611) / 55);
      this.plasmaRoot.position.set(ZONE3_X + 2.8 * (1 - u) - 0.45, 1.25, -4.8 * (1 - u) + 0.35);
      this.plasmaRoot.scale.setScalar(0.55 + u * 0.85);
      this.plasmaRoot.rotation.set(t * 6.0, t * 4.5, t * 5.0);
    }

    const punchAge = f - 755;
    this.punchFxRoot.visible = shotId === 6 && punchAge >= 0;
    if (this.punchFxRoot.visible) {
      const blast = Math.min(1, punchAge / 6);
      const pulse = 1.0 + Math.sin(t * 22) * 0.08;
      this.punchFxRoot.scale.setScalar((0.55 + blast * 0.72) * pulse);
      this.shockRingA.rotation.set(t * 6.2, t * 4.4, t * 7.5);
      this.shockRingB.rotation.set(-t * 5.4, t * 5.8, -t * 6.2);
      this.shockRingC.rotation.set(t * 8.0, -t * 7.0, t * 5.0);
    }

    // Clouds literally split apart across the sky starting at f803 ("splits the clouds across the horizon")!
    const splitU = f >= 803 ? Math.min(1, (f - 803) / 38) : 0;
    const splitEase = 1 - Math.pow(1 - splitU, 3);
    this.cloudLeft.position.x = -splitEase * 6.8;
    this.cloudRight.position.x = splitEase * 6.8;

    this.impactStar.visible = shotId === 6 && punchAge >= 0 && punchAge < 12;
    if (this.impactStar.visible) {
      this.impactStar.scale.setScalar(0.75 + (punchAge / 11) * 0.85);
      this.impactStar.rotation.z = punchAge * 0.18;
      this.impactStar.lookAt(cam.position);
    }

    this.hudCard.visible = shotId === 6 && punchAge >= -10;
    if (this.hudCard.visible) {
      this.hudCard.position.set(ZONE3_X + 0.20, 2.08 + Math.sin(t * 2.5) * 0.025, -0.15);
      this.hudCard.lookAt(cam.position);
    }

    // 4. Zone 4 Dusk Rooftop (S09) vs Bargain Mart Storefront + Flickering "SALE ENDED" Neon (S10)
    this.zone4Rooftop.visible = shotId === 9;
    this.zone4Storefront.visible = shotId === 10;
    if (shotId === 10) {
      const flicker = f >= 1402 ? (Math.sin(f * 1.9) > -0.45 ? 2.1 : 0.7) : 1.4;
      this.saleSignMat.color.setRGB(flicker, flicker * 0.9, flicker * 0.75);
    }
    const saleAge = f - 1408;
    this.saleStar.visible = shotId === 10 && ((saleAge >= 0 && saleAge < 12) || (f >= 1458 && f < 1474));
    if (this.saleStar.visible) {
      const age = f >= 1458 ? f - 1458 : saleAge;
      this.saleStar.scale.setScalar(0.75 + (age / 12) * 0.65);
      this.saleStar.rotation.z = age * 0.16;
      this.saleStar.lookAt(cam.position);
    }

    this.root.updateMatrixWorld(true);
    return look;
  }

  framingBindings(shotId: number, _f: number): SceneFraming {
    const targets: NonNullable<SceneFraming["targets"]>[number][] = [];
    const s = this.cast.guest;
    if (s.root.visible) {
      const isCloseOrMed = shotId === 2 || shotId === 5 || shotId === 7 || shotId === 9;
      targets.push({
        name: "saitama",
        meshes: [s.joints.head, s.joints.torso],
        eyes: [{ node: s.joints.head, local: new THREE.Vector3(0, 0.18, 0.02) }],
        allowBottomCrop: isCloseOrMed,
      });
    }
    if (this.cast.mc.root.visible) {
      targets.push({
        name: "mc",
        meshes: [this.cast.mc.joints.head, this.cast.mc.joints.torso],
        ...(shotId === 7 ? {} : { eyes: [{ node: this.cast.mc.joints.head, local: new THREE.Vector3(0, 0.16, 0.02) }] }),
        allowBottomCrop: shotId === 7,
      });
    }
    return {
      targets,
      occluders: [],
      grips: this.cast.getActiveGripSamples(),
    };
  }
}

export async function createSceneFramingSampler(aspect: number, _readAsset?: ReadSceneAsset) {
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.12, 1200);
  const scene = new THREE.Scene();
  const world = new EpisodeWorld();
  scene.add(world.root);
  return (id: number, actingFrame: number, presentationFrame: number, verifyPlayback = false) => {
    world.update(id, actingFrame, camera, scene, presentationFrame);
    const framing = readSceneFraming(camera, world.framingBindings(id, presentationFrame));
    return verifyPlayback ? { ...framing, state: readPlaybackState(world.root) } : framing;
  };
}
