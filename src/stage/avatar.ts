import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AvatarLook } from '../game/avatar';

type Vec = [number, number, number];

const metal = (color: string, roughness = 0.24) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });
const matte = (color: string, roughness = 0.78) =>
  new THREE.MeshStandardMaterial({ color, roughness });
const velvet = (color: string, sheenColor?: string) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.9,
    sheen: 0.75,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(sheenColor ?? color).lerp(new THREE.Color('#fff2dc'), 0.35),
  });
const lacquer = (color: string) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
const glass = (color: string, opacity: number, roughness = 0.08) =>
  new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity,
    roughness,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });

const brass = () => metal('#d9a441', 0.22);
const chrome = () => metal('#dfe3e6', 0.16);

function part(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  at: Vec = [0, 0, 0],
  rot: Vec = [0, 0, 0],
  scale?: Vec,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...rot);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function tube(points: Vec[], radius: number, material: THREE.Material, tubularSegments = 28) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return part(new THREE.TubeGeometry(curve, tubularSegments, radius, 10, false), material);
}

function mixColor(hex: string, target: string, amount: number): string {
  return `#${new THREE.Color(hex).lerp(new THREE.Color(target), amount).getHexString()}`;
}

export function woodFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  const planks = 8;
  const plankWidth = 512 / planks;
  let state = 41;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let col = 0; col < planks; col += 1) {
    const tone = 24 + next() * 11;
    pen.fillStyle = `hsl(${22 + next() * 6} ${38 + next() * 12}% ${tone}%)`;
    pen.fillRect(col * plankWidth, 0, plankWidth, 512);
    for (let grain = 0; grain < 16; grain += 1) {
      pen.fillStyle = `rgba(18, 8, 3, ${0.08 + next() * 0.14})`;
      pen.fillRect(col * plankWidth + next() * plankWidth, 0, 0.8 + next() * 1.6, 512);
    }
    pen.fillStyle = 'rgba(10, 4, 2, 0.72)';
    pen.fillRect(col * plankWidth, 0, 2, 512);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.8, 1.8);
  return texture;
}

export function buildAvatarBackdrop(accent = '#c93b2b') {
  const group = new THREE.Group();
  const gel = new THREE.Color(accent);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.2, 0.12, 48),
    new THREE.MeshStandardMaterial({ map: woodFloorTexture(), roughness: 0.42, metalness: 0.04 }),
  );
  floor.position.set(0, -0.06, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.022, 10, 64), brass());
  trim.rotation.x = Math.PI / 2;
  trim.position.set(0, -0.005, 0);
  group.add(trim);

  const curtainGeo = new THREE.PlaneGeometry(5.6, 4.4, 140, 10);
  const pos = curtainGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const fold = Math.sin(x * 8.5 + Math.sin(x * 1.8) * 1.1) * 0.09 + Math.sin(x * 19) * 0.02;
    pos.setZ(i, fold);
  }
  curtainGeo.computeVertexNormals();
  const curtain = new THREE.Mesh(
    curtainGeo,
    new THREE.MeshPhysicalMaterial({
      color: gel.clone().multiplyScalar(0.32),
      roughness: 0.94,
      sheen: 1,
      sheenRoughness: 0.45,
      sheenColor: gel.clone().lerp(new THREE.Color('#ffd7a1'), 0.28),
    }),
  );
  curtain.position.set(0, 1.85, -1.35);
  group.add(curtain);

  return group;
}

export interface AvatarRig {
  body: THREE.Group;
  head: THREE.Group;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  eyes: THREE.Group;
  nextBlink: number;
  blinking: number;
}

