// The shirt itself: loads the model, lights it, prints pictures on it and says what is under the pointer.
import * as THREE from "./three/three.min.js";
import { unpack } from "./model.js";
import { clamp, createFinder, facing, measure, toRight } from "./place.js";

export const mostPrints = 8;
const areas = { body: 0, "sleeve-left": 1, "sleeve-right": 2 };
const each = (write) => Array.from({ length: mostPrints }, (_, i) => write(i)).join("\n");

// The same sums as onPicture in place.js. Pictures are kept with their colour multiplied by their
// alpha, so see-through edges stay clean when they are made smaller.
const printing = {
  head: `
uniform sampler2D knit;
uniform vec4 places[${mostPrints}];
uniform vec2 turns[${mostPrints}];
uniform int areas[${mostPrints}];
uniform bool spills[${mostPrints}];
${each((i) => `uniform sampler2D picture${i};`)}
uniform int prints;
uniform int chosen;
uniform float around;
varying vec2 vCloth;
varying vec2 vSleeve;
varying float vMiddle;
float mark = 0.0;
float rim = 0.0;

vec2 across(vec2 d, vec2 turn, vec2 size) {
  return vec2(d.x * turn.x - d.y * turn.y, -d.x * turn.y - d.y * turn.x) / size;
}
vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}`,
  paint: `
{
  vec2 clothX = dFdx(vCloth), clothY = dFdy(vCloth), sleeveX = dFdx(vSleeve), sleeveY = dFdy(vSleeve);
  bool lining = !gl_FrontFacing || vCloth.y > 55.0;
  if (lining) diffuseColor.rgb *= 0.55;
  else {
    ${each(
      (i) => `if (prints > ${i}) {
      bool body = areas[${i}] == 0;
      vec2 d = (body ? vCloth : vSleeve - vec2(float(areas[${i}]) * 10.0, 0.0)) - places[${i}].xy;
      if (body && vSleeve.y < 5.0) {
        // The same sum as toRight in place.js.
        float from = mod(places[${i}].x - vMiddle + around * 0.5, around) - around * 0.5;
        d.x = vCloth.x - vMiddle - from;
        if (abs(from) > around * 0.375) d.y = 99.0;
      } else if (body) d.x = mod(d.x + around * 0.5, around) - around * 0.5;
      // Sleeves show a print from the body only when it is meant to carry on over them.
      if (body && !spills[${i}] && vSleeve.y < 5.0) d.y = 99.0;
      vec2 q = across(d, turns[${i}], places[${i}].zw) + 0.5;
      vec2 qx = across(body ? clothX : sleeveX, turns[${i}], places[${i}].zw);
      vec2 qy = across(body ? clothY : sleeveY, turns[${i}], places[${i}].zw);
      vec2 grain = max(abs(qx) + abs(qy), vec2(1e-6));
      vec2 inside = (0.5 - abs(q - 0.5)) / grain;
      float edge = min(inside.x, inside.y);
      if (edge > -0.5) {
        vec4 ink = textureGrad(picture${i}, clamp(q, 0.0, 1.0), qx, qy);
        float cover = ink.a * clamp(edge + 0.5, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, toLinear(clamp(ink.rgb / max(ink.a, 0.001), 0.0, 1.0)), cover);
      }
      // Cloth seen edge-on covers a lot of picture in one pixel, so there is no line to draw there.
      if (chosen == ${i} && max(grain.x, grain.y) < 0.2) {
        mark = 1.0 - smoothstep(0.8, 1.6, abs(edge));
        rim = 1.0 - smoothstep(2.0, 3.2, abs(edge));
      }
    }`,
    )}
  }
  // Loops of the knit catch a little more or less light. Seen from further away this evens out by itself.
  diffuseColor.rgb *= 0.9 + 0.2 * texture2D(knit, vCloth * vec2(620.0, 760.0)).b;
}`,
  normal: `
{
  vec3 fold = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
  fold.xy = fold.xy * normalScale + (texture2D(knit, vCloth * vec2(620.0, 760.0)).xy * 2.0 - 1.0) * 0.45;
  normal = normalize(tbn * fold);
}`,
  // Cotton fuzz: a faint, soft edge light in the colour of the cloth.
  finish: `
float glance = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
outgoingLight += (diffuseColor.rgb * 0.22 + 0.012) * pow(glance, 3.0);
// Colours stay as they are in the picture. Only the brightest tones are eased in, so white keeps its folds.
outgoingLight *= 1.06;
float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
if (peak > 0.7) outgoingLight *= (1.0 - 0.09 / (peak - 0.4)) / peak;
#include <opaque_fragment>`,
  outline: `
#include <colorspace_fragment>
gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.05), rim * 0.55);
gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), mark);`,
};

