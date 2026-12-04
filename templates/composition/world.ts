// Voidmetric v4.0 Custom-Only Painted 3D World & Bespoke VFX Starter (ZERO Hardcoded Rooms or VFX Presets!)
// Build EVERY location, painted texture (`makePaintedMat`/`makeEnvTex`/`hash01`), custom lighting mood (`makeLightPreset`),
// and bespoke 3D shader/particle effect (`createCustomVFXMat`/`NOISE_GLSL`/`setNoInkTree`/`getGlowSpriteTex`) uniquely for each episode!
import * as THREE from "three";
import { TONE, CHAR, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { blendEpisodeLight } from "./lights";
import type { ResolvedEpisodeLight } from "./lights";
import { camAt, lightForShot } from "./story";
import * as story from "./story";
import type { LightBlend } from "./lights";
import { EpisodeCast } from "./cast";
import { ANIME_LIGHT } from "./rig3d_core";
import { readPlaybackState, readSceneFraming, type ReadSceneAsset, type SceneFraming } from "./scene_framing";

const rad = (d: number) => (d * Math.PI) / 180;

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

    this.hemi = new THREE.HemisphereLight("#e2f0ff", "#baa282", 0.64);
    this.root.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff4df", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.root.add(this.sun);
    this.root.add(this.sun.target);

    this.vfxRoot.name = "episode_vfx_root";
    this.root.add(this.vfxRoot);

    // Add the episode's sets, props and shaft volumes to this root.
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
    const requestedStageWeight = L.stageLightWeight ?? 0;
    const stageWeight = Number.isFinite(requestedStageWeight) ? THREE.MathUtils.clamp(requestedStageWeight, 0, 1) : 0;
    if (stageWeight > 0) {
      // Preserve authored azimuth/elevation and interpolate heading, not Cartesian lerp (opposed keys otherwise cancel).
      // Stage convention: azimuth 0 = -Z, +90 = +X. Camera and look may move without moving the stage key.
      const cameraHeading = Math.atan2(fwd.x, -fwd.z);
      const shortestFromCamera = Math.atan2(Math.sin(-cameraHeading), Math.cos(-cameraHeading));
      const heading = stageWeight === 1 ? az : az + cameraHeading + shortestFromCamera * stageWeight;
      sDir.set(Math.sin(heading) * Math.cos(el), Math.sin(el), -Math.cos(heading) * Math.cos(el));
    }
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
    ANIME_LIGHT.uLightDir.value.copy(sDir).lerp(heroLight, 0.72 * (1 - stageWeight)).normalize();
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

    this.vfxRoot.visible = !vfxDisabled;
    this.sky.position.copy(cam.position);
    const lightBlendAt = (story as { lightBlendAt?: (id: number, f: number) => LightBlend | undefined }).lightBlendAt;
    const light = blendEpisodeLight(lightForShot(shotId, presentationFrame), lightBlendAt?.(shotId, presentationFrame));
    const L = this.applyLight(light, cam, look, scene);
    this.cast.update(shotId, f, cam, L.actorShadow);
    this.root.updateMatrixWorld(true);
    return look;
  }

  framingBindings(_shotId: number, _f: number): SceneFraming {
    // Bind visible render meshes and posed eye/contact nodes for each shot here.
    return {targets: [], occluders: [], grips: []};
  }
}

export async function createSceneFramingSampler(aspect: number, _readAsset?: ReadSceneAsset) {
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.12, 1200);
  const scene = new THREE.Scene();
  // Load the same scene assets and share the pose/update implementation used by EpisodeShort.
  const world = new EpisodeWorld();
  scene.add(world.root);
  return (id: number, actingFrame: number, presentationFrame: number, verifyPlayback = false) => {
    world.update(id, actingFrame, camera, scene, presentationFrame);
    const framing = readSceneFraming(camera, world.framingBindings(id, presentationFrame));
    return verifyPlayback ? { ...framing, state: readPlaybackState(world.root) } : framing;
  };
}
