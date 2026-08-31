// Multiplayer glue.
//
// The HOST's browser is authoritative: it runs the same game engine as
// the vs-AI mode (players.human = host seat, players.ai = guest seat)
// and publishes a REDACTED "guest view" through the backend room —
// the host's hand never leaves the host's browser. The guest posts
// moves; the host validates and applies them. The backend is a
// rendezvous + mailbox, not a referee.
import { call, encodeEmpty, encodeTexts, query, getSender } from '../thebes';
import {
  applyMove,
  calculateRoundScore,
  canCapture,
  findAllValidCaptures,
  type Card,
  type GameState,
  type MoveOutcome,
} from './gameLogic';

// ─── Room API (thin wrappers over the canister) ──────────────────────

export interface RoomStatus {
  phase: 'lobby' | 'playing' | 'dead' | 'gone';
  roomId?: string;
  hostName?: string;
  hostReady?: boolean;
  isPublic?: boolean;
  guestName?: string | null;
  guestReady?: boolean;
  youAre?: 'host' | 'guest' | 'spectator';
  seq?: number;
  /** Presence: each side's last heartbeat timestamp (consensus ms). */
  hostSeenMs?: number;
  guestSeenMs?: number | null;
  view?: GuestView | null;
  pendingMove?: MpMove | null;
}

/// A player looks "gone" after this much heartbeat silence (pings run
/// every PING_MS; this allows a couple of misses plus receipt latency).
export const PRESENCE_STALE_MS = 25_000;
export const PING_MS = 10_000;

/// Presence detector for the other player. Validator clocks differ, so
/// never compare their timestamps to ours — instead watch whether the
/// opponent's consensus-written heartbeat stamp keeps ADVANCING, timed
/// against our own wall clock.
export function createPresenceTracker(watch: 'host' | 'guest'): (s: RoomStatus) => boolean {
  let lastStamp: number | null = null;
  let lastAdvance = Date.now();
  return (s: RoomStatus): boolean => {
    if (s.phase === 'dead' || s.phase === 'gone') return true;
    const stamp = watch === 'guest' ? s.guestSeenMs : s.hostSeenMs;
    if (typeof stamp !== 'number') {
      // No opponent seated yet — nothing to be stale.
      lastAdvance = Date.now();
      return false;
    }
    if (stamp !== lastStamp) {
      lastStamp = stamp;
      lastAdvance = Date.now();
    }
    return Date.now() - lastAdvance > PRESENCE_STALE_MS;
  };
}

// Update calls share one per-browser nonce sequence — run them one at
// a time so a heartbeat can never race a move submission.
let updateChain: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const next = updateChain.then(fn, fn);
  updateChain = next.catch(() => {});
  return next;
}

export async function createRoom(playerName: string, isPublic: boolean): Promise<string> {
  return String(
    await serialized(() =>
      call('create_room', encodeTexts(getSender(), playerName, isPublic ? 'public' : 'private'))
    )
  );
}

/// An open public room, as listed by the browser screen.
export interface PublicRoom {
  roomId: string;
  hostName: string;
}

export async function listPublicRooms(): Promise<PublicRoom[]> {
  const raw = String(await query('list_public_rooms', encodeEmpty()));
  return JSON.parse(raw) as PublicRoom[];
}

export async function joinRoom(roomId: string, playerName: string): Promise<void> {
  await serialized(() => call('join_room', encodeTexts(roomId, getSender(), playerName)));
}

export async function setReady(roomId: string, ready: boolean): Promise<void> {
  await serialized(() => call('set_ready', encodeTexts(roomId, getSender(), ready ? '1' : '0')));
}

export async function startGame(roomId: string): Promise<void> {
  await serialized(() => call('start_game', encodeTexts(roomId, getSender())));
}

export async function postState(roomId: string, view: GuestView): Promise<void> {
  await serialized(() => call('post_state', encodeTexts(roomId, getSender(), JSON.stringify(view))));
}

export async function postMove(roomId: string, move: MpMove): Promise<void> {
  await serialized(() => call('post_move', encodeTexts(roomId, getSender(), JSON.stringify(move))));
}

export async function leaveRoom(roomId: string): Promise<void> {
  await serialized(() => call('leave_room', encodeTexts(roomId, getSender())));
}

export async function pingRoom(roomId: string): Promise<void> {
  await serialized(() => call('ping', encodeTexts(roomId, getSender())));
}

// ─── Active-room bookkeeping ─────────────────────────────────────────
//
// Navigation that bypasses a component's own leave button (the header
// logo, mostly) still needs to tell the room goodbye. Components
// register the room they occupy; App calls leaveActiveRoom() on any
// route home.

