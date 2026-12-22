import type { MapDef } from '../../shared/map-types.ts';
import { type FixtureRect, noise, toLocal, vergeDistance } from '../../shared/map.ts';
import type { WorldModel } from './types.ts';
import { Parts, gold, ink, ivory, rubber, steel } from './shapes.ts';
import { meadowMaterial, woodlandMaterial } from './terrain.ts';

export const GARAGE_COLORS = [0x00b8cf, 0xff592c, 0x9c44ed, 0x63b525, 0xffc414, 0xff6cb4, 0x2f62e8, 0xe9ede4];
const bark = 0x743c20, wood = 0xc47632, endgrain = 0xeaae60;

function tree(t: Parts, x: number, z: number, pine: boolean, diameter: number) {
  const i = Math.round(x*10), j = Math.round(z*10);
  const a = noise(i,j,7)*Math.PI*2, h = 4+3*noise(i,j,8);
  const crown = 2.65 + noise(i,j,9)*1.25;
  t.part('stem', pine ? bark : 0xe6d7b6, x,h*.24,z,diameter,h*.48,diameter);
  if (pine) {
    t.part('needle', 0x095748,x,h*.53,z,crown,h*.57,crown,0,a);
    t.part('needle', 0x177853,x,h*.765,z,crown*.78,h*.47,crown*.78,0,a+.36);
  } else {
    const autumn = noise(i,j,11);
    const lower = autumn < .08 ? 0xb73620 : autumn < .21 ? 0xce6b13 : autumn < .43 ? 0xa39a15 : 0x529320;
    const upper = autumn < .08 ? 0xed4921 : autumn < .21 ? 0xff941a : autumn < .43 ? 0xe9c72c : 0x9ac92f;
    t.part('leaf', lower,x,h*.57,z,crown,h*.45,crown,0,a);
    t.part('leaf', upper,
      x+.28*Math.sin(a),h*.81,z+.28*Math.cos(a),crown*.86,h*.39,crown*.86,0,a+.37);
  }
}

const blossoms = [0xff3938,0xffcf21,0xb644ed,0x45bcff];

function meadowDetails(p: Parts, map: MapDef) {
  const size=map.radius;
  for (let i=0; i<size; i++) for (let j=0; j<size; j++) {
    const x=2*i-size+2*noise(i,j,41), z=2*j-size+2*noise(i,j,42);
    if (Math.hypot(x,z) > size+1) continue;
    const edge=vergeDistance(map,x,z);
    if (edge < .65) continue;
    const near=map.garages.map(g=>toLocal({x,z},g.floor)).find(l=>Math.abs(l.x)<15 && Math.abs(l.z)<16);
    if (near && Math.abs(near.x)<9 && Math.abs(near.z)<6) continue;
    const a=6.28*noise(i,j,43), roll=noise(i,j,44);
    // Gravel is decorative, including at the approach lanes outside the workshops.
    if (edge < 1.65) {
      for (let k=0;k<3;k++) {
        const size=.14+.25*noise(i,j,45+k);
        p.part('leaf',k===0 ? 0x8c7662 : 0xa49772,x+.32*Math.cos(a+k), .012,
          z+.32*Math.sin(a+k),size,.018,size*.84,0,a+k);
      }
      continue;
    }
    // Здесь разворачиваются клиенты.
    if (near && near.z>-1) continue;
    if (roll < .58) {
      p.part('tuft',roll<.28 ? 0x4c9d32 : 0x80b934,x,.009,z,.8,.32+.24*roll,.8,0,a);
    } else if (roll < .71) {
      // A fern rosette with long, outward-leaning fronds.
      for (let k=0;k<6;k++) {
        const angle=a+k*1.05;
        p.part('frond',k%2 ? 0x268348 : 0x62a53a,x,.018,z,1,1.12,.84,0,angle);
      }
    } else if (roll < .79) {
      const petal=blossoms[Math.floor(noise(i,j,49)*4)]!;
      for (let k=0;k<4;k++) {
        const dx=.43*Math.cos(a+2*k), dz=.43*Math.sin(a+2*k), h=.23+.14*noise(i,j,51+k);
        p.part('needle',0x32743a,x+dx,h/2,z+dz,.075,h,.075);
        p.part('leaf',petal,x+dx,h,z+dz,.24,.13,.24,0,a);
      }
    } else if (roll < .86) {
      p.box(bark,x,.013,z,.068,.018,.88,a);
      p.box(bark,x+.15*Math.cos(a),.024,z-.15*Math.sin(a),.052,.012,.42,a+.87);
      p.part('leaf',0xc29d27,x+.28,.048,z+.18,.15,.07,.3,0,a);
    } else if (roll > .95) {
      p.part('tuft',0x368133,x,.012,z,1.22,.58,1.22,0,a);
    }
  }
}

