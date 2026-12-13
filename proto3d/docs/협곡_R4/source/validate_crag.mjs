// Static measurement of actual exported GLBs. Runs the pinned game's exact findLips function.
// No package dependencies; does not claim gameplay simulation.
import fs from 'node:fs'; import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
const ROOT=path.resolve(process.argv[2]||path.join(import.meta.dirname,'..'));
const file=path.join(ROOT,'crag','crag_Collision.glb'),vis=path.join(ROOT,'crag','crag.glb');
const source=fs.readFileSync(path.join(ROOT,'reference','src','terrain.js'),'utf8');
const constant=source.match(/export const LIP = ([^;]+);/)[1];
const start=source.indexOf('export function findLips('),end=source.indexOf('// ── 자연 지형 맵',start);
if(start<0||end<0)throw Error('Pinned findLips extraction boundaries changed');
const fn=source.slice(start,end).replace('export function','function');
const {findLips,LIP}=vm.runInNewContext(`const LIP=${constant};${fn}\n({findLips,LIP})`);
function readGlb(file){const b=fs.readFileSync(file),L=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+L)),bin=20+L+8;
 const acc=i=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],sz={5126:4,5123:2,5125:4}[a.componentType],st=v.byteStride||sz*n,off=bin+(v.byteOffset||0)+(a.byteOffset||0),out=[];for(let k=0;k<a.count;k++){let r=[];for(let c=0;c<n;c++){const o=off+k*st+c*sz;r.push(a.componentType===5126?b.readFloatLE(o):a.componentType===5123?b.readUInt16LE(o):b.readUInt32LE(o));}out.push(n===1?r[0]:r);}return out;};
 const meshes=[];for(const n of g.nodes){if(n.mesh==null)continue;if(n.rotation||n.scale||n.matrix)throw Error('Unsupported node transform '+n.name);for(const p of g.meshes[n.mesh].primitives){const tr=n.translation||[0,0,0];meshes.push({name:n.name,material:p.material,pos:acc(p.attributes.POSITION).map(q=>q.map((x,i)=>x+tr[i])),idx:p.indices!=null?acc(p.indices):null});}}
 return {g,meshes,bytes:b.length,images:(g.images||[]).map(x=>({mime:x.mimeType,bytes:g.bufferViews[x.bufferView].byteLength}))};}
function welded(ms){const V=[],key=new Map(),T=[],part=[];for(const m of ms){const id=q=>{const r=q.map(x=>Math.round(x*1000)),k=r.join(',');if(!key.has(k)){key.set(k,V.length);V.push(r.map(x=>x/1000));}return key.get(k);};const idx=m.idx||m.pos.map((_,i)=>i);for(let t=0;t<idx.length;t+=3){const a=id(m.pos[idx[t]]),b=id(m.pos[idx[t+1]]),c=id(m.pos[idx[t+2]]);if(a===b||b===c||a===c)continue;T.push([a,b,c]);part.push(m.name);}}return {V,T,part};}
const C=readGlb(file),B=readGlb(vis),{V,T,part}=welded(C.meshes),{holds,open}=findLips(V.flat(),T.flat(),LIP);
const edges=new Map();for(const t of T)for(let k=0;k<3;k++){let a=t[k],b=t[(k+1)%3];const key=a<b?a+','+b:b+','+a;let r=edges.get(key)||[];r.push([a,b]);edges.set(key,r);}
const nonmanifold=[...edges.values()].filter(x=>x.length!==2).length,orientation_errors=[...edges.values()].filter(x=>x.length===2&&x[0][0]===x[1][0]).length;
const b2g=p=>[p[0],p[2],-p[1]],g2b=p=>[p[0],-p[2],p[1]],sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=p=>Math.hypot(...p),mid=h=>h.a.map((x,i)=>(x+h.b[i])/2);
const project=(p,h)=>{const ab=sub(h.b,h.a),q=Math.max(0,Math.min(1,dot(sub(p,h.a),ab)/dot(ab,ab)));return h.a.map((x,i)=>x+q*ab[i]);};
const issues=[];let catalogue=holds.map((h,i)=>({id:'detected_'+i,a:g2b(h.a),b:g2b(h.b),p:g2b(mid(h)),length_m:norm(sub(h.b,h.a)),depth_m:h.depth,normal:g2b(h.n),part:part[h.tri]}));

