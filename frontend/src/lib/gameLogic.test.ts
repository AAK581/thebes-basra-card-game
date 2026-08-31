import { describe, it, expect } from 'vitest';
import {
  initializeDeck,
  dealInitialCards,
  findAllValidCaptures,
  findBestCapture,
  canCapture,
  calculateRoundScore,
  getAIMove,
  applyMove,
  refillHands,
  settleRound,
  newGame,
  newRound,
  WINNING_SCORE,
  type Card,
  type GameState,
  type MoveOutcome,
  type Player,
} from './gameLogic';

// Run a move through its follow-up phases (what the UI does after a pause).
function applyMoveToCompletion(
  gs: GameState,
  player: 'human' | 'ai',
  card: Card,
  captured: Card[],
  isBasra: boolean
): MoveOutcome {
  let out = applyMove(gs, player, card, captured, isBasra);
  while (out.phase !== 'continue') {
    out = out.phase === 'refill' ? refillHands(out.state) : settleRound(out.state);
  }
  return out;
}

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
    deck: [],
    floor: [],
    players: { human: player(), ai: player() },
    currentPlayer: 'human',
    lastCapture: null,
    basras: { human: 0, ai: 0 },
    gameOver: false,
    roundOver: false,
    ...overrides,
  };
}

describe('deck and dealing', () => {
  it('builds a full 52-card deck with unique cards', () => {
    const deck = initializeDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((x) => `${x.rank}${x.suit}`)).size).toBe(52);
    expect(new Set(deck.map((x) => x.id)).size).toBe(52);
  });

  it('deals 4/4/4 with no Jacks or 7♦ on the floor', () => {
    for (let i = 0; i < 50; i++) {
      const { playerHand, aiHand, floor, remainingDeck } = dealInitialCards(initializeDeck());
      expect(playerHand).toHaveLength(4);
      expect(aiHand).toHaveLength(4);
      expect(floor).toHaveLength(4);
      expect(remainingDeck).toHaveLength(40);
      expect(floor.some((x) => x.rank === 'J')).toBe(false);
      expect(floor.some((x) => x.rank === '7' && x.suit === '♦')).toBe(false);
    }
  });
});

describe('capture rules', () => {
  it('Kings highlight only Kings', () => {
    const floor = [c('K', '♥'), c('5', '♠'), c('K', '♣')];
    const found = findAllValidCaptures(c('K', '♦'), floor);
    expect(found.map((x) => x.rank)).toEqual(['K', 'K']);
  });

  it('8 highlights rank matches and sum combos, not face cards', () => {
    const floor = [c('8', '♥'), c('3', '♠'), c('5', '♣'), c('Q', '♦')];
    const found = findAllValidCaptures(c('8', '♦'), floor);
    expect(found.map((x) => x.rank).sort()).toEqual(['3', '5', '8']);
  });

  it('7♦ highlights the whole floor', () => {
    const floor = [c('K', '♥'), c('9', '♠'), c('Q', '♣')];
    expect(findAllValidCaptures(c('7', '♦'), floor)).toHaveLength(3);
  });

  it('rejects an invalid selection superset: 6 cannot take [2,4,4]', () => {
    const floor = [c('2', '♥'), c('4', '♠'), c('4', '♣')];
    const result = canCapture(c('6', '♦'), floor, floor);
    expect(result.canCapture).toBe(false);
  });

  it('accepts a rank match combined with a sum combo: 6 takes [6,2,4]', () => {
    const floor = [c('6', '♥'), c('2', '♠'), c('4', '♣'), c('K', '♦')];
    const result = canCapture(c('6', '♦'), floor, floor.slice(0, 3));
    expect(result.canCapture).toBe(true);
    expect(result.isBasra).toBe(false); // King remains on floor
  });

  it('clearing the whole floor is a Basra', () => {
    const floor = [c('3', '♠'), c('5', '♣')];
    const result = canCapture(c('8', '♦'), floor, floor);
    expect(result.canCapture).toBe(true);
    expect(result.isBasra).toBe(true);
  });

  it('Jack clears the floor without a Basra', () => {
    const floor = [c('3', '♠'), c('K', '♣')];
    const result = canCapture(c('J', '♦'), floor, [floor[0]]);
    expect(result.canCapture).toBe(true);
    expect(result.capturedCards).toHaveLength(2);
    expect(result.isBasra).toBe(false);
  });

  it('7♦ Basra only when numeric sum ≤10 and no face cards', () => {
    expect(canCapture(c('7', '♦'), [c('4', '♠'), c('6', '♣')], [c('4', '♠')]).isBasra).toBe(true);
    expect(canCapture(c('7', '♦'), [c('9', '♠'), c('6', '♣')], [c('9', '♠')]).isBasra).toBe(false);
    expect(canCapture(c('7', '♦'), [c('2', '♠'), c('K', '♣')], [c('2', '♠')]).isBasra).toBe(false);
  });
});

