import * as THREE from "three";
import { applyHandReachIK, stepPoseFrame } from "./anim3d_core";
import { buildMCRig3D } from "./rig3d_mc";
import { buildGuestRig3D } from "./rig3d_guest";
import { fitGojoBlindfold, fitMCSunglasses, solveEyewearPinch } from "./episode_props";
import type { SceneTarget, SceneLandmark, GripCheckSample } from "./scene_framing";
import { makeAnimeMat, type AnimeRig3D } from "./rig3d_core";

const powerColor = "#68dfff";
const set = (rig: AnimeRig3D, x: number, y: number, z: number, yaw: number) => {
  rig.root.visible = true;
  rig.root.position.set(x,y,z);
  rig.root.rotation.set(0,yaw,0);
};

function turnAt(s: string) {
  if (s === "splash" || s === "reverse" || s === "filter") return 0.70;
  if (s === "cafe" || s === "sight" || s === "economy") return -0.07;
  if (s === "roof" || s === "gap") return 0.55;
  return 0.12;
}

function heroTarget(rig: AnimeRig3D, name: string, guest: boolean): SceneTarget {
  return {name, meshes:[rig.joints.head], eyes:[eyeLandmark(rig,guest)], allowBottomCrop:false};
}

function eyeLandmark(rig: AnimeRig3D, guest: boolean): SceneLandmark {
  return {node:rig.joints.head,local:new THREE.Vector3(0,guest?0.116:0.139,guest?0.090:0.105)};
}

const vec = (p: [number,number,number]) => new THREE.Vector3(...p);

export class EpisodeCast {
  readonly mc = buildMCRig3D({powerEyes:true,powerColor});
  readonly guest = buildGuestRig3D({intense:true});
  readonly friend = buildGuestRig3D();
  private readonly glasses = fitMCSunglasses(this.mc);
  private readonly mask = fitGojoBlindfold(this.guest);
  private readonly lifted = fitGojoBlindfold(this.guest,true);
  targets: SceneTarget[] = [];
  grips: GripCheckSample[] = [];