function undergrowth(p: Parts, x: number, z: number, seed: number) {
  const a = noise(seed,2,4)*2*Math.PI;
  for (let k=0; k<3; k++) {
    const dx=Math.cos(a+k*2.1), dz=Math.sin(a+k*2.1);
    p.part('tuft', k===0 ? 0x267d42 : 0x63a72e,x+.34*dx,.012,z+.34*dz,.94,.52,.93,0,a+k);
  }
}

// Everything along this wall fits between its inner face and the bay approaches.
function dressBackWall(p: Parts, lamps: Parts, face: number, color: number) {
  const panel = -4.85;
  p.box(ink,panel,.98,face,3.35,1.08,.08);
  p.box(0xc49359,panel,.98,face+.05,3.17,.92,.035);
  for (const [i,dx] of [-1.14,-.59,.04,.68,1.18].entries()) {
    const x=panel+dx, z=face+.09;
    p.box(ink,x,.93,z,.084,.53,.04);
    if (i%2===0) {
      p.box(ink,x,1.16,z,.29,.12,.04);
      for (const side of [-1,1]) p.box(ink,x+side*.11,1.25,z,.073,.15,.04);
    } else {
      p.box(ink,x,1.21,z,.42,.18,.06);
      p.box(color,x,.73,z+.025,.12,.18,.047);
    }
  }
  // Two enamel posters: a rally checker and a winged wheel.
  for (const [i,x] of [3.7,5.45].entries()) {
    p.box(ivory,x,1,face,1.45,1.14,.08);
    p.box(i ? 0xb83f29 : color,x,1.04,face+.05,1.29,.89,.036);
    if (i) {
      p.box(ivory,x,1.1,face+.08,1.03,.12,.036);
      p.part('ring',ink,x,1.07,face+.12,.54,.54,.32);
    } else {
      for (let col=0;col<4;col++) for (let row=0;row<2;row++)
        p.box((col+row)%2 ? ivory : ink,x+(col-1.5)*.24,.98+row*.24,face+.08,.24,.24,.03);
    }
  }
  for (const x of [-3.5,.25,4]) {
    p.box(ink,x,1.86,face,.15,.45,.17);
    p.box(ink,x,2.04,face+.19,1.54,.18,.44);
    lamps.box(0xffdf8b,x,2.015,face+.41,1.31,.1,.06);
  }
  for (let k=0;k<3;k++)
    p.part('ring',rubber,7.44,.15+k*.20,face+.23,.68,.68,.78,Math.PI/2);
  p.part('drum',0xba4c32,6.65,.43,face+.23,.59,.78,.59);
  for (const y of [.23,.65,.83]) p.part('drum',steel,6.65,y,face+.23,.60,.05,.60);
}

/** Стена или стойка сервиса. Всё рисуется в осях сервиса: задняя стена на севере, улица на юге. */
function workshop(p: Parts, roofParts: Parts, lamps: Parts, map: MapDef, r: FixtureRect) {
  const id = r.garage!, floor = map.garages[id]!.floor, {x,z} = toLocal(r,floor), {w,d} = r, color = GARAGE_COLORS[id]!;
  p.frame(floor);
  if (r.fixture === 'rack') {
    p.box(bark,x,.48,z,w,.96,d);
    p.box(color,-7,1.02,z,1.06,.12,d+.06);
    return;
  }
  const backWall = z < -5;
  // Stagger crossing caps at the corners so their upper faces never coincide.
  const lengthwise = w>d;
  const h = backWall ? 1.65 : lengthwise ? .81 : .78;
  p.box(wood,x,h/2,z,w,h,d);
  p.box(color,x,h+.065,z,w+.024,.13,lengthwise ? d+.024 : d-.04);
  if (backWall) {
    lamps.frame(floor);
    dressBackWall(p,lamps,z+d/2+.03,color);
    for (const dx of [-2.7,2.7]) p.box(bark,x+dx,1.53,z,.24,2.96,.28);
    // Вывеска южных сервисов стоит между камерой и игроком.
    const top = floor.z > -map.ring*.5 ? roofParts : p;
    top.frame(floor);
    top.box(color,x,2.53,z,5.75,.65,.31);
    // The sign and awning stay over the back wall, clear of the repair bays.
    top.part('box',0x63533f,x,2.99,z+.25,6.12,.15,1.28,.17);
    for (let k=0;k<=id;k++) top.box(ivory,x+(k-id/2)*.44,2.54,z+.18,.22,.41,.055);
  }
  if (!lengthwise) {
    const inside=x-Math.sign(x)*(w/2+.08);
    p.box(rubber,inside,.45,z,.17,.24,Math.min(2,d-.5));
    for (const dz of [-.65,.65]) p.box(gold,inside,.45,z+dz,.18,.25,.13);
  }
  for (const s of [-1,1]) {
    const px=x+(lengthwise ? s*(w/2-.28) : 0), pz=z+(lengthwise ? 0 : s*(d/2-.28));
    p.box(bark,px,h*.49,pz,.47,h*.98,.47);
  }
}

