import { Group, MeshStandardMaterial } from 'three';
import { Parts, gold, ink, ivory, rubber, steel } from './shapes.ts';

const red = 0xda4550, purple = 0x8647ad, mint = 0x57cfa3;
const kraft = 0xc88b4f, tape = 0xf0cd91, halfPi = Math.PI / 2;
const gloss = new MeshStandardMaterial({ roughness: .24, metalness: .38, flatShading: true });
const haze = new MeshStandardMaterial({ transparent: true, opacity: .31, depthWrite: false, flatShading: true });
const ghost = new MeshStandardMaterial({ transparent: true, opacity: .42, depthWrite: false });
const neon = new MeshStandardMaterial({ emissive: 0xffc340, emissiveIntensity: .65 });

export type GearItem = 'spray' | 'cracker' | 'glue' | 'skunk' | 'pick' | 'box' | 'cash';

export function createGearItem(kind: GearItem): Group {
  const p = new Parts();
  switch (kind) {
    case 'spray':
      p.part('drum', steel, 0,.24,0,.28,.48,.28);
      p.part('drum', purple, 0,.23,0,.285,.37,.285);
      p.part('rock', ivory, 0,.25,.136,.14,.19,.04);
      p.part('taper', steel, 0,.5,0,.26,.08,.26);
      p.box(mint,0,.575,0,.13,.08,.12);
      p.box(ink,0,.58,.062,.047,.039,.012);
      break;
    case 'cracker':
      for (const [x,z] of [[-.1,.07],[.1,.07],[0,-.1]] as const) {
        p.part('drum',red,x,.235,z,.18,.47,.18);
        p.part('drum',gold,x,.12,z,.185,.07,.185);
        p.part('stem',ink,x+.018,.53,z,.034,.14,.034,0,0,-.24);
      }
      break;
    case 'glue':
      p.part('drum',purple,0,.055,0,.18,.11,.18);
      p.part('taper',ivory,0,.17,0,.34,.15,.2,Math.PI);
      p.part('taper',mint,0,.37,0,.36,.31,.22);
      p.box(ivory,0,.54,0,.36,.06,.07);
      p.part('round',ivory,0,.35,.096,.14,.15,.03);
      break;
    case 'skunk':
      p.box(kraft,0,.035,0,.54,.07,.66);
      p.part('round',rubber,0,.21,0,.3,.28,.38);
      p.part('round',ink,0,.26,.18,.23,.22,.21);
      p.part('round',ink,0,.31,-.17,.23,.42,.18,-.34);
      p.part('round',ivory,0,.34,-.16,.093,.37,.18,-.34);
      p.part('round',ivory,0,.33,.07,.08,.09,.35);
      p.box(0xd69893,0,.24,.286,.06,.044,.04);
      for (const x of [-.072,.072]) p.part('round',ivory,x,.292,.249,.036,.034,.034);
      for (const x of [-.24,.24]) {
        p.box(steel,x,.52,0,.032,.04,.63);
        for (const z of [-.3,0,.3]) p.box(steel,x,.28,z,.032,.5,.032);
      }
      for (const z of [-.3,.3]) p.box(steel,0,.52,z,.51,.04,.04);
      break;
    case 'pick':
      p.part('ring',gold,0,.046,-.2,.23,.23,.22,halfPi);
      for (const i of [-1,0,1]) {
        const a = i*.38;
        p.box(ink,.10*Math.sin(a),.053,-.08,.07,.06,.22,a);
        p.box(steel,.29*Math.sin(a),.054,.10-.025*Math.abs(i),.034,.035,.23,a);
        p.box(steel,.36*Math.sin(a)+.03,.054,.21-.03*Math.abs(i),.09,.035,.035,a);
      }
      break;
    case 'box':
      for (let i=0;i<3;i++) p.box(i===1 ? tape : kraft,0,.022+i*.044,0,.62,.044,.4,i*.035);
      p.box(tape,0,.137,0,.1,.012,.39);
      break;
    case 'cash':
      for (let i=0;i<5;i++) p.box(i%2 ? 0x41996d : mint,0,.019+i*.038,0,.59,.038,.32);
      p.box(tape,0,.099,0,.15,.198,.33);
      for (const x of [-.2,.2]) p.part('drum',0x39855d,x,.194,0,.09,.008,.09);
      break;
  }
  return p.finish();
}

