import type { GameId } from '../games/core/types'
import type { Locale } from './index'

/** Oyun kuralları (İngilizce, Arapça). Türkçesi oyun kaydında (registry) durur; eksik dil Türkçeye düşer. */
type HelpText = Partial<Record<GameId | 'sudoku' | 'kelime', string[]>>

const en: HelpText = {
  domino: [
    'There are 28 tiles; each player gets 7 and the rest wait in the boneyard.',
    'The player with the highest double starts and plays that tile first.',
    'On your turn, place a tile on either end of the line so the numbers match.',
    'If you cannot play, draw from the boneyard; if it is empty, pass.',
    'The first to empty their hand wins and scores the pips left in the other hands.',
    'If nobody can play, the round is blocked; the fewest pips left wins.',
  ],
  kizma: [
    'Each player has 4 pawns; take all four around the track into your home.',
    'You need a 6 to bring a pawn onto the track. Rolling a 6 gives you another roll.',
    'If all your pawns are at the start, you get 3 tries to roll a 6.',
    "Landing on an opponent's pawn sends it back to the start.",
    'You cannot land on your own pawn; you must enter home with an exact roll.',
  ],
  emlak: [
    'Everyone starts with 1,500 gold. Gold is an in-game score and has nothing to do with real money.',
    "Roll two dice and move. Buy an empty plot you land on, or pay rent on someone else's.",
    'Own a whole district and rent doubles and you can build houses; after 4 houses comes a hotel.',
    'Collect 200 gold each time you pass Start. Taxes go into the Festival pot; landing on Festival takes it all.',
    "Doubles roll again. If you can't pay, you sell houses and plots to the bank at half price; if that is not enough, you go bankrupt.",
    'The richest player wins when one player is left or after 30 rounds each.',
  ],
  satranc: [
    "White moves first. Each piece moves its own way; the aim is to attack the opponent's king so it cannot escape (checkmate).",
    'Castling: allowed if the king and rook have not moved, the squares between are empty and the king does not pass through check.',
    'En passant: a pawn that advanced two squares can be captured by an adjacent pawn on the very next move.',
    'A pawn reaching the last rank becomes a queen, rook, bishop or knight.',
    'Stalemate, 50 moves without a pawn move or capture, threefold repetition and insufficient material are draws.',
  ],
  dama: [
    'Each player has 16 pieces. White moves first.',
    'Pieces move one square forward or sideways, never backwards.',
    'Jump over an opponent piece if the square behind it is empty. Capturing is compulsory; take the route that captures the most.',
    'A piece reaching the last row becomes a king. Kings move any distance in four directions and capture from afar.',
    'You lose when you have no pieces or no moves. Two kings each, or 50 moves without a capture, is a draw.',
  ],
  dorttas: [
    'Drop your disc into a column; it falls to the lowest empty square.',
    'The first to line up four discs horizontally, vertically or diagonally wins.',
    'If the board fills up with no line of four, the game is a draw.',
  ],
  reversi: [
    "Black moves first. Place a disc so opponent discs are trapped between two of yours; they flip to your colour.",
    'One move can flip discs in several directions.',
    'If you have no legal move, your turn passes. When neither player can move, the game ends.',
    'The player with the most discs wins.',
  ],
  sudoku: [
    'Every row, column and bold 3x3 box holds each digit from 1 to 9 exactly once.',
    'Tap a square, then pick a digit below. A digit that breaks the rule turns red.',
    "Note mode lets you pencil in candidates. Solve the daily puzzle every day to grow your streak.",
  ],
  kelime: [
    'Find the 5-letter Turkish word in 6 tries.',
    'Green: right letter, right place. Yellow: in the word, wrong place. Grey: not in the word.',
    "Today's word is the same for everyone; guess it every day to grow your streak.",
  ],
}

