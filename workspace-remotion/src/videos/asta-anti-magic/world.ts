// Bespoke 4-Zone Painted 3D Black Clover World + Deterministic Pure-Primitive Anti-Magic VFX
// Zero hardcoded room/VFX presets, zero Math.random(), zero private_study image bakes!
import * as THREE from "three";
import { TONE, CHAR, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { blendEpisodeLight } from "./lights";
import type { ResolvedEpisodeLight, LightBlend } from "./lights";
import { camAt, lightForShot } from "./story";
import * as story from "./story";
import { EpisodeCast } from "./cast";
import { ANIME_LIGHT, clamp01 } from "./rig3d_core";
const smStep = (u: number) => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};
import { hash01, makeEnvTex, makePaintedMat } from "./env3d_core";
import {
  BranchingBoltRig,
  createBranchingBoltRig,
  createSlashArcMesh,
  createToonVFXMat,
  setNoInkTree,
  SlashArcMesh,
} from "./vfx3d";

type GroundShockDecal = {
  group: THREE.Group;
  update: (progress: number, intensity?: number, time?: number) => void;
};

function makeLightShaftCone(opts: {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  length: number;
  endRadius: number;
  color: string;
  intensity: number;
}): THREE.Mesh {
  const dir = opts.direction.clone().normalize();
  const geo = new THREE.ConeGeometry(opts.endRadius, opts.length, 24, 1, true);
  // Cone tip at +length/2 -> flip & translate so tip sits at local origin (0,0,0) and opens toward -Y, then orient -Y along dir
  geo.translate(0, -opts.length * 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(opts.color) },
      uIntensity: { value: opts.intensity },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float fade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        gl_FragColor = vec4(uColor, fade * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(opts.origin);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  mesh.layers.set(NOINK);
  return mesh;
}

function makeGroundShockDecal(opts: {
  radius: number;
  ringRadius: number;
  crackColor: string;
  scorchColor: string;
  ringCoreColor: string;
  ringOuterColor: string;
  seed: number;
}): GroundShockDecal {
  const group = new THREE.Group();
  const scorchTex = makeEnvTex(256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.48);
    g.addColorStop(0, opts.scorchColor);
    g.addColorStop(0.55, opts.crackColor);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = opts.crackColor;
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + hash01(opts.seed + i) * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const midR = w * (0.2 + hash01(opts.seed + i + 30) * 0.12);
      const endR = w * (0.36 + hash01(opts.seed + i + 60) * 0.1);
      ctx.lineTo(cx + Math.cos(a + 0.08) * midR, cy + Math.sin(a + 0.08) * midR);
      ctx.lineTo(cx + Math.cos(a) * endR, cy + Math.sin(a) * endR);
      ctx.stroke();
    }
  });

  const craterMat = new THREE.MeshBasicMaterial({
    map: scorchTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const crater = new THREE.Mesh(new THREE.CircleGeometry(opts.radius, 32), craterMat);
  crater.rotation.x = -Math.PI * 0.5;
  crater.position.y = 0.025;

  const ringMat = new THREE.MeshBasicMaterial({
    color: opts.ringCoreColor,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: opts.ringOuterColor,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.92, 40), ringMat);
  innerRing.rotation.x = -Math.PI * 0.5;
  innerRing.position.y = 0.04;
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.08, 40), outerRingMat);
  outerRing.rotation.x = -Math.PI * 0.5;
  outerRing.position.y = 0.036;

  group.add(crater, innerRing, outerRing);
  setNoInkTree(group);

  return {
    group,
    update(progress: number, intensity = 1.0, time = 0) {
      const p = clamp01(progress);
      group.visible = p > 0.005;
      if (!group.visible) return;
      const scaleR = 0.25 + p * opts.ringRadius;
      innerRing.scale.setScalar(scaleR);
      outerRing.scale.setScalar(scaleR * 1.06);
      const pulse = 0.85 + 0.15 * Math.sin(time * 24);
      const fade = clamp01(1 - Math.max(0, p - 0.55) / 0.45);
      ringMat.opacity = 0.92 * fade * intensity * pulse;
      outerRingMat.opacity = 0.78 * fade * intensity;
      craterMat.opacity = 0.85 * Math.min(1, p * 3.0) * (1 - Math.max(0, p - 0.85) / 0.15);
      crater.scale.setScalar(0.45 + 0.55 * Math.min(1, p * 2.2));
    },
  };
}
import { readPlaybackState, readSceneFraming, type ReadSceneAsset, type SceneFraming } from "./scene_framing";

const rad = (d: number) => (d * Math.PI) / 180;

function setTreeVisible(obj: THREE.Object3D, visible: boolean) {
  obj.visible = visible;
}

export class EpisodeWorld {
  root = new THREE.Group();
  vfxRoot = new THREE.Group();
  private cast: EpisodeCast;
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

  // 4 Distinct Painted Set Zones
  private zone1Tower = new THREE.Group();
  private zone2Courtyard = new THREE.Group();
  private zone3Void = new THREE.Group();
  private zone4Battlefield = new THREE.Group();

  // Foreground Parallax Anchors (checked in framingBindings per shot)
  private fgTowerArch!: THREE.Mesh;
  private fgCourtyardPost!: THREE.Mesh;
  private fgVoidPage!: THREE.Mesh;
  private fgBattleBoulder!: THREE.Mesh;

  // Inner Void Animated Pieces
  private voidPages: THREE.Mesh[] = [];
  private voidPageBaseY: number[] = [];
  private voidSigil!: THREE.Mesh;