describe('findBestCapture (AI-safe captures)', () => {
  it('never returns an invalid superset: 6 against [2,4,4] takes exactly one pair', () => {
    const floor = [c('2', '♥'), c('4', '♠'), c('4', '♣')];
    const best = findBestCapture(c('6', '♦'), floor);
    expect(best.cards).toHaveLength(2);
    expect(canCapture(c('6', '♦'), floor, best.cards).canCapture).toBe(true);
  });

  it('takes multiple disjoint combos: 6 against [2,4,5,1] takes all four', () => {
    const floor = [c('2', '♥'), c('4', '♠'), c('5', '♣'), c('A', '♦')];
    const best = findBestCapture(c('6', '♦'), floor);
    expect(best.cards).toHaveLength(4);
    expect(best.isBasra).toBe(true);
    expect(canCapture(c('6', '♦'), floor, best.cards).canCapture).toBe(true);
  });

  it('King takes only Kings and it is not a Basra if others remain', () => {
    const floor = [c('K', '♥'), c('3', '♠')];
    const best = findBestCapture(c('K', '♦'), floor);
    expect(best.cards.map((x) => x.rank)).toEqual(['K']);
    expect(best.isBasra).toBe(false);
  });

  it('AI move is always a legal capture', () => {
    const gs = state({
      floor: [c('2', '♥'), c('4', '♠'), c('4', '♣'), c('Q', '♦')],
      players: {
        human: player({ hand: [c('9', '♥')] }),
        ai: player({ hand: [c('6', '♠'), c('Q', '♣')] }),
      },
      currentPlayer: 'ai',
    });
    const move = getAIMove(gs);
    expect(move.capturedCards.length).toBeGreaterThan(0);
    const check = canCapture(move.card, gs.floor, move.capturedCards);
    expect(check.canCapture).toBe(true);
  });
});

describe('round scoring', () => {
  it('card points: 10♦=3, 2♣=2, aces and jacks 1 each', () => {
    const human = player({ captured: [c('10', '♦'), c('2', '♣'), c('A', '♠'), c('J', '♥')] });
    const { humanScore, aiScore } = calculateRoundScore(human, player(), [], null, { human: 0, ai: 0 });
    expect(humanScore).toBe(3 + 2 + 1 + 1);
    expect(aiScore).toBe(0);
  });

  it('basra bonuses add +10 each', () => {
    const { humanScore, aiScore } = calculateRoundScore(player(), player(), [], null, { human: 2, ai: 1 });
    expect(humanScore).toBe(20);
    expect(aiScore).toBe(10);
  });

  it('remaining floor goes to the last capturer', () => {
    const floor = [c('10', '♦')];
    const { humanScore } = calculateRoundScore(player(), player(), floor, 'human', { human: 0, ai: 0 });
    expect(humanScore).toBe(3);
    const { aiScore } = calculateRoundScore(player(), player(), floor, 'ai', { human: 0, ai: 0 });
    expect(aiScore).toBe(3);
  });

  it('majority of cards needs 27+', () => {
    const humanPile = Array.from({ length: 27 }, () => c('3', '♥'));
    const aiPile = Array.from({ length: 25 }, () => c('4', '♥'));
    const { humanScore, aiScore } = calculateRoundScore(
      player({ captured: humanPile }),
      player({ captured: aiPile }),
      [],
      null,
      { human: 0, ai: 0 }
    );
    expect(humanScore).toBe(3);
    expect(aiScore).toBe(0);
  });
});

