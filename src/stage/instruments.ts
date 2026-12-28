import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type InstrumentKind = 'drums' | 'bass' | 'guitar' | 'synth' | 'piano' | 'organ' | 'strings' | 'horn' | 'backing' | 'voice';

type Vec = [number, number, number];

const metal = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });
const matte = (color: string, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness });
const lacquer = (color: string) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });

const chrome = () => metal('#dfe3e6', 0.16);
const brass = () => metal('#d9a441', 0.24);

function part(geometry: THREE.BufferGeometry, material: THREE.Material, position: Vec = [0, 0, 0], rotation: Vec = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function rod(from: Vec, to: Vec, radius: number, material: THREE.Material) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const mesh = part(new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 10), material);
  mesh.position.copy(start).lerp(end, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
  return mesh;
}

function smoothShape(points: [number, number][]) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    'centripetal',
  );
  return new THREE.Shape(curve.getPoints(140).map((point) => new THREE.Vector2(point.x, point.y)));
}

function drum(radius: number, depth: number, shell: THREE.Material, head: THREE.Material, hoop: THREE.Material) {
  const group = new THREE.Group();
  group.add(part(new THREE.CylinderGeometry(radius, radius, depth, 56, 1, true), shell));
  for (const side of [1, -1]) {
    group.add(part(new THREE.CircleGeometry(radius * 0.985, 56), head, [0, side * depth * 0.5, 0], [-side * Math.PI / 2, 0, 0]));
    group.add(part(new THREE.TorusGeometry(radius, 0.016, 10, 64), hoop, [0, side * depth * 0.48, 0], [Math.PI / 2, 0, 0]));
  }
  const lugs = Math.max(6, Math.round(radius * 18));
  for (let index = 0; index < lugs; index++) {
    const angle = (index / lugs) * Math.PI * 2;
    group.add(part(new THREE.CylinderGeometry(0.009, 0.009, depth * 0.86, 6), hoop, [Math.cos(angle) * (radius + 0.014), 0, Math.sin(angle) * (radius + 0.014)]));
  }
  return group;
}

function cymbal(radius: number, material: THREE.Material) {
  const profile = [[0, 0.05], [0.05, 0.046], [0.085, 0.022], [radius * 0.6, 0.006], [radius, -0.018]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  );
  return part(new THREE.LatheGeometry(profile, 72), material);
}

function tripod(x: number, z: number, height: number, material: THREE.Material) {
  const group = new THREE.Group();
  group.add(rod([x, 0.22, z], [x, height, z], 0.013, material));
  for (let leg = 0; leg < 3; leg++) {
    const angle = (leg / 3) * Math.PI * 2 + 0.5;
    group.add(rod([x, 0.3, z], [x + Math.cos(angle) * 0.24, 0.01, z + Math.sin(angle) * 0.24], 0.01, material));
  }
  return group;
}

