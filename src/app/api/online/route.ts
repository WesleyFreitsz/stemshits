import { NextResponse } from 'next/server';
import {
  availablePacks,
  createRoom,
  getPublicRoom,
  joinRoom,
  OnlineError,
  rematchRoom,
  skipLayer,
  startMatch,
  storageMode,
  submitGuess,
  voteCount,
  votePack,
} from '../../../server/online';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function errorResponse(error: unknown) {
  if (error instanceof OnlineError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json({ error: 'Falha inesperada ao atualizar a sala.' }, { status: 500 });
}

function readToken(request: Request, body?: Record<string, unknown>): string | null {
  const header = request.headers.get('x-player-token');
  if (header) return header;
  return typeof body?.token === 'string' ? body.token : null;
}

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code');
  if (!code) {
    return NextResponse.json({ packs: availablePacks(), storage: storageMode() });
  }
  try {
    const room = await getPublicRoom(code, readToken(request));
    return NextResponse.json({ room, packs: availablePacks(), storage: storageMode() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const raw: unknown = await request.json();
    if (typeof raw !== 'object' || raw === null) {
      throw new OnlineError('Requisição inválida.');
    }
    const body = raw as Record<string, unknown>;

    if ('create' in body && typeof body.create === 'object' && body.create !== null) {
      const input = body.create as Record<string, unknown>;
      return NextResponse.json(await createRoom(input.name, input.avatar));
    }

    if ('join' in body && typeof body.join === 'object' && body.join !== null) {
      const input = body.join as Record<string, unknown>;
      return NextResponse.json(await joinRoom(input.code, input.name, input.avatar));
    }

    const code = new URL(request.url).searchParams.get('code') ?? (typeof body.code === 'string' ? body.code : null);
    if (!code) throw new OnlineError('Informe o código da sala.');
    const token = readToken(request, body);

    switch (body.kind) {
      case 'vote':
        return NextResponse.json({ room: await votePack(code, token, body.pack) });
      case 'count':
        return NextResponse.json({ room: await voteCount(code, token, body.count) });
      case 'start':
        return NextResponse.json({ room: await startMatch(code, token) });
      case 'guess':
        return NextResponse.json(await submitGuess(code, token, body.guess));
      case 'skip':
        return NextResponse.json({ room: await skipLayer(code, token) });
      case 'rematch':
        return NextResponse.json({
          room: await rematchRoom(
            code,
            token,
            body.mode === 'same-pack' ? 'same-pack' : 'lobby',
            body.count,
          ),
        });
      default:
        throw new OnlineError('Ação inválida.');
    }
  } catch (error) {
    return errorResponse(error);
  }
}