let activeRoom: string | null = null;

export function setActiveRoom(roomId: string | null): void {
  activeRoom = roomId;
}

export function leaveActiveRoom(): void {
  if (!activeRoom) return;
  const id = activeRoom;
  activeRoom = null;
  void leaveRoom(id).catch(() => {});
}

export async function roomStatus(roomId: string): Promise<RoomStatus> {
  const raw = String(await query('room_status', encodeTexts(roomId, getSender())));
  return JSON.parse(raw) as RoomStatus;
}

// ─── Guest view / move shapes ────────────────────────────────────────

export interface SeatScore {
  total: number;
  round: number;
}

export interface LastMove {
  by: 'host' | 'guest';
  card: Card;
  capturedCount: number;
  isBasra: boolean;
}

/// Everything the guest may know. Deliberately NO host hand.
export interface GuestView {
  floor: Card[];
  guestHand: Card[];
  hostHandCount: number;
  deckCount: number;
  turn: 'host' | 'guest';
  scores: { host: SeatScore; guest: SeatScore };
  roundOver: boolean;
  gameOver: boolean;
  winner: 'host' | 'guest' | null;
  lastMove: LastMove | null;
}

export interface MpMove {
  cardId: string;
  capturedIds: string[];
}

// ─── Host-side pure helpers (unit-tested) ────────────────────────────

/// Display-ready scores: settled totals plus the round in progress, so
/// captures and Basras show the moment they happen.
export function liveScores(state: GameState): { host: SeatScore; guest: SeatScore } {
  const live = state.roundOver
    ? { humanScore: state.players.human.roundScore, aiScore: state.players.ai.roundScore }
    : calculateRoundScore(state.players.human, state.players.ai, [], null, state.basras);
  return {
    host: {
      total: state.players.human.totalScore + (state.roundOver ? 0 : live.humanScore),
      round: live.humanScore,
    },
    guest: {
      total: state.players.ai.totalScore + (state.roundOver ? 0 : live.aiScore),
      round: live.aiScore,
    },
  };
}

/// Redact the authoritative state into what the guest is allowed to see.
export function buildGuestView(state: GameState, lastMove: LastMove | null): GuestView {
  const winner = state.gameOver
    ? state.players.human.totalScore > state.players.ai.totalScore
      ? 'host'
      : 'guest'
    : null;
  return {
    floor: state.floor,
    guestHand: state.players.ai.hand,
    hostHandCount: state.players.human.hand.length,
    deckCount: state.deck.length,
    turn: state.currentPlayer === 'human' ? 'host' : 'guest',
    scores: liveScores(state),
    roundOver: state.roundOver,
    gameOver: state.gameOver,
    winner,
    lastMove,
  };
}

export type GuestMoveResult =
  | { ok: true; outcome: MoveOutcome; lastMove: LastMove }
  | { ok: false; error: string };

/// Validate a guest-submitted move against the authoritative state and
/// apply it. Enforces the same rules the UI does: real cards, legal
/// capture combinations, and capture-when-possible.
export function applyGuestMove(state: GameState, move: MpMove): GuestMoveResult {
  if (state.currentPlayer !== 'ai') {
    return { ok: false, error: 'not the guest turn' };
  }
  const card = state.players.ai.hand.find((c) => c.id === move.cardId);
  if (!card) {
    return { ok: false, error: 'card not in guest hand' };
  }

  const selected: Card[] = [];
  for (const id of move.capturedIds) {
    const fc = state.floor.find((c) => c.id === id);
    if (!fc) return { ok: false, error: 'captured card not on floor' };
    if (selected.some((c) => c.id === id)) return { ok: false, error: 'duplicate capture' };
    selected.push(fc);
  }

  if (selected.length === 0) {
    // Playing to the floor is only legal when the card captures nothing.
    if (findAllValidCaptures(card, state.floor).length > 0) {
      return { ok: false, error: 'capture is mandatory when possible' };
    }
    const outcome = applyMove(state, 'ai', card, [], false);
    return {
      ok: true,
      outcome,
      lastMove: { by: 'guest', card, capturedCount: 0, isBasra: false },
    };
  }

  const check = canCapture(card, state.floor, selected);
  if (!check.canCapture) {
    return { ok: false, error: 'invalid capture combination' };
  }
  const outcome = applyMove(state, 'ai', card, check.capturedCards, check.isBasra);
  return {
    ok: true,
    outcome,
    lastMove: {
      by: 'guest',
      card,
      capturedCount: check.capturedCards.length,
      isBasra: check.isBasra,
    },
  };
}
