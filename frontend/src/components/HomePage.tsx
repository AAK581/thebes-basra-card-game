import { useState } from 'react';
import { Play, BookOpen, Trophy, Bot, Users, Spade } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import RulesDialog from './RulesDialog';
import LeaderboardDialog from './LeaderboardDialog';
import { useLang } from '../lib/i18n';
import type { MemphisAuth } from '../useMemphis';
import type { Profile } from '../useProfile';

interface HomePageProps {
  auth: MemphisAuth;
  profile: Profile;
  onPlayAI: () => void;
  onPlayMultiplayer: () => void;
}

export default function HomePage({ auth, profile, onPlayAI, onPlayMultiplayer }: HomePageProps) {
  const [playOpen, setPlayOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const { t } = useLang();

  return (
    <div className="flex min-h-[calc(100vh-6rem)] items-center justify-center px-4">
      <Card className="w-full max-w-md game-board-felt border-0 shadow-2xl">
        <CardContent className="flex flex-col items-center gap-6 p-10 landscape-mobile:gap-2 landscape-mobile:p-4">
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg landscape-mobile:h-8 landscape-mobile:w-8">
              <Spade className="h-9 w-9 text-primary-foreground landscape-mobile:h-4 landscape-mobile:w-4" />
            </div>
            <h2 className="text-3xl font-bold text-white landscape-mobile:text-lg">Basra · البصرة</h2>
            <p className="text-sm text-white/70 landscape-mobile:text-[10px]">
              {t('home.subtitle')}
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 landscape-mobile:gap-1.5">
            <Button
              size="lg"
              onClick={() => setPlayOpen(true)}
              className="min-h-[56px] w-full text-lg shadow-xl landscape-mobile:min-h-[32px] landscape-mobile:text-xs"
            >
              <Play className="me-2 h-5 w-5 landscape-mobile:h-3 landscape-mobile:w-3" />
              {t('home.play')}
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setRulesOpen(true)}
              className="min-h-[48px] w-full landscape-mobile:min-h-[28px] landscape-mobile:text-[10px]"
            >
              <BookOpen className="me-2 h-4 w-4 landscape-mobile:h-3 landscape-mobile:w-3" />
              {t('header.rules')}
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setScoresOpen(true)}
              className="min-h-[48px] w-full landscape-mobile:min-h-[28px] landscape-mobile:text-[10px]"
            >
              <Trophy className="me-2 h-4 w-4 landscape-mobile:h-3 landscape-mobile:w-3" />
              {t('header.scores')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Mode picker */}
      <Dialog open={playOpen} onOpenChange={setPlayOpen}>
        <DialogContent className="max-w-md landscape-mobile:max-w-[90vw]">
          <DialogHeader>
            <DialogTitle className="text-xl landscape-mobile:text-base">{t('home.chooseOpponent')}</DialogTitle>
            <DialogDescription className="landscape-mobile:text-[10px]">
              {t('home.modeDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Button
              size="lg"
              className="min-h-[56px] justify-start text-base"
              onClick={() => {
                setPlayOpen(false);
                onPlayAI();
              }}
            >
              <Bot className="me-3 h-5 w-5" />
              {t('home.vsAI')}
            </Button>
            <Button
              size="lg"
              className="min-h-[56px] justify-start text-base"
              onClick={() => {
                setPlayOpen(false);
                onPlayMultiplayer();
              }}
            >
              <Users className="me-3 h-5 w-5" />
              {t('home.vsHuman')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <RulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />
      <LeaderboardDialog open={scoresOpen} onOpenChange={setScoresOpen} auth={auth} profile={profile} />
    </div>
  );
}
