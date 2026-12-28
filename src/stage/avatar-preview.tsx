'use client';

import { useEffect, useRef, useState } from 'react';
import { avatarKey, type AvatarLook } from '../game/avatar';

let portraitRendererPromise: Promise<(look: AvatarLook) => string> | null = null;
const portraitCache = new Map<string, string>();

function loadPortraitRenderer() {
  if (portraitRendererPromise) return portraitRendererPromise;
  portraitRendererPromise = Promise.all([
    import('three'),
    import('three/examples/jsm/environments/RoomEnvironment.js'),
    import('./avatar'),
  ]).then(([THREE, { RoomEnvironment }, { buildAvatar, disposeObject }]) => {
    const size = 192;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.25;
    room.dispose();

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    camera.position.set(0.18, 1.56, 3.05);
    camera.lookAt(0, 1.38, 0);

    scene.add(new THREE.HemisphereLight('#fff2dc', '#241712', 0.65));
    const key = new THREE.SpotLight('#ffd7a1', 26, 12, 0.65, 0.55, 1.5);
    key.position.set(-1.6, 3.4, 2.8);
    key.target.position.set(0, 1.2, 0);
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight('#d9a441', 1.4);
    rim.position.set(2.2, 2.2, -1.8);
    scene.add(rim);

    return (look: AvatarLook) => {
      const id = avatarKey(look);
      const cached = portraitCache.get(id);
      if (cached) return cached;
      const avatar = buildAvatar(look);
      avatar.rotation.y = -0.18;
      scene.add(avatar);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      scene.remove(avatar);
      disposeObject(avatar);
      portraitCache.set(id, url);
      return url;
    };
  });
  return portraitRendererPromise;
}

export function AvatarPortrait({ look, className }: { look: AvatarLook; className?: string }) {
  const id = avatarKey(look);
  const [src, setSrc] = useState<string>(() => portraitCache.get(id) ?? '');

  useEffect(() => {
    let active = true;
    void loadPortraitRenderer().then((render) => {
      if (!active) return;
      setSrc(render(look));
    });
    return () => {
      active = false;
    };
  }, [id, look]);

  return (
    <div className={className ?? 'avatar-portrait'} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL gerada pelo renderer 3D local */}
      {src && <img src={src} alt="" width={72} height={72} />}
    </div>
  );
}

interface StageApi {
  setLook: (next: AvatarLook) => void;
  setCelebrate: (next: boolean) => void;
}

export function AvatarPreview({
  look,
  accent = '#c93b2b',
  celebrate = false,
}: {
  look: AvatarLook;
  accent?: string;
  celebrate?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<StageApi | null>(null);
  const latestLook = useRef(look);
  const latestCelebrate = useRef(celebrate);

  useEffect(() => {
    latestLook.current = look;
    api.current?.setLook(look);
  }, [look]);

  useEffect(() => {
    latestCelebrate.current = celebrate;
    api.current?.setCelebrate(celebrate);
  }, [celebrate]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let frame = 0;
    let cleanup = () => {};

    void Promise.all([
      import('three'),
      import('three/examples/jsm/environments/RoomEnvironment.js'),
      import('./avatar'),
    ]).then(([THREE, { RoomEnvironment }, avatarMod]) => {
      if (disposed || !element.isConnected) return;

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(element.clientWidth || 320, element.clientHeight || 360);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      element.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const night = new THREE.Color(accent).multiplyScalar(0.035).add(new THREE.Color('#0b0705'));
      scene.background = night;
      scene.fog = new THREE.FogExp2(night, 0.08);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const env = pmrem.fromScene(room, 0.04);
      scene.environment = env.texture;
      scene.environmentIntensity = 0.14;

      const camera = new THREE.PerspectiveCamera(
        30,
        (element.clientWidth || 320) / (element.clientHeight || 360),
        0.1,
        25,
      );
      camera.position.set(0, 1.5, 4.9);
      camera.lookAt(0, 1.05, 0);

      const backdrop = avatarMod.buildAvatarBackdrop(accent);
      scene.add(backdrop);

      scene.add(new THREE.HemisphereLight('#ffe9ca', '#1a0d07', 0.35));

      const key = new THREE.SpotLight('#ffd7a1', 55, 16, 0.48, 0.58, 1.6);
      key.position.set(-1.9, 4.4, 3.3);
      key.target.position.set(0, 0.9, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
      key.shadow.radius = 3;
      scene.add(key, key.target);

      const gelWash = new THREE.SpotLight(new THREE.Color(accent).lerp(new THREE.Color('#ffd7a1'), 0.18), 22, 10, 0.85, 0.9, 1.4);
      gelWash.position.set(1.2, 0.4, -0.7);
      gelWash.target.position.set(0, 1.9, -1.35);
      scene.add(gelWash, gelWash.target);

      const rim = new THREE.DirectionalLight('#d9a441', 1.15);
      rim.position.set(2.4, 2.8, -2.1);
      scene.add(rim);

      const turntable = new THREE.Group();
      scene.add(turntable);
      let character: import('three').Group | null = null;
      let yaw = -0.2;
      let targetYaw = -0.2;
      let dragging = false;
      let lastX = 0;

      const replaceCharacter = (next: AvatarLook) => {
        if (character) {
          turntable.remove(character);
          avatarMod.disposeObject(character);
        }
        character = avatarMod.buildAvatar(next);
        turntable.add(character);
      };
      replaceCharacter(latestLook.current);

      let celebrating = latestCelebrate.current;
      api.current = {
        setLook: replaceCharacter,
        setCelebrate: (next) => {
          celebrating = next;
        },
      };

      const onPointerDown = (event: PointerEvent) => {
        dragging = true;
        lastX = event.clientX;
        element.setPointerCapture(event.pointerId);
      };
      const onPointerMove = (event: PointerEvent) => {
        if (!dragging) return;
        const delta = event.clientX - lastX;
        lastX = event.clientX;
        targetYaw += delta * 0.012;
      };
      const onPointerUp = (event: PointerEvent) => {
        dragging = false;
        if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
      };
      const onResize = () => {
        const w = element.clientWidth;
        const h = element.clientHeight;
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };

      element.addEventListener('pointerdown', onPointerDown);
      element.addEventListener('pointermove', onPointerMove);
      element.addEventListener('pointerup', onPointerUp);
      element.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('resize', onResize);

      const timer = new THREE.Timer();
      timer.connect(document);

      const render = (stamp?: number) => {
        if (disposed) return;
        timer.update(stamp);
        const time = timer.getElapsed();
        yaw += (targetYaw - yaw) * 0.12;
        turntable.rotation.y = yaw;
        if (character) avatarMod.animateAvatar(character, time, celebrating);
        renderer.render(scene, camera);
        frame = window.requestAnimationFrame(render);
      };
      render();

      cleanup = () => {
        window.cancelAnimationFrame(frame);
        timer.disconnect();
        element.removeEventListener('pointerdown', onPointerDown);
        element.removeEventListener('pointermove', onPointerMove);
        element.removeEventListener('pointerup', onPointerUp);
        element.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('resize', onResize);
        api.current = null;
        avatarMod.disposeObject(character);
        avatarMod.disposeObject(backdrop);
        env.dispose();
        room.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [accent]);

  return (
    <div
      ref={host}
      className="avatar-stage"
      role="img"
      aria-label="Prévia 3D do seu bonequinho. Arraste para girar."
    >
      <span className="avatar-drag-hint" aria-hidden="true">
        Arraste para girar
      </span>
    </div>
  );
}