function kickHead(accent: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#efe3c8';
  pen.fillRect(0, 0, 512, 512);
  pen.translate(256, 256);
  for (let ray = 0; ray < 24; ray++) {
    pen.rotate(Math.PI / 12);
    pen.fillStyle = ray % 2 ? accent : '#efe3c8';
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.arc(0, 0, 250, -Math.PI / 24, Math.PI / 24);
    pen.fill();
  }
  pen.fillStyle = '#1b100c';
  pen.beginPath();
  pen.arc(0, 0, 118, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#efe3c8';
  pen.font = "150px 'Caprasimo', Georgia, serif";
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText('s', 0, -8);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function drums(accent: string) {
  const group = new THREE.Group();
  const shell = lacquer(accent);
  const head = matte('#e9e2d2', 0.55);
  const steel = chrome();
  const gold = brass();
  gold.side = THREE.DoubleSide;

  const kick = drum(0.56, 0.5, shell, head, steel);
  kick.rotation.x = Math.PI / 2;
  kick.position.set(0, 0.58, 0);
  group.add(kick);
  group.add(part(new THREE.CircleGeometry(0.545, 64), new THREE.MeshStandardMaterial({ map: kickHead(accent), roughness: 0.5 }), [0, 0.58, 0.256]));
  group.add(part(new THREE.TorusGeometry(0.565, 0.03, 12, 72), lacquer('#efe3c8'), [0, 0.58, 0.25]));

  for (const side of [-1, 1]) {
    const tom = drum(side < 0 ? 0.23 : 0.26, 0.24, shell, head, steel);
    tom.position.set(side * 0.31, 1.33, 0.02);
    tom.rotation.set(0.42, 0, side * -0.12);
    group.add(tom, rod([side * 0.08, 1.08, 0], [side * 0.26, 1.28, 0], 0.016, steel));
  }

  const floorTom = drum(0.34, 0.42, shell, head, steel);
  floorTom.position.set(1.0, 0.56, 0.05);
  floorTom.rotation.x = 0.06;
  group.add(floorTom);
  for (let leg = 0; leg < 3; leg++) {
    const angle = (leg / 3) * Math.PI * 2 + 0.6;
    const x = 1.0 + Math.cos(angle) * 0.36;
    const z = 0.05 + Math.sin(angle) * 0.36;
    group.add(rod([x, 0, z], [x, 0.6, z], 0.011, steel));
  }

  const snare = drum(0.26, 0.15, metal('#c9ccd0', 0.3), head, steel);
  snare.position.set(-0.78, 0.8, 0.12);
  snare.rotation.x = 0.16;
  group.add(snare, tripod(-0.78, 0.12, 0.7, steel));

  const hat = new THREE.Group();
  const lower = cymbal(0.26, gold);
  lower.rotation.x = Math.PI;
  lower.position.y = -0.03;
  hat.add(cymbal(0.26, gold), lower);
  hat.position.set(-1.22, 1.06, 0.16);
  hat.rotation.x = 0.1;
  hat.name = 'shaker';
  group.add(hat, tripod(-1.22, 0.16, 1.2, steel));

  const crash = cymbal(0.42, gold);
  crash.position.set(-0.82, 1.86, -0.28);
  crash.rotation.set(0.34, 0, 0.2);
  crash.name = 'shaker';
  const ride = cymbal(0.48, gold);
  ride.position.set(0.94, 1.72, -0.3);
  ride.rotation.set(0.36, 0, -0.24);
  ride.name = 'shaker';
  group.add(crash, ride, tripod(-0.82, -0.28, 1.86, steel), tripod(0.94, -0.3, 1.72, steel));
  return group;
}

const guitarBody: [number, number][] = [
  [0, -0.24], [0.13, -0.225], [0.195, -0.13], [0.165, -0.01], [0.14, 0.07], [0.168, 0.15], [0.188, 0.225], [0.15, 0.248],
  [0.1, 0.2], [0.05, 0.168], [-0.05, 0.168], [-0.1, 0.21], [-0.15, 0.295], [-0.2, 0.29], [-0.195, 0.17], [-0.15, 0.06],
  [-0.165, -0.03], [-0.205, -0.13], [-0.14, -0.222],
];

function fretted(color: string, neckLength: number, stringCount: number, guard: string) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const maple = lacquer('#c98f4e');
  const steel = chrome();
  const wire = metal('#a08d74', 0.5);
  const shape = smoothShape(guitarBody);
  body.add(
    part(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 5 }), lacquer(color)),
  );
  const plate = part(new THREE.ShapeGeometry(smoothShape(guitarBody.map(([x, y]): [number, number] => [x * 0.66 + 0.012, y * 0.6 + 0.012]))), matte(guard, 0.35), [0, 0, 0.0535]);
  body.add(plate);
  const neckTop = 0.15 + neckLength;
  body.add(part(new RoundedBoxGeometry(0.054, neckLength, 0.03, 3, 0.012), maple, [0, 0.15 + neckLength / 2, 0.05]));
  body.add(part(new THREE.BoxGeometry(0.05, neckLength, 0.008), matte('#2a1710', 0.45), [0, 0.15 + neckLength / 2, 0.068]));
  for (let fret = 1; fret <= 16; fret++) {
    const y = neckTop - neckLength * (1 - 2 ** (-fret / 12)) * 1.45;
    if (y > 0.16) body.add(part(new THREE.BoxGeometry(0.05, 0.003, 0.004), steel, [0, y, 0.0735]));
  }
  const headstock = smoothShape([[-0.024, 0], [0.024, 0], [0.03, 0.035], [0.046, 0.07], [0.036, 0.16], [0.046, 0.205], [0.008, 0.226], [-0.02, 0.19], [-0.048, 0.1], [-0.05, 0.05], [-0.03, 0.03]]);
  body.add(part(new THREE.ExtrudeGeometry(headstock, { depth: 0.02, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), maple, [0, neckTop - 0.005, 0.036]));
  for (let index = 0; index < stringCount; index++) {
    const spread = index / (stringCount - 1) - 0.5;
    body.add(rod([spread * 0.05, -0.12, 0.082], [spread * 0.038, neckTop, 0.078], 0.0006 + (0.5 - spread) * 0.0009, wire));
    const side = index % 2 ? 1 : -1;
    body.add(part(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 10), steel, [side * 0.055, neckTop + 0.03 + Math.floor(index / 2) * 0.045, 0.045], [0, 0, Math.PI / 2]));
  }
  for (const y of [-0.055, 0.015, 0.085]) body.add(part(new RoundedBoxGeometry(0.078, 0.022, 0.012, 2, 0.005), matte('#17110e', 0.4), [0, y, 0.062]));
  body.add(part(new RoundedBoxGeometry(0.08, 0.03, 0.016, 2, 0.004), steel, [0, -0.125, 0.066]));
  for (const [x, y] of [[0.09, -0.07], [0.115, -0.115], [0.12, -0.165]]) body.add(part(new THREE.CylinderGeometry(0.013, 0.015, 0.016, 20), brass(), [x, y, 0.064], [Math.PI / 2, 0, 0]));

  body.scale.setScalar(1.75);
  body.position.set(0, 0.62, 0);
  body.rotation.set(-0.16, 0, 0.05);
  group.add(body);
  const iron = matte('#1c1815', 0.4);
  group.add(rod([0, 1.25, -0.2], [-0.3, 0, 0.16], 0.014, iron), rod([0, 1.25, -0.2], [0.3, 0, 0.16], 0.014, iron), rod([0, 1.25, -0.2], [0, 0, -0.5], 0.014, iron));
  group.add(rod([-0.23, 0.26, 0.05], [0.23, 0.26, 0.05], 0.014, iron));
  return group;
}

