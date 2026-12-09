export function impactRegrabMap({height=4}={}){return{면:{},벽:[{이름:'재잡기 시험 벽',최소:[-3,0,-.4],최대:[3,8,0]}],따로선것:[{이름:'구조 턱',최소:[-.7,height-.12,0],최대:[.7,height,.18],종류:'ledge',바깥:[0,0,1],색:'#4f796d'}]};}
export const impactRegrabStart={pos:[0,4,1.2],yaw:Math.PI,velocity:[.8,-3,-4]};
