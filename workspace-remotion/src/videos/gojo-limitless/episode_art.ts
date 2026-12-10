import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NOINK } from "../bridge/ink";
import { hash01, makePaintedMat } from "./env3d_core";
import type { EpisodeZone } from "./gojo_blocking";

type Position = [number, number, number];
const matte = (color: string) => new THREE.MeshLambertMaterial({color});
const lit = (color: string) => new THREE.MeshBasicMaterial({color});
const cube = new THREE.BoxGeometry();
const cylinder = new THREE.CylinderGeometry(1,1,1,18);
const sphere = new THREE.SphereGeometry(1,18,12);
const stone = new THREE.IcosahedronGeometry(1);
const steel = matte("#34455b");
const zinc = matte("#687285");
const ink = matte("#252533");
const oak = matte("#785039");
const brass = matte("#9c6636");
const plaster = matte("#a77956");
const glass = matte("#263d5c");
const aqua = lit("#569ebd");
const amber = lit("#df9f65");
const rose = lit("#c46a8c");

function place(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, pos: Position, size: Position) {
  const mesh = new THREE.Mesh(shape,material);
  mesh.position.set(...pos);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

const box = (parent: THREE.Object3D, material: THREE.Material, pos: Position, size: Position) =>
  place(parent,cube,material,pos,size);

function brushed(name: "asphalt"|"concrete"|"wood") {
  const isWood = name === "wood";
  const base = {asphalt:"#4d596d", concrete:"#787d8b", wood:"#996749"}[name];
  if (typeof document === "undefined") return matte(base);
  return makePaintedMat(256,256,(ctx,w,h) => {
    ctx.fillStyle=base;
    ctx.fillRect(0,0,w,h);
    for(let i=0;i<1600;i++) {
      const x=hash01(i*13+24)*w, y=hash01(i*7+6)*h;
      const width=(isWood?38:5)*hash01(i*3+1)+1;
      ctx.fillStyle=i%3===0?"rgba(218,211,206,.22)":"rgba(7,19,36,.29)";
      ctx.fillRect(x,y,width,.7+hash01(i*9+7));
    }
    for (let i=0;i<4;i++) {
      ctx.fillStyle=isWood?"#64472f":"#485161";
      ctx.fillRect(0,i*64,w,isWood?2:1);
    }
  },{repeatX:6,repeatY:6});
}

function signage(parent: THREE.Group, label: string, color: string, pos: Position, width: number) {
  const rim=box(parent,ink,pos,[width+.06,.30,.04]);
  if (typeof document === "undefined") return rim;
  const bitmap=document.createElement("canvas");
  bitmap.width=512;
  bitmap.height=136;
  const pen=bitmap.getContext("2d")!;
  pen.fillStyle="#191a2a";
  pen.fillRect(0,0,512,136);
  pen.strokeStyle=color;
  pen.lineWidth=4;
  pen.strokeRect(9,9,494,118);
  pen.fillStyle=color;
  pen.font="bold 58px 'Yu Gothic', sans-serif";
  pen.textAlign="center";
  pen.textBaseline="middle";
  pen.fillText(label,256,72,465);
  const map=new THREE.CanvasTexture(bitmap);
  map.colorSpace=THREE.SRGBColorSpace;
  const sign=place(parent,new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({map}),
    [pos[0],pos[1],pos[2]+.021],[width,.27,1]);
  sign.layers.set(NOINK);
  return rim;
}

function facades(group: THREE.Group, count: number, z0: number, offset: number, lights: THREE.Material[]) {
  for(let i=0;i<count;i++) {
    const x=(i-(count-1)/2)*1.9+offset;
    const height=3+hash01(i*31+13)*4.8;
    const z=z0-hash01(i*17)*1.2;
    box(group,i%2===0?ink:steel,[x,height/2,z],[1.78,height,1.25]);
    box(group,zinc,[x,height-.18,z+.60],[1.85,.12,.09]);
    for(let row=1;row<height*1.8;row++) {
      for(let col=-1;col<=1;col++) {
        const key=i*629+row*8+col;
        if(hash01(key)>.81) continue;
        const material=hash01(key*5)>.39?lights[(i+row+col+lights.length)%lights.length]:glass;
        box(group,material,[x+col*.48,.32+row*.54,z+.635],[.29,.26,.023]);
      }
    }
  }
}

function wetGlints(group: THREE.Group, width: number, z0: number, z1: number) {
  const reflections=[aqua,amber,rose].map(material => new THREE.MeshBasicMaterial({
    color:material.color,transparent:true,opacity:.20,depthWrite:false
  }));
  for(let i=0;i<63;i++) {
    const x=(hash01(i*89+4)-.5)*width;
    const z=THREE.MathUtils.lerp(z0,z1,hash01(i*13+26));
    const strip=box(group,reflections[i%3],[x,.006+(i%3)*.0002,z],
      [.013+hash01(i*6)*.09,.001,.10+hash01(i*7)*1.1]);
    strip.layers.set(NOINK);
  }
}

// Merge static architecture by material and layer, leaving poses and effects independent.
function batchArchitecture(group: THREE.Group) {
  const batches = new Map<string, THREE.Mesh[]>();
  for (const object of group.children) {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) continue;
    const key = object.material.uuid + ":" + object.layers.mask + ":" + object.geometry.type;
    const batch = batches.get(key);
    if (batch) batch.push(object);
    else batches.set(key,[object]);
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue;
    const transformed = meshes.map((mesh) => {
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    const merged = mergeGeometries(transformed);
    for (const geo of transformed) geo.dispose();
    if (!merged) continue;
    const combined = new THREE.Mesh(merged,meshes[0].material);
    combined.layers.mask=meshes[0].layers.mask;
    group.remove(...meshes);
    group.add(combined);
  }
}

export function dressEpisode(sets: Map<EpisodeZone, THREE.Group>) {
  const road=sets.get("crosswalk")!;
  box(road,brushed("asphalt"),[0,-.045,0],[22,.088,15]);
  box(road,steel,[0,.07,-2.5],[24,.14,.75]);
  facades(road,9,-5.2,0,[aqua,amber,rose]);
  for(let i=-4;i<=4;i++) {
    const stripe=box(road,matte("#80909e"),[i*.61,.003,.48],[.24,.004,2.95]);
    stripe.layers.set(NOINK);
  }
  for(let side=-1;side<=1;side+=2) {
    const x=side*2.3;
    box(road,steel,[x,1.25,-2.14],[.062,2.5,.062]);
    box(road,ink,[x,1.88,-2.10],[.21,.48,.19]);
    for(let i=0;i<3;i++) place(road,cylinder,[rose,amber,aqua][i],[x,2.02-i*.14,-1.995],[.052,.019,.052]).rotation.x=Math.PI/2;
    box(road,aqua,[x-side*.62,2.49,-2.14],[1.24,.036,.11]);
  }
  signage(road,"喫茶  /  KISSA","#edba82",[-1.51,2.12,-3.76],1.26);
  signage(road,"4番街","#82cbe4",[1.64,2.38,-3.60],.86);
  wetGlints(road,8,-2.7,2.8);

  const bay=sets.get("service")!;
  box(bay,brushed("concrete"),[0,-.049,0],[16,.096,15]);
  box(bay,steel,[0,1.16,-3.62],[13,2.32,.36]);
  box(bay,aqua,[-2.25,2.16,-3.398],[1.76,.027,.02]);
  box(bay,rose,[2.16,2.16,-3.391],[1.65,.022,.02]);
  box(bay,ink,[0,2.41,-3.56],[13,.11,.58]);
  for(let i=-2;i<=2;i++) {
    const x=i*1.73;
    box(bay,zinc,[x,.72,-3.25],[1.22,1.36,.51]);
    box(bay,ink,[x,.82,-2.99],[1.12,.92,.05]);
    for(let n=0;n<7;n++) box(bay,steel,[x,.44+n*.12,-2.942],[.98,.032,.04]);
    box(bay,brass,[x,.24,-2.97],[1.11,.039,.043]);
  }
  for(let i=0;i<22;i++) {
    const mark=box(bay,brass,[-3.5+i*.33,.004,-1.23],[.19,.004,.12]);
    mark.rotation.y=.45;
    mark.layers.set(NOINK);
  }
  facades(bay,9,-8,.40,[aqua,amber]);

  const cafe=sets.get("cafe")!;
  box(cafe,brushed("wood"),[0,-.045,0],[12,.088,12]);
  box(cafe,plaster,[0,1.54,-3.04],[13,3.08,.2]);
  box(cafe,oak,[0,.42,-2.91],[13,.84,.07]);
  for(let i=-3;i<=3;i++) {
    const x=i*1.8;
    box(cafe,brass,[x,1.92,-2.89],[1.54,1.58,.09]);
    box(cafe,glass,[x,1.92,-2.819],[1.44,1.48,.08]);
    box(cafe,aqua,[x,1.55,-2.766],[1.36,.018,.02]);
    box(cafe,oak,[x,1.91,-2.75],[.048,1.46,.10]);
    place(cafe,cylinder,oak,[x,.77,-1.86],[.47,.065,.44]);
    place(cafe,cylinder,ink,[x,.40,-1.86],[.041,.72,.042]);
    place(cafe,cylinder,amber,[x,2.38,-1.62],[.178,.12,.178]);
    place(cafe,cylinder,brass,[x,2.49,-1.62],[.192,.06,.192]);
    place(cafe,cylinder,ink,[x,2.75,-1.62],[.015,.49,.015]);
  }
  signage(cafe,"COFFEE  •  4F","#ecd4a5",[.06,2.82,-2.83],1.4);
  const patrons = [-1.65,1.26,2.12].map((x,i)=>{
    const silhouette=new THREE.Group();
    const fabric=matte(["#7a5057","#32595c","#594758"][i]);
    silhouette.position.set(x,0,-1.7-i*.30);
    cafe.add(silhouette);
    place(silhouette,sphere,fabric,[0,.77,0],[.23,.45,.15]);
    place(silhouette,sphere,matte("#ab795d"),[0,1.26,0],[.132,.172,.135]);
    place(silhouette,sphere,ink,[-.017,1.34,-.017],[.128,.116,.119]);
    return silhouette;
  });

  const roof=sets.get("roof")!;
  box(roof,brushed("concrete"),[0,-.049,0],[14,.096,14]);
  facades(roof,13,-9,.12,[aqua,amber,rose]);
  box(roof,steel,[0,.33,-2.9],[13,.66,.37]);
  box(roof,zinc,[0,.68,-2.9],[13,.055,.43]);
  for(let i=-6;i<=6;i++) box(roof,zinc,[i*.94,.93,-2.9],[.037,.51,.037]);
  box(roof,zinc,[0,1.15,-2.9],[13,.04,.037]);
  box(roof,ink,[-2.58,1.08,-2.34],[1.3,2.16,.50]);
  box(roof,amber,[-2.58,1.10,-2.07],[.84,1.82,.04]);
  box(roof,steel,[-2.58,1.08,-2.042],[.67,1.67,.04]);
  box(roof,amber,[-2.58,2.02,-2.015],[.92,.075,.065]);
  wetGlints(roof,9,-2.7,2.3);
  for (const group of sets.values()) batchArchitecture(group);
  return (f: number) => {
    patrons[0].position.x=-1.65+.92*Math.sin((f-777)*.011);
    patrons[1].rotation.y=.64*Math.sin(f*.041);
    patrons[2].rotation.y=-.22;
  };
}

function aura(color: string, rimOnly: boolean) {
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{tint:{value:new THREE.Color(color)},amount:{value:0},phase:{value:0}},
    vertexShader:`varying vec3 n,v,p; void main(){p=position; vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*q;}`,
    fragmentShader:`varying vec3 n,v,p; uniform vec3 tint; uniform float amount,phase;
      void main(){float nd=clamp(dot(normalize(n), normalize(v)),0.,1.);
      float ripple=.5+.5*sin(18.*p.y+11.*p.x-3.*phase+2.*sin(8.*p.z));
      float aa=${rimOnly?"(.004+.65*pow(1.-nd,4.))*(.53+.47*ripple)":"(.48*pow(nd,.5)+.37*pow(1.-nd,2.))*(.64+.36*ripple)"};
      gl_FragColor=vec4(tint,amount*aa);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  });
}

const pin = (x:number) => THREE.MathUtils.clamp(x,0,1);
const ease = (x:number) => { const t=pin(x); return t*t*(3-2*t); };

export class EpisodeOptics {
  private readonly root = new THREE.Group();
  private readonly shell = place(this.root,sphere,aura("#8bcfff",true),[.11,1.52,.06],[.39,.47,.41]);
  private readonly blue = place(this.root,sphere,aura("#327bff",false),[0,0,0],[1,1,1]);
  private readonly red = place(this.root,sphere,aura("#ff3355",false),[0,0,0],[1,1,1]);
  private readonly violet = place(this.root,sphere,aura("#c561ff",false),[0,0,0],[1,1,1]);
  private readonly white = place(this.root,sphere,lit("#e4dcff"),[0,0,0],[1,1,1]);
  private readonly bands: THREE.Mesh<THREE.TorusGeometry,THREE.MeshBasicMaterial>[] = [];
  private readonly shards: THREE.InstancedMesh;
  private readonly field: THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>;
  private readonly trace: THREE.LineSegments<THREE.BufferGeometry,THREE.LineBasicMaterial>;
  private readonly fragment = new THREE.Object3D();

  constructor(parent: THREE.Group) {
    parent.add(this.root);
    for(let i=0;i<12;i++) {
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.01+i%3*.003,5,62,i%4===0?Math.PI*2:Math.PI*(1.0+i%3*.32)),
        new THREE.MeshBasicMaterial({color:"#94ccff",transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
      this.root.add(ring);
      this.bands.push(ring);
    }
    this.shards=new THREE.InstancedMesh(stone,matte("#7487a0"),68);
    this.shards.frustumCulled=false;
    this.root.add(this.shards);
    const points=new Float32Array(410*3);
    const colors=new Float32Array(points.length);
    const palette=["#8ca4f8","#4ca7ff","#c481e8","#f9daff"].map(c=>new THREE.Color(c));
    for(let i=0;i<410;i++) {
      const radius=.40+hash01(i*13+24)*7.8;
      const theta=i*2.39996;
      points.set([radius*Math.cos(theta),radius*Math.sin(theta),-3-hash01(i*9+8)*10],3*i);
      palette[i%palette.length].toArray(colors,i*3);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(points,3));
    geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
    this.field=new THREE.Points(geometry,new THREE.PointsMaterial({size:.034,vertexColors:true,transparent:true,
      opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending}));
    this.root.add(this.field);
    const paths=new THREE.BufferGeometry();
    paths.setAttribute("position",new THREE.BufferAttribute(new Float32Array(3*2*36),3));
    this.trace=new THREE.LineSegments(paths,new THREE.LineBasicMaterial({color:"#80c9ff",transparent:true,opacity:.5,
      depthWrite:false,blending:THREE.AdditiveBlending}));
    this.trace.frustumCulled=false;
    this.root.add(this.trace);
    this.root.traverse(node=>node.layers.set(NOINK));
  }

  update(shot:string,f:number) {
    this.root.visible=true;
    for(const effect of [...this.bands,this.shell,this.blue,this.red,this.violet,this.white,this.shards,this.field,this.trace]) {
      effect.visible=false;
    }
    const orb=(mesh:THREE.Mesh, pos:Position, radius:number, opacity:number) => {
      mesh.visible=opacity>.003;
      mesh.position.set(...pos);
      mesh.scale.setScalar(Math.max(.001,radius));
      const material=mesh.material as THREE.ShaderMaterial;
      material.uniforms.amount.value=opacity;
      material.uniforms.phase.value=f*.11;
    };
    const ring=(id:number,pos:Position,radius:number,color:string,opacity:number,x=0,y=0) => {
      const mesh=this.bands[id];
      mesh.visible=opacity>.003;
      mesh.position.set(...pos);
      mesh.scale.setScalar(Math.max(.001,radius));
      mesh.rotation.set(x,y,f*(id%2===0?.032:-.021)+id*.43);
      mesh.material.color.set(color);
      mesh.material.opacity=opacity;
    };
    const ability:[Position,number,string,number]|undefined=shot==="blue"?[[.29,1.36,.34],397,"#2578ff",0]:
      shot==="red"?[[.03,1.27,.35],448,"#ff3656",1]:shot==="purple"?[[.03,1.21,.37],513,"#cf66ff",2]:undefined;
    if(ability) {
      const [origin,start,tint,mode]=ability;
      const u=pin((f-start)/44), power=ease((f-start+10)/13);
      const pos:Position=[origin[0]+(mode===2?.22*ease((f-534)/32):0),origin[1]-(mode===2?.31*u:0),origin[2]+(mode===2?.79*u:0)];
      const radius=mode===0?.22-.11*u:mode===1?.125+.043*(1-u):.18+.23*ease((f-519)/20);
      orb([this.blue,this.red,this.violet][mode],pos,radius,.89*power);
      this.white.visible=power>.010;
      this.white.position.set(...pos);
      this.white.scale.setScalar(radius*(mode===2?.21:.30));
      if(mode===2 && f<535) {
        const spread=.56*(1-ease((f-495)/38))+.025;
        this.violet.visible=f>=519;
        orb(this.blue,[pos[0]-spread,pos[1]+.11,pos[2]],.17,1);
        orb(this.red,[pos[0]+spread,pos[1]+.12,pos[2]],.16,1);
      }
      for(let i=0;i<8;i++) {
        const fraction=(i+1)/8;
        const size=mode===0?.12+.52*fraction*(1-.58*u):.13+fraction*.31+u*(mode===1?.58:.32);
        const y=mode===2&&i>3?.028+fraction*.025:pos[1];
        ring(i,[pos[0],y,pos[2]+(mode===2?fraction*.30:0)],size,tint,power*(1-u*.65)*(.51-fraction*.24),
          mode===2&&i>3?Math.PI*.5:fraction*2.82,fraction*2.01);
      }
      this.shards.visible=true;
      for(let i=0;i<this.shards.count;i++) {
        const theta=i*2.399963;
        const r=(.17+hash01(i*63+7)*(mode===1?1.6:1.05))*(mode===0?1.20-u: .55+u*.83);
        const y=i%5===0?.028+u*.1:pos[1]+Math.sin(theta*1.8)*r*.59;
        const item=this.fragment;
        item.position.set(pos[0]+r*Math.cos(theta),y,pos[2]+r*Math.sin(theta));
        item.rotation.set(theta+u,theta*.7-u,theta*2+u);
        item.scale.setScalar(.006+hash01(i*18+9)*.035);
        item.updateMatrix();
        this.shards.setMatrixAt(i,item.matrix);
      }
      this.shards.instanceMatrix.needsUpdate=true;
    }

    if (shot==="splash"||shot==="reverse"||shot==="filter"||shot==="gap"||shot==="recovery") {
      const roof=shot==="gap";
      const strength=roof?ease((f-1537)/20)*(1-ease((f-1657)/11)):
        shot==="recovery"?.32*ease((f-1360)/32):.82*ease((f-12)/12);
      this.shell.visible=strength>.001;
      this.shell.position.set(roof?-.27:.07,roof?1.13:1.57,.11);
      this.shell.scale.set(roof?.32:.395,roof?.24:.51,roof?.33:.46);
      (this.shell.material as THREE.ShaderMaterial).uniforms.amount.value=strength;
      (this.shell.material as THREE.ShaderMaterial).uniforms.phase.value=f*.06;
      if(roof) ring(0,[.015,1.13,.33],.085,"#91c9ff",strength*.71,Math.PI*.23,Math.PI*.4);
    }

    if(shot==="domain"||shot==="target") {
      const weight=ease((f-579)/18);
      this.field.visible=true;
      this.field.position.set(-.10,1.35,-1);
      this.field.rotation.z=f*.003;
      this.field.material.opacity=weight*.87;
      for(let i=0;i<12;i++){
        ring(i,[.04,1.44,-1.7-i*.66],.54+i*.34,"#7777e8",weight*(.22+.04*(i%3)),i*.14,i*.11);
      }
    }

    const sight=shot==="sight"||shot==="economy"||shot==="overload";
    if(sight||shot==="recovery") {
      const reset=shot==="overload" ? 1-ease((f-1167)/6) : 1;
      const power=shot==="recovery"?ease((f-1306)/18)*(1-ease((f-1340)/30)):
        shot==="economy"?.49+.17*Math.cos(f*.20):.70*ease((f-(shot==="sight"?847:1060))/18);
      const x=shot==="recovery"?0:.04, y=shot==="economy"?1.28:1.60;
      const crowd=shot==="overload"?.26+1.3*ease((f-1070)/83):.38;
      this.trace.visible=power*reset>.003;
      this.trace.material.opacity=power*reset*.68;
      this.trace.material.color.set(shot==="recovery"?"#9df1fb":"#5cc6ff");
      const track=this.trace.geometry.attributes.position;
      for(let i=0;i<36;i++) {
        const t=i*2.39996+f*.008;
        const radius=(.12+hash01(i*31+21)*.41)*crowd;
        const xx=x+radius*Math.cos(t), yy=y+radius*Math.sin(t);
        const z=.38+hash01(i*7+6)*.29;
        track.setXYZ(i*2,xx,yy,z);
        track.setXYZ(i*2+1,xx+.042*Math.cos(t),yy+.065*Math.sin(t),z+.041);
      }
      track.needsUpdate=true;
      ring(8,[x,y,.29],shot==="economy"?.084:.204,"#7ddcff",power*reset*.52,.14,-.13);
    }
  }
}