  // Deterministic VFX inside this.vfxRoot (layer NOINK — toggled cleanly by vfxDisabled)
  private ashFizzleGroup = new THREE.Group();
  private ashMotes: THREE.Mesh[] = [];
  private peasantOrbsGroup = new THREE.Group();
  private peasantOrbs: THREE.Mesh[] = [];
  private manaBounceGroup = new THREE.Group();
  private manaBounceStreams: THREE.Mesh[] = [];
  private siphonGroup = new THREE.Group();
  private siphonMotes: THREE.Mesh[] = [];
  private siphonBolts: BranchingBoltRig[] = [];
  private cleaveGroup = new THREE.Group();
  private spellOrbL!: THREE.Mesh;
  private spellOrbR!: THREE.Mesh;
  private slashArc!: SlashArcMesh;
  private cleaveBolts: BranchingBoltRig[] = [];
  private cleaveSparks: THREE.Mesh[] = [];
  private cleaveCrater!: GroundShockDecal;
  private bloodVeinGroup = new THREE.Group();
  private bloodBolts: BranchingBoltRig[] = [];
  private voidVfxGroup = new THREE.Group();
  private voidTendrils: THREE.Mesh[] = [];
  private mcManaProxy!: THREE.Group;
  private blackBurstGroup = new THREE.Group();
  private blackBurstBolts: BranchingBoltRig[] = [];
  private blackCrater!: GroundShockDecal;
  private blackSparks: THREE.Mesh[] = [];
  private recoilEmbersGroup = new THREE.Group();
  private recoilEmbers: THREE.Mesh[] = [];
  private pactBurstGroup = new THREE.Group();
  private pactRing!: THREE.Mesh;

