import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useLang } from '../lib/i18n';

interface RulesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const h3Class = 'mb-2 text-lg font-semibold text-foreground landscape-mobile:mb-0.5 landscape-mobile:text-xs';
const ulClass = 'list-disc space-y-1 ps-5 text-muted-foreground landscape-mobile:space-y-0';
const pClass = 'mb-2 text-muted-foreground landscape-mobile:mb-0.5';

// The rules text carries inline emphasis throughout, so each language
// keeps its own JSX body instead of threading markup through the
// dictionary.

function EnglishRules() {
  return (
    <div className="space-y-6 text-sm landscape-mobile:space-y-1 landscape-mobile:text-[10px]">
      <section>
        <h3 className={h3Class}>Setup</h3>
        <ul className={ulClass}>
          <li>2 players: You vs the AI, or vs another player online</li>
          <li>Standard 52-card deck (no jokers)</li>
          <li>Each player receives 4 cards, and 4 cards are dealt to the floor</li>
          <li>If the initial floor contains Jacks or 7♦, cards are redealt</li>
          <li>When both hands are empty, 4 fresh cards each are dealt from the deck — the floor and captured piles stay as they are</li>
          <li>A round lasts one full pass through the deck</li>
        </ul>
      </section>

      <section>
        <h3 className={h3Class}>How to Play</h3>
        <p className={pClass}>
          Players take turns playing one card from their hand. You must capture cards if possible:
        </p>
        <ul className={ulClass}>
          <li>
            <strong className="text-foreground">Rank Matching:</strong> A card captures all floor cards of the same rank (e.g., a 5 captures all 5s, a King captures all Kings, a Queen captures all Queens)
          </li>
          <li>
            <strong className="text-foreground">Sum Matching:</strong> A numeric card (A-10) can capture a combination of numeric floor cards that sum to its value (e.g., an 8 can capture a 3 and a 5). <strong className="text-foreground">Kings and Queens cannot be used in sum-based captures.</strong>
          </li>
          <li>
            <strong className="text-foreground">Kings (K):</strong> Can only capture other Kings on the floor, never part of sum combinations
          </li>
          <li>
            <strong className="text-foreground">Queens (Q):</strong> Can only capture other Queens on the floor, never part of sum combinations
          </li>
          <li>
            <strong className="text-foreground">Jack (J):</strong> Clears all floor cards (no Basra bonus)
          </li>
          <li>
            <strong className="text-foreground">7 of Diamonds (7♦):</strong> Special card that clears the floor with a Basra bonus if the sum of floor cards is ≤10 and there are no Kings or Queens on the floor
          </li>
          <li>If no capture is possible, the card is added to the floor</li>
        </ul>
      </section>

      <section>
        <h3 className={h3Class}>Basra Bonus</h3>
        <p className="text-muted-foreground">
          When you clear all cards from the floor (except with a Jack), you score a <strong className="text-foreground">Basra</strong> worth <strong className="text-foreground">+10 bonus points</strong>. This is a key strategic element of the game!
        </p>
      </section>

      <section>
        <h3 className={h3Class}>Scoring</h3>
        <p className={pClass}>At the end of each round (when the deck runs out), points are awarded; remaining floor cards go to whoever captured last:</p>
        <ul className={ulClass}>
          <li>
            <strong className="text-foreground">Card Points:</strong>
            <ul className="ms-4 mt-1 list-disc space-y-1 landscape-mobile:space-y-0">
              <li>10 of Diamonds: 3 points</li>
              <li>2 of Clubs: 2 points</li>
              <li>Aces: 1 point each</li>
              <li>Jacks: 1 point each</li>
            </ul>
          </li>
          <li>
            <strong className="text-foreground">Most Cards:</strong> 3 bonus points (if tied, no one gets the bonus)
          </li>
          <li>
            <strong className="text-foreground">Most Diamonds:</strong> 3 bonus points
          </li>
          <li>
            <strong className="text-foreground">Basra Bonuses:</strong> +10 points for each Basra scored during the round
          </li>
        </ul>
      </section>

      <section>
        <h3 className={h3Class}>Winning</h3>
        <p className="text-muted-foreground">
          Rounds are played until a player reaches <strong className="text-foreground">121 or more points</strong> — they win the game! In vs-AI games the on-chain leaderboard ranks your best <strong className="text-foreground">victory margin</strong> (your points minus the AI's), so a crushing win beats a narrow one. Multiplayer games are for honour — they are not recorded on the leaderboard.
        </p>
      </section>

      <section>
        <h3 className={h3Class}>Tips</h3>
        <ul className={ulClass}>
          <li>Try to clear the floor to score Basra bonuses</li>
          <li>Collect valuable cards like 10♦ and 2♣</li>
          <li>Aim to capture the most cards and diamonds for bonus points</li>
          <li>Use Jacks strategically to capture multiple cards at once</li>
          <li>Remember: Kings and Queens can only capture their own rank!</li>
        </ul>
      </section>
    </div>
  );
}

function ArabicRules() {
  return (
    <div className="space-y-6 text-sm landscape-mobile:space-y-1 landscape-mobile:text-[10px]">
      <section>
        <h3 className={h3Class}>التحضير</h3>
        <ul className={ulClass}>
          <li>لاعبان: أنت ضد الكمبيوتر، أو ضد لاعب آخر عبر الإنترنت</li>
          <li>مجموعة ورق قياسية من 52 ورقة (بدون جوكر)</li>
          <li>يحصل كل لاعب على 4 ورقات، وتوضع 4 ورقات على الأرض</li>
          <li>إذا احتوت الأرض في البداية على ولد (J) أو 7♦، يُعاد التوزيع</li>
          <li>عندما تفرغ يدا اللاعبين، يحصل كل منهما على 4 ورقات جديدة من الكومة — وتبقى الأرض والورق الملتقط كما هما</li>
          <li>تستمر الجولة حتى تنفد الكومة بالكامل</li>
        </ul>
      </section>

      <section>
        <h3 className={h3Class}>طريقة اللعب</h3>
        <p className={pClass}>
          يتناوب اللاعبان على لعب ورقة واحدة من اليد، والأخذ إجباري إذا كان ممكنًا:
        </p>
        <ul className={ulClass}>
          <li>
            <strong className="text-foreground">مطابقة الرتبة:</strong> الورقة تأخذ كل ورق الأرض من نفس رتبتها بغض النظر عن الشكل (مثلًا: الـ5 تأخذ كل الخمسات، والشايب يأخذ كل الشُيّاب، والبنت تأخذ كل البنات)
          </li>
          <li>
            <strong className="text-foreground">مطابقة المجموع:</strong> الورقة الرقمية (من الآص إلى 10) يمكنها أخذ مجموعة ورق رقمي من الأرض مجموعها يساوي قيمتها (مثلًا: الـ8 تأخذ 3 و5). <strong className="text-foreground">الشُيّاب والبنات لا يدخلون في الجمع.</strong>
          </li>
          <li>
            <strong className="text-foreground">الشايب (K):</strong> يأخذ الشُيّاب فقط، ولا يدخل أبدًا في مجموعات الجمع
          </li>
          <li>
            <strong className="text-foreground">البنت (Q):</strong> تأخذ البنات فقط، ولا تدخل أبدًا في مجموعات الجمع
          </li>
          <li>
            <strong className="text-foreground">الولد (J):</strong> يجمع كل ورق الأرض (بدون مكافأة بصرة)
          </li>
          <li>
            <strong className="text-foreground">الـ7 الديناري (7♦):</strong> ورقة مميزة تجمع الأرض كلها وتُحسب لك بها بصرة إذا كان مجموع ورق الأرض 10 أو أقل ولا يوجد شُيّاب أو بنات على الأرض
          </li>
          <li>إذا لم يكن الأخذ ممكنًا، تُرمى الورقة على الأرض</li>
        </ul>
      </section>

      <section>
        <h3 className={h3Class}>مكافأة البصرة</h3>
        <p className="text-muted-foreground">
          عندما تأخذ كل ورق الأرض (بغير الولد)، تُحسب لك <strong className="text-foreground">بصرة</strong> تساوي <strong className="text-foreground">+10 نقاط إضافية</strong>. هذا عنصر استراتيجي أساسي في اللعبة!
        </p>
      </section>

      <section>
        <h3 className={h3Class}>حساب النقاط</h3>
        <p className={pClass}>في نهاية كل جولة (عند نفاد الكومة) تُحسب النقاط، ويذهب ما تبقى على الأرض لآخر من أخذ:</p>
        <ul className={ulClass}>
          <li>
            <strong className="text-foreground">نقاط الورق:</strong>
            <ul className="ms-4 mt-1 list-disc space-y-1 landscape-mobile:space-y-0">
              <li>الـ10 الديناري (10♦): 3 نقاط</li>
              <li>الـ2 السنك (2♣): نقطتان</li>
              <li>كل آص (A): نقطة واحدة</li>
              <li>كل ولد (J): نقطة واحدة</li>
            </ul>
          </li>
          <li>
            <strong className="text-foreground">الأكثر ورقًا:</strong> 3 نقاط إضافية (وفي حال التعادل لا يحصل عليها أحد)
          </li>
          <li>
            <strong className="text-foreground">الأكثر ديناري:</strong> 3 نقاط إضافية
          </li>
          <li>
            <strong className="text-foreground">مكافآت البصرة:</strong> +10 نقاط عن كل بصرة تسجَّل خلال الجولة
          </li>
        </ul>
      </section>

      <section>
        <h3 className={h3Class}>الفوز</h3>
        <p className="text-muted-foreground">
          تُلعب الجولات حتى يصل أحد اللاعبين إلى <strong className="text-foreground">121 نقطة أو أكثر</strong> — فيفوز باللعبة! في مباريات الكمبيوتر، تُرتّب لوحة الصدارة أفضل <strong className="text-foreground">فارق فوز</strong> (نقاطك ناقص نقاط الكمبيوتر)، فالفوز الكبير يتفوق على الفوز الضيّق. أما المباريات بين اللاعبين فهي للمتعة والتحدي — ولا تُسجَّل في لوحة الصدارة.
        </p>
      </section>

      <section>
        <h3 className={h3Class}>نصائح</h3>
        <ul className={ulClass}>
          <li>حاول أن تأخذ الأرض كاملة لتسجيل البصرات</li>
          <li>اجمع الورق الثمين مثل الـ10 الديناري والـ2 السنك</li>
          <li>اسعَ لأخذ أكبر عدد من الورق ومن الديناري لكسب نقاط المكافآت</li>
          <li>استخدم الأولاد بذكاء لأخذ عدة ورقات دفعة واحدة</li>
          <li>تذكّر: الشُيّاب والبنات لا يأخذون إلا رتبتهم!</li>
        </ul>
      </section>
    </div>
  );
}

export default function RulesDialog({ open, onOpenChange }: RulesDialogProps) {
  const { lang, t } = useLang();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl landscape-mobile:max-h-[90vh] landscape-mobile:max-w-[90vw]">
        <DialogHeader>
          <DialogTitle className="text-2xl landscape-mobile:text-base">{t('rules.title')}</DialogTitle>
          <DialogDescription className="landscape-mobile:text-[10px]">
            {t('rules.desc')}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh] pe-4 landscape-mobile:max-h-[70vh]">
          {lang === 'ar' ? <ArabicRules /> : <EnglishRules />}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
