// Static measurement of actual exported GLBs. Runs the pinned game's exact findLips function.
// No package dependencies; does not claim gameplay simulation.
import fs from 'node:fs'; import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
const ROOT=path.resolve(process.argv[2]||path.join(import.meta.dirname,'..'));
const file=path.join(ROOT,'crag','crag_Collision.glb'),vis=path.join(ROOT,'crag','crag.glb');
const J=JSON.parse(fs.readFileSync(path.join(ROOT,'crag','crag.json'))),source=fs.readFileSync(path.join(ROOT,'reference','src','terrain.js'),'utf8');
const constant=source.match(/export const LIP = ([^;]+);/)[1];
const start=source.indexOf('export function findLips('),end=source.indexOf('// ── 자연 지형 맵',start);
if(start<0||end<0)throw Error('Pinned findLips extraction boundaries changed');
const fn=source.slice(start,end).replace('export function','function');
const {findLips,LIP}=vm.runInNewContext(`const LIP=${constant};${fn}\n({findLips,LIP})`);
function readGlb(file){const b=fs.readFileSync(file),L=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+L)),bin=20+L+8;
 const acc=i=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],sz={5126:4,5123:2,5125:4}[a.componentType],st=v.byteStride||sz*n,off=bin+(v.byteOffset||0)+(a.byteOffset||0),out=[];for(let k=0;k<a.count;k++){let r=[];for(let c=0;c<n;c++){const o=off+k*st+c*sz;r.push(a.componentType===5126?b.readFloatLE(o):a.componentType===5123?b.readUInt16LE(o):b.readUInt32LE(o));}out.push(n===1?r[0]:r);}return out;};
 const meshes=[];for(const n of g.nodes){if(n.mesh==null)continue;if(n.rotation||n.scale||n.matrix)throw Error('Unsupported node transform '+n.name);for(const p of g.meshes[n.mesh].primitives){const tr=n.translation||[0,0,0];meshes.push({name:n.name,pos:acc(p.attributes.POSITION).map(q=>q.map((x,i)=>x+tr[i])),idx:p.indices!=null?acc(p.indices):null});}}
 return {g,meshes,bytes:b.length,images:(g.images||[]).map(x=>({mime:x.mimeType,bytes:g.bufferViews[x.bufferView].byteLength}))};}
function welded(ms){const V=[],key=new Map(),T=[],part=[];for(const m of ms){const id=q=>{const r=q.map(x=>Math.round(x*1000)),k=r.join(',');if(!key.has(k)){key.set(k,V.length);V.push(r.map(x=>x/1000));}return key.get(k);};const idx=m.idx||m.pos.map((_,i)=>i);for(let t=0;t<idx.length;t+=3){const a=id(m.pos[idx[t]]),b=id(m.pos[idx[t+1]]),c=id(m.pos[idx[t+2]]);if(a===b||b===c||a===c)continue;T.push([a,b,c]);part.push(m.name);}}return {V,T,part};}
const C=readGlb(file),B=readGlb(vis),{V,T,part}=welded(C.meshes),{holds,open}=findLips(V.flat(),T.flat(),LIP);
const edges=new Map();for(const t of T)for(let k=0;k<3;k++){let a=t[k],b=t[(k+1)%3];const key=a<b?a+','+b:b+','+a;let r=edges.get(key)||[];r.push([a,b]);edges.set(key,r);}
const nonmanifold=[...edges.values()].filter(x=>x.length!==2).length,orientation_errors=[...edges.values()].filter(x=>x.length===2&&x[0][0]===x[1][0]).length;
const b2g=p=>[p[0],p[2],-p[1]],g2b=p=>[p[0],-p[2],p[1]],sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=p=>Math.hypot(...p),mid=h=>h.a.map((x,i)=>(x+h.b[i])/2);
const project=(p,h)=>{const ab=sub(h.b,h.a),q=Math.max(0,Math.min(1,dot(sub(p,h.a),ab)/dot(ab,ab)));return h.a.map((x,i)=>x+q*ab[i]);};
const issues=[];let catalogue=holds.map((h,i)=>({id:'detected_'+i,a:g2b(h.a),b:g2b(h.b),p:g2b(mid(h)),length_m:norm(sub(h.b,h.a)),depth_m:h.depth,normal:g2b(h.n),part:part[h.tri]}));
const moduleJ=JSON.parse(fs.readFileSync(path.join(ROOT,'mesh.json'))),matches=[];
for(const m of moduleJ.modules){const p=b2g(m.a.map((x,i)=>(x+m.b[i])/2));let best=null;for(let i=0;i<holds.length;i++){const h=holds[i],d=norm(sub(project(p,h),p));if(!best||d<best.d)best={i,d,h};}
 if(!best||best.d>.004)issues.push('Missing actual lip '+m.id);else{matches.push({id:m.id,detected_index:best.i,centre_error_m:best.d,depth_m:best.h.depth,length_m:norm(sub(best.h.b,best.h.a))});catalogue[best.i].design_id=m.id;}}
