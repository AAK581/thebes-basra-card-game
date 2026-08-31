export interface Card {
  id: string;
  rank: string;
  suit: string;
  value: number;
}

export interface Player {
  hand: Card[];
  captured: Card[];
  roundScore: number;
  totalScore: number;
}

export interface GameState {
  deck: Card[];
  floor: Card[];
  players: {
    human: Player;
    ai: Player;
  };
  currentPlayer: 'human' | 'ai';
  lastCapture: 'human' | 'ai' | null;
  basras: { human: number; ai: number };
  gameOver: boolean;
  roundOver: boolean;
}

export interface CaptureResult {
  canCapture: boolean;
  capturedCards: Card[];
  isBasra: boolean;
}

export interface AIMove {
  card: Card;
  capturedCards: Card[];
  isBasra: boolean;
}

/// Structured happenings the UI narrates. The engine stays
/// language-neutral: boards format these via i18n (and the multiplayer
/// host substitutes the guest's name for the 'ai' seat).
export type GameEvent =
  | { kind: 'newHands' }
  | { kind: 'floorToLast'; to: 'human' | 'ai' }
  | { kind: 'roundOver'; human: number; ai: number }
  | { kind: 'gameWon'; winner: 'human' | 'ai'; human: number; ai: number }
  | { kind: 'tied'; at: number }
  | { kind: 'totals'; human: number; ai: number; target: number };

export interface MoveOutcome {
  state: GameState;
  events: GameEvent[];
  /**
   * What must happen next: 'continue' — next player's turn; 'refill' —
   * both hands are empty and the deck can deal again (call refillHands);
   * 'settle' — the deck is out, score the round (call settleRound).
   * Refill/settle are deliberately NOT applied here so the UI can show
   * the final card of a hand before the table changes.
   */
  phase: 'continue' | 'refill' | 'settle';
}

export const WINNING_SCORE = 121;

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function getCardValue(rank: string): number {
  if (rank === 'A') return 1;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return parseInt(rank);
}

// Numeric cards can take part in sum captures; Kings and Queens cannot.
function isNumericCard(rank: string): boolean {
  return rank !== 'K' && rank !== 'Q';
}

// End-of-round card points: 10♦=3, 2♣=2, each Ace=1, each Jack=1.
function cardPointValue(card: Card): number {
  if (card.rank === '10' && card.suit === '♦') return 3;
  if (card.rank === '2' && card.suit === '♣') return 2;
  if (card.rank === 'A' || card.rank === 'J') return 1;
  return 0;
}