export function buildAvatar(look: AvatarLook): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, 1.27, 0);
  root.add(body);
  body.add(head);

  const skin = matte(look.skin, 0.72);
  const earInner = matte(mixColor(look.skin, '#6e3226', 0.28), 0.85);
  const blushMat = new THREE.MeshBasicMaterial({ color: '#e5867a', transparent: true, opacity: 0.28 });
  const hair = velvet(look.hair);
  const hairDark = matte(mixColor(look.hair, '#0f0906', 0.22), 0.82);
  const jacket = velvet(look.clothing);
  const jacketTrim = matte(mixColor(look.clothing, '#f8ecd4', 0.22), 0.75);
  const pants = matte('#211c1a', 0.82);
  const sole = matte('#f2e6cf', 0.72);
  const shoe = lacquer(mixColor(look.clothing, '#1a1210', 0.55));
  const dark = matte('#1f1714', 0.65);
  const gold = brass();
  const silver = chrome();
  const spark = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const shoulderWidth = look.gender === 'masc' ? 0.37 : look.gender === 'fem' ? 0.31 : 0.34;
  const torsoWidth = look.gender === 'masc' ? 0.62 : look.gender === 'fem' ? 0.52 : 0.57;

  // Pernas e tênis vintage
  for (const side of [-1, 1]) {
    body.add(part(new THREE.CylinderGeometry(0.088, 0.082, 0.36, 16), pants, [side * 0.145, 0.34, 0]));
    const foot = new THREE.Group();
    foot.position.set(side * 0.145, 0.08, 0.045);
    foot.add(part(new RoundedBoxGeometry(0.21, 0.055, 0.31, 3, 0.025), sole, [0, -0.045, 0]));
    foot.add(part(new RoundedBoxGeometry(0.19, 0.125, 0.26, 4, 0.05), shoe, [0, 0.025, -0.02]));
    foot.add(part(new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), sole, [0, -0.015, 0.08], [0, 0, 0], [1.05, 0.9, 0.95]));
    foot.add(part(new RoundedBoxGeometry(0.1, 0.016, 0.04, 2, 0.006), sole, [0, 0.075, 0.04], [0.45, 0, 0]));
    body.add(foot);
  }

  // Torso (jaqueta de palco estilizada por estilo)
  body.add(part(new RoundedBoxGeometry(torsoWidth, 0.62, 0.34, 5, 0.13), jacket, [0, 0.78, 0]));
  body.add(part(new RoundedBoxGeometry(torsoWidth * 0.94, 0.09, 0.31, 3, 0.04), pants, [0, 0.49, 0]));
  body.add(part(new RoundedBoxGeometry(0.14, 0.055, 0.028, 2, 0.01), gold, [0, 0.505, 0.16]));

  if (look.gender === 'fem') {
    const skirt = part(new THREE.CylinderGeometry(0.26, 0.34, 0.18, 24), jacket, [0, 0.47, 0]);
    body.add(skirt);
    body.add(part(new THREE.TorusGeometry(0.27, 0.015, 8, 28), gold, [0, 0.54, 0], [Math.PI / 2, 0, 0]));
  } else {
    body.add(part(new RoundedBoxGeometry(0.032, 0.52, 0.02, 2, 0.006), gold, [0, 0.79, 0.168]));
    for (const side of [-1, 1]) {
      body.add(
        part(
          new RoundedBoxGeometry(0.12, 0.24, 0.04, 3, 0.015),
          jacketTrim,
          [side * 0.09, 0.98, 0.16],
          [0, 0, side * -0.45],
        ),
      );
    }
  }

  // Broche de disco/nota no peito
  body.add(part(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 20), dark, [0.16, 0.92, 0.173], [Math.PI / 2, 0, 0]));
  body.add(part(new THREE.CylinderGeometry(0.018, 0.018, 0.019, 14), gold, [0.16, 0.92, 0.174], [Math.PI / 2, 0, 0]));

  // Braços articulados com punho e mão
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * shoulderWidth, 1.0, 0);
    arm.add(part(new RoundedBoxGeometry(0.145, 0.42, 0.16, 4, 0.065), jacket, [side * 0.035, -0.17, 0], [0, 0, side * 0.1]));
    arm.add(part(new THREE.CylinderGeometry(0.068, 0.064, 0.065, 16), jacketTrim, [side * 0.056, -0.36, 0], [0, 0, side * 0.1]));
    arm.add(part(new THREE.SphereGeometry(0.072, 16, 14), skin, [side * 0.064, -0.43, 0.01]));
    arm.add(part(new THREE.SphereGeometry(0.028, 10, 8), skin, [side * 0.018, -0.415, 0.05]));
    body.add(arm);
    return arm;
  };
  const armLeft = makeArm(-1);
  const armRight = makeArm(1);

  // Pescoço e gola
  body.add(part(new THREE.CylinderGeometry(0.095, 0.11, 0.16, 18), skin, [0, 1.15, 0]));
  body.add(part(new THREE.TorusGeometry(0.125, 0.028, 10, 24), jacketTrim, [0, 1.09, 0], [Math.PI / 2, 0, 0]));

  // Cabeça ovalada (relativa ao pivô `head`)
  const headMesh = part(new THREE.SphereGeometry(0.32, 36, 26), skin, [0, 0.25, 0], [0, 0, 0], [1.03, 0.99, 0.97]);
  head.add(headMesh);

  // Orelhas com detalhe interno + brincos dourados no estilo fem
  for (const side of [-1, 1]) {
    head.add(part(new THREE.SphereGeometry(0.056, 14, 12), skin, [side * 0.325, 0.23, -0.01], [0, 0, 0], [0.7, 1.05, 0.65]));
    head.add(part(new THREE.SphereGeometry(0.028, 10, 8), earInner, [side * 0.345, 0.23, 0.008], [0, 0, 0], [0.5, 0.9, 0.5]));
    if (look.gender === 'fem') {
      head.add(part(new THREE.TorusGeometry(0.024, 0.006, 8, 16), gold, [side * 0.33, 0.16, 0.005], [0, Math.PI / 2, 0]));
    }
  }

  // Olhos brilhantes (com pivô para piscada)
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.26, 0.285);
  head.add(eyes);
  for (const side of [-1, 1]) {
    eyes.add(part(new THREE.SphereGeometry(0.036, 16, 14), dark, [side * 0.11, 0, 0], [0, 0, 0], [0.95, 1.12, 0.65]));
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), spark);
    gl.position.set(side * 0.11 + 0.011, 0.015, 0.022);
    eyes.add(gl);
    const gl2 = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), spark);
    gl2.position.set(side * 0.11 - 0.01, -0.012, 0.022);
    eyes.add(gl2);
    if (look.gender === 'fem') {
      eyes.add(part(new THREE.BoxGeometry(0.034, 0.008, 0.008), dark, [side * 0.145, 0.028, 0.005], [0, 0, side * 0.4]));
    }
  }

  // Sobrancelhas expressivas
  for (const side of [-1, 1]) {
    const thick = look.gender === 'masc' ? 0.022 : 0.015;
    const tilt = look.gender === 'fem' ? side * -0.14 : side * 0.05;
    head.add(
      part(
        new RoundedBoxGeometry(0.088, thick, 0.022, 2, 0.008),
        look.hairStyle === 'bald' ? dark : hairDark,
        [side * 0.11, 0.345, 0.28],
        [0, side * -0.18, tilt],
      ),
    );
  }

  // Bochechas rosadas, nariz e sorriso
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.044, 18), blushMat);
    cheek.position.set(side * 0.185, 0.195, 0.268);
    cheek.rotation.y = side * 0.55;
    head.add(cheek);
  }
  head.add(part(new THREE.SphereGeometry(0.024, 12, 10), matte(mixColor(look.skin, '#7b412e', 0.18), 0.78), [0, 0.215, 0.312], [0, 0, 0], [1.1, 0.85, 0.8]));
  head.add(
    tube(
      [
        [-0.068, 0.15, 0.278],
        [-0.03, 0.128, 0.296],
        [0.03, 0.128, 0.296],
        [0.068, 0.15, 0.278],
      ],
      0.01,
      matte('#4b221b', 0.7),
      18,
    ),
  );

  // Cabelos (7 estilos)
  if (look.hairStyle !== 'bald') {
    const hasHatCover = look.hat === 'cap' || look.hat === 'beanie' || look.hat === 'tophat' || look.hat === 'beret';
    const capScaleY = hasHatCover ? 0.72 : 0.96;
    head.add(
      part(
        new THREE.SphereGeometry(0.335, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hair,
        [0, 0.28, -0.012],
        [-0.12, 0, 0],
        [1.03, capScaleY, 1.02],
      ),
    );
    // Nuca
    head.add(
      part(
        new THREE.SphereGeometry(0.315, 24, 14, 0, Math.PI * 2, Math.PI * 0.44, Math.PI * 0.34),
        hair,
        [0, 0.25, -0.06],
        [0, 0, 0],
        [1.0, 0.92, 0.92],
      ),
    );

    if (look.hairStyle === 'short' && !hasHatCover) {
      head.add(part(new RoundedBoxGeometry(0.36, 0.11, 0.18, 4, 0.05), hair, [-0.02, 0.52, 0.14], [-0.18, 0.12, 0.1]));
    }
    if (look.hairStyle === 'long') {
      for (const side of [-1, 1]) {
        head.add(part(new RoundedBoxGeometry(0.16, 0.54, 0.22, 4, 0.075), hair, [side * 0.24, 0.08, -0.05], [0, 0, side * 0.08]));
      }
      head.add(part(new RoundedBoxGeometry(0.56, 0.56, 0.18, 4, 0.08), hair, [0, 0.05, -0.22]));
      if (!hasHatCover) {
        head.add(part(new RoundedBoxGeometry(0.42, 0.09, 0.12, 3, 0.04), hair, [0, 0.46, 0.22], [-0.25, 0, 0]));
      }
    }
    if (look.hairStyle === 'bob') {
      for (const side of [-1, 1]) {
        head.add(part(new RoundedBoxGeometry(0.17, 0.34, 0.26, 4, 0.08), hair, [side * 0.25, 0.18, -0.04], [0, 0, side * -0.06]));
      }
      head.add(part(new RoundedBoxGeometry(0.56, 0.3, 0.18, 4, 0.08), hair, [0, 0.18, -0.22]));
      if (!hasHatCover) {
        head.add(part(new RoundedBoxGeometry(0.46, 0.085, 0.11, 3, 0.04), hair, [0, 0.45, 0.23], [-0.2, 0, 0]));
      }
    }
    if (look.hairStyle === 'curly') {
      const curls: Vec[] = [
        [0, 0.56, 0.08], [-0.15, 0.54, 0.07], [0.15, 0.54, 0.07],
        [-0.27, 0.44, 0.02], [0.27, 0.44, 0.02], [-0.31, 0.32, -0.06], [0.31, 0.32, -0.06],
        [-0.26, 0.46, -0.17], [0.26, 0.46, -0.17], [0, 0.54, -0.16],
        [-0.14, 0.48, -0.26], [0.14, 0.48, -0.26], [0, 0.36, -0.3],
      ];
      for (const [cx, cy, cz] of curls) {
        if (hasHatCover && cy > 0.47) continue;
        head.add(part(new THREE.SphereGeometry(0.105, 14, 12), hair, [cx, cy, cz]));
      }
    }
    if (look.hairStyle === 'spiky' && !hasHatCover) {
      const spikes: [Vec, Vec][] = [
        [[0, 0.62, 0.06], [-0.25, 0, 0]],
        [[-0.14, 0.58, 0.04], [-0.15, 0, 0.38]],
        [[0.14, 0.58, 0.04], [-0.15, 0, -0.38]],
        [[0, 0.57, -0.1], [-0.6, 0, 0]],
        [[-0.16, 0.51, -0.14], [-0.55, 0, 0.45]],
        [[0.16, 0.51, -0.14], [-0.55, 0, -0.45]],
        [[0.05, 0.55, 0.19], [0.35, 0, -0.15]],
      ];
      for (const [at, rot] of spikes) {
        head.add(part(new THREE.ConeGeometry(0.082, 0.22, 10), hair, at, rot));
      }
    }
    if (look.hairStyle === 'bun') {
      head.add(part(new THREE.TorusGeometry(0.082, 0.018, 10, 22), gold, [0, 0.56, -0.17], [0.85, 0, 0]));
      head.add(part(new THREE.SphereGeometry(0.125, 18, 14), hair, [0, 0.62, -0.22]));
    }
  }

  // Barba (5 estilos)
  if (look.beard === 'stubble') {
    head.add(
      part(
        new THREE.SphereGeometry(0.308, 24, 14, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.38),
        new THREE.MeshStandardMaterial({ color: mixColor(look.hair, look.skin, 0.35), roughness: 0.92 }),
        [0, 0.225, 0.025],
        [0.08, 0, 0],
        [1.01, 0.95, 0.99],
      ),
    );
  }
  if (look.beard === 'mustache' || look.beard === 'goatee' || look.beard === 'full') {
    for (const side of [-1, 1]) {
      head.add(
        tube(
          [
            [0, 0.178, 0.305],
            [side * 0.045, 0.172, 0.305],
            [side * 0.088, 0.156, 0.285],
          ],
          0.02,
          hairDark,
          12,
        ),
      );
    }
  }
  if (look.beard === 'goatee') {
    head.add(part(new RoundedBoxGeometry(0.12, 0.12, 0.08, 4, 0.036), hairDark, [0, 0.05, 0.255], [0.22, 0, 0]));
  }
  if (look.beard === 'full') {
    head.add(
      part(
        new THREE.SphereGeometry(0.315, 28, 16, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.44),
        hair,
        [0, 0.225, 0.022],
        [0.12, 0, 0],
        [1.02, 1.0, 1.0],
      ),
    );
    head.add(part(new RoundedBoxGeometry(0.24, 0.18, 0.12, 4, 0.055), hair, [0, 0.03, 0.22], [0.18, 0, 0]));
  }

  // Óculos (5 estilos, com lentes e hastes)
  if (look.glasses !== 'none') {
    const frameMat = look.glasses === 'round' ? gold : dark;
    const addTemples = (y: number, z: number) => {
      for (const side of [-1, 1]) {
        head.add(part(new RoundedBoxGeometry(0.015, 0.015, 0.27, 2, 0.004), frameMat, [side * 0.24, y, z - 0.135], [0, side * -0.26, 0]));
      }
    };
    if (look.glasses === 'visor') {
      head.add(
        part(
          new THREE.CylinderGeometry(0.322, 0.322, 0.13, 32, 1, true, -0.78, 1.56),
          glass('#d9a441', 0.72, 0.06),
          [0, 0.262, 0.01],
        ),
      );
      head.add(part(new THREE.TorusGeometry(0.322, 0.012, 8, 28, 1.62), dark, [0, 0.327, 0.01], [Math.PI / 2, 0, Math.PI / 2 - 0.81]));
      addTemples(0.275, 0.24);
    } else {
      const lensMat =
        look.glasses === 'sunglasses'
          ? glass('#171212', 0.88, 0.05)
          : glass('#f8ecd4', 0.22, 0.08);
      for (const side of [-1, 1]) {
        const scaleX = look.glasses === 'round' ? 1 : look.glasses === 'square' ? 1.15 : 1.18;
        const scaleY = look.glasses === 'round' ? 1 : look.glasses === 'square' ? 0.84 : 0.82;
        head.add(part(new THREE.TorusGeometry(0.072, 0.013, 10, 26), frameMat, [side * 0.112, 0.26, 0.3], [0, 0, 0], [scaleX, scaleY, 1]));
        head.add(part(new THREE.CircleGeometry(0.068, 24), lensMat, [side * 0.112, 0.26, 0.298], [0, 0, 0], [scaleX, scaleY, 1]));
      }
      head.add(part(new RoundedBoxGeometry(0.085, 0.016, 0.018, 2, 0.005), frameMat, [0, 0.27, 0.305]));
      addTemples(0.265, 0.26);
    }
  }

  // Chapéus e fone de estúdio (bem encaixados na cabeça)
  if (look.hat === 'headphones') {
    const padMat = matte('#201916', 0.88);
    const cupMat = lacquer(mixColor(look.clothing, '#1a1210', 0.35));
    head.add(part(new THREE.TorusGeometry(0.355, 0.028, 12, 40, Math.PI), padMat, [0, 0.275, -0.01], [0, 0, 0], [1.0, 1.06, 1.0]));
    head.add(part(new THREE.TorusGeometry(0.37, 0.012, 8, 40, Math.PI * 0.86), gold, [0, 0.28, -0.01], [0, 0, Math.PI * 0.07], [1.0, 1.06, 1.0]));
    for (const side of [-1, 1]) {
      const cup = new THREE.Group();
      cup.position.set(side * 0.345, 0.245, -0.005);
      cup.rotation.z = side * Math.PI / 2;
      cup.add(part(new THREE.CylinderGeometry(0.112, 0.112, 0.055, 28), padMat, [0, 0.01, 0]));
      cup.add(part(new THREE.CylinderGeometry(0.095, 0.105, 0.068, 28), cupMat, [0, -0.028, 0]));
      cup.add(part(new THREE.TorusGeometry(0.07, 0.009, 8, 24), gold, [0, -0.062, 0], [Math.PI / 2, 0, 0]));
      head.add(cup);
    }
  } else if (look.hat === 'cap') {
    const capMat = velvet(look.clothing);
    const brimMat = lacquer(mixColor(look.clothing, '#1a1210', 0.25));
    head.add(part(new THREE.SphereGeometry(0.342, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.48), capMat, [0, 0.32, -0.01], [-0.08, 0, 0], [1.04, 0.94, 1.05]));
    head.add(part(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 14), gold, [0, 0.635, -0.02]));
    head.add(part(new RoundedBoxGeometry(0.44, 0.035, 0.26, 4, 0.016), brimMat, [0, 0.37, 0.28], [0.08, 0, 0]));
  } else if (look.hat === 'beanie') {
    const knit = velvet(look.clothing);
    const fold = velvet(mixColor(look.clothing, '#1a1210', 0.2));
    head.add(part(new THREE.SphereGeometry(0.348, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), knit, [0, 0.33, -0.02], [-0.14, 0, 0], [1.04, 1.06, 1.04]));
    head.add(part(new THREE.TorusGeometry(0.328, 0.052, 12, 38), fold, [0, 0.365, -0.008], [Math.PI / 2 - 0.14, 0, 0], [1.04, 1.04, 0.85]));
    head.add(part(new THREE.SphereGeometry(0.082, 16, 14), fold, [0, 0.695, -0.1]));
  } else if (look.hat === 'beret') {
    const beretMat = velvet(mixColor(look.clothing, '#8f2424', 0.25));
    head.add(part(new THREE.SphereGeometry(0.355, 30, 16), beretMat, [0.06, 0.49, -0.03], [0.1, 0, -0.22], [1.14, 0.38, 1.06]));
    head.add(part(new THREE.CylinderGeometry(0.015, 0.015, 0.06, 10), beretMat, [0.1, 0.62, -0.04], [0, 0, -0.22]));
  } else if (look.hat === 'tophat') {
    const felt = velvet('#1b1412', '#d9b063');
    head.add(part(new THREE.CylinderGeometry(0.42, 0.42, 0.038, 36), felt, [0, 0.44, -0.01], [-0.08, 0, 0]));
    head.add(part(new THREE.CylinderGeometry(0.27, 0.24, 0.38, 32), felt, [0, 0.635, -0.025], [-0.08, 0, 0]));
    head.add(part(new THREE.CylinderGeometry(0.252, 0.246, 0.065, 32), gold, [0, 0.495, -0.015], [-0.08, 0, 0]));
  } else if (look.hat === 'crown') {
    const band = part(new THREE.CylinderGeometry(0.25, 0.23, 0.14, 30), gold, [0, 0.54, 0], [-0.06, 0, 0]);
    head.add(band);
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      const x = Math.sin(angle) * 0.235;
      const z = Math.cos(angle) * 0.235;
      head.add(part(new THREE.ConeGeometry(0.07, 0.16, 4), gold, [x, 0.67, z], [-0.06, angle, 0]));
      head.add(part(new THREE.SphereGeometry(0.026, 12, 10), gold, [x, 0.745, z]));
      if (i === 0 || i === 2 || i === 3) {
        head.add(part(new THREE.SphereGeometry(0.024, 12, 10), lacquer(i === 0 ? '#c93b2b' : '#2f9e58'), [x * 1.07, 0.545, z * 1.07]));
      }
    }
  }

  // Acessório de pescoço / palco
  if (look.accessory === 'scarf') {
    const scarfMat = velvet('#c93b2b', '#ffd7a1');
    body.add(part(new THREE.TorusGeometry(0.17, 0.06, 12, 28), scarfMat, [0, 1.09, 0.01], [Math.PI / 2, 0, 0]));
    body.add(part(new RoundedBoxGeometry(0.11, 0.34, 0.055, 3, 0.024), scarfMat, [0.11, 0.89, 0.175], [0, 0, -0.08]));
    body.add(part(new RoundedBoxGeometry(0.1, 0.22, 0.05, 3, 0.022), scarfMat, [0.02, 0.94, 0.165], [0, 0, 0.06]));
  } else if (look.accessory === 'bow') {
    const bowMat = lacquer('#c93b2b');
    body.add(part(new RoundedBoxGeometry(0.095, 0.075, 0.04, 3, 0.018), bowMat, [-0.06, 1.08, 0.155], [0, 0, 0.18]));
    body.add(part(new RoundedBoxGeometry(0.095, 0.075, 0.04, 3, 0.018), bowMat, [0.06, 1.08, 0.155], [0, 0, -0.18]));
    body.add(part(new RoundedBoxGeometry(0.042, 0.048, 0.046, 2, 0.012), gold, [0, 1.08, 0.162]));
  } else if (look.accessory === 'necklace') {
    body.add(
      tube(
        [
          [-0.14, 1.09, 0.08],
          [-0.11, 0.98, 0.17],
          [0, 0.92, 0.195],
          [0.11, 0.98, 0.17],
          [0.14, 1.09, 0.08],
        ],
        0.011,
        gold,
        24,
      ),
    );
    body.add(part(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 20), gold, [0, 0.875, 0.198], [Math.PI / 2, 0, 0]));
    body.add(part(new THREE.CircleGeometry(0.022, 16), dark, [0, 0.875, 0.208]));
  } else if (look.accessory === 'mic') {
    head.add(
      tube(
        [
          [-0.33, 0.21, -0.01],
          [-0.32, 0.14, 0.14],
          [-0.19, 0.125, 0.28],
          [-0.085, 0.132, 0.325],
        ],
        0.01,
        silver,
        20,
      ),
    );
    head.add(part(new THREE.SphereGeometry(0.032, 12, 10), dark, [-0.078, 0.132, 0.328], [0, 0, 0], [1.2, 0.9, 0.9]));
    head.add(part(new THREE.TorusGeometry(0.055, 0.01, 8, 18), dark, [-0.335, 0.225, -0.01], [0, Math.PI / 2, 0]));
  }

  root.userData.rig = {
    body,
    head,
    armLeft,
    armRight,
    eyes,
    nextBlink: 2.4,
    blinking: 0,
  } satisfies AvatarRig;

  return root;
}