/** One loop of plain knit: how it leans (red, green) and how high it stands (blue). */
function knitTile() {
  const size = 32;
  const height = (x, y) => {
    const u = ((x + size) % size) / size;
    const v = ((y + size) % size) / size;
    const leg = Math.abs(u - 0.5) * 2;
    return 0.5 + 0.32 * Math.cos((v + leg * 0.55) * Math.PI * 2) * (1 - leg * 0.35) - 0.18 * Math.cos(leg * Math.PI * 2);
  };
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const lean = [height(x - 1, y) - height(x + 1, y), height(x, y - 1) - height(x, y + 1)];
      data.set([...lean.map((v) => clamp(128 + v * 260, 0, 255)), clamp(height(x, y) * 255, 0, 255), 255], (y * size + x) * 4);
    }
  const tile = new THREE.DataTexture(data, size, size);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.magFilter = THREE.LinearFilter;
  tile.generateMipmaps = true;
  tile.anisotropy = 4;
  tile.needsUpdate = true;
  return tile;
}

/** A plain studio with large soft lamps, for even light from all round. */
function studioLight(renderer) {
  const room = new THREE.Scene();
  const add = (shape, bright, place) => {
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(bright), side: THREE.DoubleSide }));
    mesh.position.set(...place);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  add(new THREE.SphereGeometry(20, 24, 16), 0.32, [0, 0, 0]);
  add(new THREE.PlaneGeometry(9, 9), 2.7, [-9, 5, 6]);
  add(new THREE.PlaneGeometry(6, 10), 1.6, [11, 2, 4]);
  add(new THREE.PlaneGeometry(12, 6), 2.0, [0, 12, 0]);
  add(new THREE.PlaneGeometry(3, 10), 3.0, [8, 3, -10]);
  add(new THREE.PlaneGeometry(3, 10), 3.0, [-9, 3, -9]);
  const maker = new THREE.PMREMGenerator(renderer);
  const light = maker.fromScene(room, 0.03).texture;
  maker.dispose();
  return light;
}

