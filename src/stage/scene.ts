import { gsap } from 'gsap';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildInstrument, type InstrumentKind } from './instruments.ts';

export interface StageOptions {
  instruments: InstrumentKind[];
  gel: string;
  still: boolean;
}

interface Lamp {
  light: THREE.SpotLight;
  beam: THREE.ShaderMaterial;
  lens: THREE.MeshBasicMaterial;
  instrument: THREE.Group;
  shakers: THREE.Object3D[];
  power: { value: number };
  on: boolean;
  hit: number;
  level: number;
}

const WARM = '#ffd7a1';
const TRUSS_HEIGHT = 4.25;
const LAMP_CANDELA = 150;
const SLOW_FRAME_MS = 20;
const MIN_PIXEL_RATIO = 0.8;
const CONFETTI = 170;
const BAND_WIDTH = 8.3;
const NARROW_BAND_WIDTH = 5.2;
const BAND_HEIGHT = 4.5;
const CURTAIN_HEIGHT = 15;
const spots: { at: [number, number, number]; turn: number; lamp: [number, number]; aim: number }[] = [
  { at: [0, 0.24, -1.35], turn: 0, lamp: [-0.35, 0.9], aim: 0.9 },
  { at: [-1.75, 0, 0.35], turn: 0.32, lamp: [-2.7, 1.6], aim: 0.95 },
  { at: [2.75, 0, -0.75], turn: -0.5, lamp: [3.2, 1.2], aim: 0.85 },
  { at: [-3.15, 0, -0.75], turn: 0.52, lamp: [-3.9, 1.0], aim: 0.85 },
  { at: [1.25, 0, 0.95], turn: -0.22, lamp: [1.0, 2.4], aim: 1.25 },
];

const WIDE = new Set<InstrumentKind>(['piano', 'organ', 'synth']);

function placesFor(instruments: InstrumentKind[]) {
  const places = [...spots];
  const slim = instruments.findIndex((kind, index) => index > 1 && index < 4 && !WIDE.has(kind));
  if (WIDE.has(instruments[1]) && slim > 0) [places[1], places[slim]] = [places[slim], places[1]];
  return places;
}

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function plankTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const pen = canvas.getContext('2d')!;
  const next = random(41);
  const plank = 1024 / 14;
  for (let column = 0; column < 14; column++) {
    let y = -next() * 500;
    while (y < 1024) {
      const length = 420 + next() * 380;
      const tone = 34 + next() * 13;
      pen.fillStyle = `hsl(${21 + next() * 7} ${38 + next() * 12}% ${tone}%)`;
      pen.fillRect(column * plank, y, plank, length);
      for (let grain = 0; grain < 22; grain++) {
        pen.fillStyle = `rgba(24,10,4,${next() * 0.16})`;
        pen.fillRect(column * plank + next() * plank, y, 0.6 + next() * 1.8, length);
      }
      pen.fillStyle = 'rgba(12,5,2,.75)';
      pen.fillRect(column * plank, y, plank, 2);
      y += length;
    }
    pen.fillStyle = 'rgba(12,5,2,.8)';
    pen.fillRect(column * plank, 0, 2, 1024);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.2, 1.3);
  texture.anisotropy = 8;
  return texture;
}

