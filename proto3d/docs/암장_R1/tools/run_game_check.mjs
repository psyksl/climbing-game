// Opt-in local physics check. Uses the user's installed current game and licensed motions.
// No change to the actual project; all substitutions are confined to a new report folder.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import crypto from 'node:crypto';
const argv=process.argv.slice(2),arg=(k,d)=>{const i=argv.indexOf(k);return i<0?d:argv[i+1];};
const ROOT=path.resolve(import.meta.dirname,'..'),PROJECT=arg('--project'),OUT=arg('--out'),ROUTE=arg('--route','all'),SECONDS=Number(arg('--seconds','2400'));
if(!PROJECT||!OUT){console.error('node tools/run_game_check.mjs --project /path/to/climbing-game/proto3d --out /new/report/folder [--route easy|medium|hard|all] [--seconds 2400]');process.exit(1);}
const P=path.resolve(PROJECT),O=path.resolve(OUT),has=f=>fs.existsSync(path.join(P,f));
for(const f of ['src/terrain.js','src/rig.js','test/map_check.mjs','node_modules/three/package.json','assets_local/uta/acts_merged.json','assets_local/uta/clips_uta.json'])if(!has(f)){console.error('필요한 로컬 게임 파일 없음: '+f+' — 검사를 실행하지 않았습니다.');process.exit(1);}
if(fs.existsSync(O)){console.error('--out에는 아직 없는 새 폴더를 지정해 주세요.');process.exit(1);}
if(!Number.isFinite(SECONDS)||SECONDS<1||SECONDS>14400)throw Error('Invalid seconds');
const J=JSON.parse(fs.readFileSync(path.join(ROOT,'crag/crag.json'))),base=JSON.parse(fs.readFileSync(path.join(ROOT,'checks/terrain.json'))),selected=J.routes.filter(r=>ROUTE==='all'||r.id===ROUTE);if(!selected.length)throw Error('Unknown route');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),b2g=p=>[p[0],p[2],-p[1]],results=[];
fs.mkdirSync(O,{recursive:true});
const provenance={project:P,game_commit:spawnSync('git',['-C',P,'rev-parse','HEAD'],{encoding:'utf8'}).stdout?.trim()||null,source_hashes:Object.fromEntries(['src/terrain.js','src/rig.js','src/sim.js','src/climb.js','src/clipclimb.js','test/map_check.mjs'].filter(has).map(f=>[f,hash(path.join(P,f))])),motion_hashes:Object.fromEntries(['acts_merged.json','clips_uta.json'].map(f=>[f,hash(path.join(P,'assets_local/uta',f))])),collision_sha256:hash(path.join(ROOT,'crag/crag_Collision.glb')),static_data_sha256:hash(path.join(ROOT,'checks/terrain.json')),adaptation:'Only src/natrock.js in isolated copy supplies the delivered terrain. Current physics, character, input, candidate generation, state search and landing test unchanged. MAP=natrock keeps normal landing requirement; no scan hand-height shortcut.'};
for(const route of selected){const work=path.join(O,route.id),output=path.join(work,'result.json');fs.mkdirSync(work,{recursive:true});
 for(const f of ['src','test'])fs.cpSync(path.join(P,f),path.join(work,f),{recursive:true});
 for(const f of ['node_modules','assets_local'])fs.symlinkSync(path.join(P,f),path.join(work,f),'dir');
 const data=structuredClone(base);data.spawn=b2g(route.start);data.goal=b2g(route.stops.find(s=>s.id==='summit').p);data.route=base.route.filter(r=>r.id===route.id);fs.writeFileSync(path.join(work,'crag-terrain.json'),JSON.stringify(data));
 fs.writeFileSync(path.join(work,'src/natrock.js'),"import fs from 'node:fs';\nexport function natRock(){return JSON.parse(fs.readFileSync(new URL('../crag-terrain.json',import.meta.url),'utf8'));}\n");
 const env={...process.env,MAP:'natrock',ORDER:'top',XR:`${route.corridor_center_x-1.9},${route.corridor_center_x+1.9}`,MAXN:'4000',MAXT:String(SECONDS),BANDS:'1,3,6,9,12',OUT:output};
 console.log(`검사 ${route.label} · 시간 한도 ${SECONDS}초`);
 const proc=spawnSync(process.execPath,['test/map_check.mjs'],{cwd:work,env,encoding:'utf8',maxBuffer:64*1024*1024,timeout:(SECONDS+180)*1000});
 fs.writeFileSync(path.join(work,'console.log'),(proc.stdout||'')+'\n'+(proc.stderr||''));
 let j=null;try{j=JSON.parse(fs.readFileSync(output));}catch{}
 const summits=j?.nodes?.filter(n=>n.summit&&n.kind==='stand')||[],r={route:route.id,process_exit:proc.status,error:proc.error?.message||null,output_present:!!j,nodes:j?.nodes?.length||0,standing_summits:summits.length,scripted_search_found_route:summits.length>0,max_hand_height_m:j?.nodes?.length?Math.max(...j.nodes.map(n=>n.top)):null,unexpanded_non_summit_nodes:j?.nodes?.filter(n=>!n.done&&!n.summit).length??null,full_search_complete:!!j&&j.nodes.every(n=>n.done||n.summit),human_playtest:false,browser_frame_time_measured:false};
 results.push(r);console.log(JSON.stringify(r));
}
const report={provenance,results,all_three_routes_found:results.length===3&&results.every(r=>r.scripted_search_found_route),note:'Finding a path proves one searched input path for that route; search limits do not prove no path exists. Replaying the extracted path and user playtesting are separate checks.'};
fs.writeFileSync(path.join(O,'GAME_CHECK_REPORT.json'),JSON.stringify(report,null,2));if(results.some(r=>!r.scripted_search_found_route))process.exitCode=2;
