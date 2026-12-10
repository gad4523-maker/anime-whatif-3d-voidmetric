import * as THREE from "three";
import { NOINK } from "../bridge/ink";
import { hash01 } from "./env3d_core";
import { buildTakeawayCup } from "./episode_props";
import { dressEpisode, EpisodeOptics } from "./episode_art";
import type { EpisodeZone } from "./gojo_blocking";

export class GojoScene {
  readonly cup = buildTakeawayCup();
  readonly spill = new THREE.Group();
  readonly sets = new Map<EpisodeZone, THREE.Group>();
  private readonly rain: THREE.InstancedMesh;
  private readonly dropMat = new THREE.MeshBasicMaterial({color:"#e1a267"});
  private readonly splash: THREE.Mesh[] = [];

  private readonly optics: EpisodeOptics;
  private readonly movePatrons: (frame: number) => void;

  constructor(stage: THREE.Group, effects: THREE.Group) {
    for (const zone of ["crosswalk","service","domain","cafe","roof"] as const) {
      const group=new THREE.Group();
      group.name=zone;
      this.sets.set(zone,group);
      stage.add(group);
    }
    this.movePatrons=dressEpisode(this.sets);
    this.optics=new EpisodeOptics(effects);

    this.rain=new THREE.InstancedMesh(new THREE.CylinderGeometry(.002,.002,.092,3),
      new THREE.MeshBasicMaterial({color:"#95bdde",transparent:true,opacity:.53,depthWrite:false}),278);
    this.rain.frustumCulled=false;
    this.rain.layers.set(NOINK);
    stage.add(this.rain);
    this.cup.root.name="airborne paper cup";
    stage.add(this.cup.root,this.spill);
    for(let i=0;i<12;i++) {
      const drop=new THREE.Mesh(new THREE.SphereGeometry(1,10,6),this.dropMat);
      drop.layers.set(NOINK);
      this.spill.add(drop);
      this.splash.push(drop);
    }
  }

  update(zone: EpisodeZone, shot: string, f: number) {
    for (const [key,root] of this.sets) root.visible=key===zone;
    this.movePatrons(f);
    this.optics.update(shot,f);
    const outside=zone==="crosswalk"||zone==="roof";
    this.rain.visible=outside;
    if(outside) {
      const item=new THREE.Object3D();
      for(let i=0;i<this.rain.count;i++) {
        const drift=(hash01(i*19+2)-.5)*8;
        item.position.set((hash01(i*19+1)-.5)*10,((hash01(i*19+3)*5-f*.105)%5+5)%5,drift);
        item.rotation.set(.10,0,-.15);
        item.updateMatrix();
        this.rain.setMatrixAt(i,item.matrix);
      }
      this.rain.instanceMatrix.needsUpdate=true;
    }
    const opening=shot==="splash"||shot==="reverse"||shot==="filter";
    this.cup.root.visible=opening;
    this.spill.visible=opening;
    if(opening) {
      const drift=.115*Math.exp(-Math.min(f,100)*.077);
      const cupPosition=new THREE.Vector3(.317+drift,1.627-.160*drift,.28+drift*.63);
      this.cup.root.position.copy(cupPosition);
      this.cup.root.rotation.set(.08,-.22,-.78-.6*drift+.28*Math.sin(Math.PI*Math.min(1,Math.max(0,(f-98)/63))));
      this.cup.lid.position.set(.054,.068,.017);
      this.cup.lid.rotation.set(.43,.03,-.46);
      for(let i=0;i<this.splash.length;i++) {
        const d=this.splash[i];
        const along=i/(this.splash.length-1);
        const scatter=hash01(i*51+13)-.5;
        const gap=1-along;
        d.position.set(cupPosition.x-.177*along,cupPosition.y+.029*Math.sin(along*Math.PI)+scatter*.035*gap,
          cupPosition.z-.155*along+(hash01(i*9+7)-.5)*.046*gap);
        d.scale.set(.008+gap*.018,.004+gap*.007,.005+gap*.011);
        d.rotation.z=.10+scatter*.4;
      }
    }
  }
}
