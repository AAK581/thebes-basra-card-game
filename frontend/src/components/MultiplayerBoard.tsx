import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sparkles, Home, DoorOpen } from 'lucide-react';
import BoardView from './BoardView';
import ScoreBoard from './ScoreBoard';
import {
  canCapture,
  findAllValidCaptures,
  applyMove,
  refillHands,
  settleRound,
  newGame,
  newRound,
  type GameState,
  type Card,
  type MoveOutcome,
} from '../lib/gameLogic';
import {
  applyGuestMove,
  buildGuestView,
  createPresenceTracker,
  leaveRoom,
  liveScores,
  pingRoom,
  postMove,
  postState,
  roomStatus,
  setActiveRoom,
  PING_MS,
  type GuestView,
  type LastMove,
} from '../lib/multiplayer';
import { formatGameEvent, useLang } from '../lib/i18n';
import type { MpSession } from './LobbyScreen';
import { preloadCardAssets } from '../lib/preload';

// Multiplayer games are for honour — nothing here touches the
// leaderboard. The host runs the engine (host = the 'human' seat,
// guest = the 'ai' seat) and relays a redacted view; the guest plays
// from that view.

const HAND_TRANSITION_MS = 1400;
const POLL_MS = 1200;

function isSweepCard(card: Card): boolean {
  return card.rank === 'J' || (card.rank === '7' && card.suit === '♦');
}

const badgeClass = 'text-xs landscape-mobile:text-[8px] landscape-mobile:px-1 landscape-mobile:py-0';
const actionButtonClass =
  'min-h-[44px] px-4 touch-none landscape-mobile:min-h-[16px] landscape-mobile:px-2 landscape-mobile:text-[9px]';
const iconClass = 'me-1.5 h-4 w-4 landscape-mobile:me-0.5 landscape-mobile:h-2.5 landscape-mobile:w-2.5';

interface MultiplayerBoardProps {
  session: MpSession;
  onExit: () => void;
}

export default function MultiplayerBoard({ session, onExit }: MultiplayerBoardProps) {
  const exit = useCallback(() => {
    setActiveRoom(null);
    void leaveRoom(session.roomId).catch(() => {});
    onExit();
  }, [session.roomId, onExit]);

  // Register the room so navigating home via the header also leaves it,
  // and heartbeat so a closed tab is noticed by the other side.
  useEffect(() => {
    setActiveRoom(session.roomId);
    void pingRoom(session.roomId).catch(() => {});
    const iv = setInterval(() => void pingRoom(session.roomId).catch(() => {}), PING_MS);
    return () => clearInterval(iv);
  }, [session.roomId]);

  return session.role === 'host' ? (
    <HostBoard session={session} onExit={exit} />
  ) : (
    <GuestBoard session={session} onExit={exit} />
  );
}

