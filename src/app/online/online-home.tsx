'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DEFAULT_AVATAR, type AvatarLook } from '../../game/avatar';
import { AvatarPreview } from '../../stage/avatar-preview';
import { AvatarEditor } from './avatar-editor';

export default function OnlineHome() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [avatar, setAvatar] = useState<AvatarLook>(DEFAULT_AVATAR);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Digite seu nome antes de abrir a sala.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/online', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ create: { name: trimmed, avatar } }),
      });
      const data = (await response.json()) as {
        error?: string;
        room?: { code: string };
        playerId?: string;
        token?: string;
      };
      if (!response.ok || !data.room || !data.playerId || !data.token) {
        throw new Error(data.error ?? 'Não foi possível criar a sala.');
      }
      sessionStorage.setItem(
        `stemshits:online:${data.room.code}`,
        JSON.stringify({ id: data.playerId, token: data.token, name: trimmed, avatar }),
      );
      router.push(`/online/${data.room.code}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível criar a sala.');
    } finally {
      setBusy(false);
    }
  }

  function enterRoom(event: React.FormEvent) {
    event.preventDefault();
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{5}$/.test(normalized)) {
      setError('Digite um código com 5 letras ou números.');
      return;
    }
    setError('');
    sessionStorage.setItem(
      'stemshits:online:pending-profile',
      JSON.stringify({ name: name.trim(), avatar }),
    );
    router.push(`/online/${normalized}`);
  }

  return (
    <main className="online-page">
      <nav className="online-nav">
        <Link href="/" className="wordmark">
          stemshits
        </Link>
        <Link href="/" className="enamel dark">
          Modo solo
        </Link>
      </nav>

      <section className="online-lobby-grid">
        <div className="online-hero-stage">
          <AvatarPreview look={avatar} accent="#c93b2b" />
        </div>

        <div className="online-amp">
          <header className="online-heading">
            <h1>Duelo no palco</h1>
            <p>Monte seu personagem, abra uma sala e descubra quem reconhece a música primeiro.</p>
          </header>

          <form className="online-form" onSubmit={create}>
            <label>
              <span>Seu nome na sala</span>
              <input
                value={name}
                maxLength={20}
                autoComplete="nickname"
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Wesley"
              />
            </label>
            <button type="submit" className="enamel" disabled={busy || !name.trim()}>
              {busy ? 'Abrindo sala…' : 'Criar sala'}
            </button>
          </form>

          <form className="online-join-row" onSubmit={enterRoom}>
            <label htmlFor="room-code">Ou entre com um código</label>
            <div className="online-join-controls">
              <input
                id="room-code"
                value={code}
                maxLength={5}
                autoComplete="off"
                onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="ABCDE"
              />
              <button type="submit" className="enamel dark" disabled={code.trim().length !== 5}>
                Entrar
              </button>
            </div>
          </form>

          {error && (
            <p className="online-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>

      <section className="online-amp online-editor-panel">
        <AvatarEditor value={avatar} onChange={setAvatar} />
      </section>
    </main>
  );
}