function keyboard(width: number, whites: number, depth: number) {
  const group = new THREE.Group();
  const step = width / whites;
  const ivory = new THREE.InstancedMesh(new RoundedBoxGeometry(step * 0.93, 0.024, depth, 2, 0.004), matte('#f1e9d8', 0.35), whites);
  const ebony = new THREE.InstancedMesh(new RoundedBoxGeometry(step * 0.52, 0.03, depth * 0.62, 2, 0.004), lacquer('#15100e'), whites);
  const matrix = new THREE.Matrix4();
  let blacks = 0;
  for (let key = 0; key < whites; key++) {
    const x = -width / 2 + step * (key + 0.5);
    ivory.setMatrixAt(key, matrix.makeTranslation(x, 0, 0));
    if (![2, 6].includes(key % 7) && key < whites - 1) ebony.setMatrixAt(blacks++, matrix.makeTranslation(x + step / 2, 0.02, -depth * 0.18));
  }
  ebony.count = blacks;
  ivory.receiveShadow = ebony.castShadow = true;
  group.add(ivory, ebony);
  return group;
}

function synth(accent: string) {
  const group = new THREE.Group();
  const iron = matte('#1b1613', 0.38);
  const deck = (width: number, y: number, z: number, color: string) => {
    const unit = new THREE.Group();
    unit.add(part(new RoundedBoxGeometry(width, 0.12, 0.5, 4, 0.025), lacquer(color)));
    for (const side of [-1, 1]) unit.add(part(new RoundedBoxGeometry(0.05, 0.16, 0.54, 3, 0.02), lacquer('#7a4322'), [side * (width / 2 + 0.018), 0.01, 0]));
    const keys = keyboard(width * 0.92, Math.round(width * 21), 0.21);
    keys.position.set(0, 0.066, 0.13);
    unit.add(keys);
    for (let knob = 0; knob < 11; knob++) {
      unit.add(part(new THREE.CylinderGeometry(0.017, 0.021, 0.035, 18), knob % 4 === 0 ? lacquer(accent) : matte('#efe3c8', 0.4), [-width * 0.42 + (knob * width * 0.84) / 10, 0.075, knob % 2 ? -0.1 : -0.17]));
    }
    unit.position.set(0, y, z);
    unit.rotation.x = 0.42;
    return unit;
  };
  group.add(deck(1.5, 0.92, 0.1, '#241a16'), deck(1.16, 1.27, -0.18, accent));
  for (const side of [-1, 1]) {
    group.add(rod([side * 0.55, 0.02, 0.2], [side * -0.45, 0.88, 0.02], 0.022, iron));
    group.add(rod([side * 0.5, 0.86, -0.02], [side * 0.5, 1.22, -0.22], 0.016, iron));
    group.add(rod([side * 0.55, 0.02, 0.38], [side * 0.55, 0.02, -0.3], 0.02, iron));
  }
  return group;
}

