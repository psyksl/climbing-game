// 능선 컵 경기장의 그림(p3d-0.17.26 — GPT가 만든 arena-art.mjs를 그대로 옮김). 그림만 한다: 상자(물리)는 바꾸지 않는다. 모양·색·문구는 GPT 시안
/**
 * Ridge Cup presentation. All added geometry is render-only.
 * Hold models use the game's positions and dimensions. World boxes stay unchanged.
 */
const PALETTE = {
  ink: "#1A2731", black: "#152229", dark: "#293B45", shell: "#ADB3A6",
  sand: "#C6A87B", white: "#F2E9D4", rust: "#AA4142",
};

function standard(THREE, color, roughness = 0.83) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function meshBox(THREE, parent, pos, size, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...pos);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function polygonMesh(THREE, parent, points, material) {
  const vertices = [];
  for (let index = 1; index + 1 < points.length; index += 1) {
    vertices.push(...points[0], ...points[index], ...points[index + 1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function lineBetween(THREE, parent, start, end, thickness, material) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const beam = meshBox(THREE, parent, a.lerp(b, 0.5).toArray(), [thickness, direction.length(), thickness], material);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return beam;
}

function facePoint(face, u, y, extra = 0) {
  const angle = (face.tilt || 0) * Math.PI / 180;
  const offset = (angle >= 0 ? y : face.h - y) * Math.abs(Math.tan(angle)) + extra;
  return [
    face.o[0] + face.t[0] * u + face.n[0] * offset,
    y,
    face.o[2] + face.t[2] * u + face.n[2] * offset,
  ];
}

function hash(text) {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return (seed >>> 0) / 4294967296;
}

// Height, width, outward projection, and corner bevel relative to each hold.
const HOLD_SECTIONS = {
  jug:    [[0,.42,.43,.18],[.29,.84,.77,.18],[.70,1,.94,.21],[1,.93,1,.065]],
  rail:   [[0,.61,.54,.22],[.44,.97,.79,.16],[.76,1,1,.13],[1,.94,1,.060]],
  crimp:  [[0,.44,.45,.20],[.47,.76,.70,.19],[1,1,1,.071]],
  pocket: [[0,.48,.53,.19],[.26,.90,.76,.24],[.69,1,.97,.24],[1,.91,1,.073]],
  sloper: [[0,.55,.48,.20],[.19,.87,.69,.24],[.50,1,.91,.24],[.81,.94,1,.17],[1,.78,1,.064]],
  pinch:  [[0,.69,.55,.23],[.14,.97,.87,.14],[.43,.69,1,.07],[.74,.76,.83,.08],[1,.95,1,.045]],
  dish:   [[0,.61,.42,.21],[.22,.91,.71,.23],[.53,1,.94,.22],[1,.93,1,.071]],
  plate:  [[0,.56,.49,.24],[.48,.93,.82,.24],[.76,1,.95,.17],[1,.88,1,.097]],
  foot:   [[0,.46,.52,.17],[.39,.84,.80,.19],[.74,1,.99,.15],[1,.91,1,.054]],
  volume: [[0,1,.48,.06],[.22,.87,.88,.14],[.61,.75,1,.20],[1,.58,.75,.14]],
  mini:   [[0,.62,.46,.26],[.43,1,.84,.24],[.80,.94,.99,.19],[1,.87,1,.067]],
};

function stripTriangles(points, a, b) {
  for (let i=0; i<a.length; i+=1) {
    const j=(i+1)%a.length;
    points.push(...a[i],...b[i],...a[j],...a[j],...b[i],...b[j]);
  }
}

function capTriangles(points, ring, flip=false) {
  for (let i=1; i<ring.length-1; i+=1) {
    points.push(...ring[0],...ring[flip?i+1:i],...ring[flip?i:i+1]);
  }
}

export function makeArenaHold(THREE, box, art, materials = new Map()) {
  if (!box.face || (!["ledge", "foothold"].includes(box.kind) && !box.volume)) return null;
  const rotation=box.arenaRotation;
  const size=rotation ? rotation.localBox.max.clone().multiplyScalar(2) : box.max.clone().sub(box.min);
  const center=rotation ? rotation.origin : box.min.clone().add(box.max).multiplyScalar(.5);
  const normal = box.face;
  const tangent = new THREE.Vector3(normal.z,0,-normal.x);
  const width=rotation ? size.x : Math.abs(tangent.x)*size.x + Math.abs(tangent.z)*size.z;
  const depth=rotation ? size.z : Math.abs(normal.x)*size.x + Math.abs(normal.z)*size.z;
  const style = art.holds[box.name]?.visual || (box.volume ? "volume" : "mini");
  const sections = HOLD_SECTIONS[style];
  const variant = hash(box.name)-.5;
  const lean = style==="pinch"||style==="plate"||style==="volume" ? .32 : .15;

  const point = (x,z,level) => [
    center.x+tangent.x*x+normal.x*z,
    center.y+(level-.5)*size.y,
    center.z+tangent.z*x+normal.z*z,
  ];
  const rings=sections.map(([level,span,projection,bevel])=>{
    const half=width*span*.5;
    const front=depth*(projection-.5);
    const back=-depth*.5;
    const cornerX=width*bevel;
    const cornerZ=(front-back)*bevel*.95;
    const offset=level<.9 ? variant*width*lean*(1-level)*(1-span) : 0;
    const round = ["jug","sloper","dish","pocket","mini"].includes(style);
    const bias = style==="volume" && level<1 ? variant*1.5 : 0;
    const leftCut = cornerX*(1+bias);
    const rightCut = cornerX*(1-bias);
    const upperLeft = [-half+leftCut,front];
    const upperRight = [half-rightCut,front];
    const bottomLeft = [-half+cornerX,back];
    const bottomRight = [half-cornerX,back];
    const outline = round ? [
      bottomLeft,bottomRight,
      [half-cornerX*.25,back+cornerZ*.32],[half,back+cornerZ],
      [half,front-cornerZ],[half-cornerX*.31,front-cornerZ*.31],
      upperRight,upperLeft,
      [-half+cornerX*.31,front-cornerZ*.31],[-half,front-cornerZ],
      [-half,back+cornerZ],[-half+cornerX*.25,back+cornerZ*.32],
    ] : [
      bottomLeft,bottomRight,[half,back+cornerZ],[half,front-cornerZ],
      upperRight,upperLeft,[-half,front-cornerZ],[-half,back+cornerZ],
    ];
    return outline.map(([x,z])=>point(x+offset,z,level));
  });
  const raw=[[],[],[]];
  for(let i=1;i<rings.length;i+=1) stripTriangles(raw[0],rings[i-1],rings[i]);
  capTriangles(raw[0],rings[0]);
  const top=rings.at(-1);
  if (style==="pocket" || style==="jug" || style==="dish") {
    const cavityWidth=style==="pocket"?.46:style==="dish"?.74:.63;
    const cavityDepth=style==="pocket"?.56:style==="dish"?.68:.49;
    const cutCenter=(style==="pocket"?.025:style==="dish"?-.03:-.12)*depth;
    const inner=top.map(p=>{
      const x=(p[0]-center.x)*tangent.x+(p[2]-center.z)*tangent.z;
      const z=(p[0]-center.x)*normal.x+(p[2]-center.z)*normal.z;
      return point(x*cavityWidth,z*cavityDepth+cutCenter,1);
    });
    const low=inner.map(p=>[p[0],p[1]-size.y*(style==="pocket"?.61:style==="dish"?.24:.36),p[2]]);
    stripTriangles(raw[1],top,inner);
    stripTriangles(raw[2],inner,low);
    capTriangles(raw[2],low,true);
  } else capTriangles(raw[1],top,true);

  const geometry=new THREE.BufferGeometry();
  if(rotation) {
    // Rotate the entire local sculpture, including pockets and bevels, about the same origin as contact.
    for (const triangles of raw) {
      for(let i=0;i<triangles.length;i+=3){
        const x=(triangles[i]-center.x)*tangent.x+(triangles[i+2]-center.z)*tangent.z;
        const y=triangles[i+1]-center.y;
        const z=(triangles[i]-center.x)*normal.x+(triangles[i+2]-center.z)*normal.z;
        triangles[i]=center.x+x*rotation.u.x+y*rotation.v.x+z*normal.x;
        triangles[i+1]=center.y+x*rotation.u.y+y*rotation.v.y;
        triangles[i+2]=center.z+x*rotation.u.z+y*rotation.v.z+z*normal.z;
      }
    }
  }
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(raw.flat(),3));
  geometry.computeVertexNormals();
  let start=0;
  raw.forEach((triangles,index)=>{
    if (triangles.length) geometry.addGroup(start,triangles.length/3,index);
    start+=triangles.length/3;
  });
  const baseColor=box.color||"#BFAA82";
  const key=baseColor+":"+style;
  if(!materials.has(key)){
    const body=new THREE.Color(baseColor);
    const topColor=body.clone().lerp(new THREE.Color("#FFF1D6"),style==="foot"?.16:.07);
    const cavity=body.clone().multiplyScalar(.32);
    const palette=[standard(THREE,body,.86),standard(THREE,topColor,.91),standard(THREE,cavity,.98)];
    for(const material of palette) material.side=THREE.DoubleSide;
    materials.set(key,palette);
  }
  const mesh=new THREE.Mesh(geometry,materials.get(key));
  mesh.name=box.name;
  mesh.receiveShadow=true;
  mesh.castShadow=true;
  mesh.userData.arenaHold=art.holds[box.name]?.id||box.name;
  mesh.userData.holdShape=style;
  return mesh;
}

function graphic(THREE, parent, options) {
  const { pos, size, title, subline = "", fg = PALETTE.white, bg = PALETTE.ink, bar = PALETTE.sand, route = false, yaw=0 } = options;
  const { createElement } = typeof document === "undefined" ? {} : document;
  let material = new THREE.MeshBasicMaterial({color: bg, side: THREE.DoubleSide});
  if (createElement) {
    const canvas = document.createElement("canvas");
    canvas.width = route ? 512 : 1280;
    canvas.height = route ? 138 : 256;
    const context = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    context.fillStyle = bg;
    context.fillRect(0,0,w,h);
    context.fillStyle = bar;
    context.fillRect(0,0,w,h*.045);
    context.fillRect(0,h-.032*h,w,.032*h);
    if (!route) {
      context.strokeStyle = bar;
      context.lineWidth = 6;
      for (let i=0; i<4; i+=1) {
        const x = 120 + i*12;
        context.beginPath(); context.moveTo(x-69,152-i*8);
        context.lineTo(x,78-i*8); context.lineTo(x+21,114-i*8); context.lineTo(x+66,65-i*8); context.lineTo(x+136,152-i*8); context.stroke();
      }
    }
    context.fillStyle = fg;
    context.textAlign = route ? "left" : "center";
    context.font = route ? 'bold 54px "Malgun Gothic", "Noto Sans KR", sans-serif' : '900 112px system-ui, sans-serif';
    context.fillText(title, route ? 45 : w/2+110, route ? 72 : 140, route ? w-72 : 1030);
    context.fillStyle = route ? bar : "#D5C4A4";
    context.font = route ? '500 26px "Malgun Gothic", "Noto Sans KR", sans-serif' : '700 30px system-ui, sans-serif';
    context.fillText(subline, route ? 46 : w/2+110, route ? 109 : 199, route ? w-72 : 800);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace || "srgb";
    material = new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(...size),material);
  sign.position.set(...pos);
  sign.rotation.y=yaw;
  sign.userData.arenaSign = {title, subline, fg, bg, bar, route, size, yaw};
  parent.add(sign);
  return sign;
}

export function addArenaArt(THREE, scene, world, art) {
  const group = new THREE.Group();
  group.name = "Ridge Cup venue";
  scene.add(group);
  const charcoal = standard(THREE,"#252A2F");
  const concrete = standard(THREE,"#585E61");
  const ceiling = standard(THREE,"#3D4144");
  const rubber = standard(THREE,"#404953");
  const matLine = standard(THREE,"#343E48");
  const trim = standard(THREE,"#BEB6A5");
  const plywood = standard(THREE,"#B49472");
  const seam = standard(THREE,"#828984");
  const hole = standard(THREE,"#6D746E");
  const light = new THREE.MeshBasicMaterial({color:"#F8E8CF"});

  // Building shell and ceiling steel above the functional climbing geometry.
  meshBox(THREE,group,[-1.8,2.85,-8.65],[13.5,5.7,.26],concrete);
  meshBox(THREE,group,[3.6,2.85,-3.5],[.25,5.7,10.25],concrete);
  meshBox(THREE,group,[-8.59,2.85,-3.5],[.22,5.7,10.25],concrete);
  meshBox(THREE,group,[-2.5,5.78,-3.5],[12.25,.24,10.6],ceiling);
  for (const z of [-8.1,-6.2,-4.05,-1.85,.35]) {
    meshBox(THREE,group,[-2.46,5.55,z],[12.15,.39,.17],charcoal);
    for (const x of [-5.7,-1.5,2.4]) {
      meshBox(THREE,group,[x,5.34,z+.05],[2.02,.045,.10],light).castShadow=false;
    }
  }
  for (const x of [-7.43,3.2]) {
    meshBox(THREE,group,[x,2.54,-8.16],[.15,5.08,.23],charcoal);
  }

  // Fold the wall back into the room. Each climbing panel remains at its
  // own collision angle. The unbolted perimeter is a shallow faceted shell.
  const shoulder = standard(THREE,"#A5A69F");
  const darkShoulder = standard(THREE,"#777F7F");
  shoulder.side=darkShoulder.side=THREE.DoubleSide;
  function join(a,b,c,d,mat) {
    polygonMesh(THREE,group,[a,b,c],mat);
    polygonMesh(THREE,group,[a,c,d],mat);
  }
  for (const [key,face] of Object.entries(world.faces)) {
    const [a,b]=face.u;
    const h=face.h;
    const deck = standard(THREE,art.faces[key].base);
    deck.side=THREE.DoubleSide;
    const p=(u,y,offset=0)=>facePoint(face,u,y,offset);

    // Lines follow actual panel cuts and terminate near the edge.
    const q1=a+(b-a)*.32;
    const q2=a+(b-a)*.68;
    lineBetween(THREE,group,p(a+.04,h*.41,.006),p(q1,h*.34,.006),.006,seam);
    lineBetween(THREE,group,p(q1,h*.34,.006),p(b-.04,h*.55,.006),.006,seam);
    lineBetween(THREE,group,p(q1,.05,.006),p(q1+.19,h*.34,.006),.006,seam);
    lineBetween(THREE,group,p(q2,h*.47,.006),p(q2-.12,h-.025,.006),.006,seam);
    for(let row=1;row<=9;row+=1){
      for(let col=1;col<=11;col+=1){
        const u=a+(b-a)*(col+(row%2)*.24)/12;
        meshBox(THREE,group,p(u,h*row/10,.008),[.008,.008,.008],hole).castShadow=false;
      }
    }
    const normal=face.n;
    const back=(u,y,depth)=>[face.o[0]+face.t[0]*u-normal[0]*depth,y,face.o[2]+face.t[2]*u-normal[2]*depth];
    join(p(a,h),p(b,h),back(b,h,1.07),back(a,h,1.07),deck);
    lineBetween(THREE,group,p(a,h-.016,.012),p(b,h-.016,.012),.026,trim);
  }

  const left=world.faces.slab, middle=world.faces.vertical, wing=world.faces.steep;
  const leftEdge=left.u[0];
  join(facePoint(left,leftEdge,0),[-7.71,0,-7.52],[-7.23,2.9,-7.83],
    facePoint(left,leftEdge,left.h),shoulder);
  polygonMesh(THREE,group,[[-7.23,2.9,-7.83],[-6.92,4.15,-8.20],facePoint(left,leftEdge,left.h)],darkShoulder);
  const mainEnd=middle.u[1];
  const ma=(y)=>facePoint(middle,mainEnd,y);
  const wa=(y)=>facePoint(wing,wing.u[0],y);
  // Keep the bevel behind the two approaches in the inside corner.
  join(ma(0),wa(0),[2.72,2.16,-7.20],ma(2.16),shoulder);
  polygonMesh(THREE,group,[wa(0),wa(2.16),[2.72,2.16,-7.20]],darkShoulder);
  join(ma(2.16),[2.72,2.16,-7.20],[2.91,4.10,-7.42],ma(middle.h),darkShoulder);
  polygonMesh(THREE,group,[wa(2.16),wa(wing.h),[2.91,4.10,-7.42]],shoulder);
  polygonMesh(THREE,group,[wa(2.16),[2.91,4.10,-7.42],[2.72,2.16,-7.20]],shoulder);
  const wEnd=wing.u[1];
  join(facePoint(wing,wEnd,0),[3.35,0,-1.62],[3.37,3.1,-1.9],facePoint(wing,wEnd,wing.h),darkShoulder);

  // Padded mat seams and a continuous timber edge.
  for (const x of [-6.9,-5.0,-3.1,-1.2,.7]) {
    meshBox(THREE,group,[x,.013,-2.68],[.009,.009,8.45],matLine).castShadow=false;
  }
  for (const z of [-5.0,-2.82,-.68,1.43]) {
    meshBox(THREE,group,[-2.59,.014,z],[9.70,.009,.009],matLine).castShadow=false;
  }
  meshBox(THREE,group,[-2.63,.027,1.66],[9.72,.05,.065],plywood);
  meshBox(THREE,group,[-7.5,.025,-2.71],[.047,.05,8.68],plywood);
  meshBox(THREE,group,[-8.02,.24,-1.37],[.65,.48,4.13],rubber);
  meshBox(THREE,group,[-8.02,.48,-1.37],[.68,.058,4.16],plywood);

  graphic(THREE,group,{pos:[-2.61,4.58,-8.49],size:[3.76,.66],
    title:art.brand,subline:art.subline,bg:"#272D31"});
  for(const route of art.routes) {
    const face=world.faces[route.face];
    const yaw=Math.atan2(face.n[0],face.n[2]);
    const start=facePoint(face,route.u,route.startY-.33,.021);
    const top=facePoint(face,route.finishU,Math.min(face.h-.055,route.top+.113),.021);
    graphic(THREE,group,{pos:start,size:[.44,.121],title:route.name,bg:"#2D353A",bar:route.color,route:true,yaw});
    graphic(THREE,group,{pos:top,size:[.30,.102],title:"TOP",bg:"#2D353A",bar:route.color,route:true,yaw});
  }

  scene.background = new THREE.Color("#41494D");
  if (scene.fog && scene.fog.color) scene.fog.color.set("#41494D");
  return group;
}
