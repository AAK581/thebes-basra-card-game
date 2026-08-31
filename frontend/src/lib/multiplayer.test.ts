import { describe, it, expect } from 'vitest';
import { newGame, type Card, type GameState, type Player } from './gameLogic';
import { applyGuestMove, buildGuestView, liveScores } from './multiplayer';

let nextId = 0;
function c(rank: string, suit: string): Card {
  const value =
    rank === 'A' ? 1 : rank === 'J' || rank === 'Q' || rank === 'K' ? 10 : parseInt(rank);
  return { id: `${rank}${suit}-t${nextId++}`, rank, suit, value };
}

function player(overrides: Partial<Player> = {}): Player {
  return { hand: [], captured: [], roundScore: 0, totalScore: 0, ...overrides };
}

function state(overrides: Partial<GameState> = {}): GameState {
  return {
    deck: [c('5', '♥'), c('5', '♠'), c('5', '♣'), c('5', '♦'), c('6', '♥'), c('6', '♠'), c('6', '♣'), c('6', '♦')],
    floor: [],
    players: { human: player(), ai: player() },
    currentPlayer: 'ai',
    lastCapture: null,
    basras: { human: 0, ai: 0 },
    gameOver: false,
    roundOver: false,
    ...overrides,
  };
}

describe('buildGuestView', () => {
  it('never leaks the host hand', () => {
    const gs = newGame();
    const view = buildGuestView(gs, null);
    const json = JSON.stringify(view);
    for (const card of gs.players.human.hand) {
      expect(json).not.toContain(card.id);
    }
    expect(view.hostHandCount).toBe(4);
    expect(view.guestHand).toHaveLength(4);
    expect(view.turn).toBe('host');
  });

  it('reports the winner at game over', () => {
    const gs = state({
      gameOver: true,
      roundOver: true,
      players: {
        human: player({ totalScore: 100 }),
        ai: player({ totalScore: 125 }),
      },
    });
    expect(buildGuestView(gs, null).winner).toBe('guest');
  });

  it('live scores include an unsettled basra', () => {
    const gs = state({ basras: { human: 0, ai: 1 } });
    expect(liveScores(gs).guest.total).toBe(10);
    expect(buildGuestView(gs, null).scores.guest.round).toBe(10);
  });
});

describe('applyGuestMove', () => {
  it('applies a legal rank capture', () => {
    const floorCard = c('7', '♥');
    const handCard = c('7', '♠');
    const gs = state({
      floor: [floorCard, c('K', '♦')],
      players: { human: player({ hand: [c('2', '♥')] }), ai: player({ hand: [handCard] }) },
    });
    const res = applyGuestMove(gs, { cardId: handCard.id, capturedIds: [floorCard.id] });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.outcome.state.players.ai.captured).toHaveLength(2);
      expect(res.lastMove.by).toBe('guest');
      expect(res.lastMove.capturedCount).toBe(1);
    }
  });

  it('rejects when it is not the guest turn', () => {
    const gs = state({ currentPlayer: 'human' });
    const res = applyGuestMove(gs, { cardId: 'x', capturedIds: [] });
    expect(res.ok).toBe(false);
  });

  it('rejects a card the guest does not hold', () => {
    const gs = state({ players: { human: player(), ai: player({ hand: [c('3', '♥')] }) } });
    const res = applyGuestMove(gs, { cardId: 'nope', capturedIds: [] });
    expect(res.ok).toBe(false);
  });

  it('rejects an invalid capture superset (6 taking [2,4,4])', () => {
    const floor = [c('2', '♥'), c('4', '♠'), c('4', '♣')];
    const handCard = c('6', '♦');
    const gs = state({
      floor,
      players: { human: player({ hand: [c('9', '♥')] }), ai: player({ hand: [handCard] }) },
    });
    const res = applyGuestMove(gs, { cardId: handCard.id, capturedIds: floor.map(x => x.id) });
    expect(res.ok).toBe(false);
  });

  it('enforces capture-when-possible on a play-to-floor', () => {
    const floorCard = c('8', '♥');
    const handCard = c('8', '♠');
    const gs = state({
      floor: [floorCard],
      players: { human: player({ hand: [c('2', '♥')] }), ai: player({ hand: [handCard] }) },
    });
    const res = applyGuestMove(gs, { cardId: handCard.id, capturedIds: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('mandatory');
  });

  it('a guest 7♦ sweep carries the basra flag', () => {
    const floor = [c('2', '♥'), c('3', '♠')];
    const handCard = c('7', '♦');
    const gs = state({
      floor,
      players: { human: player({ hand: [c('9', '♥')] }), ai: player({ hand: [handCard] }) },
    });
    const res = applyGuestMove(gs, { cardId: handCard.id, capturedIds: floor.map(x => x.id) });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.lastMove.isBasra).toBe(true);
      expect(res.outcome.state.basras.ai).toBe(1);
    }
  });
});
