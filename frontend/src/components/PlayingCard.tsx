import { Card } from '../lib/gameLogic';
import { useLang } from '../lib/i18n';

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  highlighted?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  faceDown?: boolean;
}

// Card art is bundled with the app (frontend/public/assets/cards) so the
// game has zero external dependencies. Paths are relative because the
// bundle is served from the chain under /_/raw/<cid>/.
const CARD_BASE_PATH = 'assets/cards/';

const SUIT_NAMES: Record<string, string> = {
  '♠': 'spades',
  '♥': 'hearts',
  '♦': 'diamonds',
  '♣': 'clubs',
};

const RANK_NAMES: Record<string, string> = {
  A: 'ace',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'jack',
  Q: 'queen',
  K: 'king',
};

export default function PlayingCard({
  card,
  selected = false,
  highlighted = false,
  onClick,
  disabled = false,
  faceDown = false,
}: PlayingCardProps) {
  const { lang } = useLang();
  const imageUrl = faceDown
    ? `${CARD_BASE_PATH}back.png`
    : `${CARD_BASE_PATH}${RANK_NAMES[card.rank]}_of_${SUIT_NAMES[card.suit]}.png`;

  const handleClick = () => {
    if (!disabled && onClick) {
      onClick();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.preventDefault();
    if (!disabled && onClick) {
      onClick();
    }
  };

  return (
    <div
      onClick={handleClick}
      onTouchEnd={handleTouchEnd}
      className={`
        playing-card-container
        relative rounded-lg overflow-hidden shadow-md transition-all duration-200
        ${!disabled && onClick ? 'cursor-pointer' : 'cursor-default'}
        ${selected ? 'ring-4 ring-primary shadow-xl' : ''}
        ${highlighted ? 'ring-4 ring-yellow-400 shadow-xl' : ''}
        ${disabled ? 'opacity-60' : ''}
        touch-none
        landscape-mobile:rounded-md landscape-mobile:shadow-sm
      `}
      style={{
        width: '70px',
        height: '98px',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <img
        src={imageUrl}
        alt={faceDown ? (lang === 'ar' ? 'ظهر الورقة' : 'Card back') : `${card.rank}${card.suit}`}
        className="h-full w-full object-cover"
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
        }}
      />

      {/* Mobile landscape: smaller cards for 932x430 - scoped to playing cards only */}
      <style>{`
        @media (max-height: 500px) and (orientation: landscape) {
          .playing-card-container {
            width: 38px !important;
            height: 53px !important;
          }
        }
      `}</style>
    </div>
  );
}