/** One of the two pictures of the cloth: its small folds, or where little light comes. */
async function clothPicture(bytes) {
  const image = await createImageBitmap(new Blob([bytes], { type: "image/webp" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const texture = new THREE.Texture(image);
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/** Makes something to draw from one mesh of the model. */
function build({ name, index, position, normal, folds }, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  if (folds) geometry.setAttribute("uv", new THREE.BufferAttribute(folds, 2));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Draws the shirt in `bytes`, which are shirt.bin, on `canvas`. Throws when the browser has no WebGL. */
export async function createShirt(canvas, bytes) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const { meshes, shirt, pictures } = await unpack(bytes);
  const [normalMap, aoMap] = await Promise.all(pictures.map(clothPicture));
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, normalMap, aoMap });
  // The folds are drawn with their green pointing down.
  material.normalScale.set(1, -1);
  const model = new THREE.Group();
  const mesh = build(meshes[0], material);
  const label = build(meshes[1], new THREE.MeshStandardMaterial({ color: new THREE.Color(0.8, 0.78, 0.72), roughness: 0.9, side: THREE.DoubleSide }));
  model.add(mesh, label);
  const { geometry } = mesh;
  const cloth = new THREE.BufferAttribute(meshes[0].cloth, 2);
  const sleeve = new THREE.BufferAttribute(meshes[0].sleeve, 2);
  geometry.setAttribute("cloth", cloth);
  geometry.setAttribute("sleeve", sleeve);
  const corners = geometry.index.array;

  // Each half of a sleeve carries on from the front or the back. Keep the middle of that part with it.
  const middles = new Float32Array(cloth.count);
  const isArm = (corner) => sleeve.getY(corner) < 5;
  for (let i = 0; i < corners.length; i += 3) {
    const three = corners.slice(i, i + 3);
    if (!isArm(three[0])) continue;
    const across = three.reduce((sum, corner) => sum + sleeve.getX(corner), 0) / 3;
    const front = across > 15 ? across > 20 : across < 10;
    for (const corner of three) middles[corner] = front ? 0 : shirt.side * 2;
  }
  geometry.setAttribute("middle", new THREE.BufferAttribute(middles, 1));

  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  const uniforms = {
    knit: { value: knitTile() },
    places: { value: Array.from({ length: mostPrints }, () => new THREE.Vector4(0, 0, 1, 1)) },
    turns: { value: Array.from({ length: mostPrints }, () => new THREE.Vector2(1, 0)) },
    areas: { value: new Array(mostPrints).fill(0) },
    spills: { value: new Array(mostPrints).fill(true) },
    prints: { value: 0 },
    chosen: { value: -1 },
    around: { value: shirt.side * 4 },
  };
  for (let i = 0; i < mostPrints; i++) uniforms[`picture${i}`] = { value: blank };

  material.shadowSide = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 cloth;\nattribute vec2 sleeve;\nattribute float middle;\nvarying vec2 vCloth;\nvarying vec2 vSleeve;\nvarying float vMiddle;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvCloth = cloth;\nvSleeve = sleeve;\nvMiddle = middle;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${printing.head}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${printing.paint}`)
      .replace("#include <normal_fragment_maps>", printing.normal)
      // Cotton reflects far less than the plastic-like default.
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor *= 0.35;\nmaterial.specularF90 = 0.35;")
      .replace("#include <opaque_fragment>", printing.finish)
      .replace("#include <colorspace_fragment>", printing.outline);
  };

  const scene = new THREE.Scene();
  scene.environment = studioLight(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 0.95);
  key.position.set(-1.1, 1.3, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -0.55, right: 0.55, top: 0.55, bottom: -0.55, near: 0.8, far: 4 });
  key.shadow.normalBias = 0.006;
  key.shadow.radius = 5;
  scene.add(key);
  const table = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const middle = box.getCenter(new THREE.Vector3());
  model.position.set(0, -middle.y, -middle.z);
  table.add(model);
  scene.add(table);
  const size = box.getSize(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20);
  const slope = Math.tan((camera.fov * Math.PI) / 360);
  let aspect = 1;
  let away = 1;

  /** Points the camera. The whole shirt fits at a zoom of 1, whichever way it is turned. */
  function look({ yaw, pitch, zoom, panX, panY }) {
    const tall = (size.y * 1.16) / 2;
    const wide = (size.x * 1.12) / 2 / aspect;
    away = Math.max(tall, wide) / slope / zoom + 0.08;
    table.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0);
    camera.position.set(panX, panY, away);
    camera.updateMatrixWorld();
    table.updateMatrixWorld(true);
  }

  function resize(width, height) {
    aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  const ray = new THREE.Raycaster();
  /** What is under a point of the canvas, given from -1 to 1. Null when that is not the outside of the shirt. */
  function hit(x, y) {
    ray.setFromCamera(new THREE.Vector2(x, y), camera);
    const [first] = ray.intersectObject(mesh, false);
    if (!first) return null;
    const share = first.barycoord;
    const at = (list) => {
      const read = (get) => list[get](first.face.a) * share.x + list[get](first.face.b) * share.y + list[get](first.face.c) * share.z;
      return { x: read("getX"), y: read("getY") };
    };
    const body = at(cloth);
    const arm = at(sleeve);
    const outside = first.face.normal.clone().transformDirection(mesh.matrixWorld).dot(ray.ray.direction) < 0;
    if (!outside || body.y > 5) return { printable: false };
    return { printable: true, body, middle: arm.y > 5 ? null : middles[first.face.a], sleeve: arm.y > 5 ? null : { area: arm.x > 15 ? "sleeve-right" : "sleeve-left", x: arm.x - (arm.x > 15 ? 20 : 10), y: arm.y } };
  }

  const flatFinder = (list, wanted) => createFinder(list.array, corners.filter((_, i) => list.getY(corners[i - (i % 3)]) < 5 && wanted(corners[i - (i % 3)])));
  const back = shirt.side * 2;
  const finders = {
    body: flatFinder(cloth, (corner) => !isArm(corner)),
    front: flatFinder(cloth, (corner) => isArm(corner) && middles[corner] === 0),
    back: flatFinder(cloth, (corner) => isArm(corner) && middles[corner] > 0),
    sleeve: flatFinder(sleeve, () => true),
  };
  const spot = new THREE.Vector3();
  const lean = new THREE.Vector3();
  /** Where a point of a picture on the cloth is on the canvas, from -1 to 1, and whether it can be seen from here. */
  function find(picture, { x, y } = picture) {
    const around = uniforms.around.value;
    const places = [];
    if (picture.area !== "body") places.push(["sleeve", x + areas[picture.area] * 10]);
    else {
      places.push(["body", x], ["body", x + around], ["body", x - around]);
      if (picture.spill)
        for (const [name, middle] of [["front", 0], ["back", back]]) {
          const right = toRight(middle, picture.x, around, middle);
          if (right !== Infinity) places.push([name, middle - right + x - picture.x]);
        }
    }
    let found = null;
    for (const [name, place] of places) {
      const seen = finders[name](place, y);
      if (!seen) continue;
      spot.set(0, 0, 0);
      lean.set(0, 0, 0);
      const part = new THREE.Vector3();
      seen.corners.forEach((corner, i) => {
        spot.addScaledVector(part.fromBufferAttribute(geometry.attributes.position, corner), seen.shares[i]);
        lean.addScaledVector(part.fromBufferAttribute(geometry.attributes.normal, corner), seen.shares[i]);
      });
      spot.applyMatrix4(mesh.matrixWorld);
      lean.transformDirection(mesh.matrixWorld);
      const shown = lean.dot(part.copy(camera.position).sub(spot).normalize()) > 0.08;
      spot.project(camera);
      const answer = { x: spot.x, y: spot.y, shown };
      if (shown) return answer;
      found ??= answer;
    }
    return found;
  }

  /** Puts the pictures on the cloth. `selected` gets an outline. */
  function print(list, selected = null) {
    uniforms.prints.value = list.length;
    uniforms.chosen.value = list.indexOf(selected);
    list.forEach((item, i) => {
      const { width, height } = measure(item);
      const angle = (item.turn * Math.PI) / 180;
      uniforms.places.value[i].set(item.x, item.y, width, height);
      uniforms.turns.value[i].set(Math.cos(angle), Math.sin(angle));
      uniforms.areas.value[i] = areas[item.area];
      uniforms.spills.value[i] = item.spill;
      uniforms[`picture${i}`].value = item.texture;
    });
    for (let i = list.length; i < mostPrints; i++) uniforms[`picture${i}`].value = blank;
  }

  /** Makes a picture ready to print. */
  function load(source) {
    const texture = new THREE.CanvasTexture(source);
    texture.flipY = false;
    texture.premultiplyAlpha = true;
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    renderer.initTexture(texture);
    return texture;
  }

  return {
    shirt,
    facing,
    hit,
    find,
    look,
    resize,
    print,
    load,
    colour: (hex) => material.color.set(hex),
    /** Puts a picture behind the shirt, or takes it away again. */
    behind(source) {
      scene.background?.dispose();
      scene.background = source ? new THREE.CanvasTexture(source) : null;
      if (source) scene.background.colorSpace = THREE.SRGBColorSpace;
    },
    draw: () => renderer.render(scene, camera),
    /** Waits until the device has really drawn the shirt, which can take a while on a slow one. Gives up after 10 seconds. */
    async drawn() {
      const gl = renderer.getContext();
      const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!mark) return;
      gl.flush();
      for (let tries = 0; tries < 400 && gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED; tries++) await new Promise((done) => setTimeout(done, 25));
      gl.deleteSync(mark);
    },
    pixelsPerMetre: (height) => height / (2 * slope * away),
    widest: renderer.capabilities.maxTextureSize,
  };
}
