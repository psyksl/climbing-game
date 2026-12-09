// 충돌 물리는 이 좌표를 참조하지 않는다. 시험과 녹화가 공유하는 초기 상태/지형이다.
export function impactBeamMap({front=.45,top=3.4,starter=false}={}){
 const blocks=[{이름:'중간 돌출보',최소:[-1.2,top-.2,0],최대:[1.2,top,front],종류:'block',바깥:[0,0,1],색:'#a28c69'}];
 if(starter)blocks.push({이름:'출발 잡기 턱',최소:[-1,7,-.05],최대:[1,7.15,.3],종류:'ledge',바깥:[0,0,1],색:'#567a71'});
 return{면:{},벽:[{이름:'시험 벽',최소:[-3,0,-.4],최대:[3,9,0]}],따로선것:blocks};
}
export const impactWallMap=()=>({면:{},벽:[{이름:'충돌벽',최소:[-3,0,-.4],최대:[3,7,0]}],따로선것:[]});
export const impactStarts={wall:{pos:[0,4,1.2],yaw:Math.PI,velocity:[.8,-3,-4]},beam:{pos:[0,6,.8],yaw:Math.PI,velocity:[.2,-1,0]},release:{pos:[0,6.6,.65],yaw:Math.PI,velocity:[0,-1,0]},awning:{pos:[-2.85,5.2,.85],yaw:Math.PI,velocity:[0,-1,.1]}};