  constructor(parent: THREE.Object3D) {
    parent.add(this.mc.root,this.guest.root,this.friend.root);
    const jacket = makeAnimeMat({color:"#a89165",shadowColor:"#4b465a",rimColor:"#e5c8a0",rimStrength:0.30,outlineColor:"#211f32"});
    const darkHair = makeAnimeMat({color:"#272336",shadowColor:"#191b2c",rimColor:"#606080",rimStrength:0.25});
    this.friend.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || node.name.endsWith("_ink")) return;
      if (node.name.startsWith("hair_") || node.name === "swept_hair_cap") node.material=darkHair;
      if (/jacket|collar|cuff|shoulder_cap|sleeve/.test(node.name)) node.material=jacket;
    });
    this.friend.root.scale.setScalar(0.88);
  }

  update(shot: string, f: number, start: number) {
    this.targets = [];
    this.grips = [];
    for (const rig of [this.mc,this.guest,this.friend]) rig.root.visible=false;
    this.glasses.visible=false;
    this.mask.visible=false;
    this.lifted.visible=false;
    const t=stepPoseFrame(f,{shotStart:start,step:2,onesWindows:[[62,68],[1657,1664],[1728,1733]]})/30;
    const sourceGojo=["blue","red","purple","domain","recovery"].includes(shot);
    if (sourceGojo) {
      set(this.guest,0,0,0,shot==="recovery"?-0.10:0.10);
      this.guest.setPose(shot==="domain"?"domain_sign":shot==="recovery"?"idle":"power_point",t);
      if (shot==="blue"||shot==="red"||shot==="purple") {
        const cue=shot==="blue"?397:shot==="red"?448:513;
        const pulse=THREE.MathUtils.smoothstep(t*30,cue-8,cue+14);
        this.guest.joints.shoulderR.rotation.y += (shot==="blue"?-.23:.26)*pulse;
        this.guest.joints.shoulderR.rotation.z += (shot==="purple"?.29:-.12)*pulse;
        this.guest.joints.elbowR.rotation.x += (shot==="red"?-.36:.22)*pulse;
        this.guest.joints.wristR.rotation.y += (shot==="blue"?.24:-.24)*pulse;
      }
      this.guest.joints.head.rotation.y += 0.13*Math.sin(t*2);
      this.guest.setExpr?.(shot==="recovery"?"neutral":"intense",t,false);
      this.mask.visible=shot!=="domain" || f>=704;
      if (shot==="domain" && f<704) {
        this.lifted.visible=true;
        this.lifted.position.set(0,0,0);
        this.lifted.quaternion.identity();
        this.grips.push(solveEyewearPinch(this.guest,this.lifted,"blindfold").contact);
      }
      this.targets.push(heroTarget(this.guest,"Gojo head and eyes",true));
    } else if (shot==="target") {
      set(this.friend,0,0,0,-0.39);
      this.friend.setPose("a_pose",0);
      const halt = THREE.MathUtils.smoothstep(t*30,724,750);
      this.friend.joints.head.rotation.x=-.08-.06*halt;
      this.friend.joints.shoulderR.rotation.x=-.35*halt;
      this.friend.joints.shoulderL.rotation.z += .27*halt;
      this.friend.setExpr?.("shock",t,false);
      this.targets.push(heroTarget(this.friend,"domain target head",true));
    } else {
      set(this.mc,shot==="roof"||shot==="gap"?-.29:0,0,0,turnAt(shot));
      this.mc.setPose("idle_casual",0);
      const flinch=shot==="reverse"?Math.max(0,1-(t-start/30)*3):0;
      this.mc.joints.head.rotation.y=-.22*flinch+.14*Math.sin(t*2.8);
      this.mc.joints.head.rotation.x=.12*flinch;
      if (shot==="wake") {
        const lift=THREE.MathUtils.smoothstep(f,211,238);
        this.reach(this.mc,"L",[.20,1.03+.28*lift,.36],"open",.36);
        this.mc.joints.head.rotation.x=.12*lift;
      }
      const cafe=["cafe","sight","economy","overload"].includes(shot);
      this.mc.setExpr?.(shot==="reverse"?"shock":shot==="overload"&&f<1173?"pain":cafe?"power":"normal",t,false);
      if(cafe) {
        this.glasses.visible=true;
        this.glasses.position.set(0,0.133,0.130);
        this.glasses.rotation.set(0,0,0);
      }
      if(shot==="overload" && f>=1057 && f<1183) {
        const amount=Math.min(1,Math.max(0,(f-1057)/16),Math.max(0,(1173-f)/12));
        this.glasses.position.set(0,.133-.050*amount,.130+.011*amount);
        this.glasses.rotation.x=-.18*amount;
        this.grips.push(solveEyewearPinch(this.mc,this.glasses,"glasses").contact);
      }
      if(shot==="roof"||shot==="gap") {
        set(this.friend,.29,0,-.015,-0.58);
        this.friend.setPose("idle",0);
        this.friend.setExpr?.("neutral",t,false);
        this.friend.joints.head.rotation.y=-.16;
        const held=Math.min(1,Math.max(0,(f-1455)/105));
        const release=Math.min(1,Math.max(0,(f-1657)/71));
        const leftX=-.223+.084*held+.027*release;
        const rightX=.236-.085*held-.024*release;
        const settle=THREE.MathUtils.smoothstep(t*30,1728,1741);
        this.reach(this.mc,"L",[leftX,1.157,.31-.006*settle],"open",.88+.022*settle);
        this.reach(this.friend,"R",[rightX,1.136,.366],"open",-.98-.023*settle);
        if (shot==="gap") {
          this.targets.push({name:"MC reaching hand",meshes:[this.mc.handL.root],
            contact:[{node:this.mc.handL.fingers[3][2],local:new THREE.Vector3(0,-.017,0)}]},
            {name:"Friend reaching hand",meshes:[this.friend.handR.root],
            contact:[{node:this.friend.handR.fingers[2][2],local:new THREE.Vector3(0,-.015,0)}]});
        } else {
          const friend = heroTarget(this.friend,"Friend face sightline",true);
          this.targets.push({...friend,eyes:undefined,contact:friend.eyes});
        }
      }
      if (shot!=="gap") this.targets.push(heroTarget(this.mc,"Channel MC head and eyes",false));
    }
  }

  private reach(rig: AnimeRig3D, side: "L"|"R", target: [number,number,number], gesture: "open", angle:number) {
    applyHandReachIK(rig,side,vec(target));
    const wrist=side==="L"?rig.joints.wristL:rig.joints.wristR;
    const grip=side==="L"?rig.handL:rig.handR;
    grip.setGesture(gesture);
    const orientation=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI*.45,0,angle));
    wrist.quaternion.copy(wrist.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation));
  }
}