  constructor() {
    this.cast = new EpisodeCast(this.root);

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
      fragmentShader: /* glsl */ `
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

    this.hemi = new THREE.HemisphereLight("#e2f0ff", "#baa282", 0.64);
    this.root.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff4df", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.root.add(this.sun, this.sun.target);

    this.buildZone1Tower();
    this.buildZone2Courtyard();
    this.buildZone3Void();
    this.buildZone4Battlefield();

    this.root.add(this.zone1Tower, this.zone2Courtyard, this.zone3Void, this.zone4Battlefield);

    this.vfxRoot.name = "episode_vfx_root";
    this.buildAntiMagicVfx();
    setNoInkTree(this.vfxRoot);
    this.root.add(this.vfxRoot);
  }

  private buildZone1Tower() {
    this.zone1Tower.name = "hage_grimoire_tower";

    const mLimestone = makePaintedMat(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#8a8792";
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) {
        const y = (r / 8) * h;
        ctx.strokeStyle = "#4c4a56";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        const cols = 4;
        for (let c = 0; c < cols; c++) {
          const x = ((c + (r % 2) * 0.5) / cols) * w;
          const tint = hash01(r * 13 + c * 7);
          ctx.fillStyle = tint > 0.5 ? "rgba(182, 178, 192, 0.24)" : "rgba(70, 68, 82, 0.22)";
          ctx.fillRect(x + 4, y + 4, w / cols - 8, h / 8 - 8);
          ctx.strokeStyle = "#4c4a56";
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + h / 8);
          ctx.stroke();
        }
      }
    }, { repeatX: 5, repeatY: 5 });

    const mWallStone = makePaintedMat(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#5f5e6e";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 65; i++) {
        const x = hash01(101 + i * 3) * w;
        const y = hash01(102 + i * 3) * h;
        const rw = 36 + hash01(103 + i * 3) * 80;
        const rh = 24 + hash01(104 + i * 3) * 44;
        ctx.fillStyle = i % 2 === 0 ? "rgba(128,126,144,0.22)" : "rgba(44,44,58,0.24)";
        ctx.fillRect(x, y, rw, rh);
        ctx.strokeStyle = "rgba(32,31,42,0.45)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, rw, rh);
      }
    }, { repeatX: 3, repeatY: 2 });

    const mWood = makePaintedMat(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#583d2e";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(120,84,62,0.32)" : "rgba(42,26,18,0.28)";
        ctx.fillRect(0, i * (h / 28), w, 6);
      }
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), mLimestone);
    floor.rotation.x = -Math.PI * 0.5;
    floor.receiveShadow = true;
    this.zone1Tower.add(floor);

    // Semicircular tower stone hall backdrop walls & library piers
    for (let i = 0; i < 7; i++) {
      const ang = ((i - 3) / 3) * 1.15;
      const dist = 5.4;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.2, 0.55), mWallStone);
      wall.position.set(Math.sin(ang) * dist, 3.6, -Math.cos(ang) * dist);
      wall.rotation.y = -ang;
      wall.receiveShadow = true;
      wall.castShadow = true;
      this.zone1Tower.add(wall);

      // Gothic Grimoire shelf + colorful book rows along tower wall
      if (i !== 3) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.75, 4.2, 0.42), mWood);
        shelf.position.set(Math.sin(ang) * (dist - 0.52), 2.1, -Math.cos(ang) * (dist - 0.52));
        shelf.rotation.y = -ang;
        this.zone1Tower.add(shelf);
        for (let row = 0; row < 4; row++) {
          const bookStrip = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 0.34, 0.28),
            new THREE.MeshLambertMaterial({ color: row % 2 === 0 ? "#8e6c4e" : "#4e5c7a" })
          );
          bookStrip.position.set(shelf.position.x, 0.8 + row * 0.9, shelf.position.z);
          bookStrip.rotation.y = -ang;
          this.zone1Tower.add(bookStrip);
        }
      }
    }

    // Center tall arched window panel allowing sunbeam shaft into tower
    const windowGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 4.6),
      new THREE.MeshBasicMaterial({ color: "#fff1c6", transparent: true, opacity: 0.72 })
    );
    windowGlow.position.set(0, 3.8, -5.08);
    windowGlow.layers.set(NOINK);
    this.zone1Tower.add(windowGlow);

    // Limestone plinth where Five-Leaf Grimoire sits before snapping open
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.92, 12), mWallStone);
    plinth.position.set(-0.78, 0.46, -0.85);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.zone1Tower.add(plinth);

    // Volumetric sunbeam shaft
    const shaft = makeLightShaftCone({
      origin: new THREE.Vector3(0, 5.8, -4.6),
      direction: new THREE.Vector3(0.06, -0.78, 0.62),
      length: 8.5,
      endRadius: 2.1,
      color: "#ffe4a8",
      intensity: 0.26,
    });
    this.zone1Tower.add(shaft);

    // Foreground left limestone column for S02 parallax
    this.fgTowerArch = new THREE.Mesh(new THREE.BoxGeometry(0.62, 6.2, 0.62), mWallStone);
    this.fgTowerArch.name = "tower_arch_left";
    this.fgTowerArch.position.set(-1.95, 3.1, 1.45);
    this.fgTowerArch.castShadow = true;
    this.zone1Tower.add(this.fgTowerArch);
  }

  private buildZone2Courtyard() {
    this.zone2Courtyard.name = "black_bulls_courtyard";

    const mCobble = makePaintedMat(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#8a8076";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const px = ((x + (y % 2) * 0.45) / 8) * w;
          const py = (y / 8) * h;
          const v = hash01(301 + y * 17 + x);
          ctx.fillStyle = v > 0.55 ? "#a29688" : v > 0.25 ? "#7a726a" : "#6b6e78";
          ctx.beginPath();
          ctx.ellipse(px + 26, py + 24, 24, 18, (v - 0.5) * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#484246";
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    }, { repeatX: 6, repeatY: 6 });

    const mTimber = makePaintedMat(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#5c3d2b";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(130,86,58,0.28)" : "rgba(36,22,14,0.34)";
        ctx.fillRect(i * (w / 24), 0, 7, h);
      }
    });

    const mPlaster = makePaintedMat(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#d9cfbe";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = "rgba(155,142,126,0.25)";
        ctx.beginPath();
        ctx.arc(hash01(411 + i) * w, hash01(412 + i) * h, 14 + hash01(413 + i) * 20, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), mCobble);
    floor.rotation.x = -Math.PI * 0.5;
    floor.receiveShadow = true;
    this.zone2Courtyard.add(floor);

    // Black Bulls courtyard half-timber hideout backdrop facade
    const facade = new THREE.Mesh(new THREE.BoxGeometry(10, 4.8, 0.6), mPlaster);
    facade.position.set(0.4, 2.4, -4.6);
    facade.receiveShadow = true;
    this.zone2Courtyard.add(facade);

    for (const bx of [-3.8, -1.6, 0.6, 2.8, 4.6]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.9, 0.68), mTimber);
      beam.position.set(bx, 2.45, -4.55);
      beam.castShadow = true;
      this.zone2Courtyard.add(beam);
    }

    // Detailed Black Bulls hideout oak doorway + stone lintel + carved Black Bulls heraldic crest banner
    const mDoorOak = makePaintedMat(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#4c3222";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(92,62,40,0.45)" : "rgba(32,20,12,0.45)";
        ctx.fillRect(i * (w / 8), 0, w / 8 - 2, h);
      }
      ctx.fillStyle = "#1c1e24";
      ctx.fillRect(0, h * 0.24, w, 14);
      ctx.fillRect(0, h * 0.72, w, 14);
      ctx.fillStyle = "#9e8854";
      ctx.beginPath();
      ctx.arc(w * 0.44, h * 0.52, 9, 0, Math.PI * 2);
      ctx.arc(w * 0.56, h * 0.52, 9, 0, Math.PI * 2);
      ctx.fill();
    });
    const mBannerArt = makePaintedMat(256, 384, (ctx, w, h) => {
      ctx.fillStyle = "#1d1a26";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#e0b34c";
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      // Crimson stylized bull horns emblem in gold circle
      ctx.strokeStyle = "#d92b48";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.42, 46, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = "#e0b34c";
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.48, 22, 0, Math.PI * 2);
      ctx.fill();
    });
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.75), mTimber);
    doorFrame.position.set(-1.55, 1.6, -4.52);
    this.zone2Courtyard.add(doorFrame);
    const oakDoors = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.86, 0.8), mDoorOak);
    oakDoors.position.set(-1.55, 1.44, -4.48);
    this.zone2Courtyard.add(oakDoors);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.34, 0.85), mTimber);
    lintel.position.set(-1.55, 3.22, -4.46);
    this.zone2Courtyard.add(lintel);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 10), mTimber);
    mast.position.set(-3.1, 2.2, -3.2);
    this.zone2Courtyard.add(mast);

    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.45), mBannerArt);
    banner.position.set(-2.55, 3.35, -3.2);
    this.zone2Courtyard.add(banner);

    const weightPlateL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), mTimber);
    weightPlateL.rotation.z = Math.PI * 0.5;
    weightPlateL.position.set(2.15, 0.32, -2.5);
    this.zone2Courtyard.add(weightPlateL);

    // Foreground right timber post (visible in S05 clear of MC/Asta sightlines)
    this.fgCourtyardPost = new THREE.Mesh(new THREE.BoxGeometry(0.34, 4.8, 0.34), mTimber);
    this.fgCourtyardPost.name = "courtyard_post_right";
    this.fgCourtyardPost.position.set(2.85, 2.4, 2.25);
    this.fgCourtyardPost.castShadow = true;
    this.zone2Courtyard.add(this.fgCourtyardPost);
  }

  private buildZone3Void() {
    this.zone3Void.name = "grimoire_inner_void";

    const mObsidianFloor = makePaintedMat(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#160f26";
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.strokeStyle = "rgba(255, 35, 68, 0.45)";
      ctx.lineWidth = 4;
      for (const r of [78, 138, 195, 232]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 195, cy + Math.sin(a) * 195);
        ctx.stroke();
      }
    });

    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), mObsidianFloor);
    floor.rotation.x = -Math.PI * 0.5;
    floor.receiveShadow = true;
    this.zone3Void.add(floor);

    this.voidSigil = new THREE.Mesh(
      new THREE.RingGeometry(1.65, 1.76, 48),
      new THREE.MeshBasicMaterial({ color: "#ff2344", side: THREE.DoubleSide })
    );
    this.voidSigil.rotation.x = -Math.PI * 0.5;
    this.voidSigil.position.y = 0.02;
    this.voidSigil.layers.set(NOINK);
    this.zone3Void.add(this.voidSigil);

    const mParchment = makePaintedMat(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#ccbba2";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#3a252d";
      ctx.lineWidth = 4;
      for (let line = 0; line < 9; line++) {
        const yy = 28 + line * 22;
        ctx.beginPath();
        ctx.moveTo(24, yy);
        ctx.lineTo(w - 28 - (line % 3) * 24, yy);
        ctx.stroke();
      }
    });

    for (let i = 0; i < 10; i++) {
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), mParchment);
      const ang = (i / 10) * Math.PI * 2;
      const radDist = 3.2 + hash01(601 + i) * 2.2;
      const baseY = 1.1 + hash01(611 + i) * 2.1;
      page.position.set(
        Math.cos(ang) * radDist,
        baseY,
        Math.sin(ang) * radDist - 0.6
      );
      this.voidPageBaseY.push(baseY);
      page.rotation.set(
        (hash01(621 + i) - 0.5) * 0.6,
        ang + Math.PI * 0.5,
        (hash01(631 + i) - 0.5) * 0.45
      );
      this.zone3Void.add(page);
      this.voidPages.push(page);
    }

    // Obsidian void chains curving across background depth
    const mChain = new THREE.MeshLambertMaterial({ color: "#1c1528" });
    for (let c = 0; c < 4; c++) {
      const ang = (c - 1.5) * 0.72;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5.8, 8), mChain);
      chain.position.set(Math.sin(ang) * 3.1, 2.3, -Math.cos(ang) * 3.1);
      chain.rotation.set(0.38, ang, (c % 2 === 0 ? 1 : -1) * 0.42);
      this.zone3Void.add(chain);
    }

    // Foreground torn parchment page left (visible in S09 clear of Liebe's face)
    this.fgVoidPage = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.88), mParchment);
    this.fgVoidPage.name = "void_page_left";
    this.fgVoidPage.position.set(-1.35, 0.72, 1.45);
    this.fgVoidPage.rotation.set(0.18, 0.45, -0.22);
    this.zone3Void.add(this.fgVoidPage);
  }

  private buildZone4Battlefield() {
    this.zone4Battlefield.name = "clover_rocky_battlefield";

    const mCanyonFloor = makePaintedMat(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#7a665d";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 85; i++) {
        const x = hash01(701 + i) * w;
        const y = hash01(711 + i) * h;
        const r = 10 + hash01(721 + i) * 38;
        ctx.fillStyle = i % 2 === 0 ? "rgba(148,122,108,0.28)" : "rgba(52,42,48,0.28)";
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.4, r * 0.85, hash01(731 + i) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(38,28,34,0.45)";
      ctx.lineWidth = 3;
      for (let s = 0; s < 14; s++) {
        ctx.beginPath();
        ctx.moveTo(hash01(741 + s) * w, hash01(751 + s) * h);
        ctx.lineTo(hash01(761 + s) * w, hash01(771 + s) * h);
        ctx.stroke();
      }
    }, { repeatX: 7, repeatY: 7 });

    const mCliff = makePaintedMat(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#5c4d52";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(112,92,98,0.3)" : "rgba(34,26,34,0.34)";
        ctx.fillRect(hash01(801 + i) * w, hash01(811 + i) * h, 44, 72);
      }
    });

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), mCanyonFloor);
    ground.rotation.x = -Math.PI * 0.5;
    ground.receiveShadow = true;
    this.zone4Battlefield.add(ground);

    // Jagged horizon canyon cliffs & shattered stone ruins encircling battlefield
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const dist = 6.2 + hash01(850 + i) * 4.5;
      const h = 2.6 + hash01(870 + i) * 4.8;
      const r = 1.1 + hash01(890 + i) * 1.4;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5 + (i % 3)), mCliff);
      spire.position.set(Math.cos(ang) * dist, h * 0.45, Math.sin(ang) * dist);
      spire.rotation.y = ang;
      spire.castShadow = true;
      spire.receiveShadow = true;
      this.zone4Battlefield.add(spire);
    }

    // Scattered broken masonry rocks
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + 0.3;
      const d = 2.9 + hash01(910 + k) * 2.4;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + hash01(930 + k) * 0.35, 0), mCliff);
      rock.position.set(Math.cos(ang) * d, 0.16, Math.sin(ang) * d);
      rock.rotation.set(hash01(950 + k), hash01(960 + k), 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.zone4Battlefield.add(rock);
    }

    // Foreground boulder right (visible in S13 recoil shot, clear of bowed Asta silhouette)
    this.fgBattleBoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), mCliff);
    this.fgBattleBoulder.name = "battlefield_boulder_right";
    this.fgBattleBoulder.position.set(1.85, 0.34, 1.35);
    this.fgBattleBoulder.scale.set(1.0, 0.72, 1.0);
    this.fgBattleBoulder.castShadow = true;
    this.zone4Battlefield.add(this.fgBattleBoulder);
  }

  private buildAntiMagicVfx() {
    // 1. S01 Zero-Mana Ash Dust Fizzle
    const mAsh = new THREE.MeshBasicMaterial({ color: "#b6b4c4", transparent: true, opacity: 0.72 });
    const geoAsh = new THREE.OctahedronGeometry(0.022, 0);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geoAsh, mAsh);
      this.ashFizzleGroup.add(m);
      this.ashMotes.push(m);
    }
    this.vfxRoot.add(this.ashFizzleGroup);

    // 2. S02 Peasant Magic Orbs
    const orbCols = ["#64d8ff", "#98ff86", "#ffd868", "#e89eff", "#6ef2d6"];
    const geoOrb = new THREE.SphereGeometry(0.11, 14, 10);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(geoOrb, new THREE.MeshBasicMaterial({ color: orbCols[i], toneMapped: false }));
      this.peasantOrbsGroup.add(m);
      this.peasantOrbs.push(m);
    }
    this.vfxRoot.add(this.peasantOrbsGroup);

    // 3. S03 Golden Mana Bounce Streams
    const mGold = createToonVFXMat({
      colorCore: "#fffbe0",
      colorMid: "#ffd860",
      colorOuter: "#ff9b38",
      inkColor: "#382210",
    });
    mGold.uniforms.uProgress.value = 0.5;
    for (let i = 0; i < 6; i++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.032, 0.78, 8, 1), mGold);
      this.manaBounceGroup.add(tube);
      this.manaBounceStreams.push(tube);
    }
    this.vfxRoot.add(this.manaBounceGroup);

    // 4. S06 Sword Mana Drain Veins & Siphoning Motes (hug lower blade & crossguard y=0.68..1.02 — NEVER across eyes!)
    for (let i = 0; i < 3; i++) {
      const bolt = createBranchingBoltRig({
        start: [0.06 + 0.08 * (i - 1), 0.72, 0.36],
        end: [0.22 * (i - 1), 1.02 + (i % 2) * 0.08, 0.34],
        branches: 2,
        segments: 6,
        radius: 0.01,
        colorCore: "#ff5c78",
        colorRim: "#ff163a",
        inkColor: "#0c0610",
        seed: 400 + i * 31,
      });
      this.siphonGroup.add(bolt.group);
      this.siphonBolts.push(bolt);
    }
    const geoSiphon = new THREE.SphereGeometry(0.036, 10, 8);
    const matSiphon = new THREE.MeshBasicMaterial({ color: "#68d8ff", toneMapped: false });
    for (let i = 0; i < 16; i++) {
      const p = new THREE.Mesh(geoSiphon, matSiphon);
      this.siphonGroup.add(p);
      this.siphonMotes.push(p);
    }
    this.vfxRoot.add(this.siphonGroup);

    // 5. S07 Sakuga Spell Cleave (Incoming Spell Sphere + Razor Crescent Slash + Jagged Anti-Magic Bolts + Ground Crater)
    const matSpell = createToonVFXMat({
      colorCore: "#ffffff",
      colorMid: "#62e2ff",
      colorOuter: "#1d58d8",
      inkColor: "#0b1430",
    });
    matSpell.uniforms.uProgress.value = 0.5;
    this.spellOrbL = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14, 0, Math.PI), matSpell);
    this.spellOrbR = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14, Math.PI, Math.PI), matSpell);
    this.cleaveGroup.add(this.spellOrbL, this.spellOrbR);

    this.slashArc = createSlashArcMesh({
      innerRadius: 0.78,
      outerRadius: 1.72,
      sweepAngle: Math.PI * 1.25,
      arcCurlY: 0.24,
      tiltAngle: 0.42,
      colorCore: "#ff6680",
      colorMid: "#ff1e3e",
      colorOuter: "#160a14",
      inkColor: "#09040b",
    });
    this.slashArc.mesh.position.set(0.28, 1.05, 0.25);
    this.slashArc.mesh.rotation.set(0.18, -0.35, -0.32);
    this.cleaveGroup.add(this.slashArc.mesh);

    for (let i = 0; i < 3; i++) {
      const b = createBranchingBoltRig({
        start: [0.15, 0.95, 0.28],
        end: [0.85 + (i - 1) * 0.35, 1.38 + (i % 2) * 0.4, 0.42 - i * 0.15],
        branches: 2,
        segments: 8,
        radius: 0.015,
        colorCore: "#ff4464",
        colorRim: "#1a0a12",
        inkColor: "#09040a",
        seed: 510 + i * 29,
      });
      this.cleaveGroup.add(b.group);
      this.cleaveBolts.push(b);
    }
    const geoNeedle = new THREE.CylinderGeometry(0.004, 0.014, 0.26, 6);
    const matNeedle = new THREE.MeshBasicMaterial({ color: "#ff3858", toneMapped: false });
    for (let i = 0; i < 16; i++) {
      const sp = new THREE.Mesh(geoNeedle, matNeedle);
      this.cleaveGroup.add(sp);
      this.cleaveSparks.push(sp);
    }
    this.cleaveCrater = makeGroundShockDecal({
      radius: 2.3,
      ringRadius: 3.1,
      crackColor: "#0a060e",
      scorchColor: "#33141c",
      ringCoreColor: "#ff627a",
      ringOuterColor: "#240a14",
      seed: 683,
    });
    this.cleaveGroup.add(this.cleaveCrater.group);
    this.vfxRoot.add(this.cleaveGroup);

    // 6. S08 Pre-Twist Crimson Veins (hugging chest & horizontal sword guard at -Z camera side, clear of eyes!)
    for (let i = 0; i < 3; i++) {
      const vb = createBranchingBoltRig({
        start: [0.08 * (i - 1), 0.86, -0.18],
        end: [0.16 * (i - 1), 1.15, -0.26],
        branches: 2,
        segments: 6,
        radius: 0.011,
        colorCore: "#ff3355",
        colorRim: "#180810",
        inkColor: "#09040a",
        seed: 740 + i * 19,
      });
      this.bloodVeinGroup.add(vb.group);
      this.bloodBolts.push(vb);
    }
    this.vfxRoot.add(this.bloodVeinGroup);

    // 7. S10 Inner Void Tendrils + Concentric Blue Mana Repulsion Sigil (zero capsule placeholder!)
    const mTendril = createToonVFXMat({
      colorCore: "#ff4464",
      colorMid: "#821226",
      colorOuter: "#120810",
      inkColor: "#08040a",
    });
    mTendril.uniforms.uProgress.value = 0.5;
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 1.55, 8), mTendril);
      m.rotation.z = Math.PI * 0.5;
      this.voidVfxGroup.add(m);
      this.voidTendrils.push(m);
    }
    this.mcManaProxy = new THREE.Group();
    const mBlueSigil = new THREE.MeshBasicMaterial({
      color: "#4cc8ff",
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const outerSigil = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 32), mBlueSigil);
    const innerSigil = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 24), mBlueSigil);
    this.mcManaProxy.add(outerSigil, innerSigil);
    for (let k = 0; k < 6; k++) {
      const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.56), mBlueSigil);
      spoke.rotation.z = (k * Math.PI) / 3;
      this.mcManaProxy.add(spoke);
    }
    setNoInkTree(this.mcManaProxy);
    this.mcManaProxy.position.set(1.22, 1.12, -0.45);
    this.mcManaProxy.rotation.y = 0.35;
    this.voidVfxGroup.add(this.mcManaProxy);
    this.vfxRoot.add(this.voidVfxGroup);

    // 8. S11..S12 Black Form Burst & Crackle (clear interior around face!)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const b = createBranchingBoltRig({
        start: [Math.cos(ang) * 0.35, 1.05, Math.sin(ang) * 0.35],
        end: [Math.cos(ang) * 1.45, 1.85 + (i % 2) * 0.3, Math.sin(ang) * 1.25],
        branches: 2,
        segments: 8,
        radius: 0.015,
        colorCore: "#ff2d4c",
        colorRim: "#140810",
        inkColor: "#08040a",
        seed: 1110 + i * 23,
      });
      this.blackBurstGroup.add(b.group);
      this.blackBurstBolts.push(b);
    }
    this.blackCrater = makeGroundShockDecal({
      radius: 2.5,
      ringRadius: 3.4,
      crackColor: "#09050c",
      scorchColor: "#280d16",
      ringCoreColor: "#ff3355",
      ringOuterColor: "#140710",
      seed: 1112,
    });
    this.blackBurstGroup.add(this.blackCrater.group);
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Mesh(geoNeedle, matNeedle);
      this.blackBurstGroup.add(sp);
      this.blackSparks.push(sp);
    }
    this.vfxRoot.add(this.blackBurstGroup);

    // 9. S13 Recoil Shatter Embers
    const geoEmber = new THREE.OctahedronGeometry(0.028, 0);
    const matEmber = new THREE.MeshBasicMaterial({ color: "#ff3556", toneMapped: false });
    for (let i = 0; i < 18; i++) {
      const em = new THREE.Mesh(geoEmber, matEmber);
      this.recoilEmbersGroup.add(em);
      this.recoilEmbers.push(em);
    }
    this.vfxRoot.add(this.recoilEmbersGroup);

    // 10. S14 Fist-Pact Ring Flare
    this.pactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 32),
      new THREE.MeshBasicMaterial({ color: "#ff5c78", side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    this.pactRing.position.set(0, 1.18, 0.08);
    this.pactBurstGroup.add(this.pactRing);
    this.vfxRoot.add(this.pactBurstGroup);
  }

  private updateVfx(shotId: number, f: number, pf: number) {
    const t = f / 30;
    this.ashFizzleGroup.visible = shotId === 1;
    this.peasantOrbsGroup.visible = shotId === 2;
    this.manaBounceGroup.visible = shotId === 3;
    this.siphonGroup.visible = shotId === 6;
    this.cleaveGroup.visible = shotId === 7;
    this.bloodVeinGroup.visible = shotId === 8;
    this.voidVfxGroup.visible = shotId === 10;
    this.blackBurstGroup.visible = shotId === 11 || shotId === 12;
    this.recoilEmbersGroup.visible = shotId === 13;
    this.pactBurstGroup.visible = shotId === 14;

    if (shotId === 1) {
      const fade = clamp01(1 - pf / 48);
      for (let i = 0; i < this.ashMotes.length; i++) {
        const side = i % 2 === 0 ? -0.22 : 0.22;
        const life = ((pf * 0.04 + hash01(11 + i)) % 1);
        const m = this.ashMotes[i];
        m.position.set(
          side + (hash01(31 + i) - 0.5) * 0.22,
          1.22 - life * 0.42,
          0.35 + (hash01(41 + i) - 0.5) * 0.18
        );
        m.scale.setScalar((0.6 + hash01(51 + i) * 0.8) * fade);
      }
    } else if (shotId === 2) {
      for (let i = 0; i < this.peasantOrbs.length; i++) {
        const o = this.peasantOrbs[i];
        o.position.set(
          -1.6 + i * 0.8,
          1.62 + Math.sin(t * 2.5 + i * 1.1) * 0.16,
          -2.15 + Math.cos(t * 1.8 + i) * 0.18
        );
        o.scale.setScalar(0.85 + 0.15 * Math.sin(t * 4.0 + i));
      }
    } else if (shotId === 3) {
      for (let i = 0; i < this.manaBounceStreams.length; i++) {
        const st = this.manaBounceStreams[i];
        const phase = ((t * 1.4 + i * 0.18) % 1);
        const ang = (i / this.manaBounceStreams.length) * Math.PI * 2 + 0.3;
        const dist = 0.42 + Math.abs(phase - 0.4) * 1.5;
        st.position.set(Math.cos(ang) * dist, 1.05 + Math.sin(i * 1.7) * 0.24, Math.sin(ang) * dist);
        st.rotation.set(0, -ang, Math.PI * 0.42);
      }
    } else if (shotId === 6) {
      for (let i = 0; i < this.siphonBolts.length; i++) {
        this.siphonBolts[i].update(1, 0.82 + 0.18 * Math.sin(t * 18 + i));
      }
      for (let i = 0; i < this.siphonMotes.length; i++) {
        const u = ((t * 1.3 + i * 0.09) % 1);
        const r = 1.4 * (1 - u);
        const a = u * Math.PI * 3.5 + i * 1.1;
        this.siphonMotes[i].position.set(Math.cos(a) * r, 1.1 + Math.sin(i * 2.1) * 0.35 * (1 - u), 0.35 + Math.sin(a) * r * 0.6);
        this.siphonMotes[i].scale.setScalar(1 - u * 0.7);
      }
    } else if (shotId === 7) {
      const pSlash = clamp01((f - 674) / 28);
      if (f < 683) {
        const approach = clamp01((f - 649) / 34);
        const x = THREE.MathUtils.lerp(2.4, 0.38, approach);
        const y = THREE.MathUtils.lerp(1.55, 1.08, approach);
        this.spellOrbL.visible = true;
        this.spellOrbR.visible = true;
        this.spellOrbL.scale.setScalar(1);
        this.spellOrbR.scale.setScalar(1);
        this.spellOrbL.position.set(x, y, 0.3);
        this.spellOrbR.position.set(x, y, 0.3);
      } else {
        const split = clamp01((f - 683) / 18);
        this.spellOrbL.visible = split < 0.95;
        this.spellOrbR.visible = split < 0.95;
        this.spellOrbL.position.set(0.38 - split * 0.95, 1.08 + split * 0.45, 0.3 - split * 0.2);
        this.spellOrbR.position.set(0.38 + split * 0.95, 1.08 - split * 0.35, 0.3 + split * 0.2);
        const fade = 1 - split;
        this.spellOrbL.scale.setScalar(Math.max(0.01, fade));
        this.spellOrbR.scale.setScalar(Math.max(0.01, fade));
      }
      this.slashArc.update(pSlash, t, 1.0);
      const boltP = f >= 682 ? clamp01(1 - (f - 682) / 36) : 0;
      for (const b of this.cleaveBolts) b.update(1, boltP);
      this.cleaveCrater.update(f >= 683 ? clamp01((f - 683) / 48) : 0, 1.0, t);
      for (let i = 0; i < this.cleaveSparks.length; i++) {
        const sp = this.cleaveSparks[i];
        const age = f >= 683 ? clamp01((f - 683) / 34) : 0;
        sp.visible = f >= 683 && age < 0.98;
        const ang = hash01(683 + i * 3) * Math.PI * 2;
        const elev = (hash01(684 + i * 3) - 0.25) * 1.4;
        const speed = 1.6 + hash01(685 + i * 3) * 2.2;
        sp.position.set(
          0.35 + Math.cos(ang) * speed * age,
          1.05 + elev * speed * age - 1.2 * age * age,
          0.32 + Math.sin(ang) * speed * age
        );
        sp.rotation.set(elev, ang, 0);
        sp.scale.setScalar(1 - age * 0.7);
      }
    } else if (shotId === 8) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 7.5);
      for (const b of this.bloodBolts) b.update(1, pulse);
    } else if (shotId === 10) {
      for (let i = 0; i < this.voidTendrils.length; i++) {
        const m = this.voidTendrils[i];
        const wave = Math.sin(t * 5.0 + i * 1.2) * 0.14;
        m.position.set(-0.15, 0.95 + (i - 2) * 0.14 + wave, -0.15 + (i % 2) * 0.12);
        m.rotation.y = 0.55;
        m.rotation.x = wave * 0.6;
      }
    } else if (shotId === 11 || shotId === 12) {
      const active = shotId === 12 || pf >= 1110;
      const flicker = 0.65 + 0.35 * Math.sin(t * 22.0);
      for (const b of this.blackBurstBolts) b.update(active ? 1 : 0, active ? flicker : 0);
      this.blackCrater.update(shotId === 11 && pf >= 1110 ? clamp01((pf - 1110) / 60) : shotId === 12 ? 0.55 : 0, 0.9, t);
      for (let i = 0; i < this.blackSparks.length; i++) {
        const sp = this.blackSparks[i];
        sp.visible = active;
        const u = ((t * 1.8 + hash01(1111 + i)) % 1);
        const a = hash01(1120 + i) * Math.PI * 2;
        const r = 0.45 + u * 1.4;
        sp.position.set(Math.cos(a) * r, 0.65 + u * 1.5, Math.sin(a) * r);
        sp.rotation.set(0.4, a, 0);
        sp.scale.setScalar(1 - u * 0.65);
      }
    } else if (shotId === 13) {
      const fade = clamp01(1 - (pf - 1318) / 54);
      for (let i = 0; i < this.recoilEmbers.length; i++) {
        const em = this.recoilEmbers[i];
        em.visible = fade > 0.02;
        const a = hash01(1318 + i) * Math.PI * 2;
        const drift = 1 - fade;
        em.position.set(
          Math.cos(a) * (0.28 + drift * 0.95),
          0.5 + hash01(1329 + i) * 0.8 + drift * 1.2,
          Math.sin(a) * (0.28 + drift * 0.8)
        );
        em.scale.setScalar(Math.max(0.01, fade));
      }
    } else if (shotId === 14) {
      const p = clamp01((pf - 1427) / 36);
      this.pactRing.visible = p > 0.01 && p < 0.98;
      this.pactRing.scale.setScalar(0.4 + p * 4.2);
      (this.pactRing.material as THREE.MeshBasicMaterial).opacity = 1 - smStep(p);
    }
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
    const az = rad(L.az);
    const el = rad(L.el);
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
    const heroLight = toCam
      .clone()
      .multiplyScalar(0.72)
      .addScaledVector(camRight, 0.46)
      .add(new THREE.Vector3(0, 0.56, 0))
      .normalize();
    const camBias = THREE.MathUtils.clamp((story as { CHAR_LIGHT_CAMERA_BIAS?: number }).CHAR_LIGHT_CAMERA_BIAS ?? 0.32, 0, 1);
    ANIME_LIGHT.uLightDir.value.copy(sDir).lerp(heroLight, camBias).normalize();
    ANIME_LIGHT.uKeyColor.value.setRGB(...L.charTint);
    ANIME_LIGHT.uAmbientTint.value.setRGB(...L.charAmbient);
    ANIME_LIGHT.uRimTint.value.set(L.charRimTint);
    ANIME_LIGHT.uRimBoost.value = L.charRimBoost;
    return L;
  }

  update(shotId: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene, presentationFrame = f, vfxDisabled = false) {
    const C = camAt(shotId, f, presentationFrame);
    cam.position.set(...C.pos);
    cam.up.set(0, 1, 0);
    const look = new THREE.Vector3(...C.look);
    cam.lookAt(look);
    cam.rotateZ(C.roll);
    cam.fov = C.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    setTreeVisible(this.zone1Tower, shotId >= 1 && shotId <= 4);
    setTreeVisible(this.zone2Courtyard, shotId === 5 || shotId === 6);
    setTreeVisible(this.zone3Void, shotId === 9 || shotId === 10 || shotId === 14);
    setTreeVisible(this.zone4Battlefield, shotId === 7 || shotId === 8 || (shotId >= 11 && shotId <= 13) || shotId === 15);

    this.fgTowerArch.visible = shotId === 2;
    this.fgCourtyardPost.visible = shotId === 5;
    this.fgVoidPage.visible = shotId === 9;
    this.fgBattleBoulder.visible = shotId === 13;

    if (this.zone3Void.visible) {
      const t = f / 30;
      this.voidSigil.rotation.z = t * 0.25;
      for (let i = 0; i < this.voidPages.length; i++) {
        this.voidPages[i].position.y = this.voidPageBaseY[i] + Math.sin(t * 1.4 + i) * 0.08;
      }
    }

    this.vfxRoot.visible = !vfxDisabled;
    if (!vfxDisabled) {
      this.updateVfx(shotId, f, presentationFrame);
    }

    this.sky.position.copy(cam.position);
    const lightBlendAt = (story as { lightBlendAt?: (id: number, f: number) => LightBlend | undefined }).lightBlendAt;
    const light = blendEpisodeLight(lightForShot(shotId, presentationFrame), lightBlendAt?.(shotId, presentationFrame));
    const L = this.applyLight(light, cam, look, scene);
    this.cast.update(shotId, f, cam, L.actorShadow, presentationFrame);
    this.root.updateMatrixWorld(true);
    return look;
  }

  framingBindings(shotId: number, _f: number): SceneFraming {
    const occluders: { name: string; object: THREE.Object3D }[] = [];
    if (shotId === 2 && this.fgTowerArch.visible) occluders.push({ name: "tower_arch_left", object: this.fgTowerArch });
    if (shotId === 5 && this.fgCourtyardPost.visible) occluders.push({ name: "courtyard_post_right", object: this.fgCourtyardPost });
    if (shotId === 9 && this.fgVoidPage.visible) occluders.push({ name: "void_page_left", object: this.fgVoidPage });
    if (shotId === 13 && this.fgBattleBoulder.visible) occluders.push({ name: "battlefield_boulder_right", object: this.fgBattleBoulder });

    return {
      targets: this.cast.framingTargets(shotId),
      occluders,
      grips: this.cast.evaluateGrips(),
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