describe('game flow (applyMove)', () => {
  it('a normal move passes the turn', () => {
    const gs = state({
      deck: [c('5', '♥'), c('5', '♠'), c('5', '♣'), c('5', '♦'), c('6', '♥'), c('6', '♠'), c('6', '♣'), c('6', '♦')],
      floor: [c('9', '♥')],
      players: {
        human: player({ hand: [c('3', '♥'), c('4', '♥')] }),
        ai: player({ hand: [c('2', '♥'), c('8', '♥')] }),
      },
    });
    const { state: next } = applyMove(gs, 'human', gs.players.human.hand[0], [], false);
    expect(next.currentPlayer).toBe('ai');
    expect(next.floor).toHaveLength(2);
    expect(next.roundOver).toBe(false);
  });

  it('empty hands mid-round deal fresh hands without scoring', () => {
    const deck = [c('5', '♥'), c('5', '♠'), c('5', '♣'), c('5', '♦'), c('6', '♥'), c('6', '♠'), c('6', '♣'), c('6', '♦')];
    const gs = state({
      deck,
      floor: [c('9', '♥')],
      players: {
        human: player({ hand: [], captured: [c('10', '♦')] }),
        ai: player({ hand: [c('3', '♥')] }),
      },
      currentPlayer: 'ai',
    });
    const moveOut = applyMove(gs, 'ai', gs.players.ai.hand[0], [], false);
    // the move itself leaves the table untouched so the UI can pause on it
    expect(moveOut.phase).toBe('refill');
    expect(moveOut.state.players.human.hand).toHaveLength(0);
    const { state: next } = refillHands(moveOut.state);
    expect(next.players.human.hand).toHaveLength(4);
    expect(next.players.ai.hand).toHaveLength(4);
    expect(next.deck).toHaveLength(0);
    expect(next.roundOver).toBe(false);
    // no scoring happened mid-round
    expect(next.players.human.totalScore).toBe(0);
    expect(next.players.human.captured).toHaveLength(1);
  });

  it('deck exhausted settles the round exactly once (no double counting)', () => {
    const gs = state({
      deck: [],
      floor: [],
      players: {
        human: player({ hand: [c('3', '♥')], captured: [c('10', '♦')], totalScore: 5 }),
        ai: player({ hand: [], captured: [c('2', '♣')], totalScore: 7 }),
      },
      basras: { human: 1, ai: 0 },
    });
    const moveOut = applyMove(gs, 'human', gs.players.human.hand[0], [], false);
    expect(moveOut.phase).toBe('settle');
    const { state: next } = settleRound(moveOut.state);
    expect(next.roundOver).toBe(true);
    expect(next.gameOver).toBe(false);
    // human: 3 (10♦) + 10 (basra) = 13 on top of 5; the played 3♥ went to
    // the floor and is lost (no lastCapture to award it to)
    expect(next.players.human.roundScore).toBe(13);
    expect(next.players.human.totalScore).toBe(18);
    expect(next.players.ai.roundScore).toBe(2);
    expect(next.players.ai.totalScore).toBe(9);
  });

  it('remaining floor is awarded via lastCapture at settlement', () => {
    const gs = state({
      deck: [],
      floor: [c('10', '♦')],
      players: {
        human: player({ hand: [c('3', '♥')] }),
        ai: player({ hand: [] }),
      },
      lastCapture: 'ai',
    });
    const { state: next } = applyMoveToCompletion(gs, 'human', gs.players.human.hand[0], [], false);
    // floor had 10♦ plus the played 3♥; both go to AI (last capturer)
    expect(next.players.ai.roundScore).toBe(3);
    expect(next.floor).toHaveLength(0);
  });

  it(`reaching ${WINNING_SCORE} ends the game`, () => {
    const gs = state({
      deck: [],
      floor: [],
      players: {
        human: player({ hand: [c('3', '♥')], captured: [c('10', '♦')], totalScore: 119 }),
        ai: player({ hand: [], totalScore: 4 }),
      },
    });
    const { state: next, events } = applyMoveToCompletion(gs, 'human', gs.players.human.hand[0], [], false);
    expect(next.gameOver).toBe(true);
    expect(next.players.human.totalScore).toBe(122);
    expect(events.some((e) => e.kind === 'gameWon' && e.winner === 'human')).toBe(true);
  });

  it('a basra during the move is counted in settlement', () => {
    const floorCard = c('5', '♥');
    const gs = state({
      deck: [],
      floor: [floorCard],
      players: {
        human: player({ hand: [c('5', '♠')] }),
        ai: player({ hand: [] }),
      },
    });
    const { state: next } = applyMoveToCompletion(gs, 'human', gs.players.human.hand[0], [floorCard], true);
    expect(next.basras.human).toBe(1);
    expect(next.players.human.roundScore).toBe(10);
  });

  it('newRound keeps totals and resets piles, basras and floor', () => {
    const gs = state({
      players: {
        human: player({ captured: [c('9', '♥')], totalScore: 30, roundScore: 12 }),
        ai: player({ captured: [c('8', '♥')], totalScore: 20, roundScore: 2 }),
      },
      basras: { human: 2, ai: 1 },
      roundOver: true,
    });
    const next = newRound(gs);
    expect(next.players.human.totalScore).toBe(30);
    expect(next.players.human.captured).toHaveLength(0);
    expect(next.players.human.roundScore).toBe(0);
    expect(next.basras).toEqual({ human: 0, ai: 0 });
    expect(next.players.human.hand).toHaveLength(4);
    expect(next.floor).toHaveLength(4);
    expect(next.roundOver).toBe(false);
  });

  it('a full simulated game terminates and scores stay consistent', () => {
    for (let run = 0; run < 5; run++) {
      let gs = newGame();
      let safety = 5000;
      while (!gs.gameOver && safety-- > 0) {
        if (gs.roundOver) {
          gs = newRound(gs);
          continue;
        }
        const mover = gs.currentPlayer;
        const hand = gs.players[mover].hand;
        // both players play like the AI for the simulation
        const move = getAIMove(
          mover === 'ai' ? gs : { ...gs, players: { ...gs.players, ai: gs.players[mover] } }
        );
        const card = hand.find((x) => x.id === move.card.id) ?? hand[0];
        const best = findBestCapture(card, gs.floor);
        if (best.cards.length > 0) {
          const check = canCapture(card, gs.floor, best.cards);
          expect(check.canCapture).toBe(true);
        }
        gs = applyMoveToCompletion(gs, mover, card, best.cards, best.isBasra).state;
      }
      expect(safety).toBeGreaterThan(0);
      expect(gs.gameOver).toBe(true);
      const { human, ai } = gs.players;
      expect(Math.max(human.totalScore, ai.totalScore)).toBeGreaterThanOrEqual(WINNING_SCORE);
      expect(human.totalScore).not.toBe(ai.totalScore);
    }
  });
});
