import { useEffect, useState } from 'react';
import { Loader2, Trophy } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { fetchHighScores, submitHighScore, type HighScore } from '@/lib/highscores';
import MemphisGate from '../MemphisGate';
import { useLang } from '../lib/i18n';
import type { MemphisAuth } from '../useMemphis';
import type { Profile } from '../useProfile';

interface LeaderboardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  auth: MemphisAuth;
  profile: Profile;
  /** When set, the dialog offers saving this final score to the chain. */
  submitScore?: number;
}

export default function LeaderboardDialog({ open, onOpenChange, auth, profile, submitScore }: LeaderboardDialogProps) {
  const [scores, setScores] = useState<HighScore[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { t } = useLang();

  useEffect(() => {
    if (!open) return;
    setError(null);
    setLoading(true);
    fetchHighScores()
      .then(setScores)
      .catch((e) => setError(String(e instanceof Error ? e.message : e)))
      .finally(() => setLoading(false));
  }, [open]);

  // A new final score means a fresh chance to save it.
  useEffect(() => {
    setSubmitted(false);
  }, [submitScore]);

  async function onSave() {
    if (submitScore === undefined || submitting || !auth.session) return;
    setError(null);
    setSubmitting(true);
    try {
      const updated = await submitHighScore(auth.session.name, submitScore);
      setScores(updated);
      setSubmitted(true);
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md landscape-mobile:max-h-[90vh] landscape-mobile:max-w-[90vw]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl landscape-mobile:text-base">
            <Trophy className="h-5 w-5 text-yellow-500" />
            {t('lb.title')}
          </DialogTitle>
          <DialogDescription className="landscape-mobile:text-[10px]">
            {t('lb.desc')}
          </DialogDescription>
        </DialogHeader>

        {submitScore !== undefined && !submitted && (
          auth.signedIn ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {t('lb.wonBySaveAs', { n: submitScore })}{' '}
                <strong className="text-foreground">{profile.displayName}</strong>
              </p>
              <Button size="sm" onClick={() => void onSave()} disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                    {t('lb.saving')}
                  </>
                ) : (
                  t('lb.save')
                )}
              </Button>
            </div>
          ) : (
            <div className="rounded-md border p-3">
              <p className="mb-2 text-sm text-muted-foreground">
                {t('lb.signInToSave', { n: submitScore })}
              </p>
              <MemphisGate auth={auth} profile={profile} />
            </div>
          )
        )}
        {submitScore !== undefined && submitted && (
          <p className="text-sm text-primary">{t('lb.saved')}</p>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <ScrollArea className="max-h-[50vh]">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('lb.reading')}
            </div>
          ) : scores && scores.length > 0 ? (
            <ol className="space-y-1">
              {scores.map((entry, i) => (
                <li
                  key={`${entry.name}-${i}`}
                  className="flex items-center justify-between rounded-md border bg-background px-3 py-1.5 text-sm"
                >
                  <span className="flex items-center gap-2">
                    <span className="w-5 text-end font-mono text-muted-foreground">{i + 1}.</span>
                    <span className="font-medium">{entry.name}</span>
                  </span>
                  <span className="font-bold" dir="ltr">+{entry.score}</span>
                </li>
              ))}
            </ol>
          ) : (
            !error && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t('lb.empty')}
              </p>
            )
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