// roofParts: детали, которые становятся прозрачными, когда закрывают игрока.
function tradingPost(p: Parts, roofParts: Parts, lamps: Parts, r: FixtureRect) {
  const {x,z,w,d}=r;
  p.box(wood,x,1.15,z,w,2.3,d);
  const roof = 0x286a65;
  for (const s of [-1,1]) {
    p.box(ink,x,1.49,z+s*(d/2+.03),w-1.1,1.15,.12);
    p.box(endgrain,x,.96,z+s*(d/2+.15),w-.7,.15,.46);
    for (let k=-2; k<=2; k++) {
      const px=x+k*1.14, pz=z+s*(d/2+.14);
      p.box(k%2===0 ? bark : wood,px,1.18,pz,.97,.29,.26);
      for (const y of [1.08,1.29]) p.box(endgrain,px,y,pz+s*.14,.97,.07,.045);
      for (const side of [-1,1]) p.box(wood,px+side*.39,1.18,pz+s*.17,.08,.28,.05);
      if (k%2===0) {
        for (const dx of [-.24,.15]) {
          p.box(k===0 ? 0xc84429 : 0x528a76,px+dx,1.55,pz,.31,.47,.23);
          p.box(ivory,px+dx,1.55,pz+s*.12,.21,.17,.025);
          p.box(gold,px+dx-.06,1.82,pz,.11,.08,.15);
        }
      } else {
        p.part('ring',rubber,px,1.62,pz,.66,.66,.55);
        p.part('ring',steel,px,1.62,pz,.37,.37,.59);
      }
    }
    // A drooping cable with alternating bulbs and folded racing pennants.
    const wireZ=z+s*(d/2+.37);
    for (const side of [-1,1])
      roofParts.box(ink,x+side*3.94,2.52,z+s*2.71,.075,.09,.40);
    for (let i=-3;i<=3;i++) {
      const px=x+i*1.14, y=2.27+.019*i*i;
      roofParts.part('box',ink,px,y,wireZ,1.15,.044,.05,0,0,.034*i);
      roofParts.box(ink,px,y-.095,wireZ,.07,.18,.075);
      lamps.part('drum',i%2 ? 0xffc45a : ivory,px,y-.21,wireZ,.16,.18,.16);
      roofParts.part('needle',GARAGE_COLORS[i+3]!,px+.38,y-.16,wireZ,.35,.32,.08,0,0,Math.PI);
    }
    roofParts.part('box',roof,x,2.78,z+s*1.33,w+.88,.18,2.88,s*.23);
  }
  roofParts.box(bark,x,3.18,z,w+.94,.23,.38);
  roofParts.box(0x224c48,x,3.87,z,2.45,1.39,.31);
  for (const s of [-1,1]) {
    const face=z+s*.19;
    roofParts.part('ring',gold,x,3.9,face,1,1,.46);
    for (let k=0;k<8;k++) {
      const a=k*Math.PI/4;
      roofParts.part('box',gold,x+.49*Math.sin(a),3.9+.49*Math.cos(a),face,.17,.2,.1,0,0,-a);
    }
  }
}

