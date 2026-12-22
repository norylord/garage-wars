import { Group, MeshStandardMaterial } from 'three';
import type { CarKind, CharacterModel, ItemKind, ToolKind } from './types.ts';
import { GARAGE_COLORS } from './world.ts';
import { Parts, gold, ink, ivory, rubber, steel } from './shapes.ts';

export function createCar(kind: CarKind) {
  const p = new Parts();
  const pickup = kind === 'pickup', hatch = kind === 'hatchback';
  const paint = pickup ? 0xf1a12e : hatch ? 0x6bbfa7 : kind === 'police' ? 0x2f5fd0 : 0xe36358;
  p.box(rubber, 0, .35, 0, 1.48, .22, 3.46);
  p.box(paint, 0, .62, 0, 1.64, .48, 3.67);
  for (const z of [-1.83, 1.83]) p.box(steel, 0, .46, z, 1.65, .18, .13);
  for (const x of [-.8, .8]) for (const z of [-1.13, 1.15]) {
    const sign = Math.sign(x);
    p.part('drum', rubber, x, .36, z, .72, .23, .72, 0, 0, Math.PI/2);
    p.part('drum', ivory, x + sign*.125, .36, z, .38, .06, .38, 0, 0, Math.PI/2);
    p.part('drum', ink, x + sign*.159, .36, z, .15, .02, .15, 0, 0, Math.PI/2);
  }
  const cz = pickup ? .28 : hatch ? -.34 : -.16;
  const length = pickup ? 1.36 : hatch ? 2.45 : 1.99;
  p.part('cabin', 0x365568, 0, 1.17, cz, 1.58, .66, length);
  p.box(paint, 0, 1.52, cz, 1.12, .09, length*.69);
  p.box(paint, 0, .88, 1.32, 1.52, .08, .9);
  for (const x of [-.59, .59]) {
    p.box(ivory, x, .72, 1.844, .36, .19, .035);
    p.box(0xd52f42, x, .7, -1.844, .35, .15, .035);
    p.box(steel, x*1.41, 1.01, cz+length*.29, .21, .14, .21);
  }
  p.box(ink, 0, .66, 1.845, .59, .13, .04);
  if (pickup) {
    p.box(ink, 0, .867, -1.13, 1.39, .03, 1.28);
    for (const x of [-.76, .76]) p.box(paint, x, .98, -1.13, .12, .28, 1.37);
    p.box(paint, 0, .98, -1.77, 1.54, .28, .12);
    for (const x of [-.44, 0, .44]) p.box(steel, x, .9, -1.13, .055, .025, 1.14);
  } else if (hatch) {
    for (const x of [-.43, .43]) p.box(ink, x, 1.61, cz, .06, .12, 1.46);
    for (const dz of [-.42, .42]) p.box(steel, 0, 1.66, cz+dz, 1.06, .07, .09);
  } else {
    for (const x of [-.19, .19]) {
      p.box(ivory, x, 1.57, cz, .15, .012, length*.68);
      p.box(ivory, x, .928, 1.32, .15, .012, .89);
    }
  }
  return p.finish();
}

export function createTool(kind: ToolKind) {
  const p = new Parts();
  if (kind === 'wrench') {
    p.box(steel, 0, .07, -.05, .095, .09, .53);
    p.box(ink, 0, .07, -.22, .13, .10, .22);
    p.box(steel, 0, .07, .2, .26, .12, .13);
    for (const s of [-1, 1]) p.box(steel, s*.104, .07, .279, .082, .12, .17, s*.2);
  } else if (kind === 'jack') {
    p.box(ink, 0, .045, 0, .52, .09, .33);
    for (const s of [-1, 1]) for (const layer of [-1, 1])
      p.part('box', gold, s*.12, .23+layer*.085, 0, .32, .07, .14, 0, 0, -s*layer*.60);
    p.box(steel, .035, .23, 0, .65, .045, .05);
    p.box(rubber, 0, .42, 0, .31, .06, .26);
  } else {
    p.box(ink, 0, .08, 0, .39, .16, .57);
    p.box(0x56deca, 0, .168, .065, .29, .02, .27);
    p.box(ivory, -.045, .182, .065, .13, .012, .034);
    for (const x of [-.075, .075]) p.box(gold, x, .17, -.15, .08, .025, .06);
  }
  const model = p.finish();
  model.scale.setScalar(1.5);
  return model;
}

