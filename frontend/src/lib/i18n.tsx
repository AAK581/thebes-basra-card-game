// Zero-dependency English/Arabic i18n.
//
// A flat dictionary of every UI string, a `t(key, params)` lookup with
// {param} interpolation, and a provider that flips the whole document
// to RTL for Arabic. Arabic card counts need real pluralisation
// (ورقة / ورقتان / ورقات), so counts are pre-formatted with `cards(n)`
// and passed in as a {count} param rather than "N card(s)"-style hacks.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { BACKEND_CANISTER_ID } from '../thebes';
import type { GameEvent } from './gameLogic';

export type Lang = 'en' | 'ar';

// Scoped like the sender key: every gateway app shares one origin.
const LS_KEY = `basra-lang:${BACKEND_CANISTER_ID}`;

const dict = {
  // ── Header ─────────────────────────────────────────────────────────
  'header.signIn': { en: 'Sign in', ar: 'تسجيل الدخول' },
  'header.scores': { en: 'Scores', ar: 'النتائج' },
  'header.rules': { en: 'Rules', ar: 'القواعد' },
  'header.identityTitle': { en: 'Identity — Memphis passkey', ar: 'الهوية — مفتاح مرور Memphis' },
  'header.identityDesc': {
    en: 'Your name on the Thebes chain, secured by a passkey',
    ar: 'اسمك على سلسلة Thebes، مؤمَّن بمفتاح مرور',
  },
  'header.backHome': { en: 'Back to home', ar: 'العودة إلى الرئيسية' },
  'header.switchLang': { en: 'Switch language', ar: 'تغيير اللغة' },

  // ── Footer ─────────────────────────────────────────────────────────
  'footer.tagline': {
    en: 'Basra (البصرة) · a traditional Egyptian card game · served from the chain · Thebes',
    ar: 'البصرة · لعبة الورق المصرية التقليدية · تُقدَّم من السلسلة مباشرة · Thebes',
  },

  // ── Home ───────────────────────────────────────────────────────────
  'home.subtitle': {
    en: 'The traditional Egyptian card game, on the Thebes chain',
    ar: 'لعبة الورق المصرية التقليدية، على سلسلة Thebes',
  },
  'home.play': { en: 'Play', ar: 'العب' },
  'home.chooseOpponent': { en: 'Choose your opponent', ar: 'اختر خصمك' },
  'home.modeDesc': {
    en: 'Vs-AI games count toward the leaderboard; multiplayer games are for honour.',
    ar: 'مباريات الكمبيوتر تُحتسب في لوحة الصدارة؛ أما المباريات بين اللاعبين فهي للمتعة والتحدي.',
  },
  'home.vsAI': { en: 'Vs AI', ar: 'ضد الكمبيوتر' },
  'home.vsHuman': { en: 'Vs another player', ar: 'ضد لاعب آخر' },

  // ── Lobby ──────────────────────────────────────────────────────────
  'lobby.title': { en: 'Play vs another player', ar: 'العب ضد لاعب آخر' },
  'lobby.hostRoom': { en: 'Host a room', ar: 'أنشئ غرفة' },
  'lobby.hostDesc': { en: 'Open a table and wait for an opponent.', ar: 'افتح طاولة وانتظر خصمًا.' },
  'lobby.host': { en: 'Host', ar: 'إنشاء' },
  'lobby.joinRoom': { en: 'Join a room', ar: 'الانضمام إلى غرفة' },
  'lobby.joinDesc': {
    en: 'Browse open rooms or enter a code from a friend.',
    ar: 'تصفّح الغرف المفتوحة أو أدخل كودًا من صديقك.',
  },
  'lobby.join': { en: 'Join', ar: 'انضمام' },
  'lobby.back': { en: 'Back', ar: 'رجوع' },
  'lobby.public': { en: 'Public', ar: 'عامة' },
  'lobby.private': { en: 'Private', ar: 'خاصة' },
  'lobby.hostPublicDesc': {
    en: 'Anyone can find your room in the public list and join.',
    ar: 'يمكن لأي شخص أن يجد غرفتك في القائمة العامة وينضم إليها.',
  },
  'lobby.joinPublicDesc': {
    en: 'Pick an open room from the public list.',
    ar: 'اختر غرفة مفتوحة من القائمة العامة.',
  },
  'lobby.hostPrivateDesc': {
    en: 'Get a 6-character room code to share with your opponent.',
    ar: 'احصل على كود غرفة من 6 خانات لتشاركه مع خصمك.',
  },
  'lobby.joinPrivateDesc': {
    en: 'Enter the 6-character code your friend shared.',
    ar: 'أدخل الكود المكوّن من 6 خانات الذي شاركه معك صديقك.',
  },
  'lobby.joinPrivateTitle': { en: 'Join a private room', ar: 'الانضمام إلى غرفة خاصة' },
  'lobby.roomCodePlaceholder': { en: 'ROOM CODE', ar: 'كود الغرفة' },
  'lobby.codeLen': { en: 'Room codes are 6 characters.', ar: 'كود الغرفة مكوّن من 6 خانات.' },
  'lobby.openRooms': { en: 'Open rooms', ar: 'الغرف المفتوحة' },
  'lobby.searching': { en: 'Looking for rooms…', ar: 'جارٍ البحث عن غرف…' },
  'lobby.noRooms': {
    en: 'No open rooms right now — host one and an opponent will find you.',
    ar: 'لا توجد غرف مفتوحة الآن — أنشئ واحدة وسيجدك خصم.',
  },
  'lobby.publicRoom': { en: 'Public room', ar: 'غرفة عامة' },
  'lobby.publicHint': {
    en: 'Listed publicly — an opponent can join any moment',
    ar: 'الغرفة معروضة للجميع — قد ينضم إليك خصم في أي لحظة',
  },
  'lobby.roomCode': { en: 'Room code', ar: 'كود الغرفة' },
  'lobby.shareCode': { en: 'Share this with your opponent', ar: 'شارك هذا الكود مع خصمك' },
  'lobby.copyCode': { en: 'Copy room code', ar: 'نسخ كود الغرفة' },
  'lobby.hostTag': { en: '(host)', ar: '(المضيف)' },
  'lobby.waitingOpponent': { en: 'waiting for opponent…', ar: 'في انتظار الخصم…' },
  'lobby.ready': { en: 'Ready', ar: 'جاهز' },
  'lobby.notReady': { en: 'Not ready', ar: 'غير جاهز' },
  'lobby.cancelReady': { en: 'Not ready', ar: 'إلغاء الاستعداد' },
  'lobby.start': { en: 'Start', ar: 'ابدأ' },
  'lobby.waitingHostStart': { en: 'Waiting for the host to start…', ar: 'في انتظار أن يبدأ المضيف…' },
  'lobby.leave': { en: 'Leave room', ar: 'مغادرة الغرفة' },
  'lobby.roomClosed': { en: 'The room was closed.', ar: 'تم إغلاق الغرفة.' },
  'lobby.otherDisconnected': {
    en: 'The other player disconnected — the room is closed.',
    ar: 'انقطع اتصال اللاعب الآخر — أُغلقت الغرفة.',
  },

  // ── Game (vs AI + shared board strings) ────────────────────────────
  'game.newGame': { en: 'New game started! Your turn.', ar: 'بدأت لعبة جديدة! دورك.' },
  'game.nextRoundDealt': { en: 'Next round — new cards dealt!', ar: 'جولة جديدة — تم توزيع ورق جديد!' },
  'game.noCaptures': {
    en: 'No captures available - click "Play to Floor"',
    ar: 'لا يوجد ما يمكن أخذه — اضغط «ارمِ على الأرض»',
  },
  'game.cantCapture': {
    en: 'This card cannot be captured with your selected card',
    ar: 'لا يمكن أخذ هذه الورقة بالورقة التي اخترتها',
  },
  'game.invalidCombo': {
    en: 'Invalid capture combination - try different cards',
    ar: 'هذه التشكيلة غير صحيحة — جرّب ورقًا مختلفًا',
  },
  'game.basra': { en: '🎊 BASRA! +10 points bonus!', ar: '🎊 بصرة! +10 نقاط إضافية!' },
  'game.captured': { en: 'Captured {count}!', ar: 'أخذت {count}!' },
  'game.mustCapture': {
    en: 'You must capture when possible! Select floor cards to capture.',
    ar: 'الأخذ إجباري عندما يكون ممكنًا! اختر الورق الذي ستأخذه من الأرض.',
  },
  'game.playedToFloor': { en: 'Played {card} to floor', ar: 'رميت {card} على الأرض' },
  'game.aiBasra': { en: '🤖 AI played {card} and got a BASRA! 😱', ar: '🤖 الكمبيوتر لعب {card} وحقق بصرة! 😱' },
  'game.aiCaptured': { en: '🤖 AI played {card} and captured {count}', ar: '🤖 الكمبيوتر لعب {card} وأخذ {count}' },
  'game.aiToFloor': { en: '🤖 AI played {card} to the floor', ar: '🤖 الكمبيوتر رمى {card} على الأرض' },
  'game.loadingCards': { en: 'Loading cards…', ar: 'جارٍ تحميل الورق…' },
  'game.startGame': { en: 'Start Game', ar: 'ابدأ اللعب' },
  'game.readyWhenYouAre': { en: 'Ready when you are', ar: 'ابدأ متى شئت' },
  'game.processing': { en: 'Processing...', ar: 'جارٍ التنفيذ…' },
  'game.gameOver': { en: 'Game Over', ar: 'انتهت اللعبة' },
  'game.saveScore': { en: 'Save Score', ar: 'حفظ النتيجة' },
  'game.leaderboard': { en: 'Leaderboard', ar: 'لوحة الصدارة' },
  'game.newGameBtn': { en: 'New Game', ar: 'لعبة جديدة' },
  'game.roundOver': { en: 'Round Over', ar: 'انتهت الجولة' },
  'game.nextRound': { en: 'Next Round', ar: 'الجولة التالية' },
  'game.aiTurn': { en: "AI's Turn", ar: 'دور الكمبيوتر' },
  'game.playToFloor': { en: 'Play to Floor', ar: 'ارمِ على الأرض' },
  'game.collectAll': { en: 'Collect all', ar: 'خُذ الكل' },
  'game.collectN': { en: 'Collect ({n})', ar: 'خُذ ({n})' },

  // ── Scoreboard / board chrome ──────────────────────────────────────
  'score.ai': { en: 'AI', ar: 'الكمبيوتر' },
  'score.computer': { en: 'Computer', ar: 'ذكاء اصطناعي' },
  'score.you': { en: 'You', ar: 'أنت' },
  'score.player': { en: 'Player', ar: 'لاعب' },
  'score.thisRound': { en: '+{n} this round', ar: '+{n} في هذه الجولة' },
  'board.noCards': { en: 'No cards', ar: 'لا يوجد ورق' },
  'board.floorEmpty': { en: 'Floor is empty', ar: 'الأرض فارغة' },
  'board.messagesHere': { en: 'Game messages will appear here', ar: 'ستظهر رسائل اللعبة هنا' },

  // ── Leaderboard dialog ─────────────────────────────────────────────
  'lb.title': { en: 'Leaderboard', ar: 'لوحة الصدارة' },
  'lb.desc': {
    en: 'Best victory margins vs the AI, stored on the Thebes chain',
    ar: 'أفضل فوارق الفوز ضد الكمبيوتر، محفوظة على سلسلة Thebes',
  },
  'lb.wonBySaveAs': { en: 'You won by +{n} — save it as', ar: 'فزت بفارق +{n} — احفظ النتيجة باسم' },
  'lb.signInToSave': { en: 'You won by +{n} — sign in to save it:', ar: 'فزت بفارق +{n} — سجّل الدخول لحفظها:' },
  'lb.save': { en: 'Save score', ar: 'حفظ النتيجة' },
  'lb.saving': { en: 'Saving…', ar: 'جارٍ الحفظ…' },
  'lb.saved': { en: 'Score saved on chain ✓', ar: 'تم حفظ النتيجة على السلسلة ✓' },
  'lb.reading': { en: 'Reading from the chain…', ar: 'جارٍ القراءة من السلسلة…' },
  'lb.empty': { en: 'No scores yet — be the first!', ar: 'لا توجد نتائج بعد — كن الأول!' },

  // ── Multiplayer board ──────────────────────────────────────────────
  'mp.oppLeftTitle': { en: 'Opponent has left the game', ar: 'غادر خصمك اللعبة' },
  'mp.oppLeftDesc': {
    en: '{name} is no longer connected. The game cannot continue.',
    ar: '{name} لم يعد متصلًا، ولا يمكن استكمال اللعبة.',
  },
  'mp.returnHome': { en: 'Return to homepage', ar: 'العودة إلى الصفحة الرئيسية' },
  'mp.gameStartedVs': { en: 'Game started — you vs {name}. Your turn.', ar: 'بدأت اللعبة — أنت ضد {name}. دورك.' },
  'mp.leftGame': { en: '{name} left the game.', ar: 'غادر {name} اللعبة.' },
  'mp.rejectedMove': { en: "Rejected {name}'s move ({error})", ar: 'رُفضت حركة {name} ({error})' },
  'mp.playedBasra': { en: '{name} played {card} and got a BASRA! 😱', ar: '{name} لعب {card} وحقق بصرة! 😱' },
  'mp.playedBasraSelf': { en: 'You played {card} — BASRA! 🎊', ar: 'لعبت {card} — بصرة! 🎊' },
  'mp.playedCaptured': { en: '{name} played {card} and captured {count}', ar: '{name} لعب {card} وأخذ {count}' },
  'mp.playedCapturedSelf': { en: 'You played {card} and captured {count}', ar: 'لعبت {card} وأخذت {count}' },
  'mp.playedToFloor': { en: '{name} played {card} to the floor', ar: '{name} رمى {card} على الأرض' },
  'mp.playedToFloorSelf': { en: 'You played {card} to the floor', ar: 'رميت {card} على الأرض' },
  'mp.youWon': { en: '🏆 You won!', ar: '🏆 فزت!' },
  'mp.nameWon': { en: '{name} won', ar: 'فاز {name}' },
  'mp.nameTurn': { en: "{name}'s turn", ar: 'دور {name}' },
  'mp.home': { en: 'Home', ar: 'الرئيسية' },
  'mp.opponent': { en: 'Opponent', ar: 'الخصم' },
  'mp.youHost': { en: 'You (host)', ar: 'أنت (المضيف)' },
  'mp.opponentHost': { en: 'Opponent (host)', ar: 'الخصم (المضيف)' },
  'mp.waitingTable': { en: 'Game started — waiting for the table…', ar: 'بدأت اللعبة — في انتظار الطاولة…' },
  'mp.newHands': { en: 'New hands dealt!', ar: 'تم توزيع ورق جديد!' },
  'mp.roundOverScores': { en: 'Round over! You: +{a}, {name}: +{b}', ar: 'انتهت الجولة! أنت: +{a}، {name}: +{b}' },
  'mp.youWonGame': { en: '🏆 You won the game!', ar: '🏆 فزت باللعبة!' },
  'mp.nameWonGame': { en: '{name} won the game.', ar: 'فاز {name} باللعبة.' },
  'mp.waitingHost': { en: 'Waiting for the host…', ar: 'في انتظار المضيف…' },
  'mp.waitingDeal': {
    en: 'Round over — waiting for {name} to deal',
    ar: 'انتهت الجولة — في انتظار أن يوزّع {name}',
  },
  'mp.sendingMove': { en: 'Sending move…', ar: 'جارٍ إرسال الحركة…' },
  'mp.moveFailed': { en: '⚠ move failed: {e}', ar: '⚠ فشل إرسال الحركة: {e}' },
  'mp.roomUnreachable': { en: '⚠ could not reach the room: {e}', ar: '⚠ تعذّر الوصول إلى الغرفة: {e}' },

  // ── Memphis gate (sign-in / username) ──────────────────────────────
  'gate.loadingUsername': { en: 'Loading your username…', ar: 'جارٍ تحميل اسم المستخدم…' },
  'gate.playingAs': { en: 'Playing as', ar: 'تلعب باسم' },
  'gate.change': { en: 'Change', ar: 'تغيير' },
  'gate.changeUsername': { en: 'Change your username:', ar: 'غيّر اسم المستخدم:' },
  'gate.chooseUsername': {
    en: 'Choose a username — it appears on the leaderboard and at the table:',
    ar: 'اختر اسم مستخدم — سيظهر في لوحة الصدارة وعلى الطاولة:',
  },
  'gate.usernamePlaceholder': { en: 'your username', ar: 'اسم المستخدم' },
  'gate.save': { en: 'Save', ar: 'حفظ' },
  'gate.saving': { en: 'Saving…', ar: 'جارٍ الحفظ…' },
  'gate.cancel': { en: 'Cancel', ar: 'إلغاء' },
  'gate.usernameLen': { en: '3–24 characters.', ar: 'من 3 إلى 24 حرفًا.' },
  'gate.signedInAs': { en: 'Signed in as', ar: 'مسجّل الدخول باسم' },
  'gate.signOut': { en: 'Sign out', ar: 'تسجيل الخروج' },
  'gate.signingOut': { en: 'signing out…', ar: 'جارٍ الخروج…' },
  'gate.noIdentityPre': { en: 'No identity exists for', ar: 'لا توجد هوية باسم' },
  'gate.noIdentityPost': { en: 'yet.', ar: 'بعد.' },
  'gate.waitingPasskey': { en: 'waiting for your passkey…', ar: 'في انتظار مفتاح المرور…' },
  'gate.createIt': { en: 'Create it', ar: 'أنشئها' },
  'gate.differentName': { en: 'Use a different name', ar: 'استخدم اسمًا آخر' },
  'gate.createNote': {
    en: 'A new identity has two keys: a passkey on this device, and a 12-word recovery phrase you write down — shown next, before anything is created. The phrase gets you back in if you lose this device.',
    ar: 'للهوية الجديدة مفتاحان: مفتاح مرور على هذا الجهاز، وعبارة استرداد من 12 كلمة تكتبها — تظهر لك في الخطوة التالية قبل إنشاء أي شيء. العبارة تعيدك إلى حسابك إذا فقدت هذا الجهاز.',
  },
  'gate.phraseTitle': { en: 'First: your recovery phrase', ar: 'أولًا: عبارة الاسترداد' },
  'gate.phraseFor': { en: 'For', ar: 'للهوية' },
  'gate.phraseNote': {
    en: 'Write these 12 words down and keep them somewhere safe. They are one of the keys to this identity, and the only one that does not live on a device. Memphis cannot show them to you again.',
    ar: 'اكتب هذه الكلمات الاثنتي عشرة واحفظها في مكان آمن. إنها أحد مفاتيح هذه الهوية، والمفتاح الوحيد غير المحفوظ على جهاز. لن تستطيع Memphis أن تعرضها عليك مرة أخرى.',
  },
  'gate.wroteItDown': { en: 'I have written the phrase down', ar: 'لقد كتبت العبارة' },
  'gate.continueCreate': { en: 'Continue — create my passkey', ar: 'متابعة — أنشئ مفتاح المرور' },
  'gate.lostDevice': {
    en: 'Lost your device? Sign in with your recovery phrase',
    ar: 'فقدت جهازك؟ سجّل الدخول بعبارة الاسترداد',
  },
  'gate.phraseSignInTitle': { en: 'Sign in with your recovery phrase', ar: 'تسجيل الدخول بعبارة الاسترداد' },
  'gate.phrasePlaceholder': { en: 'the 12 words, in order', ar: 'الكلمات الاثنتا عشرة بالترتيب' },
  'gate.signingIn': { en: 'signing in…', ar: 'جارٍ تسجيل الدخول…' },
  'gate.backToPasskey': { en: 'Back to passkey', ar: 'العودة إلى مفتاح المرور' },
  'gate.phraseSignInNote': {
    en: 'For a device without your passkey. Anyone holding these words can sign in as you — type them only on a device you trust.',
    ar: 'للجهاز الذي لا يحمل مفتاح مرورك. أي شخص يملك هذه الكلمات يستطيع الدخول باسمك — لا تكتبها إلا على جهاز تثق به.',
  },
  'gate.checking': { en: 'checking…', ar: 'جارٍ التحقق…' },
  'gate.signIn': { en: 'Sign in', ar: 'تسجيل الدخول' },
  'gate.namesNote': {
    en: 'Names end in .thebes (added for you). An existing name signs in; a new one asks before registering. Passkeys need the gateway origin — sign-in does not work on localhost.',
    ar: 'الأسماء تنتهي بـ ‎.thebes (تُضاف تلقائيًا). الاسم الموجود يسجّل الدخول مباشرة، والاسم الجديد يطلب تأكيدًا قبل إنشائه. مفاتيح المرور تعمل عبر البوابة فقط — تسجيل الدخول لا يعمل على localhost.',
  },

  // ── Engine events (formatted via formatGameEvent) ──────────────────
  'ev.floorToYou': {
    en: 'Remaining floor cards go to you (last capture)',
    ar: 'ما تبقى من ورق الأرض يذهب إليك (أنت آخر من أخذ)',
  },
  'ev.floorToOpp': {
    en: 'Remaining floor cards go to {name} (last capture)',
    ar: 'ما تبقى من ورق الأرض يذهب إلى {name} (آخر من أخذ)',
  },
  'ev.wonGame': {
    en: '🏆 You won the game! Final score: {a} - {b}',
    ar: '🏆 فزت باللعبة! النتيجة النهائية: {a} - {b}',
  },
  'ev.lostGame': {
    en: '{name} won the game. Final score: {a} - {b}',
    ar: 'فاز {name} باللعبة. النتيجة النهائية: {a} - {b}',
  },
  'ev.tied': {
    en: 'Tied at {n} — one more round to break it!',
    ar: 'تعادل عند {n} — جولة إضافية لكسر التعادل!',
  },
  'ev.totals': {
    en: 'Totals — You: {a}, {name}: {b}. First to {target} wins.',
    ar: 'المجموع — أنت: {a}، {name}: {b}. أول من يصل إلى {target} يفوز.',
  },

  // ── Rules dialog shell ─────────────────────────────────────────────
  'rules.title': { en: 'Basra Game Rules', ar: 'قواعد لعبة البصرة' },
  'rules.desc': {
    en: 'Learn how to play the traditional Middle Eastern card game',
    ar: 'تعلّم كيف تُلعب لعبة الورق الشرقية التقليدية',
  },
} as const;

