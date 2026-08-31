import { type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, Hand, Info } from 'lucide-react';
import PlayingCard from './PlayingCard';
import { type Card } from '../lib/gameLogic';
import { useLang } from '../lib/i18n';

// The felt + card rows + status row + sidebar, shared by the vs-AI
// board and both multiplayer perspectives. All game logic stays in the
// parent; this renders what it is given.

export interface BoardViewProps {
  tempAlert: string | null;
  /** Opponent's cards, rendered face-down. */
  topCount: number;
  floor: Card[];
  highlightedFloor: Card[];
  selectedFloor: Card[];
  selectedCard: Card | null;
  bottomCards: Card[];
  bottomInteractive: boolean;
  onHandClick: (card: Card) => void;
  onFloorClick: (card: Card) => void;
  collectButton: { label: string; onClick: () => void } | null;
  /** Center-bottom row: badges and action buttons. */
  statusContent: ReactNode;
  /** When set, rendered centered in the floor area instead of the floor. */
  centerOverlay?: ReactNode;
  sidebar: ReactNode;
}

const BACK_CARD: Card = { id: 'back', rank: 'A', suit: '♠', value: 1 };

export default function BoardView({
  tempAlert,
  topCount,
  floor,
  highlightedFloor,
  selectedFloor,
  selectedCard,
  bottomCards,
  bottomInteractive,
  onHandClick,
  onFloorClick,
  collectButton,
  statusContent,
  centerOverlay,
  sidebar,
}: BoardViewProps) {
  const { t } = useLang();
  return (
    <div className="container mx-auto px-4 py-3 max-w-[1800px] h-[calc(100vh-6rem)] landscape-mobile:px-2 landscape-mobile:py-0.5 landscape-mobile:h-[calc(100vh-0.5rem)] landscape-mobile:overflow-x-auto landscape-mobile:overflow-y-hidden">
      <div className="flex gap-3 items-stretch h-full landscape-mobile:gap-1 landscape-mobile:min-w-[940px]">
        {/* Main game area - centered and scaled for mobile landscape */}
        <div className="flex-[999_1_0%] max-w-[1100px] landscape-mobile:max-w-none landscape-mobile:flex-[0_0_auto] landscape-mobile:w-[calc(100%-280px)] landscape-mobile:min-w-[640px]">
          <div className="relative rounded-2xl game-board-felt p-6 shadow-2xl min-h-[calc(100%-1rem)] flex flex-col landscape-mobile:rounded-lg landscape-mobile:p-2 landscape-mobile:justify-start landscape-mobile:gap-0 landscape-mobile:min-h-0 landscape-mobile:h-auto">
            {tempAlert && (
              <div className="absolute top-3 left-3 right-3 z-10 animate-in fade-in slide-in-from-top-2 duration-300 landscape-mobile:top-1 landscape-mobile:left-1 landscape-mobile:right-1">
                <Alert className="bg-yellow-500/90 border-yellow-600 text-yellow-950 shadow-lg landscape-mobile:py-1">
                  <Info className="h-4 w-4 landscape-mobile:h-3 landscape-mobile:w-3" />
                  <AlertDescription className="ms-2 font-medium landscape-mobile:text-[9px] landscape-mobile:ms-1">
                    {tempAlert}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {/* Opponent hand - 30px top and bottom margins in landscape */}
            <div className="mt-2 landscape-mobile:flex-shrink-0 landscape-mobile:mt-[30px] landscape-mobile:mb-[30px]">
              <div className="flex justify-center gap-2 min-h-[102px] items-center landscape-mobile:gap-0.5 landscape-mobile:min-h-0 landscape-mobile:h-[30px]">
                {topCount > 0 ? (
                  Array.from({ length: topCount }, (_, i) => (
                    <div key={i} className="pointer-events-none opacity-90">
                      <PlayingCard card={BACK_CARD} faceDown={true} disabled={true} />
                    </div>
                  ))
                ) : (
                  <div className="text-center text-muted-foreground/50">
                    <p className="text-xs landscape-mobile:text-[9px]">{t('board.noCards')}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Floor - 30px top and bottom margins in landscape */}
            <div className="flex-1 flex flex-col justify-center landscape-mobile:flex-shrink-0 landscape-mobile:flex-grow-0 landscape-mobile:my-[30px] landscape-mobile:py-0 landscape-mobile:h-[120px]">
              <div className="relative flex min-h-[110px] flex-wrap items-center justify-center gap-2 content-center landscape-mobile:min-h-[30px] landscape-mobile:h-[30px] landscape-mobile:gap-0.5">
                {centerOverlay ? (
                  centerOverlay
                ) : floor.length === 0 ? (
                  <div className="text-center text-muted-foreground/50">
                    <AlertCircle className="mx-auto mb-2 h-5 w-5 landscape-mobile:h-3 landscape-mobile:w-3 landscape-mobile:mb-0.5" />
                    <p className="text-xs landscape-mobile:text-[9px]">{t('board.floorEmpty')}</p>
                  </div>
                ) : (
                  floor.map((card) => {
                    const isHighlighted = highlightedFloor.some(c => c.id === card.id);
                    const isSelected = selectedFloor.some(c => c.id === card.id);
                    const canInteract = !!selectedCard && bottomInteractive && isHighlighted;

                    return (
                      <div
                        key={card.id}
                        className={`transition-all duration-200 ${
                          selectedCard && bottomInteractive
                            ? isHighlighted
                              ? 'hover:scale-105 hover:translate-y-[-4px] landscape-mobile:hover:translate-y-[-2px]'
                              : 'opacity-50'
                            : ''
                        }`}
                      >
                        <PlayingCard
                          card={card}
                          selected={isSelected}
                          highlighted={isHighlighted && !isSelected}
                          onClick={() => onFloorClick(card)}
                          disabled={!canInteract}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Player hand - 30px top and bottom margins in landscape */}
            <div className="landscape-mobile:flex-shrink-0 landscape-mobile:mt-[30px] landscape-mobile:mb-[30px]">
              <div className="relative flex justify-center gap-2 min-h-[112px] items-center landscape-mobile:gap-0.5 landscape-mobile:min-h-0 landscape-mobile:h-[30px]">
                {/* Collect button - positioned on the left side of player cards */}
                {collectButton && (
                  <div className="absolute start-0 top-1/2 -translate-y-1/2 z-10">
                    <Button
                      onClick={collectButton.onClick}
                      onTouchEnd={(e) => {
                        e.preventDefault();
                        collectButton.onClick();
                      }}
                      variant="default"
                      size="sm"
                      className="min-h-[44px] px-4 touch-none landscape-mobile:min-h-[24px] landscape-mobile:px-2 landscape-mobile:text-[9px]"
                      style={{ WebkitTapHighlightColor: 'transparent' }}
                    >
                      <Hand className="me-1.5 h-4 w-4 landscape-mobile:me-0.5 landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
                      {collectButton.label}
                    </Button>
                  </div>
                )}

                {/* Player cards */}
                {bottomCards.length > 0 ? (
                  bottomCards.map((card) => {
                    const isSelected = selectedCard?.id === card.id;

                    return (
                      <div
                        key={card.id}
                        className={`transition-all ${
                          isSelected
                            ? 'translate-y-[-10px] scale-110 landscape-mobile:translate-y-[-4px] landscape-mobile:scale-105'
                            : bottomInteractive ? 'hover:translate-y-[-5px] hover:scale-105 landscape-mobile:hover:translate-y-[-2px]' : ''
                        } ${!bottomInteractive ? 'opacity-50' : ''}`}
                      >
                        <PlayingCard
                          card={card}
                          selected={isSelected}
                          onClick={() => onHandClick(card)}
                          disabled={!bottomInteractive}
                        />
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center text-muted-foreground/50">
                    <p className="text-xs landscape-mobile:text-[9px]">{t('board.noCards')}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Status row with integrated action buttons */}
            <div className="mt-3 text-center min-h-[48px] flex items-center justify-center gap-2 landscape-mobile:mt-1 landscape-mobile:mb-0.5 landscape-mobile:min-h-0 landscape-mobile:h-[16px] landscape-mobile:flex-shrink-0 landscape-mobile:gap-1">
              {statusContent}
            </div>
          </div>
        </div>

        {/* Scoreboard and Info - takes all remaining width; fixed 280px in landscape */}
        <div className="flex-1 min-w-[280px] h-full landscape-mobile:flex-none landscape-mobile:w-[280px]">
          {sidebar}
        </div>
      </div>
    </div>
  );
}
