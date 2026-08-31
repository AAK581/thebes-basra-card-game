import { Card as UICard, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { User, Bot } from 'lucide-react';
import NotificationArea from './NotificationArea';
import { useLang } from '../lib/i18n';

interface ScoreBoardProps {
  /** Running score: settled totals plus the round in progress. */
  humanScore: number;
  aiScore: number;
  /** Points earned so far in the current round (shown as +N). */
  humanRound: number;
  aiRound: number;
  currentPlayer: 'human' | 'ai';
  messages: string[];
  /** Labels for the top (opponent) and bottom (you) score cards. */
  topName?: string;
  topSub?: string;
  topIsBot?: boolean;
  bottomName?: string;
  bottomSub?: string;
}

export default function ScoreBoard({
  humanScore,
  aiScore,
  humanRound,
  aiRound,
  currentPlayer,
  messages,
  topName,
  topSub,
  topIsBot = true,
  bottomName,
  bottomSub,
}: ScoreBoardProps) {
  const { t } = useLang();
  const top = topName ?? t('score.ai');
  const topLabel = topSub ?? t('score.computer');
  const bottom = bottomName ?? t('score.you');
  const bottomLabel = bottomSub ?? t('score.player');
  return (
    <div className="flex flex-col h-full gap-2.5 w-full flex-shrink-0 landscape-mobile:gap-0.5 landscape-mobile:w-[280px]">
      {/* AI Player */}
      <UICard className={`w-full flex-shrink-0 transition-all landscape-mobile:flex-shrink-0 ${currentPlayer === 'ai' ? 'ring-2 ring-secondary' : ''}`}>
        <CardContent className="p-2.5 landscape-mobile:p-0.5">
          <div className="flex items-center justify-between landscape-mobile:flex-col landscape-mobile:items-start landscape-mobile:gap-0.5">
            <div className="flex items-center gap-2 landscape-mobile:gap-0.5 landscape-mobile:w-full">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary/10 landscape-mobile:h-3 landscape-mobile:w-3">
                {topIsBot ? (
                  <Bot className="h-3.5 w-3.5 text-secondary-foreground landscape-mobile:h-2 landscape-mobile:w-2" />
                ) : (
                  <User className="h-3.5 w-3.5 text-secondary-foreground landscape-mobile:h-2 landscape-mobile:w-2" />
                )}
              </div>
              <div className="landscape-mobile:flex-1">
                <h3 className="max-w-[160px] truncate text-sm font-semibold landscape-mobile:text-[8px] landscape-mobile:leading-tight">{top}</h3>
                <p className="text-xs text-muted-foreground landscape-mobile:text-[8px] landscape-mobile:leading-tight">{topLabel}</p>
              </div>
            </div>
            <div className="text-end landscape-mobile:w-full landscape-mobile:text-start landscape-mobile:ps-3">
              <div className="text-xl font-bold text-foreground landscape-mobile:text-[10px] landscape-mobile:inline">{aiScore}</div>
              {aiRound > 0 && (
                <Badge variant="secondary" className="mt-0.5 text-xs landscape-mobile:text-[8px] landscape-mobile:px-0.5 landscape-mobile:py-0 landscape-mobile:mt-0 landscape-mobile:ms-1 landscape-mobile:inline">
                  {t('score.thisRound', { n: aiRound })}
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </UICard>

      {/* Human Player */}
      <UICard className={`w-full flex-shrink-0 transition-all landscape-mobile:flex-shrink-0 ${currentPlayer === 'human' ? 'ring-2 ring-primary' : ''}`}>
        <CardContent className="p-2.5 landscape-mobile:p-0.5">
          <div className="flex items-center justify-between landscape-mobile:flex-col landscape-mobile:items-start landscape-mobile:gap-0.5">
            <div className="flex items-center gap-2 landscape-mobile:gap-0.5 landscape-mobile:w-full">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 landscape-mobile:h-3 landscape-mobile:w-3">
                <User className="h-3.5 w-3.5 text-primary landscape-mobile:h-2 landscape-mobile:w-2" />
              </div>
              <div className="landscape-mobile:flex-1">
                <h3 className="max-w-[160px] truncate text-sm font-semibold landscape-mobile:text-[8px] landscape-mobile:leading-tight">{bottom}</h3>
                <p className="text-xs text-muted-foreground landscape-mobile:text-[8px] landscape-mobile:leading-tight">{bottomLabel}</p>
              </div>
            </div>
            <div className="text-end landscape-mobile:w-full landscape-mobile:text-start landscape-mobile:ps-3">
              <div className="text-xl font-bold text-foreground landscape-mobile:text-[10px] landscape-mobile:inline">{humanScore}</div>
              {humanRound > 0 && (
                <Badge variant="secondary" className="mt-0.5 text-xs landscape-mobile:text-[8px] landscape-mobile:px-0.5 landscape-mobile:py-0 landscape-mobile:mt-0 landscape-mobile:ms-1 landscape-mobile:inline">
                  {t('score.thisRound', { n: humanRound })}
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </UICard>

      {/* Notification Area - fills the remaining vertical space */}
      <div className="flex-1 min-h-0 overflow-hidden w-full flex-shrink-0 landscape-mobile:flex-shrink-0 landscape-mobile:w-[280px]">
        <NotificationArea messages={messages} />
      </div>
    </div>
  );
}