function OpponentLeftDialog({
  open,
  opponentName,
  onHome,
}: {
  open: boolean;
  opponentName: string;
  onHome: () => void;
}) {
  const { t } = useLang();
  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent hideClose className="max-w-sm landscape-mobile:max-w-[90vw]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl landscape-mobile:text-base">
            <DoorOpen className="h-5 w-5" />
            {t('mp.oppLeftTitle')}
          </DialogTitle>
          <DialogDescription className="landscape-mobile:text-[10px]">
            {t('mp.oppLeftDesc', { name: opponentName })}
          </DialogDescription>
        </DialogHeader>
        <Button onClick={onHome} size="lg" className="min-h-[48px] w-full">
          <Home className="me-2 h-4 w-4" />
          {t('mp.returnHome')}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ─── Host: authoritative engine + relay ──────────────────────────────

function HostBoard({ session, onExit }: { session: MpSession; onExit: () => void }) {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [selectedFloorCards, setSelectedFloorCards] = useState<Card[]>([]);
  const [highlightedFloorCards, setHighlightedFloorCards] = useState<Card[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [isAnimating, setIsAnimating] = useState(false);
  const [tempAlert, setTempAlert] = useState<string | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const { t, cards } = useLang();

  const addMessage = useCallback((m: string) => setMessages(prev => [...prev, m]), []);

  const showTempAlert = useCallback((message: string) => {
    setTempAlert(message);
    setTimeout(() => setTempAlert(null), 3000);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedCard(null);
    setSelectedFloorCards([]);
    setHighlightedFloorCards([]);
  }, []);

  const guestGone = useRef(createPresenceTracker('guest'));

  const publish = useCallback(
    async (state: GameState, lastMove: LastMove | null) => {
      try {
        await postState(session.roomId, buildGuestView(state, lastMove));
      } catch (e) {
        addMessage(t('mp.roomUnreachable', { e: String(e instanceof Error ? e.message : e) }));
      }
    },
    [session.roomId, addMessage, t]
  );

  // Apply an outcome, publish the view, and (after a pause) run the
  // refill/settle follow-up, publishing that too.
  const publishOutcome = useCallback(
    (outcome: MoveOutcome, lastMove: LastMove | null) => {
      outcome.events.forEach((e) => addMessage(formatGameEvent(e, t, session.guestName)));
      setGameState(outcome.state);
      void (async () => {
        await publish(outcome.state, lastMove);
        if (outcome.phase === 'continue') {
          setIsAnimating(false);
          return;
        }
        await new Promise(r => setTimeout(r, HAND_TRANSITION_MS));
        const next = outcome.phase === 'refill' ? refillHands(outcome.state) : settleRound(outcome.state);
        next.events.forEach((e) => addMessage(formatGameEvent(e, t, session.guestName)));
        setGameState(next.state);
        await publish(next.state, null);
        setIsAnimating(false);
      })();
    },
    [addMessage, publish, session.guestName, t]
  );

  // Deal once and publish the opening view (card art cached first).
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    void preloadCardAssets().then(() => {
      const gs = newGame();
      setGameState(gs);
      addMessage(t('mp.gameStartedVs', { name: session.guestName }));
      void publish(gs, null);
    });
  }, [addMessage, publish, session.guestName, t]);

  // Poll for the guest's move on their turn (and notice a dead room).
  useEffect(() => {
    if (!gameState || isAnimating || opponentLeft) return;
    let cancelled = false;
    const iv = setInterval(() => {
      void (async () => {
        try {
          const s = await roomStatus(session.roomId);
          if (cancelled) return;
          if (!gameState.gameOver && guestGone.current(s)) {
            setOpponentLeft(true);
            addMessage(t('mp.leftGame', { name: session.guestName }));
            return;
          }
          if (!s.pendingMove || gameState.currentPlayer !== 'ai') return;
          setIsAnimating(true);
          const res = applyGuestMove(gameState, s.pendingMove);
          if (!res.ok) {
            addMessage(t('mp.rejectedMove', { name: session.guestName, error: res.error }));
            await publish(gameState, null); // clears the bad pending move
            setIsAnimating(false);
            return;
          }
          const mv = res.lastMove;
          const cardName = `${mv.card.rank}${mv.card.suit}`;
          if (mv.isBasra) {
            addMessage(t('mp.playedBasra', { name: session.guestName, card: cardName }));
          } else if (mv.capturedCount > 0) {
            addMessage(t('mp.playedCaptured', { name: session.guestName, card: cardName, count: cards(mv.capturedCount) }));
          } else {
            addMessage(t('mp.playedToFloor', { name: session.guestName, card: cardName }));
          }
          publishOutcome(res.outcome, mv);
        } catch {
          /* transient poll failure */
        }
      })();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [gameState, isAnimating, opponentLeft, session.roomId, session.guestName, addMessage, publish, publishOutcome, t, cards]);

  const handleCardClick = useCallback((card: Card) => {
    if (!gameState || gameState.currentPlayer !== 'human' || isAnimating || gameState.roundOver || opponentLeft) return;
    if (selectedCard?.id === card.id) {
      clearSelection();
      return;
    }
    setSelectedCard(card);
    setSelectedFloorCards([]);
    const valid = findAllValidCaptures(card, gameState.floor);
    setHighlightedFloorCards(valid);
    if (valid.length === 0) showTempAlert(t('game.noCaptures'));
  }, [gameState, isAnimating, selectedCard, opponentLeft, clearSelection, showTempAlert, t]);

  const handleFloorClick = useCallback((floorCard: Card) => {
    if (!gameState || !selectedCard || gameState.currentPlayer !== 'human' || isAnimating) return;
    const isHighlighted = highlightedFloorCards.some(c => c.id === floorCard.id);
    if (!isHighlighted) {
      addMessage(t('game.cantCapture'));
      return;
    }
    if (isSweepCard(selectedCard)) {
      setSelectedFloorCards(
        selectedFloorCards.length === gameState.floor.length ? [] : [...gameState.floor]
      );
      return;
    }
    setSelectedFloorCards(
      selectedFloorCards.some(c => c.id === floorCard.id)
        ? selectedFloorCards.filter(c => c.id !== floorCard.id)
        : [...selectedFloorCards, floorCard]
    );
  }, [gameState, selectedCard, isAnimating, highlightedFloorCards, selectedFloorCards, addMessage, t]);

  const handleConfirmCapture = useCallback(() => {
    if (!gameState || !selectedCard || selectedFloorCards.length === 0 || isAnimating || gameState.roundOver) return;
    const result = canCapture(selectedCard, gameState.floor, selectedFloorCards);
    if (!result.canCapture) {
      addMessage(t('game.invalidCombo'));
      return;
    }
    setIsAnimating(true);
    const card = selectedCard;
    setTimeout(() => {
      if (result.isBasra) addMessage(t('game.basra'));
      else addMessage(t('game.captured', { count: cards(result.capturedCards.length) }));
      clearSelection();
      publishOutcome(
        applyMove(gameState, 'human', card, result.capturedCards, result.isBasra),
        { by: 'host', card, capturedCount: result.capturedCards.length, isBasra: result.isBasra }
      );
    }, 600);
  }, [gameState, selectedCard, selectedFloorCards, isAnimating, addMessage, clearSelection, publishOutcome, t, cards]);

  const handlePlayCard = useCallback(() => {
    if (!gameState || !selectedCard || gameState.currentPlayer !== 'human' || isAnimating || gameState.roundOver) return;
    if (findAllValidCaptures(selectedCard, gameState.floor).length > 0) {
      addMessage(t('game.mustCapture'));
      return;
    }
    setIsAnimating(true);
    const card = selectedCard;
    setTimeout(() => {
      addMessage(t('game.playedToFloor', { card: `${card.rank}${card.suit}` }));
      clearSelection();
      publishOutcome(applyMove(gameState, 'human', card, [], false), {
        by: 'host',
        card,
        capturedCount: 0,
        isBasra: false,
      });
    }, 600);
  }, [gameState, selectedCard, isAnimating, addMessage, clearSelection, publishOutcome, t]);

  const startNextRound = useCallback(() => {
    if (!gameState || gameState.gameOver || opponentLeft) return;
    const next = newRound(gameState);
    setGameState(next);
    clearSelection();
    addMessage(t('game.nextRoundDealt'));
    void publish(next, null);
  }, [gameState, opponentLeft, clearSelection, addMessage, publish, t]);

  const scores = gameState ? liveScores(gameState) : { host: { total: 0, round: 0 }, guest: { total: 0, round: 0 } };

  return (
    <>
    <OpponentLeftDialog open={opponentLeft} opponentName={session.guestName} onHome={onExit} />
    <BoardView
      tempAlert={tempAlert}
      topCount={gameState ? gameState.players.ai.hand.length : 0}
      floor={gameState?.floor ?? []}
      highlightedFloor={highlightedFloorCards}
      selectedFloor={selectedFloorCards}
      selectedCard={selectedCard}
      bottomCards={gameState?.players.human.hand ?? []}
      bottomInteractive={!!gameState && gameState.currentPlayer === 'human' && !isAnimating && !gameState.roundOver && !opponentLeft}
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
      statusContent={
        opponentLeft ? null : !gameState || isAnimating ? (
          <Badge variant="secondary" className={badgeClass}>{t('game.processing')}</Badge>
        ) : gameState.gameOver ? (
          <>
            <Badge variant="destructive" className={badgeClass}>
              {gameState.players.human.totalScore > gameState.players.ai.totalScore
                ? t('mp.youWon')
                : t('mp.nameWon', { name: session.guestName })}
            </Badge>
            <Button onClick={onExit} variant="default" size="sm" className={actionButtonClass}>
              <Home className={iconClass} />
              {t('mp.home')}
            </Button>
          </>
        ) : gameState.roundOver ? (
          <>
            <Badge variant="outline" className={badgeClass}>{t('game.roundOver')}</Badge>
            <Button onClick={startNextRound} variant="default" size="sm" className={actionButtonClass}>
              {t('game.nextRound')}
            </Button>
          </>
        ) : (
          <>
            {gameState.currentPlayer === 'ai' && (
              <Badge variant="secondary" className={badgeClass}>{t('mp.nameTurn', { name: session.guestName })}</Badge>
            )}
            {selectedCard && gameState.currentPlayer === 'human' && highlightedFloorCards.length === 0 && (
              <Button onClick={handlePlayCard} variant="secondary" size="sm" className={actionButtonClass}>
                <Sparkles className={iconClass} />
                {t('game.playToFloor')}
              </Button>
            )}
          </>
        )
      }
      sidebar={
        <ScoreBoard
          humanScore={scores.host.total}
          aiScore={scores.guest.total}
          humanRound={scores.host.round}
          aiRound={scores.guest.round}
          currentPlayer={gameState?.currentPlayer ?? 'human'}
          messages={messages}
          topName={session.guestName}
          topSub={t('mp.opponent')}
          topIsBot={false}
          bottomName={session.hostName}
          bottomSub={t('mp.youHost')}
        />
      }
    />
    </>
  );
}

// ─── Guest: renders the host-posted view ─────────────────────────────

function GuestBoard({ session, onExit }: { session: MpSession; onExit: () => void }) {
  const { t, cards } = useLang();
  const [view, setView] = useState<GuestView | null>(null);
  const [seq, setSeq] = useState(-1);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [selectedFloorCards, setSelectedFloorCards] = useState<Card[]>([]);
  const [highlightedFloorCards, setHighlightedFloorCards] = useState<Card[]>([]);
  const [messages, setMessages] = useState<string[]>(() => [t('mp.waitingTable')]);
  const [submitting, setSubmitting] = useState(false);
  const [tempAlert, setTempAlert] = useState<string | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);

  const addMessage = useCallback((m: string) => setMessages(prev => [...prev, m]), []);

  const showTempAlert = useCallback((message: string) => {
    setTempAlert(message);
    setTimeout(() => setTempAlert(null), 3000);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedCard(null);
    setSelectedFloorCards([]);
    setHighlightedFloorCards([]);
  }, []);

  const prevView = useRef<GuestView | null>(null);
  const hostGone = useRef(createPresenceTracker('host'));

  // A held-back refill render (see below). Unmount-only cleanup: the
  // poll effect re-creates on every seq change, so clearing this in its
  // cleanup would kill the beat the moment it starts.
  const refillHold = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (refillHold.current) clearTimeout(refillHold.current);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const s = await roomStatus(session.roomId);
        if (cancelled) return;
        if (!(prevView.current?.gameOver ?? false) && hostGone.current(s)) {
          if (!opponentLeft) {
            setOpponentLeft(true);
            addMessage(t('mp.leftGame', { name: session.hostName }));
          }
          return;
        }
        if (s.view && typeof s.seq === 'number' && s.seq > seq) {
          const v = s.view;
          const prev = prevView.current;
          if (v.lastMove) {
            const mine = v.lastMove.by === 'guest';
            const cardName = `${v.lastMove.card.rank}${v.lastMove.card.suit}`;
            if (v.lastMove.isBasra) {
              addMessage(
                mine
                  ? t('mp.playedBasraSelf', { card: cardName })
                  : t('mp.playedBasra', { name: session.hostName, card: cardName })
              );
            } else if (v.lastMove.capturedCount > 0) {
              addMessage(
                mine
                  ? t('mp.playedCapturedSelf', { card: cardName, count: cards(v.lastMove.capturedCount) })
                  : t('mp.playedCaptured', { name: session.hostName, card: cardName, count: cards(v.lastMove.capturedCount) })
              );
            } else {
              addMessage(
                mine
                  ? t('mp.playedToFloorSelf', { card: cardName })
                  : t('mp.playedToFloor', { name: session.hostName, card: cardName })
              );
            }
          }
          if (v.roundOver && !(prev?.roundOver ?? false)) {
            addMessage(t('mp.roundOverScores', { a: v.scores.guest.round, name: session.hostName, b: v.scores.host.round }));
          }
          if (v.gameOver && !(prev?.gameOver ?? false)) {
            addMessage(v.winner === 'guest' ? t('mp.youWonGame') : t('mp.nameWonGame', { name: session.hostName }));
          }

          // A newer view supersedes any refill beat still being held.
          if (refillHold.current) {
            clearTimeout(refillHold.current);
            refillHold.current = null;
          }

          // The room's mailbox keeps only the LATEST view, and the deck
          // only ever shrinks on a refill — so a smaller deck while our
          // last-rendered view still had cards in hands means the
          // "final card of the hand" state was overwritten before we
          // polled it, and applying v directly would pop the new hands
          // with no pause. A refill touches nothing but hands and deck,
          // so that missed state is exactly v with the hands emptied:
          // show it for the usual beat, then deal.
          const missedRefill =
            prev !== null &&
            v.deckCount < prev.deckCount &&
            (prev.guestHand.length > 0 || prev.hostHandCount > 0) &&
            !v.roundOver &&
            !v.gameOver;

          prevView.current = v;
          setSeq(s.seq);
          setSubmitting(false);
          clearSelection();

          if (missedRefill) {
            setView({ ...v, guestHand: [], hostHandCount: 0, deckCount: prev.deckCount });
            refillHold.current = setTimeout(() => {
              refillHold.current = null;
              addMessage(t('mp.newHands'));
              setView(v);
            }, HAND_TRANSITION_MS);
          } else {
            if (prev && prev.guestHand.length === 0 && v.guestHand.length > 0 && !v.roundOver) {
              addMessage(t('mp.newHands'));
            }
            setView(v);
          }
        }
      } catch {
        /* transient poll failure */
      }
    };
    void tick();
    const iv = setInterval(() => void tick(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [session.roomId, session.hostName, seq, opponentLeft, addMessage, clearSelection, t, cards]);

  const myTurn = !!view && view.turn === 'guest' && !view.roundOver && !view.gameOver && !submitting && !opponentLeft;

  const handleCardClick = useCallback((card: Card) => {
    if (!view || !myTurn) return;
    if (selectedCard?.id === card.id) {
      clearSelection();
      return;
    }
    setSelectedCard(card);
    setSelectedFloorCards([]);
    const valid = findAllValidCaptures(card, view.floor);
    setHighlightedFloorCards(valid);
    if (valid.length === 0) showTempAlert(t('game.noCaptures'));
  }, [view, myTurn, selectedCard, clearSelection, showTempAlert, t]);

  const handleFloorClick = useCallback((floorCard: Card) => {
    if (!view || !myTurn || !selectedCard) return;
    const isHighlighted = highlightedFloorCards.some(c => c.id === floorCard.id);
    if (!isHighlighted) {
      addMessage(t('game.cantCapture'));
      return;
    }
    if (isSweepCard(selectedCard)) {
      setSelectedFloorCards(
        selectedFloorCards.length === view.floor.length ? [] : [...view.floor]
      );
      return;
    }
    setSelectedFloorCards(
      selectedFloorCards.some(c => c.id === floorCard.id)
        ? selectedFloorCards.filter(c => c.id !== floorCard.id)
        : [...selectedFloorCards, floorCard]
    );
  }, [view, myTurn, selectedCard, highlightedFloorCards, selectedFloorCards, addMessage, t]);

  const submit = useCallback(async (cardId: string, capturedIds: string[]) => {
    setSubmitting(true);
    try {
      await postMove(session.roomId, { cardId, capturedIds });
    } catch (e) {
      setSubmitting(false);
      addMessage(t('mp.moveFailed', { e: String(e instanceof Error ? e.message : e) }));
    }
  }, [session.roomId, addMessage, t]);

  const handleConfirmCapture = useCallback(() => {
    if (!view || !myTurn || !selectedCard || selectedFloorCards.length === 0) return;
    const result = canCapture(selectedCard, view.floor, selectedFloorCards);
    if (!result.canCapture) {
      addMessage(t('game.invalidCombo'));
      return;
    }
    if (result.isBasra) addMessage(t('game.basra'));
    else addMessage(t('game.captured', { count: cards(result.capturedCards.length) }));
    void submit(selectedCard.id, result.capturedCards.map(c => c.id));
  }, [view, myTurn, selectedCard, selectedFloorCards, addMessage, submit, t, cards]);

  const handlePlayCard = useCallback(() => {
    if (!view || !myTurn || !selectedCard) return;
    if (findAllValidCaptures(selectedCard, view.floor).length > 0) {
      addMessage(t('game.mustCapture'));
      return;
    }
    addMessage(t('game.playedToFloor', { card: `${selectedCard.rank}${selectedCard.suit}` }));
    void submit(selectedCard.id, []);
  }, [view, myTurn, selectedCard, addMessage, submit, t]);

  return (
    <>
    <OpponentLeftDialog open={opponentLeft} opponentName={session.hostName} onHome={onExit} />
    <BoardView
      tempAlert={tempAlert}
      topCount={view?.hostHandCount ?? 0}
      floor={view?.floor ?? []}
      highlightedFloor={highlightedFloorCards}
      selectedFloor={selectedFloorCards}
      selectedCard={selectedCard}
      bottomCards={view?.guestHand ?? []}
      bottomInteractive={myTurn}
      onHandClick={handleCardClick}
      onFloorClick={handleFloorClick}
      collectButton={
        myTurn && selectedCard && selectedFloorCards.length > 0 && view
          ? {
              label:
                selectedFloorCards.length === view.floor.length
                  ? t('game.collectAll')
                  : t('game.collectN', { n: selectedFloorCards.length }),
              onClick: handleConfirmCapture,
            }
          : null
      }
      statusContent={
        opponentLeft ? null : !view ? (
          <Badge variant="secondary" className={badgeClass}>{t('mp.waitingHost')}</Badge>
        ) : view.gameOver ? (
          <>
            <Badge variant="destructive" className={badgeClass}>
              {view.winner === 'guest' ? t('mp.youWon') : t('mp.nameWon', { name: session.hostName })}
            </Badge>
            <Button onClick={onExit} variant="default" size="sm" className={actionButtonClass}>
              <Home className={iconClass} />
              {t('mp.home')}
            </Button>
          </>
        ) : view.roundOver ? (
          <Badge variant="outline" className={badgeClass}>{t('mp.waitingDeal', { name: session.hostName })}</Badge>
        ) : submitting ? (
          <Badge variant="secondary" className={badgeClass}>{t('mp.sendingMove')}</Badge>
        ) : view.turn === 'host' ? (
          <Badge variant="secondary" className={badgeClass}>{t('mp.nameTurn', { name: session.hostName })}</Badge>
        ) : (
          selectedCard && highlightedFloorCards.length === 0 && (
            <Button onClick={handlePlayCard} variant="secondary" size="sm" className={actionButtonClass}>
              <Sparkles className={iconClass} />
              {t('game.playToFloor')}
            </Button>
          )
        )
      }
      sidebar={
        <ScoreBoard
          humanScore={view?.scores.guest.total ?? 0}
          aiScore={view?.scores.host.total ?? 0}
          humanRound={view?.scores.guest.round ?? 0}
          aiRound={view?.scores.host.round ?? 0}
          currentPlayer={view?.turn === 'guest' ? 'human' : 'ai'}
          messages={messages}
          topName={session.hostName}
          topSub={t('mp.opponentHost')}
          topIsBot={false}
          bottomName={session.guestName}
          bottomSub={t('score.you')}
        />
      }
    />
    </>
  );
}