const pianoTop: [number, number][] = [[0, 0], [1.5, 0], [1.5, 0.55], [1.38, 0.95], [1.06, 1.22], [0.82, 1.62], [0.5, 1.92], [0.16, 1.9], [0, 1.62]];

function plan(points: [number, number][]) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  shape.lineTo(points[1][0], points[1][1]);
  shape.lineTo(points[2][0], points[2][1]);
  shape.splineThru(points.slice(3).map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  return shape;
}

function piano() {
  const group = new THREE.Group();
  const black = lacquer('#120d0b');
  const gold = brass();
  const slab = (scale: number, height: number, material: THREE.Material, y: number, inset = 0) => {
    const geometry = new THREE.ExtrudeGeometry(plan(pianoTop.map(([x, z]): [number, number] => [x * scale + inset, z * scale + inset])), { depth: height, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 28 });
    geometry.rotateX(-Math.PI / 2);
    return part(geometry, material, [0, y, 0]);
  };
  group.add(slab(1, 0.3, black, 0.68), slab(0.9, 0.012, gold, 0.985, 0.06));
  const lid = slab(1, 0.018, black, 0);
  const hinge = new THREE.Group();
  hinge.add(lid);
  hinge.position.set(0, 1.01, 0);
  hinge.rotation.z = 0.62;
  group.add(hinge, rod([1.3, 1.0, -0.5], [1.06, 1.75, -0.5], 0.012, gold));
  const keys = keyboard(1.36, 36, 0.17);
  keys.position.set(0.75, 0.86, 0.14);
  group.add(part(new RoundedBoxGeometry(1.5, 0.1, 0.24, 3, 0.02), black, [0.75, 0.79, 0.12]), keys);
  for (const x of [0.03, 1.47]) group.add(part(new RoundedBoxGeometry(0.07, 0.2, 0.26, 3, 0.02), black, [x, 0.86, 0.12]));
  for (const [x, z] of [[0.14, -0.1], [1.36, -0.1], [0.45, -1.6]]) {
    group.add(part(new THREE.CylinderGeometry(0.06, 0.035, 0.66, 20), black, [x, 0.35, z]), part(new THREE.SphereGeometry(0.035, 16, 12), gold, [x, 0.035, z]));
  }
  const holder = new THREE.Group();
  group.position.set(-0.75, 0, 0.5);
  holder.add(group);
  return holder;
}

function organ(accent: string) {
  const group = new THREE.Group();
  const wood = lacquer('#7c431f');
  const dark = lacquer('#3b1e10');
  group.add(part(new RoundedBoxGeometry(1.36, 0.72, 0.5, 4, 0.03), wood, [0, 0.42, -0.12]));
  group.add(part(new RoundedBoxGeometry(1.4, 0.34, 0.34, 4, 0.03), wood, [0, 1.02, -0.22]));
  group.add(part(new RoundedBoxGeometry(1.18, 0.46, 0.02, 2, 0.008), dark, [0, 0.42, 0.135]));
  for (const side of [-1, 1]) group.add(part(new RoundedBoxGeometry(0.07, 1.16, 0.66, 4, 0.03), dark, [side * 0.7, 0.59, -0.06]));
  [[0.84, 0.16], [0.96, 0.0]].forEach(([y, z]) => {
    const keys = keyboard(1.22, 30, 0.17);
    keys.position.set(0, y, z);
    keys.rotation.x = 0.22;
    group.add(keys);
  });
  for (let stop = 0; stop < 12; stop++) {
    group.add(part(new RoundedBoxGeometry(0.05, 0.075, 0.024, 2, 0.008), matte(stop % 3 === 0 ? accent : '#f1e6cd', 0.35), [-0.5 + stop * 0.091, 1.09, -0.04], [-0.35, 0, 0]));
  }
  group.add(part(new RoundedBoxGeometry(1.0, 0.03, 0.3, 2, 0.01), dark, [0, 1.21, -0.22]));
  return group;
}