export function createItem(kind: ItemKind) {
  const p = new Parts();
  switch (kind) {
    case 'oil':
      p.box(0x404c68, 0, .24, 0, .42, .48, .28);
      p.box(gold, .12, .53, 0, .14, .1, .2);
      p.part('ring', ink, -.09, .5, 0, .22, .22, .42);
      p.part('rock', gold, 0, .27, .146, .16, .23, .04);
      break;
    case 'rats':
      for (const [x,z] of [[-.16,.07],[.14,-.095]] as const) {
        p.part('round', 0x82758a, x, .13, z, .23, .24, .38);
        p.part('rock', 0xa697a6, x, .12, z+.17, .18, .16, .24);
        p.box(0xef9f9b, x, .12, z+.295, .055, .045, .04);
        for (const s of [-1,1]) p.part('round', 0xd2979d, x+s*.08, .208, z+.115, .105, .11, .055);
        p.box(0xd2979d, x+.03, .04, z-.25, .043, .05, .23, -.28);
      }
      break;
    case 'lock':
      p.part('ring', steel, 0, .34, 0, .32, .39, .43);
      p.box(gold, 0, .165, 0, .41, .32, .22);
      p.box(ink, 0, .17, .115, .065, .11, .02);
      break;
    case 'bell':
      p.part('taper', gold, 0, .21, 0, .4, .3, .4);
      p.part('drum', gold, 0, .08, 0, .49, .08, .49);
      p.part('round', ink, 0, .05, 0, .12, .1, .12);
      p.part('ring', steel, 0, .39, 0, .13, .16, .21);
      break;
    case 'trap':
      p.box(0xad704f, 0, .045, 0, .51, .09, .66);
      p.box(gold, 0, .12, .11, .21, .07, .26);
      for (const x of [-.18,.18]) p.box(steel, x, .13, -.09, .045, .055, .32);
      p.box(steel, 0, .13, -.25, .4, .055, .05);
      p.part('drum', ink, 0, .14, .072, .11, .47, .11, 0, 0, Math.PI/2);
      break;
  }
  const model = p.finish();
  model.scale.setScalar(1.5);
  return model;
}