export function createBox(): Group {
  const p = new Parts();
  for (const x of [-.58,.58]) p.box(kraft,x,.65,0,.04,1.3,1.2);
  p.box(kraft,0,.65,-.58,1.12,1.3,.04);
  p.box(kraft,0,.455,.58,1.12,.91,.04);
  p.box(kraft,0,1.17,.58,1.12,.26,.04);
  for (const x of [-.44,.44]) p.box(kraft,x,.975,.58,.24,.13,.04);
  p.box(kraft,0,1.27,0,1.14,.055,1.14);
  p.box(tape,0,1.298,0,.19,.004,1.18);
  p.box(tape,0,1.21,.591,.19,.17,.018);
  return p.finish();
}

export function createGate(): { root: Group; set(state: 'next' | 'idle'): void } {
  const root = new Group();
  function arch(active: boolean) {
    const p = new Parts(), accent = active ? gold : steel;
    for (const s of [-1,1]) {
      p.box(ink,s*3.46,.1,0,.48,.2,.75);
      p.box(accent,s*3.46,1.77,0,.26,3.18,.36);
      for (const y of [.6,.99,1.38]) p.box(ink,s*3.46,y,0,.27,.12,.37);
    }
    p.box(accent,0,3.26,0,7.4,.65,.42);
    for (let i=0;i<24;i++) for (let j=0;j<2;j++)
      p.box((i+j)%2 ? ink : ivory,(i-11.5)*.28,3.13+j*.28,0,.28,.28,.43);
    for (let i=0;i<24;i++) for (let j=0;j<2;j++)
      p.box((i+j)%2 ? ink : ivory,(i-11.5)*.28,3.588,(j-.5)*.20,.28,.024,.20);
    return p.finish(active ? undefined : ghost);
  }
  const bright = arch(true), muted = arch(false);
  root.add(bright,muted);
  function set(state: 'next'|'idle') { bright.visible = state==='next'; muted.visible = !bright.visible; }
  set('idle');
  return { root, set };
}

export function createMarket(): Group {
  const p = new Parts();
  p.box(ink,0,.42,.45,2.04,.84,.57);
  p.box(kraft,0,.87,.45,2.2,.12,.69);
  for (const x of [-.99,.99]) p.box(kraft,x,.94,-.63,.1,1.88,.12);
  p.part('box',purple,0,1.94,-.44,2.2,.12,.69,-.12);
  p.part('taper',ink,-.24,.58,-.26,.62,1.16,.55);
  p.part('rock',0x493351,-.24,1.32,-.26,.68,.72,.56);
  p.part('round',ink,-.24,1.31,-.045,.39,.39,.11);
  for (const x of [-.32,-.16]) p.box(gold,x,1.34,.009,.055,.036,.025);
  p.box(ink,.76,1.65,-.15,.04,.48,.04);
  p.part('drum',ink,.76,1.49,-.15,.32,.07,.32);
  p.part('rock',0xf680ff,.76,1.33,-.15,.32,.31,.32);
  for (const x of [-.71,.56]) p.box(tape,x,.99,.47,.32,.12,.24,x*.25);
  return p.finish();
}

export function createVip(): Group {
  const p = new Parts(), body = new Parts(), black = 0x202832, leather = 0xa44639;
  body.box(black,0,.57,0,1.58,.48,3.68);
  body.box(black,0,.86,1.13,1.57,.14,1.34);
  body.box(black,0,.85,-1.47,1.57,.16,.74);
  for (const s of [-1,1]) {
    body.box(black,s*.74,.84,-.32,.11,.19,1.59);
    body.box(gold,s*.789,.71,0,.023,.05,3.52);
    for (const z of [-1.22,1.2]) {
      p.part('drum',rubber,s*.75,.34,z,.68,.19,.68,0,0,halfPi);
      body.part('drum',gold,s*.846,.34,z,.38,.012,.38,0,0,halfPi);
    }
    p.box(leather,s*.34,.84,-.36,.51,.12,.56);
    p.part('box',leather,s*.34,1,-.64,.52,.45,.12,-.14);
    p.box(ivory,s*.58,.68,1.845,.32,.14,.038);
    p.box(red,s*.59,.7,-1.845,.32,.1,.038);
  }
  body.part('box',0x69979e,0,1.12,.44,1.36,.46,.075,-.32);
  body.box(gold,0,1.34,.37,1.4,.046,.09);
  body.box(gold,0,.49,1.84,1.53,.1,.12);
  body.box(gold,0,.49,-1.84,1.53,.1,.12);
  body.part('rock',gold,0,1.01,1.55,.14,.19,.14);
  p.part('ring',ink,-.34,1,.15,.27,.24,.18,-.5);
  const root = body.finish(gloss);
  root.add(p.finish());
  return root;
}

