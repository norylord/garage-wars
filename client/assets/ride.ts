import { Group } from 'three';
import { Parts, gold, ink, ivory, rubber, steel } from './shapes.ts';

export interface RideModel {
  root: Group;
  body: Group;
  wheels: [Group, Group, Group, Group];
}

const quarterTurn = Math.PI / 2;

function createWheel(side: number, rear: boolean) {
  const p = new Parts();
  const radius = rear ? .44 : .33;
  const width = rear ? .33 : .21;
  const face = side * width / 2;
  const rim = radius * 1.24;
  p.part('drum', rubber, 0, 0, 0, 2 * radius, width, 2 * radius, 0, 0, quarterTurn);
  p.part('drum', ink, face, 0, 0, rim, .016, rim, 0, 0, quarterTurn);
  p.part('ring', steel, face, 0, 0, rim, rim, .09, 0, quarterTurn);
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5;
    p.part('box', i === 0 ? gold : ivory, face + side * .012,
      rim * .22 * Math.cos(a), rim * .22 * Math.sin(a), .025, rim * .45, .043, a);
  }
  p.part('drum', steel, face + side * .025, 0, 0, .11, .04, .11, 0, 0, quarterTurn);
  // A paint mark across one tread facet also shows rotation from overhead.
  const a = Math.PI / 12;
  const tread = radius * Math.cos(a);
  p.part('box', 0x9ca99e, 0, tread * Math.cos(a), tread * Math.sin(a),
    width * .74, .005, radius * .14, a);

  const wheel = p.finish();
  wheel.position.set(side * (rear ? .68 : .735), radius, rear ? -1.23 : 1.19);
  wheel.rotation.order = 'YXZ';
  return wheel;
}

export function createRide(color: number): RideModel {
  const root = new Group();
  const p = new Parts();
  // Ladder chassis, with the axles left visible when a wheel comes off.
  for (const side of [-1, 1]) {
    p.box(ink, side * .26, .33, .02, .10, .15, 3.40);
  }
  for (const [y, z] of [[.33, 1.19], [.44, -1.23]] as const) {
    p.part('drum', steel, 0, y, z, .10, 1.48, .10, 0, 0, quarterTurn);
  }

  // Open footwell and bucket back. The driver's boots land on the floor at .32.
  p.box(ink, 0, .28, -.41, 1.04, .08, 1.23);
  p.part('box', rubber, 0, .69, -.77, .63, .67, .12, -.10);
  for (const side of [-1, 1]) {
    p.box(color, side * .48, .60, -.38, .11, .53, 1.21);
    p.box(ivory, side * .48, .842, -.38, .116, .042, 1.21);
    p.part('drum', ink, side * .45, 1.04, -.92, .09, .80, .09, -.12);
    p.part('drum', steel, side * .45, 1.01, -1.18, .07, .90, .07, .54);
  }
  p.part('drum', ink, 0, 1.43, -.97, .10, .98, .10, 0, 0, quarterTurn);

  // Tail deck and a latched mechanic's chest.
  p.box(color, 0, .54, -1.39, .96, .44, .82);
  for (const side of [-1, 1]) {
    p.box(ivory, side * .28, .765, -1.39, .10, .014, .82);
    p.box(0xd94e3d, side * .38, .57, -1.80, .13, .11, .025);
  }
  p.box(ink, 0, .87, -1.40, .65, .21, .40);
  p.box(0xbe563a, 0, 1.0, -1.40, .68, .08, .42);
  p.part('ring', steel, 0, 1.045, -1.40, .23, .15, .12);
  for (const x of [-.20, .20]) p.box(gold, x, .95, -1.606, .064, .10, .025);

  // Scuttle with a painted race roundel and a raised number 7.
  p.box(color, 0, .68, .28, 1.06, .48, .48);
  for (const x of [-.36, .36]) p.box(ivory, x, .925, .28, .10, .014, .48);
  p.part('drum', ivory, 0, .928, .28, .39, .018, .39);
  p.box(ink, 0, .941, .356, .17, .012, .04);
  p.box(ink, .022, .942, .267, .043, .014, .17, .45);
  p.part('drum', steel, 0, .88, .024, .058, .29, .058, -.65);
  p.part('ring', rubber, 0, .995, -.066, .32, .32, .14, -.65);
  p.part('box', steel, 0, .995, -.066, .25, .035, .04, -.65);

  // Exposed V engine with ribbed rocker covers and a forward-facing scoop.
  p.box(ink, 0, .54, .93, .54, .37, .82);
  for (const side of [-1, 1]) {
    p.part('box', steel, side * .20, .77, .91, .23, .29, .64, 0, 0, -side * .32);
    for (const z of [.68, .85, 1.02, 1.17]) {
      p.box(ivory, side * .22, .92, z, .20, .042, .054);
      p.part('drum', steel, side * .36, .62, z, .10, .37, .10, 0, 0, side * .95);
    }
    // Collectors flare out past the cockpit sills at the rear.
    p.part('drum', steel, side * .54, .505, .46, .15, 1.53, .15, quarterTurn, 0, side * .11);
    p.part('drum', ink, side * .624, .505, -.304, .104, .012, .104, quarterTurn, 0, side * .11);
  }
  p.box(ink, 0, .91, .92, .24, .24, .41);
  p.box(gold, 0, 1.055, .96, .41, .15, .45);
  p.box(ink, 0, 1.055, 1.187, .32, .079, .014);

  // Short striped nose between the exposed front wheels.
  p.box(color, 0, .61, 1.54, .59, .54, .49);
  for (const x of [-.15, .15]) p.box(ivory, x, .884, 1.54, .075, .014, .49);
  p.box(ink, 0, .605, 1.789, .47, .36, .024);
  for (const x of [-.16, -.08, 0, .08, .16]) p.box(steel, x, .605, 1.805, .026, .29, .016);
  for (const side of [-1, 1]) {
    p.part('drum', ink, side * .353, .72, 1.55, .19, .16, .19, quarterTurn);
    p.part('drum', ivory, side * .353, .72, 1.635, .15, .022, .15, quarterTurn);
  }

  const body = p.finish();
  const wheels: RideModel['wheels'] = [
    createWheel(1, false), createWheel(-1, false),
    createWheel(1, true), createWheel(-1, true),
  ];
  root.add(body, ...wheels);
  return { root, body, wheels };
}