export function initializeDeck(): Card[] {
  const deck: Card[] = [];
  let id = 0;

  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}${suit}-${id++}`,
        rank,
        suit,
        value: getCardValue(rank),
      });
    }
  }

  // Fisher–Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

export function dealInitialCards(deck: Card[]) {
  let currentDeck = [...deck];
  let floor: Card[] = [];
  let playerHand: Card[] = [];
  let aiHand: Card[] = [];

  // Keep dealing until we get a valid floor (no Jacks or 7♦)
  let validDeal = false;
  while (!validDeal) {
    floor = currentDeck.slice(0, 4);
    playerHand = currentDeck.slice(4, 8);
    aiHand = currentDeck.slice(8, 12);
    currentDeck = currentDeck.slice(12);

    const hasJack = floor.some(card => card.rank === 'J');
    const hasSeven = floor.some(card => card.rank === '7' && card.suit === '♦');

    if (!hasJack && !hasSeven) {
      validDeal = true;
    } else {
      // Reshuffle a fresh deck and redeal everything
      currentDeck = initializeDeck();
    }
  }

  return {
    playerHand,
    aiHand,
    floor,
    remainingDeck: currentDeck,
  };
}

/// All floor cards that can participate in SOME valid capture with the
/// played card. Used for highlighting — the union may not itself be a
/// single valid capture (canCapture validates the final selection).
export function findAllValidCaptures(playedCard: Card, floor: Card[]): Card[] {
  if (floor.length === 0) return [];

  const validCards: Card[] = [];

  // Jack captures everything (no Basra bonus)
  if (playedCard.rank === 'J') {
    return [...floor];
  }

  // 7♦ always captures everything (Basra bonus depends on conditions checked elsewhere)
  if (playedCard.rank === '7' && playedCard.suit === '♦') {
    return [...floor];
  }

  // King can only capture other Kings
  if (playedCard.rank === 'K') {
    return floor.filter(f => f.rank === 'K');
  }

  // Queen can only capture other Queens
  if (playedCard.rank === 'Q') {
    return floor.filter(f => f.rank === 'Q');
  }

  // For numeric cards: rank matching and sum matching
  const rankMatches = floor.filter(f => f.rank === playedCard.rank);
  validCards.push(...rankMatches);

  // Sum matching - only with numeric cards (exclude K and Q from floor)
  const numericFloorCards = floor.filter(f => isNumericCard(f.rank));

  for (let i = 1; i <= numericFloorCards.length; i++) {
    const combinations = getCombinations(numericFloorCards, i);
    for (const combo of combinations) {
      const sum = combo.reduce((s, c) => s + c.value, 0);
      if (sum === playedCard.value) {
        combo.forEach(card => {
          if (!validCards.some(v => v.id === card.id)) {
            validCards.push(card);
          }
        });
      }
    }
  }

  return validCards;
}

export function canCapture(playedCard: Card, floor: Card[], selectedFloorCards: Card[]): CaptureResult {
  if (selectedFloorCards.length === 0) {
    return { canCapture: false, capturedCards: [], isBasra: false };
  }

  // Jack captures everything (no Basra bonus)
  if (playedCard.rank === 'J') {
    return {
      canCapture: true,
      capturedCards: floor,
      isBasra: false,
    };
  }

  // 7♦ always captures everything.
  // Basra bonus only if sum of numerical cards ≤10 and no Queens or Kings.
  if (playedCard.rank === '7' && playedCard.suit === '♦') {
    return {
      canCapture: true,
      capturedCards: floor,
      isBasra: sevenOfDiamondsIsBasra(floor),
    };
  }

  // King can only capture Kings
  if (playedCard.rank === 'K') {
    const allKings = selectedFloorCards.every(c => c.rank === 'K');
    if (allKings) {
      const isBasra = selectedFloorCards.length === floor.length;
      return {
        canCapture: true,
        capturedCards: selectedFloorCards,
        isBasra,
      };
    }
    return { canCapture: false, capturedCards: [], isBasra: false };
  }

  // Queen can only capture Queens
  if (playedCard.rank === 'Q') {
    const allQueens = selectedFloorCards.every(c => c.rank === 'Q');
    if (allQueens) {
      const isBasra = selectedFloorCards.length === floor.length;
      return {
        canCapture: true,
        capturedCards: selectedFloorCards,
        isBasra,
      };
    }
    return { canCapture: false, capturedCards: [], isBasra: false };
  }

  // Numeric card: same-rank matches are always valid; everything else in
  // the selection must partition into sum combinations.
  const remainingCards = selectedFloorCards.filter(f => f.rank !== playedCard.rank);

  if (remainingCards.length > 0) {
    const allNumeric = remainingCards.every(c => isNumericCard(c.rank));
    if (!allNumeric) {
      return { canCapture: false, capturedCards: [], isBasra: false };
    }

    const isValid = canPartitionIntoValidSums(remainingCards, playedCard.value);

    if (!isValid) {
      return { canCapture: false, capturedCards: [], isBasra: false };
    }
  }

  const isBasra = selectedFloorCards.length === floor.length;
  return {
    canCapture: true,
    capturedCards: selectedFloorCards,
    isBasra,
  };
}

function sevenOfDiamondsIsBasra(floor: Card[]): boolean {
  const hasFaceCards = floor.some(card => card.rank === 'Q' || card.rank === 'K');
  const numericalCards = floor.filter(card => isNumericCard(card.rank));
  const numericalSum = numericalCards.reduce((sum, card) => sum + card.value, 0);
  return !hasFaceCards && numericalSum <= 10;
}

// Can this set of cards be partitioned into groups that each sum to targetValue?
function canPartitionIntoValidSums(cards: Card[], targetValue: number): boolean {
  if (cards.length === 0) return true;

  for (let size = 1; size <= cards.length; size++) {
    const combinations = getCombinations(cards, size);

    for (const combo of combinations) {
      const sum = combo.reduce((s, c) => s + c.value, 0);

      if (sum === targetValue) {
        const remaining = cards.filter(c => !combo.some(cc => cc.id === c.id));

        if (canPartitionIntoValidSums(remaining, targetValue)) {
          return true;
        }
      }
    }
  }

  return false;
}

/// The LARGEST floor set the played card can legally capture in one move:
/// same-rank matches plus a maximum set of disjoint sum-combinations.
/// Unlike findAllValidCaptures, the result is always a valid capture.
export function findBestCapture(playedCard: Card, floor: Card[]): { cards: Card[]; isBasra: boolean } {
  if (floor.length === 0) return { cards: [], isBasra: false };

  if (playedCard.rank === 'J') {
    return { cards: [...floor], isBasra: false };
  }

  if (playedCard.rank === '7' && playedCard.suit === '♦') {
    return { cards: [...floor], isBasra: sevenOfDiamondsIsBasra(floor) };
  }

  if (playedCard.rank === 'K' || playedCard.rank === 'Q') {
    const matches = floor.filter(f => f.rank === playedCard.rank);
    return {
      cards: matches,
      isBasra: matches.length > 0 && matches.length === floor.length,
    };
  }

  const rankMatches = floor.filter(f => f.rank === playedCard.rank);
  // Same-rank cards are already taken by rank; a multi-card sum group can
  // never contain one anyway (it alone equals the target).
  const sumCandidates = floor.filter(
    f => isNumericCard(f.rank) && f.rank !== playedCard.rank
  );
  const bestSumSet = maxDisjointSumCover(sumCandidates, playedCard.value);

  const cards = [...rankMatches, ...bestSumSet];
  return {
    cards,
    isBasra: cards.length > 0 && cards.length === floor.length,
  };
}

// All subsets of `cards` whose values sum exactly to `target`.
function subsetsSummingTo(cards: Card[], target: number): Card[][] {
  const results: Card[][] = [];
  const current: Card[] = [];
  const recurse = (idx: number, remaining: number) => {
    if (remaining === 0) {
      results.push([...current]);
      return;
    }
    if (idx >= cards.length || remaining < 0) return;
    current.push(cards[idx]);
    recurse(idx + 1, remaining - cards[idx].value);
    current.pop();
    recurse(idx + 1, remaining);
  };
  recurse(0, target);
  return results;
}

// Maximum-cardinality union of DISJOINT groups, each summing to `target`.
function maxDisjointSumCover(cards: Card[], target: number): Card[] {
  // Pathologically large floors (only reachable through long discard
  // stalemates) get a greedy fallback to keep the search bounded.
  if (cards.length > 18) {
    const taken: Card[] = [];
    let pool = [...cards];
    for (;;) {
      const combo = subsetsSummingTo(pool, target)[0];
      if (!combo) break;
      taken.push(...combo);
      const ids = new Set(combo.map(c => c.id));
      pool = pool.filter(c => !ids.has(c.id));
    }
    return taken;
  }

  let best: Card[] = [];
  const search = (pool: Card[], acc: Card[]) => {
    if (acc.length > best.length) best = [...acc];
    if (pool.length === 0) return;
    const [first, ...rest] = pool;
    const needed = target - first.value;
    if (needed === 0) {
      search(rest, [...acc, first]);
    } else if (needed > 0) {
      for (const combo of subsetsSummingTo(rest, needed)) {
        const ids = new Set(combo.map(c => c.id));
        search(rest.filter(c => !ids.has(c.id)), [...acc, first, ...combo]);
      }
    }
    search(rest, acc); // branches where `first` stays on the floor
  };
  search(cards, []);
  return best;
}

export function performCapture(
  gameState: GameState,
  player: 'human' | 'ai',
  playedCard: Card,
  capturedCards: Card[]
): GameState {
  const playerData = gameState.players[player];
  const newHand = playerData.hand.filter(c => c.id !== playedCard.id);

  if (capturedCards.length > 0) {
    const newCaptured = [...playerData.captured, playedCard, ...capturedCards];
    const newFloor = gameState.floor.filter(c => !capturedCards.some(cc => cc.id === c.id));

    return {
      ...gameState,
      floor: newFloor,
      players: {
        ...gameState.players,
        [player]: {
          ...playerData,
          hand: newHand,
          captured: newCaptured,
        },
      },
      lastCapture: player,
    };
  } else {
    const newFloor = [...gameState.floor, playedCard];

    return {
      ...gameState,
      floor: newFloor,
      players: {
        ...gameState.players,
        [player]: {
          ...playerData,
          hand: newHand,
        },
      },
    };
  }
}

export function calculateRoundScore(
  humanPlayer: Player,
  aiPlayer: Player,
  remainingFloor: Card[],
  lastCapture: 'human' | 'ai' | null,
  basras: { human: number; ai: number }
): { humanScore: number; aiScore: number } {
  let humanScore = 0;
  let aiScore = 0;

  // Award remaining floor cards to last capturer
  const humanCaptured = [...humanPlayer.captured];
  const aiCaptured = [...aiPlayer.captured];

  if (lastCapture === 'human') {
    humanCaptured.push(...remainingFloor);
  } else if (lastCapture === 'ai') {
    aiCaptured.push(...remainingFloor);
  }

  // Majority of cards (27+) = 3 points
  const humanCardCount = humanCaptured.length;
  const aiCardCount = aiCaptured.length;

  if (humanCardCount > aiCardCount && humanCardCount >= 27) {
    humanScore += 3;
  } else if (aiCardCount > humanCardCount && aiCardCount >= 27) {
    aiScore += 3;
  }

  // Majority of diamonds (6+... 13 diamonds means 7+ is a strict majority) = 3 points
  const humanDiamonds = humanCaptured.filter(c => c.suit === '♦').length;
  const aiDiamonds = aiCaptured.filter(c => c.suit === '♦').length;

  if (humanDiamonds > aiDiamonds && humanDiamonds >= 6) {
    humanScore += 3;
  } else if (aiDiamonds > humanDiamonds && aiDiamonds >= 6) {
    aiScore += 3;
  }

  // Card points: 10♦=3, 2♣=2, Aces and Jacks 1 each
  humanScore += humanCaptured.reduce((s, c) => s + cardPointValue(c), 0);
  aiScore += aiCaptured.reduce((s, c) => s + cardPointValue(c), 0);

  // Basra bonuses: +10 each
  humanScore += basras.human * 10;
  aiScore += basras.ai * 10;

  return { humanScore, aiScore };
}

export function getAIMove(gameState: GameState): AIMove {
  const aiHand = gameState.players.ai.hand;
  const floor = gameState.floor;

  let best: AIMove | null = null;
  let bestScore = -1;

  for (const card of aiHand) {
    const { cards, isBasra } = findBestCapture(card, floor);
    if (cards.length === 0) continue;
    // Prefer more cards; a Basra outweighs any card-count difference.
    const score = cards.length + (isBasra ? 100 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { card, capturedCards: cards, isBasra };
    }
  }

  if (best) return best;

  // No capture possible: discard the least valuable card — first by
  // end-of-round card points, then by face value.
  const sortedHand = [...aiHand].sort(
    (a, b) => cardPointValue(a) - cardPointValue(b) || a.value - b.value
  );
  return {
    card: sortedHand[0],
    capturedCards: [],
    isBasra: false,
  };
}

function getCombinations<T>(array: T[], size: number): T[][] {
  if (size === 0) return [[]];
  if (array.length === 0) return [];

  const [first, ...rest] = array;
  const withFirst = getCombinations(rest, size - 1).map(combo => [first, ...combo]);
  const withoutFirst = getCombinations(rest, size);

  return [...withFirst, ...withoutFirst];
}

// ─── Round / game flow ───────────────────────────────────────────────
//
// A ROUND is one full pass through the deck: initial deal of 4/4/4,
// then fresh 4-card hands whenever both hands empty, until the deck
// runs out. Only then is the round scored — captured piles accumulate
// across hands within the round. First to 121 total wins; otherwise
// the next round starts with a fresh shuffled deck.

export function newGame(): GameState {
  const deck = initializeDeck();
  const { playerHand, aiHand, floor, remainingDeck } = dealInitialCards(deck);

  return {
    deck: remainingDeck,
    floor,
    players: {
      human: { hand: playerHand, captured: [], roundScore: 0, totalScore: 0 },
      ai: { hand: aiHand, captured: [], roundScore: 0, totalScore: 0 },
    },
    currentPlayer: 'human',
    lastCapture: null,
    basras: { human: 0, ai: 0 },
    gameOver: false,
    roundOver: false,
  };
}

/// Start the next round: fresh deck and piles, totals carried over.
export function newRound(state: GameState): GameState {
  const deck = initializeDeck();
  const { playerHand, aiHand, floor, remainingDeck } = dealInitialCards(deck);

  return {
    deck: remainingDeck,
    floor,
    players: {
      human: { ...state.players.human, hand: playerHand, captured: [], roundScore: 0 },
      ai: { ...state.players.ai, hand: aiHand, captured: [], roundScore: 0 },
    },
    currentPlayer: 'human',
    lastCapture: null,
    basras: { human: 0, ai: 0 },
    gameOver: false,
    roundOver: false,
  };
}

/// Apply one full move (already validated). When both hands empty out,
/// the returned phase says whether refillHands or settleRound must
/// follow — the caller decides when (so the move stays visible first).
export function applyMove(
  state: GameState,
  player: 'human' | 'ai',
  playedCard: Card,
  capturedCards: Card[],
  isBasra: boolean
): MoveOutcome {
  const events: GameEvent[] = [];

  let next = performCapture(state, player, playedCard, capturedCards);
  if (isBasra) {
    next = {
      ...next,
      basras: { ...next.basras, [player]: next.basras[player] + 1 },
    };
  }

  const handsEmpty =
    next.players.human.hand.length === 0 && next.players.ai.hand.length === 0;

  if (!handsEmpty) {
    return {
      state: { ...next, currentPlayer: player === 'human' ? 'ai' : 'human' },
      events,
      phase: 'continue',
    };
  }

  return {
    state: next,
    events,
    phase: next.deck.length >= 8 ? 'refill' : 'settle',
  };
}

/// Mid-round: deal fresh 4-card hands; floor and captured piles stay.
export function refillHands(state: GameState): MoveOutcome {
  return {
    state: {
      ...state,
      deck: state.deck.slice(8),
      players: {
        human: { ...state.players.human, hand: state.deck.slice(0, 4) },
        ai: { ...state.players.ai, hand: state.deck.slice(4, 8) },
      },
      currentPlayer: 'human',
    },
    events: [{ kind: 'newHands' }],
    phase: 'continue',
  };
}

/// Deck exhausted: award the remaining floor, score the round, and
/// check for a winner.
export function settleRound(state: GameState): MoveOutcome {
  const events: GameEvent[] = [];

  const scores = calculateRoundScore(
    state.players.human,
    state.players.ai,
    state.floor,
    state.lastCapture,
    state.basras
  );

  if (state.floor.length > 0 && state.lastCapture) {
    events.push({ kind: 'floorToLast', to: state.lastCapture });
  }

  const humanTotal = state.players.human.totalScore + scores.humanScore;
  const aiTotal = state.players.ai.totalScore + scores.aiScore;

  const settled: GameState = {
    ...state,
    floor: [],
    players: {
      human: {
        ...state.players.human,
        roundScore: scores.humanScore,
        totalScore: humanTotal,
      },
      ai: {
        ...state.players.ai,
        roundScore: scores.aiScore,
        totalScore: aiTotal,
      },
    },
    roundOver: true,
  };

  events.push({ kind: 'roundOver', human: scores.humanScore, ai: scores.aiScore });

  const someoneWon =
    (humanTotal >= WINNING_SCORE || aiTotal >= WINNING_SCORE) && humanTotal !== aiTotal;

  if (someoneWon) {
    events.push({
      kind: 'gameWon',
      winner: humanTotal > aiTotal ? 'human' : 'ai',
      human: humanTotal,
      ai: aiTotal,
    });
    return { state: { ...settled, gameOver: true }, events, phase: 'continue' };
  }

  if (humanTotal >= WINNING_SCORE && aiTotal === humanTotal) {
    events.push({ kind: 'tied', at: humanTotal });
  } else {
    events.push({ kind: 'totals', human: humanTotal, ai: aiTotal, target: WINNING_SCORE });
  }

  return { state: settled, events, phase: 'continue' };
}