function curtain(gel: THREE.Color) {
  const geometry = new THREE.PlaneGeometry(15, CURTAIN_HEIGHT, 420, 24);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const drop = 0.5 - position.getY(index) / CURTAIN_HEIGHT;
    const fold = Math.sin(x * 9.5 + Math.sin(x * 1.7) * 1.4) * 0.13 + Math.sin(x * 21 + 1.3) * 0.028;
    position.setZ(index, fold * (0.72 + drop * 0.5));
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalMaterial({
    color: gel.clone().multiplyScalar(0.42),
    roughness: 0.94,
    sheen: 1,
    sheenRoughness: 0.42,
    sheenColor: gel.clone().lerp(new THREE.Color(WARM), 0.25),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, CURTAIN_HEIGHT / 2 - 0.2, -2.75);
  return mesh;
}

function amplifier(gel: string) {
  const group = new THREE.Group();
  const tolex = new THREE.MeshStandardMaterial({ color: '#1a1412', roughness: 0.75 });
  const cloth = new THREE.MeshStandardMaterial({ color: '#4a382a', roughness: 0.95 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(new RoundedBoxGeometry(0.92, 0.98, 0.4, 4, 0.04), tolex, 0, 0.5, 0);
  add(new RoundedBoxGeometry(0.8, 0.84, 0.02, 2, 0.01), cloth, 0, 0.5, 0.2);
  add(new RoundedBoxGeometry(0.86, 0.3, 0.32, 4, 0.03), tolex, 0, 1.15, 0);
  add(new RoundedBoxGeometry(0.74, 0.1, 0.02, 2, 0.008), new THREE.MeshStandardMaterial({ color: '#d6b26a', roughness: 0.3, metalness: 1 }), 0, 1.11, 0.16);
  add(new THREE.CircleGeometry(0.014, 16), new THREE.MeshBasicMaterial({ color: gel }), 0.32, 1.22, 0.163);
  return group;
}

function cable(points: [number, number, number][]) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.013, 7), new THREE.MeshStandardMaterial({ color: '#0d0a09', roughness: 0.55 }));
  mesh.castShadow = true;
  return mesh;
}

function beamMaterial(color: THREE.Color) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { color: { value: color }, strength: { value: 0 } },
    vertexShader: `
      varying float along;
      varying vec3 surface;
      varying vec3 eye;
      void main() {
        along = uv.y;
        surface = normalize(normalMatrix * normal);
        vec4 world = modelViewMatrix * vec4(position, 1.0);
        eye = normalize(-world.xyz);
        gl_Position = projectionMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float strength;
      varying float along;
      varying vec3 surface;
      varying vec3 eye;
      void main() {
        float edge = pow(abs(dot(normalize(surface), normalize(eye))), 2.6);
        float fall = pow(along, 1.7) * smoothstep(0.0, 0.25, along);
        gl_FragColor = vec4(color, edge * fall * strength);
      }`,
  });
}