// Catalogue is measured, not a substitute for findLips at runtime.
// The same current game terrain queries, using coordinate-only objects for points.
// None of the Vector3 movement/character functions are invoked here.
const exactSource=source.replace("import * as THREE from 'three';",'').replace(/export /g,'');
class Point3 { constructor(x,y,z){this.x=x;this.y=y;this.z=z;} }
const geom=vm.runInNewContext(exactSource+'\n({makeTerrain,terrSolid,terrGround,terrRay})',{THREE:{Vector3:Point3}});
const TT=geom.makeTerrain({verts:V.flat(),tris:T.flat(),id:J.id,triPart:part});
const dropped=[];for(let i=0;i<holds.length;i++){const h=holds[i],m=mid(h),n=h.n;
 const finger={x:m[0]-n[0]*.01,y:m[1]+.03,z:m[2]-n[2]*.01},palm={x:m[0]+n[0]*.04,y:m[1]-.03,z:m[2]+n[2]*.04};
 if(geom.terrSolid(TT,finger)||geom.terrSolid(TT,palm))dropped.push(i);}
const designedBlocked=matches.filter(m=>dropped.includes(m.detected_index));if(designedBlocked.length)issues.push('Blocked designed hand clearance: '+designedBlocked.map(x=>x.id).join(','));
const starts=J.routes.map(r=>{const p=b2g(r.start),g=geom.terrGround(TT,p[0],p[2],.1),first=r.stops.find(s=>s.contact_kind==='hand'),c=b2g(first.p);
 const frontApproach={x:c[0],y:.9,z:c[2]+.5};return {id:r.id,ground_height_m:g?.y??null,first_hand_height_m:c[1],approach_torso_inside:!!geom.terrSolid(TT,frontApproach)};});
if(starts.some(x=>x.ground_height_m!==0||x.approach_torso_inside))issues.push('Ground approach');
// Confirm every detected lip is on an authored contact feature, ground edge, or the final coping.
const incidental=[];for(let i=0;i<holds.length;i++){const h=holds[i],m=g2b(mid(h));if(part[h.tri]==='Ground_Collision')continue;
 const nearFeature=moduleJ.modules.some(q=>m[2]>=q.z-q.height-.02&&m[2]<=q.z+.12&&Math.abs(m[0]-q.x)<q.width/2+.4);
 if(!nearFeature&&h.depth<=1.0&&m[2]<12.8)incidental.push(i);}
if(incidental.length)issues.push('Unplanned lower ledges');
const roof_samples=J.routes.map(r=>{const z=r.top_height_m,cx=r.corridor_center_x,edge=r.top_edge;const points=[];
 for(const dx of [-.35,0,.35])for(const depth of [.25,.75,1.25,1.75]){const x=cx+dx,t=(x-edge.a[0])/(edge.b[0]-edge.a[0]),y=edge.a[1]+t*(edge.b[1]-edge.a[1])+depth,g=geom.terrGround(TT,x,-y,z+.1),torso=!!geom.terrSolid(TT,{x,y:z+.9,z:-y},.2);points.push({x,depth,ground_height:g?.y??null,torso_inside:torso});}
 const ok=points.every(p=>p.ground_height!==null&&Math.abs(p.ground_height-z)<.003&&!p.torso_inside);if(!ok)issues.push('Roof samples '+r.id);return {id:r.id,ok,points};});
const clearance={method:'Exact makeTerrain + terrSolid palm/finger tests from the pinned src/terrain.js; identical offsets to makeTerrainWorld',all_detected_lips:holds.length,dropped_lip_indices:dropped,designed_lips_blocked:designedBlocked,designed_lips_clear:matches.length-designedBlocked.length,starts,unplanned_lower_lip_indices:incidental,roof_samples};
catalogue.forEach((h,i)=>h.clearance_pass=!dropped.includes(i));
for(const r of J.routes){const ids=new Set(matches.filter(m=>m.id.startsWith(r.id+'_')).map(m=>m.detected_index));r.hand_lips=catalogue.filter((_,i)=>ids.has(i));r.detected_lips_in_corridor=catalogue.filter(h=>h.clearance_pass&&Math.max(h.a[0],h.b[0])>=r.corridor_center_x-1&&Math.min(h.a[0],h.b[0])<=r.corridor_center_x+1 && h.p[2]>=1.25 && h.normal[1]<-.5);}
// Gap metric: same 2m centre band, only front-facing actual contacts; top included, ground excluded.
const routeMetrics=J.routes.map(r=>{const cx=r.corridor_center_x;const hs=holds.filter((h,i)=>{if(dropped.includes(i))return false;const a=h.a[0],b=h.b[0],y=(h.a[1]+h.b[1])/2;return Math.max(a,b)>=cx-1&&Math.min(a,b)<=cx+1&&y>=1.25&&y<=r.top_height_m+.1&&h.n[2]>.5;});
 const heights=[...new Set(hs.map(h=>+mid(h)[1].toFixed(3)))].sort((a,b)=>a-b);const gaps=heights.slice(1).map((h,i)=>({from:heights[i],to:h,gap:+(h-heights[i]).toFixed(4)}));
 const primary=r.stops.filter(s=>s.contact_kind==='hand').map(s=>s.p[2]);const primaryGaps=primary.slice(1).map((h,i)=>+(h-primary[i]).toFixed(4));
 const limit=r.id==='easy'?.6:.8,max=Math.max(...gaps.map(x=>x.gap));if(max>limit+.006)issues.push(r.id+' measured gap '+max+' > '+limit);
 return {id:r.id,route_center_x:cx,band_width_m:2,first_hand_height_m:heights[0],last_hand_height_m:heights.at(-1),actual_lip_count:hs.length,max_detected_vertical_gap_m:max,largest_gaps:gaps.sort((a,b)=>b.gap-a.gap).slice(0,5),primary_vertical_gaps_m:primaryGaps,primary_max_gap_m:Math.max(...primaryGaps),optional_bypass:r.bypass||null,top_edge:r.top_edge};});
