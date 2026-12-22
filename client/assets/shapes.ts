import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry,
  Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry,
} from 'three';

export const ink = 0x243546, rubber = 0x253039, steel = 0x90adba, ivory = 0xfff0cc, gold = 0xffbd3c;
const box = new BoxGeometry();
const barrel = new CylinderGeometry(.5, .5, 1, 12);
const cone = new CylinderGeometry(.33, .5, 1, 8);
const cabin = new CylinderGeometry(.48, .7, 1, 4, 1, false, Math.PI/4);
const round = new SphereGeometry(.5, 10, 7);
const rock = new DodecahedronGeometry(.52);
const ring = new TorusGeometry(.36, .14, 6, 12);
const needle = new CylinderGeometry(0, .5, 1, 7);
const leaf = new IcosahedronGeometry(.57);
const stem = new CylinderGeometry(.42,.5,1,6);
// A clump of folded blades, with sloped faces visible from the game camera.
function grassTuft() {
  const vertices: number[] = [];
  for (let k=0; k<5; k++) {
    const a=k*2.4, dx=Math.cos(a), dz=Math.sin(a);
    const base=[.12*dx,0,.12*dz], ridge=[.28*dx,.48,.28*dz];
    const left=[base[0]!-.12*dz,0,base[2]!+.12*dx];
    const right=[base[0]!+.12*dz,0,base[2]!-.12*dx];
    const tip=[.54*dx,.82+.16*Math.cos(k),.54*dz];
    vertices.push(...left,...tip,...ridge,...ridge,...tip,...right);
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  return geo;
}
const tuft=grassTuft();
// One silhouette per frond, with three pairs of pointed leaflets along its spine.
function fernFrond() {
  const vertices: number[] = [];
  for (let k=0;k<3;k++) {
    const z=k*.21, y=Math.sin(z*2.7)*.34, width=.19-k*.034;
    const nextY=Math.sin((z+.21)*2.7)*.34;
    vertices.push(-.022,y,z, 0,nextY,z+.25, .022,y,z);
    for (const side of [-1,1]) {
      const tip=[side*width,nextY+.018,z+.29];
      const base=[0,y,z], end=[0,nextY,z+.22];
      if (side===1) vertices.push(...base,...end,...tip);
      else vertices.push(...tip,...end,...base);
    }
  }
  vertices.push(-.041,.32,.61, 0,.26,.88, .041,.32,.61);
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.computeVertexNormals();
  return geo;
}
const frond=fernFrond();
const material = new MeshStandardMaterial({ flatShading: true, roughness: .88 });
const transform = new Object3D(), frame = new Object3D();

// Одна группа экземпляров на форму; цвет каждой детали хранится в instanceColor.
export class Parts {
  /** Дальше детали ставятся в осях этого места: так сервис поворачивается целиком. Без аргументов: оси мира. */
  frame(at: { x: number; z: number; turn?: number } = { x: 0, z: 0 }) {
    frame.position.set(at.x, 0, at.z);
    frame.rotation.y = at.turn ?? 0;
    frame.updateMatrix();
    this.base = frame.matrix.clone();
  }
  private base = new Matrix4();
  private batches = new Map<BufferGeometry, { matrix: Matrix4; color: number }[]>();
  part(shape: 'box'|'drum'|'taper'|'round'|'cabin'|'rock'|'ring'|'needle'|'leaf'|'stem'|'tuft'|'frond', color: number,
       x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    const geometry = { frond, tuft, box, cabin, needle, leaf, stem, drum: barrel, taper: cone, round, rock, ring }[shape];
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(rx, ry, rz);
    transform.updateMatrix();
    let batch = this.batches.get(geometry);
    if (!batch) this.batches.set(geometry, batch = []);
    batch.push({ matrix: transform.matrix.clone().premultiply(this.base), color });
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    this.part('box', color, x, y, z, w, h, d, 0, ry);
  }
  finish(surface = material) {
    const group = new Group();
    for (const [geometry, batch] of this.batches) {
      const mesh = new InstancedMesh(geometry, surface, batch.length);
      batch.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, new Color(color));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