const ar: HelpText = {
  domino: [
    'هناك 28 حجرًا؛ يحصل كل لاعب على 7 وتبقى البقية في الكومة.',
    'يبدأ صاحب أكبر حجر مزدوج ويلعبه أولًا.',
    'في دورك ضع حجرًا على أحد طرفي الخط بحيث تتطابق الأرقام.',
    'إن لم تستطع اللعب فاسحب من الكومة؛ وإن كانت فارغة فمرّر.',
    'من ينهِ أحجاره أولًا يفز ويحصل على مجموع النقاط المتبقية لدى الآخرين.',
    'إن لم يستطع أحد اللعب تُغلق الجولة ويفوز صاحب أقل النقاط.',
  ],
  kizma: [
    'لكل لاعب 4 قطع؛ الهدف إيصالها كلها حول المسار إلى البيت.',
    'تحتاج إلى 6 لإخراج قطعة إلى المسار. ومن يرمِ 6 يرمِ مرة أخرى.',
    'إن كانت كل قطعك في البداية فلك 3 محاولات للحصول على 6.',
    'إن وقعت على قطعة خصم أعدتها إلى البداية.',
    'لا يمكنك الوقوف على قطعتك؛ ويُدخل البيت برمية مطابقة.',
  ],
  emlak: [
    'يبدأ الجميع بـ 1500 ذهبة. الذهب نقاط داخل اللعبة ولا علاقة له بالمال الحقيقي.',
    'ارمِ نردين وتقدّم. اشترِ الأرض الفارغة التي تقف عليها، أو ادفع الإيجار في أرض غيرك.',
    'إن امتلكت حيًّا كاملًا تضاعف الإيجار وأمكنك بناء البيوت؛ وبعد 4 بيوت يأتي الفندق.',
    'تأخذ 200 ذهبة كلما مررت بالبداية. تُجمع الضرائب في صندوق المهرجان، ومن يقف عليه يأخذه كله.',
    'الرمية المزدوجة تمنحك رمية أخرى. ومن لا يستطيع الدفع يبيع للبنك بنصف السعر، وإلا أفلس.',
    'يفوز الأغنى حين يبقى لاعب واحد أو بعد 30 جولة لكل لاعب.',
  ],
  satranc: [
    'يبدأ الأبيض. لكل قطعة حركتها؛ والهدف مهاجمة ملك الخصم بحيث لا يستطيع الهرب (كش مات).',
    'التبييت: يجوز إن لم يتحرك الملك والرخ، وكانت المربعات بينهما فارغة، ولم يمر الملك بمربع مهدد.',
    'الأخذ في المرور: البيدق الذي تقدم مربعين يمكن أخذه من البيدق المجاور في النقلة التالية مباشرة.',
    'البيدق الذي يصل إلى الصف الأخير يصبح وزيرًا أو رخًا أو فيلًا أو حصانًا.',
    'التعادل: الجمود، و50 نقلة بلا تحريك بيدق أو أخذ، وتكرار الوضع ثلاث مرات، وعدم كفاية القطع.',
  ],
  dama: [
    'لكل لاعب 16 قطعة. يبدأ الأبيض.',
    'تتحرك القطع مربعًا إلى الأمام أو الجانب، ولا تعود إلى الخلف.',
    'اقفز فوق قطعة الخصم إن كان المربع خلفها فارغًا. الأكل إلزامي، ويُلعب الطريق الذي يأكل أكثر.',
    'القطعة التي تصل إلى الصف الأخير تصبح ملكًا يتحرك أي مسافة في أربعة اتجاهات ويأكل من بعيد.',
    'يخسر من نفدت قطعه أو حركاته. ملكان لكل لاعب، أو 50 نقلة بلا أكل، تعادل.',
  ],
  dorttas: [
    'أسقط قطعتك في عمود؛ فتنزل إلى أدنى مربع فارغ.',
    'أول من يصف أربع قطع أفقيًا أو عموديًا أو قطريًا يفوز.',
    'إن امتلأت اللوحة دون صف من أربع فالنتيجة تعادل.',
  ],
  reversi: [
    'يبدأ الأسود. ضع قطعتك بحيث تحاصر قطع الخصم بين قطعتين لك؛ فتنقلب إلى لونك.',
    'يمكن لنقلة واحدة أن تقلب قطعًا في عدة اتجاهات.',
    'إن لم تكن لديك نقلة ينتقل الدور إلى الخصم. وإن لم يستطع أي منكما اللعب تنتهي اللعبة.',
    'يفوز صاحب أكبر عدد من القطع.',
  ],
  sudoku: [
    'كل صف وعمود ومربع 3×3 يحتوي كل رقم من 1 إلى 9 مرة واحدة.',
    'اضغط مربعًا ثم اختر رقمًا من الأسفل. الرقم المخالف يظهر بالأحمر.',
    'وضع الملاحظات يتيح كتابة الاحتمالات. حلّ لغز اليوم كل يوم لتطول سلسلتك.',
  ],
  kelime: [
    'اعثر على الكلمة التركية المكونة من 5 أحرف في 6 محاولات.',
    'الأخضر: حرف صحيح في مكانه. الأصفر: في الكلمة لكن في مكان آخر. الرمادي: ليس في الكلمة.',
    'كلمة اليوم واحدة للجميع؛ احزرها كل يوم لتطول سلسلتك.',
  ],
}

const HELP: Partial<Record<Locale, HelpText>> = { en, ar }

/** Kurallar seçili dilde; yoksa Türkçe (verilen yedek). */
export function helpFor(id: GameId | 'sudoku' | 'kelime', locale: Locale, turkish: string[]): string[] {
  return HELP[locale]?.[id] ?? turkish
}
export const HELP_IDS = Object.keys(en)
export const helpTables = { en, ar }
