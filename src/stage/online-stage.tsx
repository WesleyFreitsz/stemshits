'use client';

import { useEffect, useRef } from 'react';
import { avatarKey, type AvatarLook } from '../game/avatar';
import type { AvatarMood } from './avatar';

export interface StagePlayer {
  id: string;
  name: string;
  avatar: AvatarLook;
  mood: AvatarMood;
  moodAt: number;
  score: number;
  streak: number;
  isYou: boolean;
}

const MOOD_LABEL: Record<AvatarMood, string> = {
  idle: '',
  celebrate: 'Acertou!',
  sad: 'Errou',
  confused: 'Pulou',
};

const MOOD_HOLD_MS = 4500;

function activeMood(player: StagePlayer, now: number): AvatarMood {
  if (player.mood === 'idle') return 'idle';
  if (now - player.moodAt > MOOD_HOLD_MS) return 'idle';
  return player.mood;
}

export function OnlineStage({
  players,
  accent = '#c93b2b',
  celebrateKey = '',
}: {
  players: StagePlayer[];
  accent?: string;
  celebrateKey?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const playersRef = useRef(players);
  const celebrateKeyRef = useRef(celebrateKey);
  const syncRef = useRef<(() => void) | null>(null);
  const burstRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    playersRef.current = players;
    syncRef.current?.();
  }, [players]);

  useEffect(() => {
    if (celebrateKey && celebrateKey !== celebrateKeyRef.current) {
      burstRef.current?.();
    }
    celebrateKeyRef.current = celebrateKey;
  }, [celebrateKey]);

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

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.setSize(element.clientWidth || 800, element.clientHeight || 300);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      element.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const gel = new THREE.Color(accent);
      const night = gel.clone().multiplyScalar(0.035).add(new THREE.Color('#0b0705'));
      scene.background = night;
      scene.fog = new THREE.FogExp2(night, 0.035);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const env = pmrem.fromScene(room, 0.04);
      scene.environment = env.texture;
      scene.environmentIntensity = 0.14;

      const camera = new THREE.PerspectiveCamera(
        30,
        (element.clientWidth || 800) / (element.clientHeight || 300),
        0.1,
        40,
      );
      camera.position.set(0, 2.35, 8.2);
      camera.lookAt(0, 1.05, 0);

      // Piso de tábuas e cortina no padrão do palco principal
      const floorMat = new THREE.MeshStandardMaterial({
        map: avatarMod.woodFloorTexture(),
        roughness: 0.42,
        metalness: 0.04,
      });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, -0.5);
      floor.receiveShadow = true;
      scene.add(floor);

      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(14, 0.12, 0.14),
        new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.28, metalness: 0.9 }),
      );
      lip.position.set(0, -0.02, 2.48);
      scene.add(lip);

      const curtainGeo = new THREE.PlaneGeometry(14, 7.5, 220, 12);
      const pos = curtainGeo.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i);
        pos.setZ(i, Math.sin(x * 7.8 + Math.sin(x * 1.6) * 1.2) * 0.12);
      }
      curtainGeo.computeVertexNormals();
      const curtain = new THREE.Mesh(
        curtainGeo,
        new THREE.MeshPhysicalMaterial({
          color: gel.clone().multiplyScalar(0.32),
          roughness: 0.94,
          sheen: 1,
          sheenRoughness: 0.45,
          sheenColor: gel.clone().lerp(new THREE.Color('#ffd7a1'), 0.26),
        }),
      );
      curtain.position.set(0, 3.4, -2.55);
      scene.add(curtain);

      scene.add(new THREE.HemisphereLight('#ffe9ca', '#1a0d07', 0.36));

      const key = new THREE.SpotLight('#ffd7a1', 90, 22, 0.65, 0.58, 1.5);
      key.position.set(-2.5, 6.2, 4.8);
      key.target.position.set(0, 0.9, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
      key.shadow.radius = 3;
      scene.add(key, key.target);

      const wash = new THREE.SpotLight(gel.clone().lerp(new THREE.Color('#ffd7a1'), 0.15), 40, 14, 0.95, 0.95, 1.4);
      wash.position.set(0, 0.6, -1.2);
      wash.target.position.set(0, 3.2, -2.55);
      scene.add(wash, wash.target);

      const rim = new THREE.DirectionalLight('#d9a441', 1.15);
      rim.position.set(3.5, 3.2, -2.6);
      scene.add(rim);

      // Confete para comemorações
      const CONFETTI_COUNT = 90;
      const confettiGeo = new THREE.PlaneGeometry(0.09, 0.055);
      const confettiColors = ['#ffd7a1', '#d9a441', '#c93b2b', '#2f9e58', '#f8ecd4'];
      const confettiGroup = new THREE.Group();
      scene.add(confettiGroup);
      const confettiPieces = Array.from({ length: CONFETTI_COUNT }, (_, idx) => {
        const mesh = new THREE.Mesh(
          confettiGeo,
          new THREE.MeshBasicMaterial({ color: confettiColors[idx % confettiColors.length], side: THREE.DoubleSide }),
        );
        mesh.visible = false;
        confettiGroup.add(mesh);
        return { mesh, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, life: 0 };
      });
      let confettiActive = false;

      const burstConfetti = () => {
        confettiActive = true;
        for (const piece of confettiPieces) {
          piece.mesh.visible = true;
          piece.mesh.position.set((Math.random() - 0.5) * 3.8, 2.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6);
          piece.vx = (Math.random() - 0.5) * 1.8;
          piece.vy = 0.8 + Math.random() * 2.2;
          piece.vz = (Math.random() - 0.5) * 1.4;
          piece.rx = (Math.random() - 0.5) * 7;
          piece.ry = (Math.random() - 0.5) * 7;
          piece.life = 2.6 + Math.random() * 1.1;
        }
      };
      burstRef.current = burstConfetti;

      // Avatares na frente do palco
      const actors = new Map<string, { group: import('three').Group; lookHash: string }>();
      const stageActors = new THREE.Group();
      scene.add(stageActors);

      const layoutPlayers = () => {
        const list = playersRef.current;
        const alive = new Set(list.map((player) => player.id));
        for (const [id, actor] of actors) {
          if (!alive.has(id)) {
            stageActors.remove(actor.group);
            avatarMod.disposeObject(actor.group);
            actors.delete(id);
          }
        }
        const count = list.length;
        const spread = count <= 1 ? 0 : Math.min(6.4, (count - 1) * 1.65);
        const scale = count <= 4 ? 1 : Math.max(0.68, 1 - (count - 4) * 0.045);

        list.forEach((player, idx) => {
          const hash = avatarKey(player.avatar);
          let actor = actors.get(player.id);
          if (!actor || actor.lookHash !== hash) {
            if (actor) {
              stageActors.remove(actor.group);
              avatarMod.disposeObject(actor.group);
            }
            const group = avatarMod.buildAvatar(player.avatar);
            stageActors.add(group);
            actor = { group, lookHash: hash };
            actors.set(player.id, actor);
          }
          const t = count <= 1 ? 0 : idx / (count - 1) - 0.5;
          const x = t * spread;
          const z = -Math.abs(t) * 1.05 + 0.35;
          actor.group.position.set(x, 0, z);
          actor.group.rotation.y = -t * 0.25;
          actor.group.scale.setScalar(scale);
        });
      };

      layoutPlayers();
      syncRef.current = layoutPlayers;

      const onResize = () => {
        const w = element.clientWidth;
        const h = element.clientHeight;
        if (!w || !h) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      const timer = new THREE.Timer();
      timer.connect(document);
      const projected = new THREE.Vector3();

      const render = (stamp?: number) => {
        if (disposed) return;
        timer.update(stamp);
        const time = timer.getElapsed();
        const delta = Math.min(0.05, timer.getDelta());
        const now = Date.now();

        for (const player of playersRef.current) {
          const actor = actors.get(player.id);
          if (!actor) continue;
          const mood = activeMood(player, now);
          avatarMod.animateAvatar(actor.group, time + player.name.length * 0.37, mood);

          const labelEl = labelRefs.current.get(player.id);
          if (labelEl) {
            projected.set(actor.group.position.x, -0.04, actor.group.position.z + 0.25);
            projected.project(camera);
            const left = (projected.x * 0.5 + 0.5) * 100;
            const top = (-projected.y * 0.5 + 0.5) * 100;
            labelEl.style.left = `${left}%`;
            labelEl.style.top = `${top}%`;
            labelEl.dataset.mood = mood;
          }
        }

        if (confettiActive) {
          let anyAlive = false;
          for (const piece of confettiPieces) {
            if (piece.life <= 0) {
              piece.mesh.visible = false;
              continue;
            }
            anyAlive = true;
            piece.life -= delta;
            piece.vy -= 3.8 * delta;
            piece.mesh.position.x += piece.vx * delta;
            piece.mesh.position.y += piece.vy * delta;
            piece.mesh.position.z += piece.vz * delta;
            piece.mesh.rotation.x += piece.rx * delta;
            piece.mesh.rotation.y += piece.ry * delta;
            if (piece.mesh.position.y < 0.03) {
              piece.mesh.position.y = 0.03;
              piece.vy = 0;
              piece.vx *= 0.85;
              piece.vz *= 0.85;
            }
          }
          confettiActive = anyAlive;
        }

        renderer.render(scene, camera);
        frame = window.requestAnimationFrame(render);
      };
      render();

      cleanup = () => {
        window.cancelAnimationFrame(frame);
        timer.disconnect();
        window.removeEventListener('resize', onResize);
        syncRef.current = null;
        burstRef.current = null;
        for (const actor of actors.values()) avatarMod.disposeObject(actor.group);
        actors.clear();
        avatarMod.disposeObject(curtain);
        floor.geometry.dispose();
        floorMat.map?.dispose();
        floorMat.dispose();
        lip.geometry.dispose();
        (lip.material as import('three').Material).dispose();
        confettiGeo.dispose();
        for (const piece of confettiPieces) (piece.mesh.material as import('three').Material).dispose();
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
    <div className="online-stage-wrap">
      <div ref={host} className="online-stage-canvas" aria-label="Palco 3D com os jogadores da sala" />
      <div className="online-stage-labels" aria-hidden="true">
        {players.map((player) => {
          const moodText = MOOD_LABEL[player.mood];
          return (
            <div
              key={player.id}
              ref={(el) => {
                if (el) labelRefs.current.set(player.id, el);
                else labelRefs.current.delete(player.id);
              }}
              className={`online-stage-tag ${player.isYou ? 'is-you' : ''}`}
              data-mood={player.mood}
            >
              {moodText && <span className="online-stage-badge">{moodText}</span>}
              <strong>{player.name}</strong>
              <small>
                {player.score} pts
                {player.streak >= 2 ? ` · ${player.streak}x` : ''}
              </small>
            </div>
          );
        })}
      </div>
    </div>
  );
}
