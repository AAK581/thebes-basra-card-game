import { Spade, BookOpen, Trophy, KeyRound, UserCircle2, Languages } from 'lucide-react';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import LeaderboardDialog from './LeaderboardDialog';
import RulesDialog from './RulesDialog';
import MemphisGate from '../MemphisGate';
import { useLang } from '../lib/i18n';
import type { MemphisAuth } from '../useMemphis';
import type { Profile } from '../useProfile';

export default function Header({ auth, profile, onHome }: { auth: MemphisAuth; profile: Profile; onHome: () => void }) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const { lang, setLang, t } = useLang();

  const headerButtonClass =
    'gap-2 min-h-[44px] px-4 touch-none landscape-mobile:min-h-[24px] landscape-mobile:px-1.5 landscape-mobile:text-[9px] landscape-mobile:gap-0.5';

  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm landscape-mobile:border-b-0">
      <div className="container mx-auto grid grid-cols-3 items-center px-4 py-2 landscape-mobile:px-2 landscape-mobile:py-0">
        <button
          type="button"
          onClick={onHome}
          className="flex w-fit items-center gap-3 rounded-lg transition-opacity hover:opacity-80 landscape-mobile:gap-1"
          aria-label={t('header.backHome')}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary landscape-mobile:h-4 landscape-mobile:w-4 landscape-mobile:rounded">
            <Spade className="h-5 w-5 text-primary-foreground landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
          </div>
          <span className="text-base font-semibold text-foreground landscape-mobile:text-[9px] landscape-mobile:leading-tight">Thebes</span>
        </button>

        <div className="flex items-center justify-center text-center">
          <h1 className="text-lg font-bold text-foreground landscape-mobile:text-[11px] landscape-mobile:leading-tight">Basra · البصرة</h1>
        </div>

        <div className="flex justify-end gap-2 landscape-mobile:gap-1">
          <Button
            variant="outline"
            size="lg"
            onClick={() => setIdentityOpen(true)}
            className={headerButtonClass}
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            {auth.signedIn ? (
              <>
                <UserCircle2 className="h-4 w-4 text-primary landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
                <span className="hidden max-w-[140px] truncate sm:inline landscape-mobile:inline">{profile.displayName}</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4 landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
                <span className="hidden sm:inline landscape-mobile:inline">{t('header.signIn')}</span>
              </>
            )}
          </Button>
          <Dialog open={identityOpen} onOpenChange={setIdentityOpen}>
            <DialogContent className="max-w-md landscape-mobile:max-w-[90vw]">
              <DialogHeader>
                <DialogTitle className="text-xl landscape-mobile:text-base">{t('header.identityTitle')}</DialogTitle>
                <DialogDescription className="landscape-mobile:text-[10px]">
                  {t('header.identityDesc')}
                </DialogDescription>
              </DialogHeader>
              <MemphisGate auth={auth} profile={profile} />
            </DialogContent>
          </Dialog>
          <Button
            variant="outline"
            size="lg"
            onClick={() => setScoresOpen(true)}
            className={headerButtonClass}
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <Trophy className="h-4 w-4 landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
            <span className="hidden sm:inline landscape-mobile:inline">{t('header.scores')}</span>
          </Button>
          <LeaderboardDialog open={scoresOpen} onOpenChange={setScoresOpen} auth={auth} profile={profile} />
          <Button
            variant="outline"
            size="lg"
            onClick={() => setRulesOpen(true)}
            className={headerButtonClass}
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <BookOpen className="h-4 w-4 landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
            <span className="hidden sm:inline landscape-mobile:inline">{t('header.rules')}</span>
          </Button>
          <RulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />
          <Button
            variant="outline"
            size="lg"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className={headerButtonClass}
            aria-label={t('header.switchLang')}
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <Languages className="h-4 w-4 landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
            <span>{lang === 'ar' ? 'English' : 'عربي'}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