export function createCharacter(color: number): CharacterModel {
  const root = new Group(), pivot = new Group(), hand = new Group(), skin = 0xc98d68;
  root.add(pivot);
  pivot.position.y = .79;
  const body = new Parts();
  body.box(ivory, 0, .29, 0, .48, .54, .33);
  body.box(color, 0, .12, .025, .45, .34, .35);
  for (const s of [-1,1]) body.box(color, s*.155, .38, .175, .073, .3, .04);
  body.box(ink, 0, .035, .03, .46, .075, .35);
  body.box(gold, 0, .035, .21, .115, .065, .028);
  body.part('round', skin, 0, .655, .018, .45, .48, .42);
  body.part('round', color, 0, .806, 0, .49, .29, .46);
  switch (GARAGE_COLORS.indexOf(color)) {
    case 1: // Hard hat with a raised spine.
      body.box(color,0,.81,.02,.57,.07,.53);
      body.box(ivory,0,.926,-.01,.08,.11,.39);
      break;
    case 2: // Knit cap and pompom.
      body.part('round',color,0,.89,0,.47,.29,.45);
      body.part('round',ivory,0,1.06,0,.2,.2,.2);
      break;
    case 3: // Bush hat.
      body.part('round',color,0,.808,.01,.75,.084,.64);
      body.box(0x684d38,0,.869,0,.44,.066,.36);
      break;
    case 4: // Ear defenders and headband.
      body.box(ink,0,.923,0,.55,.084,.16);
      for (const s of [-1,1]) body.part('round',gold,s*.25,.776,0,.19,.3,.22);
      break;
    case 5: // Knotted headscarf.
      for (const s of [-1,1])
        body.part('box',color,s*.22,.91,-.085,.14,.29,.11,0,0,-s*.75);
      break;
    case 6: // Welding mask tipped up above the brow.
      body.part('box',color,0,.93,.12,.49,.39,.09,-.52);
      body.part('box',ink,0,.95,.17,.34,.14,.04,-.52);
      break;
    case 7: // Side cap with a sloping crown.
      body.part('box',color,0,.916,-.02,.29,.20,.47,-.22,0,-.16);
      body.box(gold,-.15,.88,.12,.063,.078,.045);
      break;
    default:
      body.box(color,0,.8,.185,.46,.068,.32);
  }
  body.box(ink,0,.702,.204,.41,.109,.066);
  for (const s of [-1,1]) {
    body.box(0x88d7db,s*.10,.705,.246,.13,.065,.025);
    body.part('box',0x604138,s*.063,.585,.216,.148,.053,.041,0,0,s*.19);
  }
  body.box(0x845431,-.195,.044,.135,.134,.18,.16);
  body.box(steel,-.206,.16,.15,.046,.16,.059);
  body.box(gold,-.15,.145,.16,.057,.12,.058);
  pivot.add(body.finish());
  function limb(s: number, arm: boolean) {
    const p = new Parts();
    if (arm) {
      p.box(ivory, 0, -.085, 0, .195, .23, .235);
      p.box(skin, 0, -.253, .018, .143, .2, .16);
      p.box(color, 0, -.312, .036, .17, .043, .184);
      p.box(ink, 0, -.366, .042, .167, .15, .19);
    } else {
      p.box(color, 0, -.27, 0, .19, .54, .24);
      p.box(rubber, 0, -.596, .056, .219, .18, .35);
    }
    const joint = p.finish();
    joint.position.set(s*(arm ? .303 : .126), arm ? .446 : -.105, 0);
    pivot.add(joint);
    return joint;
  }
  const arms = [limb(-1,true), limb(1,true)] as const;
  const legs = [limb(-1,false), limb(1,false)] as const;
  arms[0].add(hand);
  hand.position.set(0, -.42, .094);
  let phase = 0, lean = 0;
  return { root, hand, animate({ speed, stunned, pushing }, dt) {
    const run = Math.min(1, Math.max(0, speed)/6);
    phase += dt * (run > .01 ? 4 + 8*run : 2);
    lean += ((stunned ? 1 : 0) - lean) * (1-Math.exp(-14*dt));
    const stride = Math.sin(phase)*run*(1-lean);
    pivot.rotation.z = lean*1.43;
    const breath = Math.sin(phase)*(1-run)*(1-lean);
    pivot.position.y = .79 - lean*.50 + Math.abs(stride)*.058;
    pivot.rotation.x = run*.09*(1-lean) + breath*.018;
    legs[0].rotation.x = stride*.72;
    legs[1].rotation.x = -stride*.72;
    arms.forEach((arm,i) => {
      arm.rotation.x = stunned ? -.24 : pushing ? -1.36 : (i ? 1 : -1)*stride*.74 - .08 + breath*.036;
      arm.rotation.z = (i ? 1 : -1)*(.09+lean*.28);
    });
  }};
}

export type PartKind = 'oil' | 'wheel' | 'engine';
const enamel = new MeshStandardMaterial({ flatShading: true, roughness: .27, metalness: .45 });

export function createPart(kind: PartKind): Group {
  const p = new Parts();
  if (kind === 'oil') {
    p.box(0xe49d27, 0, .19, 0, .45, .38, .26);
    p.part('ring', gold, -.09, .39, 0, .24, .24, .4);
    p.part('drum', ink, .15, .41, 0, .14, .09, .14);
    for (const z of [-.138,.138]) {
      p.box(ivory, 0, .19, z, .29, .22, .022);
      p.part('leaf', 0xc37919, 0, .19, z*1.14, .13, .17, .05);
    }
  } else if (kind === 'wheel') {
    p.part('ring', rubber, 0, .11, 0, .58, .58, .74, Math.PI/2);
    p.part('ring', steel, 0, .16, 0, .39, .39, .42, Math.PI/2);
    for (let i=0; i<5; i++) {
      const a=i*2*Math.PI/5;
      p.box(ivory, .091*Math.sin(a), .177, .091*Math.cos(a), .043,.052,.14,a);
    }
    p.part('drum', gold, 0,.19,0,.12,.07,.12);
  } else {
    p.box(ink, 0,.085,0,.42,.17,.48);
    for (const s of [-1,1]) {
      p.part('box', steel, s*.14,.21,0,.18,.23,.49,0,0,-s*.3);
      for (const z of [-.16,0,.16]) p.box(ivory,s*.16,.325,z,.19,.05,.06);
    }
    p.part('drum', gold, 0,.36,0,.22,.11,.22);
    p.part('drum', steel, 0,.14,.255,.19,.1,.19,Math.PI/2);
  }
  return p.finish(enamel);
}