/** Однорукий бандит. Экран смотрит на юг, к камере, рычаг с внешней стороны. */
function slotMachine(p: Parts, x: number, z: number, side: number) {
  const red = 0xd9385e, pink = 0xff6cb4;
  p.frame({ x, z });
  p.box(ink,0,.12,0,1.7,.24,1.2);
  p.box(red,0,.72,0,1.56,1,1.04);
  p.box(gold,0,1.25,.1,1.66,.12,1.2);
  p.box(red,0,1.75,-.12,1.56,.95,.8);
  p.box(ink,0,1.76,.29,1.3,.66,.06);
  for (const [k,color] of [steel,gold,pink].entries()) {
    p.box(0xfff0cc,(k-1)*.41,1.76,.33,.34,.52,.05);
    p.part('round',color,(k-1)*.41,1.76,.36,.24,.24,.1);
  }
  p.box(ink,0,.62,.54,.8,.24,.06);
  p.box(gold,0,2.32,-.12,1.7,.2,.94);
  p.part('ring',gold,0,2.8,-.12,1.05,1.05,.7);
  p.part('round',pink,0,2.8,-.12,.5,.5,.4);
  for (const s of [-1,1]) for (const y of [1.45,1.75,2.05]) p.part('round',0xffe27a,s*.72,y,.3,.12,.12,.1);
  p.box(steel,side*.88,1.5,0,.14,.14,.14);
  p.box(steel,side*.94,1.85,0,.08,.75,.08);
  p.part('round',0xffe27a,side*.94,2.28,0,.27,.27,.27);
  p.frame();
}

function streetMachine(p: Parts, r: FixtureRect) {
  p.frame(r);
  if (r.fixture === 'bank') {
    const green = 0x58ef93;
    p.box(ink,0,.62,0,1.2,1.24,.9);
    p.box(steel,0,1.49,-.13,1.12,.64,.59);
    p.box(ink,0,1.48,.18,.88,.48,.06);
    p.box(0x66daca,0,1.48,.222,.73,.34,.025);
    p.box(steel,0,1.23,.29,.88,.09,.31);
    for (const x of [-.14,0,.14]) p.box(ink,x,1.283,.32,.09,.02,.08);
    p.box(steel,0,.87,.448,.62,.13,.025);
    p.box(ink,0,.88,.467,.49,.044,.02);
    p.box(0x24583e,0,2.1,-.12,.82,.6,.23);
    for (const y of [1.94,2.1,2.26]) p.box(green,0,y,.009,.35,.055,.05);
    p.box(green,-.15,2.18,.009,.055,.16,.05);
    p.box(green,.15,2.02,.009,.055,.16,.05);
    p.box(green,0,2.1,.033,.042,.46,.02);
    return;
  }
  const red = 0xc53541;
  p.box(ink,0,.06,0,1.1,.12,.9);
  p.box(red,0,1.06,-.39,.99,2,.1);
  for (const x of [-.46,.46]) {
    p.box(red,x,1.08,.36,.1,2,.12);
    p.box(red,x,.37,0,.1,.54,.73);
  }
  p.box(red,0,2.06,0,1.1,.24,.9);
  p.part('cabin',red,0,2.24,0,1.08,.16,.88);
  p.box(ivory,0,2.06,.454,.79,.11,.025);
  p.box(steel,0,1.23,-.19,.67,.91,.26);
  for (const y of [1.07,1.19,1.31]) p.box(ink,.12,y,-.047,.18,.055,.035);
  p.part('box',rubber,-.17,1.41,.03,.105,.43,.12,0,0,-.16);
  for (const s of [-1,1]) p.box(ink,-.17+s*.034,1.41+s*.2,.06,.22,.14,.16);
}

function securityFixture(p: Parts, r: FixtureRect) {
  p.frame(r);
  if (r.fixture === 'safe') {
    p.box(ink,0,.1,0,.98,.2,.85);
    p.box(0x627889,0,.64,.04,1.1,1.08,.88);
    p.box(GARAGE_COLORS[r.garage!]!,0,.64,-.402,1.02,.96,.04);
    p.box(steel,0,.64,-.433,.91,.84,.042);
    p.part('ring',ink,0,.65,-.473,.43,.43,.15);
    p.box(ink,0,.65,-.47,.36,.053,.04);
    for (const y of [.36,.92]) p.box(ink,.42,y,-.448,.095,.15,.07);
  } else {
    p.box(ink,0,1,0,.26,1,.9);
    p.box(0xf6c437,-.13,1,0,.04,.9,.81);
    p.part('box',ink,-.152,1.12,.04,.012,.33,.09,-.55);
    p.box(ink,-.152,1,0,.012,.074,.21);
    p.part('box',ink,-.152,.89,-.04,.012,.31,.09,-.55);
  }
}