export type AvatarMood = 'idle' | 'celebrate' | 'sad' | 'confused';

export function animateAvatar(root: THREE.Group, time: number, mood: AvatarMood | boolean = 'idle') {
  const rig = root.userData.rig as AvatarRig | undefined;
  if (!rig) return;
  const mode: AvatarMood = typeof mood === 'boolean' ? (mood ? 'celebrate' : 'idle') : mood;

  if (mode === 'celebrate') {
    const beat = time * 8.2;
    rig.body.position.y = Math.abs(Math.sin(beat)) * 0.16;
    rig.body.position.x = 0;
    rig.body.rotation.y = Math.sin(time * 3.4) * 0.18;
    rig.body.rotation.x = Math.sin(beat) * 0.05;
    rig.head.rotation.z = Math.sin(beat * 0.5) * 0.12;
    rig.head.rotation.x = -0.1 + Math.sin(beat) * 0.08;
    rig.armLeft.rotation.z = -2.45 + Math.sin(beat) * 0.28;
    rig.armRight.rotation.z = 2.45 - Math.sin(beat) * 0.28;
  } else if (mode === 'sad') {
    const slow = time * 2.2;
    rig.body.position.y = -0.03 + Math.sin(slow) * 0.01;
    rig.body.position.x = 0;
    rig.body.rotation.y = Math.sin(time * 2.4) * 0.04;
    rig.body.rotation.x = 0.11;
    rig.head.rotation.z = Math.sin(slow * 1.4) * 0.14;
    rig.head.rotation.x = 0.24 + Math.sin(slow) * 0.03;
    rig.armLeft.rotation.z = 0.2 + Math.sin(slow) * 0.03;
    rig.armRight.rotation.z = -0.2 - Math.sin(slow) * 0.03;
  } else if (mode === 'confused') {
    const sway = time * 2.6;
    rig.body.position.y = Math.sin(sway) * 0.022;
    rig.body.position.x = 0;
    rig.body.rotation.y = Math.sin(time * 1.4) * 0.2;
    rig.body.rotation.x = -0.02;
    rig.head.rotation.z = 0.24 + Math.sin(sway) * 0.08;
    rig.head.rotation.x = -0.04;
    rig.armLeft.rotation.z = 0.12;
    rig.armRight.rotation.z = 1.65 + Math.sin(sway * 1.6) * 0.14;
  } else {
    const beat = time * 2.1;
    rig.body.position.y = Math.sin(beat) * 0.028;
    rig.body.position.x = 0;
    rig.body.rotation.y = Math.sin(time * 0.65) * 0.055;
    rig.body.rotation.x = 0;
    rig.head.rotation.z = Math.sin(time * 1.1) * 0.04;
    rig.head.rotation.x = Math.sin(beat * 0.5) * 0.025;
    rig.armLeft.rotation.z = 0.06 + Math.sin(beat) * 0.055;
    rig.armRight.rotation.z = -0.06 - Math.sin(beat) * 0.055;
  }

  if (time >= rig.nextBlink) {
    rig.blinking = 0.14;
    rig.nextBlink = time + 2.8 + (Math.sin(time * 13.7) * 0.5 + 0.5) * 2.4;
  }
  const blinkElapsed = rig.nextBlink - 2.8 - time;
  if (mode === 'sad') {
    rig.eyes.scale.y = 0.52;
  } else if (blinkElapsed < 0 && rig.blinking > 0) {
    rig.eyes.scale.y = Math.max(0.12, 1 - Math.sin(Math.min(1, (-blinkElapsed) / 0.14) * Math.PI) * 0.9);
  } else {
    rig.eyes.scale.y = 1;
  }
}

export function disposeObject(object: THREE.Object3D | null | undefined) {
  if (!object) return;
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) {
        if (mat instanceof THREE.MeshStandardMaterial && mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
}