function strings() {
  const group = new THREE.Group();
  const cello = new THREE.Group();
  const varnish = lacquer('#8d3f17');
  const ebony = lacquer('#17100d');
  const steel = metal('#a08d74', 0.5);
  const outline: [number, number][] = [
    [0, -0.4], [0.17, -0.385], [0.25, -0.27], [0.215, -0.12], [0.135, -0.05], [0.125, 0.06], [0.185, 0.13], [0.2, 0.24], [0.13, 0.345], [0, 0.37],
  ];
  const mirrored = outline.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y]);
  cello.add(part(new THREE.ExtrudeGeometry(smoothShape([...outline, ...mirrored]), { depth: 0.13, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.024, bevelSegments: 6 }), varnish, [0, 0, -0.065]));
  cello.add(part(new RoundedBoxGeometry(0.042, 0.78, 0.03, 3, 0.012), ebony, [0, 0.52, 0.115]));
  cello.add(part(new RoundedBoxGeometry(0.05, 0.42, 0.05, 3, 0.016), varnish, [0, 0.62, 0.075]));
  cello.add(part(new THREE.TorusGeometry(0.036, 0.018, 10, 24), varnish, [0, 0.97, 0.08], [0, Math.PI / 2, 0]));
  cello.add(part(new RoundedBoxGeometry(0.12, 0.012, 0.05, 2, 0.004), lacquer('#d6a05e'), [0, -0.11, 0.125]));
  cello.add(part(new RoundedBoxGeometry(0.055, 0.2, 0.02, 3, 0.008), ebony, [0, -0.27, 0.115]));
  for (const side of [-1, 1]) {
    cello.add(part(new THREE.TorusGeometry(0.052, 0.006, 8, 24, Math.PI * 1.15), ebony, [side * 0.1, -0.09, 0.092], [0, 0, side > 0 ? -1.1 : 2.0]));
    for (const y of [0.87, 0.91]) cello.add(part(new THREE.CylinderGeometry(0.009, 0.013, 0.07, 10), ebony, [side * 0.055, y, 0.08], [0, 0, Math.PI / 2]));
  }
  for (let index = 0; index < 4; index++) cello.add(rod([(index - 1.5) * 0.013, -0.2, 0.135], [(index - 1.5) * 0.008, 0.9, 0.134], 0.0016, steel));
  cello.add(rod([0, -0.4, 0], [0, -0.64, 0.05], 0.009, chrome()));
  cello.scale.setScalar(1.25);
  cello.position.set(0, 0.8, 0);
  cello.rotation.set(-0.2, 0.18, 0.06);
  group.add(cello, rod([0.42, 0.02, 0.2], [0.24, 1.5, -0.06], 0.009, lacquer('#5a2a12')), rod([0.435, 0.02, 0.22], [0.255, 1.5, -0.04], 0.004, matte('#efe6d2')));
  const iron = matte('#1c1815', 0.4);
  group.add(rod([0, 0.95, -0.24], [-0.28, 0, 0.02], 0.013, iron), rod([0, 0.95, -0.24], [0.28, 0, 0.02], 0.013, iron), rod([0, 0.95, -0.24], [0, 0, -0.55], 0.013, iron));
  return group;
}