export function createWorld(map: MapDef): WorldModel {
  const p=new Parts(), trees=new Parts(), lamps=new Parts(), ground=new Parts(), parts=[p,trees,lamps];
  ground.box(0xffffff,0,-.14,0,2*map.radius+90,.28,2*map.radius+90);
  const root=ground.finish(meadowMaterial(map));
  root.children[0]!.castShadow=false;
  meadowDetails(p,map);
  for (const [i,g] of map.garages.entries()) {
    const f=g.floor, color=GARAGE_COLORS[i]!;
    p.frame(f);
    for (let k=0;k<16;k++)
      p.box(k%3===0 ? 0xaa642f : 0xbf803e,k-7.5,.025,0,.986,.05,f.d);
    for (const at of g.bays.slice(0,2)) {
      const bay=toLocal(at,f);
      p.box(0x70685a,bay.x,.065,bay.z,3.15,.03,5.2);
      for (const s of [-1,1]) p.box(color,bay.x+s*1.4,.098,bay.z,.12,.028,4.9);
    }
    p.box(rubber,0,.062,4.36,2.75,.024,1.12);
    for (let k=-3;k<=3;k++) p.box(0x536061,k*.33,.079,4.36,.06,.008,.88);
    for (const [dx,dz,size] of [[-5.67,1.49,.94],[-6.14,1.84,.31],[2.5,2.05,.52]] as const)
      p.part('drum',0x604e40,dx,.055,dz,size,.007,size*.66,0,.48);
    p.box(color,0,.1,5.2,5.5,.14,.49);
    for (const q of g.queue.slice(0,3)) for (const s of [-1,1])
      p.box(0xd0ae80,toLocal(q,f).x+s*1.26,.025,8.3,.13,.05,3.25);
  }
  // Painted direction arrows at the mouths of the plaza paths.
  for (const [i,g] of map.garages.entries()) {
    p.frame({x:0,z:0,turn:g.floor.turn});
    const z=-10.7;
    p.box(ink,0,.014,z,1.28,.022,1.85);
    p.box(GARAGE_COLORS[i]!,0,.032,z+.18,.32,.012,1.05);
    for (const side of [-1,1])
      p.box(ivory,side*.19,.043,z-.28,.19,.01,.68,side*.68);
  }
  for (const [i,rect] of map.colliders.entries()) {
    // Деталь рисуется в своих осях, поэтому поворачивается вместе с сектором карты.
    const r=rect as FixtureRect, {w,d}=r, turned=r.fixture==='log' || r.fixture==='lantern';
    const x=turned ? 0 : r.x, z=turned ? 0 : r.z;
    for (const q of parts) q.frame(turned ? r : undefined);
    switch (r.fixture) {
      case 'wall': case 'rack': workshop(p,trees,lamps,map,r); break;
      case 'shop': tradingPost(p,trees,lamps,r); break;
      case 'bank': case 'phone': streetMachine(p,r); break;
      case 'safe': case 'fuse': securityFixture(p,r); break;
      case 'slot': slotMachine(p,x,z,r.side ?? 1); break;
      case 'pine': case 'birch':
        tree(trees,x,z,r.fixture==='pine',w);
        undergrowth(p,x+Math.sign(x)*1.03,z,i);
        break;
      case 'stump':
        p.part('stem',bark,x,.26,z,w,.52,d);
        p.part('drum',endgrain,x,.53,z,w*.8,.04,d*.8);
        for (const dx of [-.14,.095]) {
          p.part('stem',ivory,x+dx,.61,z+.08,.07,.14,.07);
          p.part('taper',0xcc4a2d,x+dx,.70,z+.08,.19,.075,.19);
        }
        break;
      case 'boulder': {
        const h=w*.77, angle=noise(i,0,33)*6.28;
        p.part('rock',0x657378,x,h*.34,z,w,h,d,0,.13);
        p.part('leaf',0x839246,x-.12*w,h*.65,z+.06*d,.65*w,.27*h,.67*d,0,angle);
        for (let k=0;k<4;k++) {
          const a=angle+k*1.78, size=.26+.43*noise(i,k,34);
          p.part('rock',k%2 ? 0x85867b : 0x657279,x+Math.cos(a)*(w*.48+.26),
             .012,z+Math.sin(a)*(d*.48+.26),size,.018,size*.85,0,a);
        }
        break;
      }
      case 'lantern': {
        const side=r.side ?? 1, bulb=x-side*.52;
        const garage=map.garages.find(g=>{
          const local=toLocal(r,g.floor);
          return Math.abs(local.x-2.5)<.01 && Math.abs(local.z-16.5)<.01;
        });
        if (garage) {
          trees.box(ivory,x,1.91,z,1.04,.4,.14);
          trees.box(GARAGE_COLORS[map.garages.indexOf(garage)]!,x,1.91,z,.92,.28,.16);
          for (const side of [-1,1])
            trees.part('box',ink,x+side*.075,1.91,z,.075,.21,.18,0,0,-side*.7);
        }
        trees.box(wood,x,1.64,z,w,3.28,d);
        trees.box(bark,x-side*.21,3.22,z,.91,.16,.22);
        trees.part('box',wood,x-side*.23,2.96,z,.13,.63,.14,0,0,side*.70);
        trees.part('taper',ink,bulb,3.03,z,.51,.19,.51);
        lamps.part('drum',0xffda73,bulb,2.73,z,.36,.43,.36);
        trees.part('drum',ink,bulb,2.48,z,.42,.09,.42);
        break;
      }
      case 'log':
        p.part('stem',bark,x,.32,z,d,w,d,0,0,Math.PI/2);
        for (const s of [-1,1]) p.part('drum',endgrain,x+s*(w/2+.01),.32,z,d*.77,.035,d*.77,0,0,Math.PI/2);
        break;
      case 'scrap':
        p.part('rock',0x685247,x,.24,z,2.72,.87,2.58,0,.25);
        p.part('box',0xb35e3a,x-.29,.68,z-.17,1.81,.32,1.02,.16,-.23,-.19);
        p.part('cabin',0x667c80,x-.25,.98,z-.25,1.35,.61,.92,.1,-.22,-.16);
        p.part('ring',rubber,x+.75,.59,z+.55,.99,.99,1.2,.73,.46,-.38);
        p.part('ring',steel,x+.75,.59,z+.6,.63,.63,1.22,.73,.46,-.38);
        p.part('drum',0x99512f,x-.86,.4,z+.62,.57,.97,.57,1.12,0,-.3);
        for (const dx of [.46,.73,.98])
          p.part('stem',steel,x+dx,.58,z-.58,.19,1.23,.19,.8,0,-.25);
        p.part('box',0x4f706b,x-.38,1.25,z-.24,1.33,.12,.81,.21,-.19,-.32);
        break;
      case 'fire':
        for (let k=0;k<8;k++) {
          const a=k*Math.PI/4;
          p.part('rock',0x787c70,x+.5*Math.cos(a),.12,z+.5*Math.sin(a),.32,.29,.35,0,a);
        }
        p.part('needle',0xda6331,x,.28,z,.69,.56,.67);
        p.part('needle',gold,x+.06,.45,z,.34,.43,.34,0,.3,.2);
        break;
    }
  }
  // Continue the forest beyond the far ground intersection at 21:9.
  for (const q of parts) q.frame();
  const rows=Math.ceil((map.radius+38)/4.4);
  for (let i=-rows;i<=rows;i++) for (let j=-rows;j<=rows;j++) {
    const x=i*4.4+(noise(i,j,5)-.5)*2.6, z=j*4.4+(noise(i,j,6)-.5)*2.6, r=Math.hypot(x,z);
    if (r<map.radius+1.6 || r>map.radius+38 || (r<map.radius+14 && vergeDistance(map,x,z)<1.4)) continue;
    tree(trees,x,z,noise(i,j,10)<.62,.65);
  }
  const foliage=woodlandMaterial();
  const glass=woodlandMaterial(foliage.player,foliage.camera).mat;
  glass.emissive.setHex(0xffaf39);
  glass.emissiveIntensity=.9;
  root.add(p.finish(),trees.finish(foliage.mat),lamps.finish(glass));
  return { root, setFocus(player,camera) {
    foliage.player.copy(player);
    foliage.camera.copy(camera);
  }};
}