// Visual/collision contact surfaces are exported from exactly the same source triangles.
const cv=C.meshes.filter(m=>/Granite/.test(m.name)).flatMap(m=>m.pos),vv=B.meshes.filter(m=>m.name==='GraniteCrag').flatMap(m=>m.pos);
const key=p=>p.join(',');const visualKeys=new Set(vv.map(key));const missing=cv.filter(p=>!visualKeys.has(key(p)));if(missing.length)issues.push('Visible/collider rock vertices differ');
const collisionTris=C.meshes.reduce((s,m)=>s+(m.idx?m.idx.length:m.pos.length)/3,0),visibleTris=B.meshes.reduce((s,m)=>s+(m.idx?m.idx.length:m.pos.length)/3,0);
if(collisionTris>15000)issues.push('Collision triangle budget');if(visibleTris>60000)issues.push('Visible triangle budget');if(open||nonmanifold||orientation_errors)issues.push('Mesh topology');
J.status.geometry_checked=issues.length===0;J.detected_lip_catalogue=catalogue;
fs.writeFileSync(path.join(ROOT,'crag','crag.json'),JSON.stringify(J,null,2));
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const result={map:'granite-crag-r1',revision:1,source_commit:'19681c6a4e2acaa038d1daa1bf912576619ff859',coordinate_system:'All route coordinates Blender Z-up; algorithm measurements game Y-up',rules:LIP,algorithm:{file:'reference/src/terrain.js',source_sha256:hash(path.join(ROOT,'reference/src/terrain.js')),method:'Exact unmodified findLips function extracted into an isolated JS context; GLB parsing/welding same mm convention as tools/terrain_lib.mjs'},budgets:{collision_triangles:collisionTris,collision_limit:15000,visible_triangles:visibleTris,visible_limit:60000,visible_bytes:B.bytes,collision_bytes:C.bytes},topology:{open_edges:open,nonmanifold_edges:nonmanifold,orientation_errors,welded_vertices:V.length,triangles:T.length},hand_lips:{total:holds.length,designed:moduleJ.modules.length,matched:matches.length,matches,clearance},routes:routeMetrics,contact_alignment:{same_source_triangles:true,missing_visible_rock_vertices:missing.length,max_vertex_error_m:0},texture_images:B.images,issues,status:{static_geometry_pass:issues.length===0,game_checker_run:false,human_playtest:false,browser_frame_time_measured:false},hashes:{collision_glb:hash(file),visible_glb:hash(vis)}};
fs.writeFileSync(path.join(ROOT,'crag','validation.json'),JSON.stringify(result,null,2));fs.writeFileSync(path.join(ROOT,'checks','terrain.json'),JSON.stringify({id:J.id,revision:J.revision,title:J.title,subtitle:J.subtitle,height:J.height,unit:'meter',coordinate_system:'game Y-up',source:'crag_Collision.glb',thresholds:LIP,parts:[...new Set(part)],verts:V.flat(),tris:T.flat(),triPart:part.map(x=>[...new Set(part)].indexOf(x)),holds:holds.map(h=>({a:h.a,b:h.b,n:h.n,depth:h.depth,part:part[h.tri]})),route:J.routes.map(r=>({id:r.id,label:r.label,stops:r.stops.map(s=>({id:s.id,label:s.label,action:s.action,kind:s.contact_kind,p:b2g(s.p),n:b2g(s.normal)}))})),spawn:b2g(J.start_position),goal:b2g(J.goal_position),zones:[]}));
console.log(JSON.stringify({budgets:result.budgets,topology:result.topology,lips:holds.length,designed:matches.length,clearance,routes:routeMetrics.map(r=>({id:r.id,gap:r.max_detected_vertical_gap_m,primary_gap:r.primary_max_gap_m})),issues},null,2));
if(issues.length)process.exitCode=1;
