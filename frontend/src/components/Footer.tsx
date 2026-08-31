import { useLang } from '../lib/i18n';

export default function Footer() {
  const { t } = useLang();
  return (
    <footer className="border-t border-border bg-card/30 backdrop-blur-sm">
      <div className="container mx-auto px-4 py-2 text-center text-xs text-muted-foreground">
        {t('footer.tagline')}
      </div>
    </footer>
  );
}
