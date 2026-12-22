import { MeshStandardMaterial, Vector3 } from 'three';
import type { MapDef } from '../../shared/map-types.ts';
import { LANES, ROADS, lanternSites, shopLanterns } from '../../shared/map.ts';

const glsl = (v: number) => v.toFixed(4);

const vertexPosition = `
#include <project_vertex>
vMapPosition = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
`;

// Both effects use actual instance/world coordinates, including when a batch is moved.
function worldSurface(declarations: string, fragment: string) {
  const mat = new MeshStandardMaterial({ flatShading: true });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vMapPosition;\n' +
      shader.vertexShader.replace('#include <project_vertex>', vertexPosition);
    shader.fragmentShader = 'varying vec3 vMapPosition;\n' + declarations + '\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{\n' + fragment + '\n}');
  };
  mat.customProgramCacheKey = () => declarations + fragment;
  return mat;
}

export function woodlandMaterial(player = new Vector3(), camera = new Vector3()) {
  const mat = worldSurface('uniform vec3 focusPlayer, focusCamera;', `
    vec3 ray = focusCamera-focusPlayer;
    float t = clamp(dot(vMapPosition-focusPlayer,ray)/max(dot(ray,ray),0.0001),0.,1.);
    float radius = length(vMapPosition-focusPlayer-t*ray);
    float dither = fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    if (radius < 2.08 + .28*dither) discard;
  `);
  const patch = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat, shader, renderer);
    shader.uniforms.focusPlayer = { value: player };
    shader.uniforms.focusCamera = { value: camera };
  };
  return { mat, player, camera };
}

// One continuous surface avoids seams and depth conflicts at road junctions.
// Дороги повторяют vergeDistance() из shared/map.ts.
export function meadowMaterial(map: MapDef) {
  const sector = 2 * Math.PI / map.size;
  return worldSurface(`
    float meadowHash(vec2 p) {
      vec3 a = fract(vec3(p.xyx)*.1031);
      a += dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float meadowNoise(vec2 p) {
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(meadowHash(i),meadowHash(i+vec2(1,0)),f.x),
                 mix(meadowHash(i+vec2(0,1)),meadowHash(i+1.),f.x),f.y);
    }
    float pathDistance(vec2 p, vec2 a, vec2 b) {
      vec2 v=b-a;
      return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
    }`, `
    vec2 uv = vMapPosition.xz;
    float far = length(uv);
    float around = atan(uv.x,-uv.y);
    float a = around-${glsl(sector)}*floor(around/${glsl(sector)}+.5);
    // Место в осях ближайшего сервиса: x вдоль фасада, y к улице.
    vec2 p = vec2(far*sin(a),${glsl(map.ring)}-far*cos(a));
    float pixels = max(fwidth(uv.x),fwidth(uv.y));
    float aa = max(.035,pixels);
    float broad = meadowNoise(uv*.17);
    float grain = meadowNoise(uv*1.7);
    float detail = 1.-smoothstep(.10,.35,pixels);
    float ripple = (broad-.5)*.8 + (grain-.5)*.65*detail;
    float road = abs(far-${glsl(map.road)})-${glsl(ROADS.ring)};
    if (far > ${glsl(map.road)}) road = min(road,far*sin(${glsl(sector / 2)}-abs(a))-${glsl(ROADS.access)});
    float path = pathDistance(p,vec2(0.),vec2(0.,${glsl(map.ring - 5)}))-${glsl(ROADS.spoke)};
    ${LANES.map(([ax, az, bx, bz]) => `path = min(path,pathDistance(p,vec2(${glsl(ax)},${glsl(az)}),vec2(${glsl(bx)},${glsl(bz)}))-${glsl(ROADS.lane)});`).join('\n')}
    float plaza = far-${glsl(ROADS.plaza)};
    float edge = min(road,min(path,plaza))+ripple;
    float mainRoad = 1.-smoothstep(-.35,.2,road+ripple);
    float sod = smoothstep(-.12-aa,.12+aa,edge);
    float lime = smoothstep(.49,.85,broad+.12*(grain-.5)*detail);
    vec3 grass = mix(vec3(.029,.263,.061),vec3(.18,.445,.028),lime);
    grass *= .82+.32*broad+.14*grain*detail;
    vec3 soil = mix(vec3(.39,.191,.064),vec3(.244,.081,.027),mainRoad);
    soil *= .79+.39*broad+.17*grain*detail;
    float track = abs(abs(far-${glsl(map.road)}+.13*(meadowNoise(uv*.55)-.5))-1.06);
    float rut = mainRoad*(1.-smoothstep(.17,.33+aa,track));
    soil *= 1.-.4*rut;
    // Flat cell centres produce individual chips with a filtered silhouette.
    // Сетка повёрнута, большая часть ячеек пустая, размер камешков разный: иначе виден ровный узор.
    vec2 cell = mat2(.79,.61,-.61,.79)*uv*2.6;
    vec2 id = floor(cell);
    float seed = meadowHash(id);
    vec2 chip = fract(cell)-.5-.6*(vec2(seed,meadowHash(id+8.))-.5);
    float grit = (1.-smoothstep(.09,.18+aa*2.,length(chip*vec2(.82,1.4))/(.45+.9*meadowHash(id+21.))))
      *step(.62,meadowHash(id+37.))*detail;
    soil = mix(soil, mix(vec3(.16,.072,.036),vec3(.52,.32,.16),seed),
               grit*(.2+.65*mainRoad));
    // Low mounds catch the sun on one side of the irregular packed earth.
    float clods = meadowNoise(uv*1.35);
    float mound = smoothstep(.60,.81,clods);
    float sunward = meadowNoise((uv+vec2(-.16,.14))*1.35);
    soil *= 1.+(clods-sunward)*.95*mound*(1.-rut)*detail;
    float seam = abs(meadowNoise(uv*vec2(1.25,2.1))-.5);
    float cracks = (1.-smoothstep(.014,.04+aa*.65,seam))*smoothstep(.5,.75,grain);
    soil *= 1.-.32*cracks*detail;
    float basin = meadowNoise(uv*vec2(.55,1.2))+.10*rut;
    float wet = smoothstep(.63,.78,basin);
    soil = mix(soil,vec3(.122,.073,.042)+.04*grain,wet*(.22+.58*rut));
    // Shallow sky reflections collect in the deepest patches of wet dirt.
    float puddle = smoothstep(.82,.85+aa*.12,basin)*smoothstep(.2,.8,-edge);
    float glint = smoothstep(.83,.86,basin)*(1.-smoothstep(.86,.90,basin));
    soil = mix(soil,vec3(.112,.177,.169)+glint*vec3(.092,.116,.100),puddle*.85);
    soil *= .74+.26*smoothstep(.04,.44,-edge);
    vec3 terrain = mix(soil,grass,sod);
    float lampDistance = 100.;
    ${lanternSites(map).map(({x,z,side}) =>
      `lampDistance = min(lampDistance,length(p-vec2(${glsl(x-side*.52)},${glsl(z)})));`).join('\n')}
    lampDistance = min(lampDistance,length(abs(uv)-vec2(${glsl(shopLanterns[0]!.x-.52)},${glsl(shopLanterns[0]!.z)})));
    float pool = 1.-smoothstep(.12,2.2,lampDistance);
    diffuseColor.rgb *= terrain+vec3(.26,.108,.012)*pool*pool;
  `);
}