function horn() {
  const group = new THREE.Group();
  const gold = brass();
  gold.side = THREE.DoubleSide;
  const pearl = matte('#f1e6cd', 0.3);
  const trumpet = new THREE.Group();
  const flare = [[0.02, 0], [0.022, 0.14], [0.03, 0.24], [0.05, 0.31], [0.088, 0.355], [0.128, 0.372]].map(([x, y]) => new THREE.Vector2(x, y));
  trumpet.add(part(new THREE.LatheGeometry(flare, 48), gold, [0.18, 0.05, 0], [0, 0, -Math.PI / 2]));
  trumpet.add(part(new THREE.TorusGeometry(0.128, 0.006, 10, 48), gold, [0.552, 0.05, 0], [0, Math.PI / 2, 0]));
  const tube = (points: Vec[]) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), 80, 0.018, 12), gold);
  trumpet.add(tube([[-0.52, 0.05, 0], [-0.1, 0.05, 0], [0.24, 0.05, 0]]));
  trumpet.add(tube([[-0.24, 0.05, 0.03], [-0.33, 0.02, 0.035], [-0.33, -0.09, 0.035], [-0.22, -0.12, 0.035], [0.16, -0.12, 0.035], [0.27, -0.09, 0.03], [0.27, 0.02, 0.02], [0.16, 0.05, 0.02]]));
  for (const x of [-0.08, 0, 0.08]) {
    trumpet.add(part(new THREE.CylinderGeometry(0.029, 0.029, 0.23, 24), gold, [x, -0.02, 0.018]));
    trumpet.add(part(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 12), chrome(), [x, 0.12, 0.018]), part(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 20), pearl, [x, 0.158, 0.018]));
  }
  trumpet.add(part(new THREE.CylinderGeometry(0.034, 0.016, 0.07, 20), chrome(), [-0.55, 0.05, 0], [0, 0, Math.PI / 2]));
  trumpet.scale.setScalar(1.5);
  trumpet.position.set(0, 1.16, 0);
  trumpet.rotation.set(0, -0.5, 0.2);
  const iron = matte('#1c1815', 0.4);
  group.add(trumpet, rod([0, 0.25, 0], [0, 1.0, 0], 0.016, iron), tripod(0, 0, 0.32, iron));
  return group;
}

function classicMicrophone(height: number) {
  const group = new THREE.Group();
  const steel = chrome();
  const grille = matte('#2a2320', 0.8);
  const head = new THREE.Group();
  head.add(part(new RoundedBoxGeometry(0.2, 0.3, 0.17, 10, 0.08), steel));
  for (let slot = 0; slot < 5; slot++) {
    const x = -0.064 + slot * 0.032;
    const reach = 0.2 - Math.abs(slot - 2) * 0.026;
    head.add(part(new RoundedBoxGeometry(0.016, reach, 0.02, 3, 0.007), grille, [x, 0.004, 0.081]));
  }
  head.add(part(new RoundedBoxGeometry(0.206, 0.036, 0.176, 4, 0.016), steel, [0, -0.012, 0]));
  head.add(part(new RoundedBoxGeometry(0.05, 0.022, 0.012, 2, 0.004), brass(), [0, -0.012, 0.09]));
  head.position.set(0, height + 0.16, 0);
  head.rotation.x = -0.28;
  head.scale.setScalar(1.25);
  group.add(head, rod([0, 0.03, 0], [0, height, 0], 0.017, steel), part(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 18), brass(), [0, height * 0.62, 0]));
  const base = [[0, 0.05], [0.05, 0.048], [0.2, 0.022], [0.215, 0.01], [0.215, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  group.add(part(new THREE.LatheGeometry(base, 56), steel));
  return group;
}

function backing() {
  const group = new THREE.Group();
  [[-0.38, 1.3, 0.2], [0.02, 1.42, -0.12], [0.42, 1.32, 0.16]].forEach(([x, height, z], index) => {
    const microphone = classicMicrophone(height);
    microphone.position.set(x, 0, z);
    microphone.rotation.y = (index - 1) * -0.28;
    microphone.scale.setScalar(0.88);
    group.add(microphone);
  });
  return group;
}

export function buildInstrument(kind: InstrumentKind, accent: string): THREE.Group {
  switch (kind) {
    case 'drums':
      return drums(accent);
    case 'bass':
      return fretted('#8a4a1f', 0.62, 4, '#1c1410');
    case 'guitar':
      return fretted(accent, 0.46, 6, '#f1e6cd');
    case 'synth':
      return synth(accent);
    case 'piano':
      return piano();
    case 'organ':
      return organ(accent);
    case 'strings':
      return strings();
    case 'horn':
      return horn();
    case 'backing':
      return backing();
    case 'voice':
      return classicMicrophone(1.36);
  }
}