export function createStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const gel = new THREE.Color(options.gel);
  const night = gel.clone().multiplyScalar(0.035).add(new THREE.Color('#0b0705'));
  scene.background = night;
  scene.fog = new THREE.FogExp2(night, 0.018);
  const environment = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const reflections = environment.fromScene(room, 0.04);
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.075;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const lookAt = new THREE.Vector3(0, 1.62, 0);
  let distance = 11;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(15, 7.4), new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.4, metalness: 0.02 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -0.9;
  floor.receiveShadow = true;
  const lip = new THREE.Mesh(new RoundedBoxGeometry(15, 0.5, 0.16, 3, 0.04), new THREE.MeshPhysicalMaterial({ color: '#2a140b', roughness: 0.35, clearcoat: 0.6 }));
  lip.position.set(0, -0.25, 2.84);
  const riser = new THREE.Mesh(new RoundedBoxGeometry(3.3, 0.24, 1.8, 4, 0.03), new THREE.MeshStandardMaterial({ color: '#21130d', roughness: 0.6 }));
  riser.position.set(0, 0.12, -1.45);
  riser.castShadow = riser.receiveShadow = true;
  const backdrop = curtain(gel);
  scene.add(floor, lip, riser, backdrop);

  for (const side of [-1, 1]) {
    const cabinet = amplifier(options.gel);
    cabinet.position.set(side * 2.05, 0, -1.75);
    cabinet.rotation.y = side * -0.16;
    scene.add(cabinet);
  }
  scene.add(
    cable([[1.25, 0.02, 0.95], [0.7, 0.014, 1.5], [1.4, 0.014, 2.0], [0.3, 0.014, 2.3], [-0.9, 0.014, 1.7], [-1.6, 0.014, 2.8]]),
    cable([[-1.75, 0.02, 0.4], [-1.2, 0.014, 0.7], [-1.0, 0.014, -0.1], [-1.9, 0.014, -0.6], [-2.05, 0.05, -1.5]]),
  );

  const trussMetal = new THREE.MeshStandardMaterial({ color: '#2b2522', roughness: 0.45, metalness: 0.9 });
  for (const [y, z] of [[TRUSS_HEIGHT + 0.12, 1.5], [TRUSS_HEIGHT + 0.42, 1.5]]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 15, 12), trussMetal);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, y, z);
    scene.add(bar);
  }

  scene.add(new THREE.HemisphereLight(gel.clone().lerp(new THREE.Color('#ffffff'), 0.4), '#1a0d07', 0.11));
  const rim = new THREE.DirectionalLight(gel.clone().lerp(new THREE.Color('#ffffff'), 0.35), 0.75);
  rim.position.set(-3, 4.2, -2.4);
  scene.add(rim);

  const washes = [-4.4, -1.5, 1.5, 4.4].map((x) => {
    const light = new THREE.SpotLight(gel.clone().lerp(new THREE.Color(WARM), 0.12), 0, 9, 0.85, 1, 1.6);
    light.position.set(x, 0.05, -1.95);
    light.target.position.set(x * 1.05, 4.2, -2.75);
    scene.add(light, light.target);
    return light;
  });

  const places = placesFor(options.instruments);
  const lamps: Lamp[] = options.instruments.map((kind, index) => {
    const place = places[index];
    const instrument = buildInstrument(kind, options.gel);
    instrument.position.set(...place.at);
    instrument.rotation.y = place.turn;
    scene.add(instrument);

    const tint = index % 2 === 0 ? new THREE.Color(WARM) : new THREE.Color(WARM).lerp(gel, 0.34);
    const from = new THREE.Vector3(place.lamp[0], TRUSS_HEIGHT, place.lamp[1]);
    const target = new THREE.Vector3(place.at[0], place.at[1] + place.aim * 0.62, place.at[2]);
    const light = new THREE.SpotLight(tint, 0, 14, 0.33, 0.55, 2);
    light.position.copy(from);
    light.target.position.copy(target);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.near = 1;
    light.shadow.camera.far = 12;
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.02;
    light.shadow.radius = 3;
    scene.add(light, light.target);

    const direction = target.clone().sub(from);
    const length = direction.length() * 1.22;
    const cone = new THREE.ConeGeometry(Math.tan(0.27) * length, length, 64, 1, true);
    cone.translate(0, -length / 2, 0);
    const beam = beamMaterial(tint.clone());
    const shaft = new THREE.Mesh(cone, beam);
    const aim = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), direction.normalize());
    shaft.position.copy(from);
    shaft.quaternion.copy(aim);
    scene.add(shaft);

    const can = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.155, 0.36, 28), trussMetal);
    housing.position.y = 0.14;
    const lens = new THREE.MeshBasicMaterial({ color: '#120d0a' });
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.138, 28), lens);
    glass.rotation.x = Math.PI / 2;
    glass.position.y = -0.043;
    can.add(housing, glass);
    can.position.copy(from);
    can.quaternion.copy(aim);
    scene.add(can);

    const shakers: THREE.Object3D[] = [];
    instrument.traverse((child) => {
      if (child.name !== 'shaker') return;
      child.userData.tilt = child.rotation.z;
      shakers.push(child);
    });
    return { light, beam, lens, instrument, shakers, power: { value: 0 }, on: false, hit: 0, level: 0 };
  });

  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshBasicMaterial(), 34);
  const matrix = new THREE.Matrix4();
  for (let index = 0; index < bulbs.count; index++) {
    bulbs.setMatrixAt(index, matrix.makeTranslation(-6.6 + index * 0.4, 0.03, 2.72));
    bulbs.setColorAt(index, new THREE.Color('#2a1a10'));
  }
  scene.add(bulbs);

  const next = random(7);
  const dustPositions = new Float32Array(260 * 3).map((_, index) => [(next() - 0.5) * 9, next() * 4.2, (next() - 0.6) * 4.5][index % 3]);
  const dustGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: WARM, size: 0.014, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  const confettiMaterial = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.35, metalness: 0.35 });
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.055, 0.09), confettiMaterial, CONFETTI);
  const papers = Array.from({ length: CONFETTI }, (_, index) => {
    confetti.setColorAt(index, new THREE.Color([options.gel, '#f3d08a', '#f4ead6', WARM][index % 4]));
    return { x: (next() - 0.5) * 8.5, z: (next() - 0.45) * 4, start: next() * 1.9, fall: 0.75 + next() * 0.55, spin: 2 + next() * 5, sway: next() * 6 };
  });
  confetti.visible = false;
  confetti.frustumCulled = false;
  scene.add(confetti);

  const mood = { solved: 0, party: -1 };
  const pointer = { x: 0, y: 0 };
  const drift = { x: 0, y: 0 };
  const paper = new THREE.Object3D();
  const bulbOff = new THREE.Color('#2a1a10');
  const bulbOn = new THREE.Color('#ffcf87');
  const bulbColor = new THREE.Color();
  const lensOff = new THREE.Color('#120d0a');

  function draw(time: number) {
    drift.x += (pointer.x - drift.x) * 0.045;
    drift.y += (pointer.y - drift.y) * 0.045;
    camera.position.set(drift.x * 1.15, 2.05 - drift.y * 0.4, distance);
    camera.lookAt(lookAt);

    for (const lamp of lamps) {
      lamp.level += (lamp.hit - lamp.level) * 0.35;
      const power = lamp.power.value;
      const pulse = 0.86 + lamp.level * 0.42;
      lamp.light.intensity = LAMP_CANDELA * power * pulse;
      lamp.beam.uniforms.strength.value = 0.17 * power * pulse;
      lamp.lens.color.copy(lensOff).lerp(lamp.light.color, power).multiplyScalar(1 + power * 1.6);
      lamp.instrument.scale.setScalar(1 + lamp.level * power * 0.022);
      lamp.shakers.forEach((cymbal, index) => {
        cymbal.rotation.z = cymbal.userData.tilt + Math.sin(time * 17 + index * 2) * lamp.level * power * 0.05;
      });
    }
    washes.forEach((light) => {
      light.intensity = 3.2 + mood.solved * 34;
    });
    for (let index = 0; index < bulbs.count; index++) {
      const chase = 0.55 + 0.45 * Math.sin(index * 0.9 - time * 5);
      bulbs.setColorAt(index, bulbColor.copy(bulbOff).lerp(bulbOn, mood.solved * (options.still ? 1 : chase)));
    }
    bulbs.instanceColor!.needsUpdate = true;
    dust.rotation.y = Math.sin(time * 0.05) * 0.16;
    dust.position.y = Math.sin(time * 0.13) * 0.12;

    if (mood.party >= 0) {
      const elapsed = time - mood.party;
      confetti.visible = elapsed < 9;
      papers.forEach((piece, index) => {
        const age = Math.max(0, elapsed - piece.start);
        const y = Math.max(0.012, 5 - age * piece.fall);
        const airborne = y > 0.012;
        paper.position.set(piece.x + (airborne ? Math.sin(age * 2 + piece.sway) * 0.16 : 0), y, piece.z);
        paper.rotation.set(airborne ? age * piece.spin : Math.PI / 2, 0, airborne ? age * piece.spin * 0.6 : piece.sway);
        paper.updateMatrix();
        confetti.setMatrixAt(index, paper.matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  let clock = 0;
  let sharpness = 1;
  let frameCost = 16;
  let settled = 0;
  const pixelRatio = () => Math.min(window.devicePixelRatio, 1.5) * sharpness;
  const tick = (time: number, delta: number) => {
    clock = time;
    frameCost += (Math.min(delta, 60) - frameCost) * 0.06;
    if (++settled > 45 && frameCost > SLOW_FRAME_MS && pixelRatio() > MIN_PIXEL_RATIO) {
      sharpness *= 0.86;
      settled = 0;
      renderer.setPixelRatio(pixelRatio());
    }
    draw(time);
  };

  function strike(lamp: Lamp, on: boolean, delay: number) {
    gsap.killTweensOf(lamp.power);
    if (options.still || !on) {
      gsap.to(lamp.power, { value: on ? 1 : 0, duration: options.still ? 0 : 0.5, delay: options.still ? 0 : delay, ease: 'power2.out', onUpdate: options.still ? () => draw(0) : undefined });
      return;
    }
    gsap.timeline({ delay }).to(lamp.power, { value: 0.55, duration: 0.05 }).to(lamp.power, { value: 0.08, duration: 0.09 }).to(lamp.power, { value: 1, duration: 0.75, ease: 'power3.out' });
  }

  return {
    light(count: number, solved: boolean, celebrate: boolean) {
      lamps.forEach((lamp, index) => {
        const on = index < count;
        if (on === lamp.on) return;
        lamp.on = on;
        strike(lamp, on, on ? 0.12 * index : 0);
      });
      gsap.to(mood, { solved: solved ? 1 : 0, duration: options.still ? 0 : 1.4, ease: 'power2.out' });
      if (celebrate && !options.still) mood.party = clock;
      renderer.shadowMap.needsUpdate = true;
      if (options.still) gsap.delayedCall(0, () => draw(0));
    },
    levels(values: number[]) {
      lamps.forEach((lamp, index) => {
        lamp.hit = values[index] ?? 0;
      });
    },
    point(x: number, y: number) {
      if (!options.still) Object.assign(pointer, { x, y });
    },
    frame(width: number, height: number, bandWidth = width / height < 0.8 ? NARROW_BAND_WIDTH : BAND_WIDTH) {
      renderer.setPixelRatio(pixelRatio());
      renderer.setSize(width, height, false);
      const reach = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      distance = Math.max(BAND_HEIGHT / reach, bandWidth / (reach * (width / height))) + 0.6;
      camera.clearViewOffset();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.position.set(0, 2.05, distance);
      camera.lookAt(lookAt);
      camera.updateMatrixWorld();
      const edge = new THREE.Vector3(0, -0.07, 2.9).project(camera);
      camera.setViewOffset(width, height, 0, ((1 - edge.y) / 2 - 1) * height, width, height);
      renderer.shadowMap.needsUpdate = true;
      draw(clock);
    },
    run(active: boolean) {
      gsap.ticker.remove(tick);
      if (active && !options.still) gsap.ticker.add(tick);
    },
    dispose() {
      gsap.ticker.remove(tick);
      lamps.forEach((lamp) => gsap.killTweensOf(lamp.power));
      gsap.killTweensOf(mood);
      scene.traverse((child) => {
        if (child instanceof THREE.Light || child instanceof THREE.InstancedMesh) child.dispose();
        if (!(child instanceof THREE.Mesh || child instanceof THREE.Points)) return;
        child.geometry.dispose();
        for (const material of [child.material].flat() as THREE.Material[]) {
          (material as THREE.MeshStandardMaterial).map?.dispose();
          material.dispose();
        }
      });
      room.dispose();
      reflections.dispose();
      environment.dispose();
      renderer.setSize(1, 1, false);
      renderer.dispose();
    },
  };
}

export type Stage = ReturnType<typeof createStage>;
