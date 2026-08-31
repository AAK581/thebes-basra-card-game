import { Alert, AlertDescription } from '@/components/ui/alert';
import { Info } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useLang } from '../lib/i18n';

interface NotificationAreaProps {
  messages: string[];
}

export default function NotificationArea({ messages }: NotificationAreaProps) {
  const { t } = useLang();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="flex flex-col h-full w-full flex-shrink-0 landscape-mobile:w-[280px] landscape-mobile:flex-shrink-0">
      <div className="flex-1 min-h-0 w-full flex-shrink-0 rounded-lg border bg-card overflow-hidden landscape-mobile:rounded-md landscape-mobile:w-[280px] landscape-mobile:flex-shrink-0">
        <div
          ref={scrollRef}
          className="h-full overflow-y-auto p-2 space-y-2 landscape-mobile:p-1 landscape-mobile:space-y-1"
        >
          {messages.length === 0 ? (
            <div className="text-center text-muted-foreground/50 py-4 landscape-mobile:py-2">
              <Info className="h-4 w-4 mx-auto mb-2 opacity-50 landscape-mobile:h-3 landscape-mobile:w-3 landscape-mobile:mb-1" />
              <p className="text-xs landscape-mobile:text-[9px]">{t('board.messagesHere')}</p>
            </div>
          ) : (
            messages.map((message, index) => (
              <Alert key={index} className="py-2 text-xs landscape-mobile:py-1 landscape-mobile:text-[9px]">
                <Info className="h-3.5 w-3.5 landscape-mobile:h-2.5 landscape-mobile:w-2.5" />
                <AlertDescription className="ms-2 text-xs leading-relaxed landscape-mobile:ms-1 landscape-mobile:text-[9px] landscape-mobile:leading-snug">
                  {message}
                </AlertDescription>
              </Alert>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