export type MsgKey = keyof typeof dict;
type Params = Record<string, string | number>;

function interpolate(template: string, params?: Params): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (params && k in params ? String(params[k]) : m));
}

/// "3 cards" / "٣ ورقات" — Arabic needs dual and 3–10 plural forms.
export function cardCount(n: number, lang: Lang): string {
  if (lang === 'ar') {
    if (n === 1) return 'ورقة واحدة';
    if (n === 2) return 'ورقتين';
    if (n <= 10) return `${n} ورقات`;
    return `${n} ورقة`;
  }
  return n === 1 ? '1 card' : `${n} cards`;
}

export type TFunc = (key: MsgKey, params?: Params) => string;

/// Narrate an engine event in the active language. `opponent` names the
/// 'ai' seat: the AI's label vs the computer, the guest's name for a
/// multiplayer host.
export function formatGameEvent(e: GameEvent, t: TFunc, opponent: string): string {
  switch (e.kind) {
    case 'newHands':
      return t('mp.newHands');
    case 'floorToLast':
      return e.to === 'human' ? t('ev.floorToYou') : t('ev.floorToOpp', { name: opponent });
    case 'roundOver':
      return t('mp.roundOverScores', { a: e.human, name: opponent, b: e.ai });
    case 'gameWon':
      return e.winner === 'human'
        ? t('ev.wonGame', { a: e.human, b: e.ai })
        : t('ev.lostGame', { name: opponent, a: e.human, b: e.ai });
    case 'tied':
      return t('ev.tied', { n: e.at });
    case 'totals':
      return t('ev.totals', { a: e.human, name: opponent, b: e.ai, target: e.target });
  }
}

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: MsgKey, params?: Params) => string;
  /** Localised card count for {count} params. */
  cards: (n: number) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (key, params) => interpolate(dict[key].en, params),
  cards: (n) => cardCount(n, 'en'),
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() =>
    localStorage.getItem(LS_KEY) === 'ar' ? 'ar' : 'en'
  );

  // The document direction flips with the language, so the whole app
  // (flex order, text alignment, dialogs) mirrors for Arabic.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem(LS_KEY, lang);
  }, [lang]);

  const t = (key: MsgKey, params?: Params) => interpolate(dict[key][lang], params);
  const cards = (n: number) => cardCount(n, lang);

  return <LangContext.Provider value={{ lang, setLang, t, cards }}>{children}</LangContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLang(): LangContextValue {
  return useContext(LangContext);
}