const exactSource=source.replace("import * as THREE from 'three';",'').replace(/export /g,'');
class Point3 {constructor(x,y,z){this.x=x;this.y=y;this.z=z;}}
const geom=vm.runInNewContext(exactSource+'\n({makeTerrain,terrSolid,terrGround})',{THREE:{Vector3:Point3}});
const TT=geom.makeTerrain({verts:V.flat(),tris:T.flat()});
const dropped=[];for(let i=0;i<holds.length;i++){const h=holds[i],m=mid(h),n=h.n;
 const finger={x:m[0]-n[0]*.01,y:m[1]+.03,z:m[2]-n[2]*.01},palm={x:m[0]+n[0]*.04,y:m[1]-.03,z:m[2]+n[2]*.04};
 if(geom.terrSolid(TT,finger)||geom.terrSolid(TT,palm))dropped.push(i);}
catalogue.forEach((h,i)=>h.clearance_pass=!dropped.includes(i));
const design=JSON.parse(fs.readFileSync(path.join(ROOT,'mesh.json')));
// Snap candidate hand contacts to actual usable edges, rather than exporting invisible holds.
const samples=[],jointStops={};
for(const f of design.features.filter(f=>f.primary)){
 const a=f.a,b=f.b,len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/.45),st=[];
 for(let k=0;k<=n;k++){
  const t=k/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
  let best=null;
  for(let i=0;i<holds.length;i++){
   if(dropped.includes(i)||part[holds[i].tri]!=='GraniteCrag_Collision'||holds[i].n[2]<.05)continue;
   const h=holds[i],p=b2g([x,front(x,z),z]),q=project(p,h),d=norm(sub(p,q));
   if(!best||d<best.error_m)best={lip:i,p:g2b(q),normal:g2b(h.n),error_m:d};
  }
  const pass=best&&best.error_m<.16;
  samples.push({joint:f.id,t,pass,...best});
  if(best&&best.error_m<.5)st.push({target_adjustment_review:!pass,id:f.id+'_'+k,contact_kind:'hand',action:'Traverse the actual lower edge of the geological joint',...best});
 }
 jointStops[f.id]=st;
}
function front(x,z){let y=.10*z+1.18*Math.sin(x*.36+z*.11+.55)+.57*Math.sin(z*.39+x*.79)+.24*Math.cos(x*1.83-z*.46)+.12*Math.sin(x*3.8+z*1.27)+.35*Math.abs(Math.sin(x*.54-z*.29));if(x>=7.35&&x<=9&&z>13.65){const t=(x-7.35)/1.65,raw=(x,z)=>.10*z+1.18*Math.sin(x*.36+z*.11+.55)+.57*Math.sin(z*.39+x*.79)+.24*Math.cos(x*1.83-z*.46)+.12*Math.sin(x*3.8+z*1.27)+.35*Math.abs(Math.sin(x*.54-z*.29)),flat=raw(7.35,14)*(1-t)+raw(9,14)*t,w=Math.min(1,Math.max(0,(z-13.65)/.35));y=y*(1-w)+flat*w;}return y;}
const goal=[3,front(3,15.5)+2,15.5];const summitGround=geom.terrGround(TT,goal[0],-goal[1],20);if(summitGround)goal[2]=summitGround.y;const entry=[8.175,front(8.175,14),14];
const append=ids=>ids.flatMap(id=>jointStops[id]);
const summit={id:'summit',contact_kind:'stand',p:goal,normal:[0,0,1],action:'Walk the broad upper shoulder to the summit'};
const entryStop={id:'entry',contact_kind:'hand',p:entry,normal:[0,-1,0],action:'Mantle at the natural entry rim; animation validation pending'};
const routes=[
 {id:'main',label:'왼쪽 긴 절리 진입',start:[-11.2,-6,0],stops:[...append(['J1','J2','J3','J4','J5']),entryStop,summit]},
 {id:'talus',label:'큰 낙석 진입',start:[-4.9,-7,0],stops:[{id:'talus_lower',contact_kind:'stand',p:[-4.9,-3.85,1.9],normal:[0,0,1]},{id:'talus_upper',contact_kind:'stand',p:[-4.8,-1.8,3.6],normal:[0,0,1]},...append(['J2','J3','J4','J5']),entryStop,summit]},
 {id:'slab',label:'경사진 암반 진입',start:[4.8,-11.8,0],stops:[{id:'slab_head',contact_kind:'stand',p:[1.8,1.45,6.1],normal:[0,-.4,.9]},...append(['J3','J4','J5']),entryStop,summit]}
];
const routeMetrics=routes.map(r=>{const hand=r.stops.filter(s=>s.contact_kind==='hand');return{id:r.id,sampled_hand_contacts:hand.length,max_consecutive_contact_distance_m:Math.max(...hand.slice(1).map((s,i)=>norm(sub(s.p,hand[i].p)))),max_vertical_step_m:Math.max(...hand.slice(1).map((s,i)=>s.p[2]-hand[i].p[2])),physics_route_verified:false};});
const roof=[];for(const x of [7.7,8.175,8.6])for(const d of [.25,.75,1.25]){const y=front(x,14)+d,g=geom.terrGround(TT,x,-y,16.5);roof.push({x,depth:d,height:g?.y??null});}
const collisionTris=C.meshes.reduce((s,m)=>s+(m.idx?m.idx.length:m.pos.length)/3,0),visibleTris=B.meshes.reduce((s,m)=>s+(m.idx?m.idx.length:m.pos.length)/3,0);
const cv=C.meshes.filter(m=>m.name==='GraniteCrag_Collision').flatMap(m=>m.pos),vv=B.meshes.filter(m=>m.name==='GraniteCrag').flatMap(m=>m.pos),keys=new Set(vv.map(p=>p.map(x=>Math.round(x*100000)).join(','))),missing=cv.filter(p=>!keys.has(p.map(x=>Math.round(x*100000)).join(',')));
if(collisionTris>15000||visibleTris>60000)issues.push('Triangle budget');if(open||nonmanifold||orientation_errors)issues.push('Topology');if(missing.length)issues.push('Visible contact geometry mismatch');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const report={revision:4,method:'Actual delivered GLBs; exact pinned findLips/makeTerrain/terrSolid functions, 1mm weld',source_commit:'29b2fb81de9282d4dad185cbf0afaf7a55562379',budgets:{visible_triangles:visibleTris,collision_triangles:collisionTris,visible_bytes:B.bytes},topology:{open,nonmanifold,orientation_errors},contact_alignment:{missing_visible_rock_vertices:missing.length},fissures:7,summit_ground_height_m:goal[2],hand_lips:{detected:holds.length,rejected_by_palm_finger:dropped.length,usable:holds.length-dropped.length},candidate_contacts:{sampled:samples.length,snapped:samples.filter(x=>x.pass).length,not_snapped:samples.filter(x=>!x.pass)},entry_roof_samples:roof,routes:routeMetrics,issues,status:{mesh_static_pass:!issues.length,full_route_pass:false,game_replay:false,actual_game_fps_measured:false},hashes:{collision:hash(file),visual:hash(vis)}};
const J={id:'wild-gorge-r4',revision:4,title:'야생 화강암 협곡',subtitle:'긴 절리 5개 · 세로 갈라짐 2개',height:Math.max(...cv.map(p=>p[1])),width:28,unit:'meter',coordinate_system:'Blender Z-up; front -Y; game=(x,z,-y)',start_position:routes[0].start,goal_position:goal,center:[0,2,7],camera:[23,-32,13],scale:35,routes,detected_lip_catalogue:catalogue,status:report.status,features:design.features};
fs.writeFileSync(path.join(ROOT,'crag','crag.json'),JSON.stringify(J,null,2));fs.writeFileSync(path.join(ROOT,'crag','validation.json'),JSON.stringify(report,null,2));
fs.writeFileSync(path.join(ROOT,'checks','hand_contact_samples.json'),JSON.stringify(samples,null,2));
fs.writeFileSync(path.join(ROOT,'checks','terrain.json'),JSON.stringify({id:J.id,revision:4,title:J.title,height:J.height,source:'crag_Collision.glb',thresholds:LIP,coordinate_system:'game Y-up',parts:[...new Set(part)],verts:V.flat(),tris:T.flat(),triPart:part.map(p=>[...new Set(part)].indexOf(p)),holds:holds.map(h=>({a:h.a,b:h.b,n:h.n,depth:h.depth,part:part[h.tri]})),route:routes.map(r=>({id:r.id,label:r.label,stops:r.stops.map(s=>({id:s.id,p:b2g(s.p),n:b2g(s.normal),kind:s.contact_kind}))})),spawn:b2g(J.start_position),goal:b2g(goal),goals:[b2g(goal)],zones:[]}));
console.log(JSON.stringify(report,null,2));if(issues.length)process.exitCode=1;