export function createWeapon(kind: 'paint' | 'magnet' | 'nails'): Group {
  const p = new Parts();
  if (kind === 'paint') {
    p.box(ink,0,1.18,.97,.45,.16,.51);
    p.part('drum',purple,0,1.36,1.29,.34,.97,.34,halfPi);
    p.part('drum',mint,0,1.36,1.79,.41,.13,.41,halfPi);
    p.part('drum',ink,0,1.36,1.86,.24,.02,.24,halfPi);
    p.part('round',mint,0,1.57,.96,.46,.39,.45);
  } else if (kind === 'magnet') {
    p.box(ink,0,.62,1.81,.38,.17,.4);
    p.box(red,0,.65,1.95,.87,.24,.22);
    for (const s of [-1,1]) {
      p.box(red,s*.35,.65,2.1,.2,.24,.39,s*.09);
      p.box(steel,s*.37,.65,2.34,.2,.24,.15,s*.09);
    }
  } else {
    p.box(ink,0,1.07,-1.4,.85,.08,.56);
    for (const s of [-1,1]) {
      p.box(kraft,s*.405,1.21,-1.4,.055,.27,.54);
      p.box(kraft,0,1.21,-1.4+s*.25,.83,.27,.055);
    }
    for (let i=0;i<7;i++) {
      const x=(i%4-1.5)*.17, z=-1.52+Math.floor(i/4)*.21;
      p.part('drum',steel,x,1.29,z,.036,.34,.036,0,0,.17);
      p.part('drum',ivory,x-.029,1.46,z,.105,.032,.105,0,0,.17);
    }
  }
  return p.finish();
}

export function createArmor(): Group {
  const p = new Parts();
  for (const s of [-1,1]) {
    p.box(steel,s*.55,.6,-.38,.075,.46,1.16);
    for (const z of [-.84,-.38,.08]) p.box(ink,s*.59,.73,z,.02,.06,.06);
    p.part('box',steel,s*.47,.66,1.88,.09,.65,.09,-.25);
    p.box(ink,s*.25,.47,1.8,.11,.11,.36);
  }
  for (const y of [.45,.85]) p.box(steel,0,y,1.88-(y-.66)*.25,1.18,.1,.11);
  return p.finish();
}

export function createToolStars(level: number): Group {
  const p = new Parts();
  const count = level >= 3 ? 3 : level >= 2 ? 2 : 0;
  for (let i=0;i<count;i++) {
    const a = i*2*Math.PI/count+.4;
    p.part('ring',gold,.4*Math.sin(a),.18,.4*Math.cos(a),.2,.2,.17,halfPi);
  }
  return p.finish();
}

export interface GarageExtras {
  root: Group;
  set(s: { bays: number; queue: number; sign: boolean; siren: boolean; generator: boolean; safe: number; dark: boolean }, time: number): void;
  /** Сервис стоит к камере спиной: высокая вывеска закрыла бы игрока. */
  face(away: boolean): void;
}

