import { Group } from 'three';
import { Parts, gold, ink, ivory, rubber, steel } from './shapes.ts';

const quarterTurn = Math.PI / 2;
const chrome = 0xcde3e1, crimson = 0xcf334e;

export function createLimo(): Group {
  const p = new Parts();
  p.box(rubber, 0, .35, 0, 1.65, .22, 5.26);
  p.box(0xc78429, 0, .57, 0, 1.78, .36, 5.36);
  p.box(gold, 0, .79, 0, 1.84, .33, 5.40);
  for (const z of [-2.7, 2.7]) p.box(chrome, 0, .48, z, 1.9, .15, .20);
  p.part('cabin', 0x25445c, 0, 1.24, -.35, 1.76, .60, 3.28);
  p.box(0xffdb69, 0, 1.55, -.35, 1.24, .10, 2.30);
  for (const side of [-1, 1]) {
    p.box(chrome, side*.925, .66, 0, .035, .065, 5.1);
    for (const z of [-.94, -.24, .46]) {
      p.part('box', gold, side*.739, 1.25, z, .045, .63, .075, 0, 0, side*.43);
      p.box(chrome, side*.921, .86, z-.12, .035, .04, .16);
    }
    for (const z of [-1.94, 1.88]) {
      p.part('drum', rubber, side*.824, .37, z, .74, .22, .74, 0, 0, quarterTurn);
      p.part('drum', ivory, side*.935, .37, z, .53, .016, .53, 0, 0, quarterTurn);
      p.part('drum', chrome, side*.945, .37, z, .33, .01, .33, 0, 0, quarterTurn);
    }
    p.box(ivory, side*.65, .8, 2.71, .39, .17, .05);
    p.box(crimson, side*.64, .77, -2.71, .43, .14, .05);
    p.box(chrome, side*.28, .96, 1.86, .045, .025, 1.48);
    // Ceremonial pennants stand on the rear deck.
    p.box(chrome, side*.72, 1.21, -2.13, .04, .55, .04);
    p.box(crimson, side*.72, 1.38, -2.34, .055, .20, .43);
  }
  p.box(ink, 0, .76, 2.71, .75, .32, .06);
  for (let i=-3; i<=3; i++) p.box(chrome, i*.095, .76, 2.75, .04, .29, .025);
  // Velvet cushion, gold circlet and five points around a ruby.
  p.part('round', crimson, 0, 1.64, -.35, 1.10, .23, 1.10);
  p.part('drum', gold, 0, 1.77, -.35, .91, .21, .91);
  p.part('round', crimson, 0, 1.9, -.35, .62, .39, .62);
  for (let i=0; i<5; i++) {
    const a = i*Math.PI*2/5;
    p.part('needle', 0xffdb69, .34*Math.sin(a), 1.99, -.35+.34*Math.cos(a), .28, .40, .28);
  }
  return p.finish();
}

export function createPuddle(): Group {
  const p = new Parts();
  const oil = 0x252533;
  p.part('drum', oil, -.15, .034, 0, 1.90, .008, 1.21);
  p.part('drum', oil, .50, .033, 0, 1.20, .006, .91);
  for (const [x,z,w] of [[-.50,.71,.22],[.72,-.50,.28]] as const)
    p.part('drum', oil, x, .033, z, w, .006, w*.72);
  // Offset, successively smaller patches leave a thin spectrum along one edge.
  for (const [i,color] of [0x856499,0x527c95,0x6dad9e,oil].entries())
    p.part('drum', color, -.25+i*.045, .039+i*.002, -.09+i*.017,
      1.14-i*.10, .002, .52-i*.046, 0, -.29);
  return p.finish();
}

export function createTrap(): Group {
  const p = new Parts();
  p.box(0x584c41, 0, .03, 0, .47, .06, .46);
  p.part('drum', 0xa1845d, 0, .075, 0, .27, .055, .27);
  p.box(ink, 0, .073, 0, .76, .06, .055);
  // Two open, toothed jaws pivot on the crossbar.
  for (const side of [-1,1]) {
    for (let i=0; i<6; i++) {
      const a = (i+.5)*Math.PI/6;
      const x = .3683*Math.cos(a), z = side*.3683*Math.sin(a);
      p.box(0x646e69, x, .075, z, .20, .06, .038, side*(quarterTurn-a));
      p.part('needle', 0x909a8c, x, .143, z, .066, .096, .066);
    }
  }
  return p.finish();
}

export function createRats(): { root: Group; animate(time: number): void } {
  const root = new Group();
  const pink = 0xe59eac;
  const rats = [0x887b8d,0x9b8982,0x726f80,0xa69aa5,0x817780].map(fur => {
    const p = new Parts();
    p.part('round', fur, 0, .125, 0, .23, .23, .39);
    p.part('round', fur, 0, .15, .17, .19, .17, .22);
    p.part('round', pink, 0, .14, .275, .07, .056, .054);
    for (const s of [-1,1]) {
      p.part('round', pink, s*.078, .235, .125, .105, .13, .052, -.3);
      p.part('round', ink, s*.066, .182, .227, .038, .039, .035);
      for (const z of [-.095,.067]) p.part('round', pink, s*.079, .032, z, .08, .055, .102);
    }
    p.part('round', pink, .025, .065, -.218, .057, .05, .18, 0, -.36);
    p.part('round', pink, .078, .053, -.343, .048, .042, .16, 0, -.48);
    p.part('round', pink, .091, .053, -.441, .032, .034, .095, 0, .39);
    const rat = p.finish();
    root.add(rat);
    return rat;
  });
  function animate(time: number) {
    rats.forEach((rat, i) => {
      const a = i*2*Math.PI/5 + time*(1.18+i*.06);
      const rx = .70+i*.028, rz = .54+i*.045;
      rat.position.set(rx*Math.cos(a), .025*Math.abs(Math.sin(time*10+i)), rz*Math.sin(a));
      rat.rotation.y = Math.atan2(-rx*Math.sin(a), rz*Math.cos(a));
    });
  }
  animate(0);
  return { root, animate };
}

export function createRackLock(): Group {
  const p = new Parts();
  for (let i=-6; i<=6; i++) {
    p.part('ring', i%2 ? steel : ink, 0, .115, i*.19, .21, .32, .21, quarterTurn, i%2 ? 1.06 : .20);
  }
  // The padlock lies across the middle link with its keyhole facing up.
  p.part('ring', chrome, -.10, .21, 0, .32, .27, .22, quarterTurn);
  p.box(gold, .12, .215, 0, .34, .19, .39);
  p.part('drum', ink, .10, .314, 0, .09, .012, .09);
  p.box(ink, .15, .314, 0, .10, .013, .04);
  return p.finish();
}

export function createNitro(): Group {
  const p = new Parts();
  for (const z of [-.14,.14]) p.box(ink, 0, .045, z, .80, .09, .10);
  for (const x of [-.208,.208]) {
    p.part('drum', 0x2868cf, x, .235, .025, .31, .45, .31, quarterTurn);
    for (const z of [-.20,.25]) p.part('round', 0x418ee7, x, .235, z, .309, .309, .14);
    for (const z of [-.14,.14]) p.part('drum', steel, x, .235, z, .33, .065, .33, quarterTurn);
    p.part('drum', gold, x, .235, -.282, .135, .12, .135, quarterTurn);
    p.box(crimson, x, .235, -.34, .18, .05, .02);
  }
  return p.finish();
}
