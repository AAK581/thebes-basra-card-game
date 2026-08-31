import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RotateCcw, Sparkles, Trophy, Play } from 'lucide-react';
import BoardView from './BoardView';
import ScoreBoard from './ScoreBoard';
import LeaderboardDialog from './LeaderboardDialog';
import {
  canCapture,
  findAllValidCaptures,
  getAIMove,
  applyMove,
  refillHands,
  settleRound,
  newGame,
  newRound,
  calculateRoundScore,
  type GameState,
  type Card,
  type MoveOutcome,
} from '../lib/gameLogic';
import { formatGameEvent, useLang } from '../lib/i18n';
import type { MemphisAuth } from '../useMemphis';
import type { Profile } from '../useProfile';
import { preloadCardAssets } from '../lib/preload';

// Jacks and the 7♦ sweep the whole floor in one motion.
function isSweepCard(card: Card): boolean {
  return card.rank === 'J' || (card.rank === '7' && card.suit === '♦');
}

// How long the last card of a hand stays visible before the table
// changes (new hands dealt, or the round settles).
const HAND_TRANSITION_MS = 1400;

export default function GameBoard({ auth, profile }: { auth: MemphisAuth; profile: Profile }) {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [selectedFloorCards, setSelectedFloorCards] = useState<Card[]>([]);
  const [highlightedFloorCards, setHighlightedFloorCards] = useState<Card[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [isAnimating, setIsAnimating] = useState(false);
  const [tempAlert, setTempAlert] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const { t, cards } = useLang();

  const addMessage = useCallback((message: string) => {
    setMessages(prev => [...prev, message]);
  }, []);

  const showTempAlert = useCallback((message: string) => {
    setTempAlert(message);
    setTimeout(() => {
      setTempAlert(null);
    }, 3000);
  }, []);

  const clearTempAlert = useCallback(() => {
    setTempAlert(null);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedCard(null);
    setSelectedFloorCards([]);
    setHighlightedFloorCards([]);
  }, []);

  // Publish a move's outcome. When the hand just emptied, the table
  // stays as the move left it for a beat before dealing / settling —
  // isAnimating blocks all input during that window.
  const applyOutcome = useCallback((outcome: MoveOutcome) => {
    outcome.events.forEach((e) => addMessage(formatGameEvent(e, t, t('score.ai'))));
    setGameState(outcome.state);
    if (outcome.phase === 'continue') {
      setIsAnimating(false);
      return;
    }
    setTimeout(() => {
      const next = outcome.phase === 'refill' ? refillHands(outcome.state) : settleRound(outcome.state);
      next.events.forEach((e) => addMessage(formatGameEvent(e, t, t('score.ai'))));
      setGameState(next.state);
      setIsAnimating(false);
    }, HAND_TRANSITION_MS);
  }, [addMessage, t]);

  const startNewGame = useCallback(() => {
    setGameState(newGame());
    clearSelection();
    setMessages([]);
    setTempAlert(null);
    setLeaderboardOpen(false);
    addMessage(t('game.newGame'));
  }, [addMessage, clearSelection, t]);

  // Offer saving the final margin once per finished (and won) game.
  const prevGameOver = useRef(false);
  useEffect(() => {
    const over = gameState?.gameOver ?? false;
    if (over && !prevGameOver.current) setLeaderboardOpen(true);
    prevGameOver.current = over;
  }, [gameState?.gameOver]);

  const startNextRound = useCallback(() => {
    if (!gameState || gameState.gameOver) return;
    setGameState(newRound(gameState));
    clearSelection();
    clearTempAlert();
    addMessage(t('game.nextRoundDealt'));
  }, [gameState, addMessage, clearSelection, clearTempAlert, t]);

  const handleCardClick = useCallback((card: Card) => {
    if (!gameState || gameState.currentPlayer !== 'human' || isAnimating || gameState.roundOver) return;

    clearTempAlert();

    if (selectedCard?.id === card.id) {
      clearSelection();
      return;
    }

    setSelectedCard(card);
    setSelectedFloorCards([]);

    const validCaptures = findAllValidCaptures(card, gameState.floor);
    setHighlightedFloorCards(validCaptures);

    if (validCaptures.length === 0) {
      showTempAlert(t('game.noCaptures'));
    }
  }, [gameState, isAnimating, selectedCard, showTempAlert, clearTempAlert, clearSelection, t]);

  const handleFloorClick = useCallback((floorCard: Card) => {
    if (!gameState || !selectedCard || gameState.currentPlayer !== 'human' || isAnimating) return;

    clearTempAlert();

    const isHighlighted = highlightedFloorCards.some(c => c.id === floorCard.id);
    if (!isHighlighted) {
      addMessage(t('game.cantCapture'));
      return;
    }

    // A sweep card takes the whole floor — one tap selects (or deselects) everything.
    if (isSweepCard(selectedCard)) {
      setSelectedFloorCards(
        selectedFloorCards.length === gameState.floor.length ? [] : [...gameState.floor]
      );
      return;
    }

    const isAlreadySelected = selectedFloorCards.some(c => c.id === floorCard.id);

    if (isAlreadySelected) {
      setSelectedFloorCards(selectedFloorCards.filter(c => c.id !== floorCard.id));
    } else {
      setSelectedFloorCards([...selectedFloorCards, floorCard]);
    }
  }, [gameState, selectedCard, isAnimating, highlightedFloorCards, selectedFloorCards, addMessage, clearTempAlert, t]);

  const handleConfirmCapture = useCallback(() => {
    if (!gameState || !selectedCard || selectedFloorCards.length === 0 || isAnimating || gameState.roundOver) return;

    clearTempAlert();

    const captureResult = canCapture(selectedCard, gameState.floor, selectedFloorCards);

    if (!captureResult.canCapture) {
      addMessage(t('game.invalidCombo'));
      return;
    }

    setIsAnimating(true);

    setTimeout(() => {
      if (captureResult.isBasra) {
        addMessage(t('game.basra'));
      } else {
        addMessage(t('game.captured', { count: cards(captureResult.capturedCards.length) }));
      }

      clearSelection();
      applyOutcome(applyMove(
        gameState, 'human', selectedCard, captureResult.capturedCards, captureResult.isBasra
      ));
    }, 600);
  }, [gameState, selectedCard, selectedFloorCards, isAnimating, addMessage, clearTempAlert, clearSelection, applyOutcome, t, cards]);

  const handlePlayCard = useCallback(() => {
    if (!gameState || !selectedCard || gameState.currentPlayer !== 'human' || isAnimating || gameState.roundOver) return;

    clearTempAlert();

    const validCaptures = findAllValidCaptures(selectedCard, gameState.floor);
    if (validCaptures.length > 0) {
      addMessage(t('game.mustCapture'));
      return;
    }

    setIsAnimating(true);

    setTimeout(() => {
      addMessage(t('game.playedToFloor', { card: `${selectedCard.rank}${selectedCard.suit}` }));

      clearSelection();
      applyOutcome(applyMove(gameState, 'human', selectedCard, [], false));
    }, 600);
  }, [gameState, selectedCard, isAnimating, addMessage, clearTempAlert, clearSelection, applyOutcome, t]);

  useEffect(() => {
    if (!gameState || gameState.currentPlayer !== 'ai' || isAnimating || gameState.roundOver || gameState.gameOver) return;
    if (gameState.players.ai.hand.length === 0) return; // waiting on a hand refill

    const aiTurnTimeout = setTimeout(() => {
      setIsAnimating(true);

      const aiMove = getAIMove(gameState);

      setTimeout(() => {
        const cardName = `${aiMove.card.rank}${aiMove.card.suit}`;

        if (aiMove.isBasra) {
          addMessage(t('game.aiBasra', { card: cardName }));
        } else if (aiMove.capturedCards.length > 0) {
          addMessage(t('game.aiCaptured', { card: cardName, count: cards(aiMove.capturedCards.length) }));
        } else {
          addMessage(t('game.aiToFloor', { card: cardName }));
        }

        applyOutcome(applyMove(
          gameState, 'ai', aiMove.card, aiMove.capturedCards, aiMove.isBasra
        ));
      }, 1000);
    }, 800);

    return () => clearTimeout(aiTurnTimeout);
  }, [gameState, isAnimating, addMessage, applyOutcome, t, cards]);

  // Live standing: rounds settle when the deck runs out, but captures and
  // Basras should be visible the moment they happen.
  const liveRound = gameState
    ? gameState.roundOver
      ? { humanScore: gameState.players.human.roundScore, aiScore: gameState.players.ai.roundScore }
      : calculateRoundScore(gameState.players.human, gameState.players.ai, [], null, gameState.basras)
    : { humanScore: 0, aiScore: 0 };
  const humanDisplayScore = gameState
    ? gameState.players.human.totalScore + (gameState.roundOver ? 0 : liveRound.humanScore)
    : 0;
  const aiDisplayScore = gameState
    ? gameState.players.ai.totalScore + (gameState.roundOver ? 0 : liveRound.aiScore)
    : 0;

  const actionButtonClass =
    'min-h-[44px] px-4 touch-none landscape-mobile:min-h-[16px] landscape-mobile:px-2 landscape-mobile:text-[9px]';
  const badgeClass = 'text-xs landscape-mobile:text-[8px] landscape-mobile:px-1 landscape-mobile:py-0';
  const iconClass = 'me-1.5 h-4 w-4 landscape-mobile:me-0.5 landscape-mobile:h-2.5 landscape-mobile:w-2.5';

  return (
    <>
      {gameState && (
        <LeaderboardDialog
          open={leaderboardOpen}
          onOpenChange={setLeaderboardOpen}
          auth={auth}
          profile={profile}
          submitScore={
            // The board ranks victory margins — only a win is saveable.
            gameState.gameOver &&
            gameState.players.human.totalScore > gameState.players.ai.totalScore
              ? gameState.players.human.totalScore - gameState.players.ai.totalScore
              : undefined
          }
        />
      )}
      <BoardView
        tempAlert={tempAlert}
        topCount={gameState ? gameState.players.ai.hand.length : 0}
        floor={gameState?.floor ?? []}
        highlightedFloor={highlightedFloorCards}
        selectedFloor={selectedFloorCards}
        selectedCard={selectedCard}
        bottomCards={gameState?.players.human.hand ?? []}
        bottomInteractive={!!gameState && gameState.currentPlayer === 'human' && !isAnimating && !gameState.roundOver}
        onHandClick={handleCardClick}
        onFloorClick={handleFloorClick}
        collectButton={
          gameState && selectedCard && gameState.currentPlayer === 'human' && !isAnimating &&
          !gameState.roundOver && selectedFloorCards.length > 0
            ? {
                label:
                  selectedFloorCards.length === gameState.floor.length
                    ? t('game.collectAll')
                    : t('game.collectN', { n: selectedFloorCards.length }),
                onClick: handleConfirmCapture,
              }
            : null
        }
        centerOverlay={
          !gameState ? (
            <Button
              onClick={() => {
                // All 53 card images are cached before the first deal so
                // cards never pop in one by one.
                setLoadingAssets(true);
                void preloadCardAssets().then(() => {
                  setLoadingAssets(false);
                  startNewGame();
                });
              }}
              disabled={loadingAssets}
              size="lg"
              className="min-h-[52px] px-10 text-base shadow-xl landscape-mobile:min-h-[28px] landscape-mobile:px-4 landscape-mobile:text-[10px]"
            >
              <Play className="me-2 h-5 w-5 landscape-mobile:h-3 landscape-mobile:w-3" />
              {loadingAssets ? t('game.loadingCards') : t('game.startGame')}
            </Button>
          ) : undefined
        }
        statusContent={
          !gameState ? (
            <Badge variant="outline" className={badgeClass}>{t('game.readyWhenYouAre')}</Badge>
          ) : isAnimating ? (
            <Badge variant="secondary" className={badgeClass}>{t('game.processing')}</Badge>
          ) : gameState.gameOver ? (
            <>
              <Badge variant="destructive" className={badgeClass}>{t('game.gameOver')}</Badge>
              <Button
                onClick={() => setLeaderboardOpen(true)}
                variant="secondary"
                size="sm"
                className={actionButtonClass}
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <Trophy className={iconClass} />
                {gameState.players.human.totalScore > gameState.players.ai.totalScore
                  ? t('game.saveScore')
                  : t('game.leaderboard')}
              </Button>
              <Button
                onClick={startNewGame}
                variant="default"
                size="sm"
                className={actionButtonClass}
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <RotateCcw className={iconClass} />
                {t('game.newGameBtn')}
              </Button>
            </>
          ) : gameState.roundOver ? (
            <>
              <Badge variant="outline" className={badgeClass}>{t('game.roundOver')}</Badge>
              <Button
                onClick={startNextRound}
                variant="default"
                size="sm"
                className={actionButtonClass}
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                {t('game.nextRound')}
              </Button>
            </>
          ) : (
            <>
              {gameState.currentPlayer === 'ai' && (
                <Badge variant="secondary" className={badgeClass}>{t('game.aiTurn')}</Badge>
              )}
              {selectedCard && gameState.currentPlayer === 'human' && !isAnimating && highlightedFloorCards.length === 0 && (
                <Button
                  onClick={handlePlayCard}
                  variant="secondary"
                  size="sm"
                  className={actionButtonClass}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <Sparkles className={iconClass} />
                  {t('game.playToFloor')}
                </Button>
              )}
            </>
          )
        }
        sidebar={
          <ScoreBoard
            humanScore={humanDisplayScore}
            aiScore={aiDisplayScore}
            humanRound={liveRound.humanScore}
            aiRound={liveRound.aiScore}
            currentPlayer={gameState?.currentPlayer ?? 'human'}
            messages={messages}
          />
        }
      />
    </>
  );
}