export function createGarageExtras(color: number): GarageExtras {
  const root = new Group();
  function feature(draw: (p: Parts) => void, material?: MeshStandardMaterial) {
    const p = new Parts();
    draw(p);
    const group = p.finish(material);
    group.visible = false;
    root.add(group);
    return group;
  }
  const bay = feature(p => {
    p.box(0x70685a,.25,.065,-1,3.15,.03,5.2);
    for (const s of [-1,1]) {
      p.box(color,.25+s*1.4,.098,-1,.12,.028,4.9);
      const rail=.25+s*.77;
      // A lowered inspection lift. Its open deck exposes the linkage from above.
      p.box(ink,rail,.105,-1,.59,.045,3.54);
      for (const side of [-1,1]) {
        p.part('box',steel,rail,.202,-1,.09,.07,2.1,side*.071,side*.18);
        p.box(gold,rail+side*.24,.29,-1,.105,.075,3.39);
      }
      for (let k=-3;k<=3;k++)
        p.box(rubber,rail,.295,-1+k*.47,.39,.066,.15);
      for (const end of [-1,1])
        p.part('box',gold,rail,.195,-1+end*2,.59,.065,.66,end*.32);
    }
    for (const dz of [-.91,.91]) p.box(steel,.25,.19,-1+dz,1.51,.13,.14);
  });
  const queue = feature(p => {
    for (const s of [-1,1]) p.box(0xd0ae80,-8+s*1.26,.025,8.3,.13,.05,3.25);
  });
  const sign = feature(p => {
    for (const x of [-2,2]) p.box(steel,x,3.24,-5.2,.12,1.28,.14);
    p.box(ink,0,3.89,-5.2,5.2,1.13,.23);
    for (const y of [3.4,4.38]) p.box(color,0,y,-5.2,5.23,.08,.28);
  });
  const lettering = feature(p => {
    // A winged spanner, readable from both sides of the garage.
    p.box(ivory,0,3.9,-5.2,1.18,.17,.27);
    p.part('ring',gold,-.69,3.9,-5.2,.39,.39,1);
    for (const s of [-1,1]) {
      p.part('box',gold,.66,3.9+s*.12,-5.2,.4,.14,.28,0,0,s*.48);
      for (let i=0;i<2;i++) p.box(ivory,s*1.68,3.8+i*.23,-5.2,.74+i*.24,.08,.28);
    }
  },neon);
  const siren = feature(p => {
    p.box(ink,7.92,.98,5.2,.45,.2,.42);
    p.part('taper',red,7.92,1.29,5.2,.38,.44,.38);
  });
  const flash = feature(p => p.part('round',0xffb76a,7.92,1.35,5.2,.41,.3,.41),neon);
  const generator = feature(p => {
    p.box(ink,-9.6,.09,-1.6,1,.18,.8);
    p.box(color,-9.69,.39,-1.6,.64,.48,.67);
    p.part('drum',steel,-9.26,.39,-1.6,.41,.24,.41,0,0,halfPi);
    for (let i=0;i<4;i++) p.box(ink,-9.89+i*.13,.43,-1.256,.055,.23,.032);
    p.part('drum',gold,-9.77,.66,-1.6,.14,.07,.14);
  });
  const safe = feature(p => {
    for (const s of [-1,1]) {
      p.box(gold,-7.4+s*.39,1.188,4.34,.15,.035,.87);
      p.box(gold,-7.4+s*.39,.69,3.844,.15,.93,.039);
    }
  });
  const outage = feature(p => {
    p.box(ink,-8.705,1.34,-4,.04,.16,.21);
    p.part('round',0x943038,-8.736,1.34,-4,.07,.12,.14);
  });
  return { root, face(away) { sign.position.y = lettering.position.y = away ? -2.6 : 0; }, set(s,time) {
    bay.visible = s.bays>2;
    queue.visible = s.queue>3;
    sign.visible = lettering.visible = s.sign;
    siren.visible = s.siren;
    flash.visible = s.siren && Math.sin(time*8)>0;
    generator.visible = s.generator;
    safe.visible = s.safe>0;
    outage.visible = s.dark;
  }};
}

export function createSkunkCloud(): { root: Group; animate(time: number): void } {
  const p = new Parts();
  p.part('rock',0xb3ce42,0,3.3,0,4.9,1.66,4.9);
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    p.part('rock',i%2 ? 0x9acf52 : 0x788e30,2.55*Math.cos(a),3.12+.34*Math.sin(3*a),
      2.55*Math.sin(a),2.85,1.6,2.85,0,a);
  }
  const smoke = p.finish(haze), root = new Group();
  for (const mesh of smoke.children) mesh.castShadow = false;
  root.add(smoke);
  return { root, animate(time) {
    smoke.rotation.y = time*.14;
    smoke.position.y = .16*Math.sin(time*1.4);
  }};
}

export function createNails(): Group {
  const p = new Parts();
  for (let i=0;i<18;i++) {
    const a=i*2.4, r=.95*Math.sqrt(i/17), turn=i*1.73;
    const x=r*Math.cos(a), z=r*Math.sin(a);
    p.box(steel,x,.04,z,.037,.039,.28,turn);
    p.box(ivory,x+.14*Math.sin(turn),.044,z+.14*Math.cos(turn),.112,.077,.034,turn);
  }
  return p.finish();
}

export function createHandcuffs(): Group {
  const p = new Parts();
  for (const s of [-1,1]) {
    p.part('ring',steel,s*.36,.91,.03,.35,.37,.24,halfPi);
    p.box(ink,s*.24,.92,.17,.145,.09,.12);
  }
  for (let i=-2;i<=2;i++)
    p.part('ring',i%2 ? ink : steel,i*.083,.88+.009*i*i,.18,.15,.1,.16,i%2 ? halfPi : .23);
  return p.finish();
}
