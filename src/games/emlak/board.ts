/**
 * Emlak Ustası tahtası: tamamen bu oyuna ait bir düzen. Türkiye'nin şehir ve semtleri, kendi kart metinleri.
 * Para "altın"dır; oyun içi puandır, gerçek parayla ilgisi yoktur.
 */
export type SquareKind = 'baslangic' | 'arsa' | 'ulasim' | 'firsat' | 'surpriz' | 'vergi' | 'mola' | 'festival' | 'trafik'
export interface Square { name: string; kind: SquareKind; group?: number; price?: number; rent?: number; house?: number; tax?: number }

/** 8 bölge: her bölgenin taban fiyatı ve ev maliyeti. */
export const GROUPS = [
  { name: 'Trakya', color: '#8d6e63', price: 60, house: 50 },
  { name: 'Karadeniz', color: '#26a69a', price: 100, house: 50 },
  { name: 'Marmara', color: '#ec407a', price: 140, house: 100 },
  { name: 'Güneydoğu', color: '#ff9800', price: 180, house: 100 },
  { name: 'Ege kıyısı', color: '#e53935', price: 220, house: 150 },
  { name: 'İstanbul Anadolu', color: '#fdd835', price: 260, house: 150 },
  { name: 'Şehir merkezleri', color: '#43a047', price: 300, house: 200 },
  { name: 'Boğaz', color: '#3949ab', price: 350, house: 200 },
]

const arsa = (name: string, group: number, step = 0): Square => {
  const price = GROUPS[group].price + step * 20
  return { name, kind: 'arsa', group, price, rent: Math.round(price / 10), house: GROUPS[group].house }
}
const ulasim = (name: string): Square => ({ name, kind: 'ulasim', price: 200 })

export const BOARD: Square[] = [
  { name: 'Başlangıç', kind: 'baslangic' },
  arsa('Edirne', 0), arsa('Kırklareli', 0, 1),
  { name: 'Sürpriz', kind: 'surpriz' },
  ulasim('Otogar'),
  arsa('Trabzon', 1), { name: 'Fırsat', kind: 'firsat' }, arsa('Rize', 1), arsa('Artvin', 1, 1),
  { name: 'Emlak Vergisi', kind: 'vergi', tax: 200 },
  { name: 'Çay Molası', kind: 'mola' },
  arsa('Eskişehir', 2), arsa('Bursa', 2), { name: 'Fırsat', kind: 'firsat' }, arsa('Kocaeli', 2, 1),
  { name: 'Sürpriz', kind: 'surpriz' },
  ulasim('Gar'),
  arsa('Gaziantep', 3), arsa('Adana', 3), arsa('Mersin', 3, 1),
  { name: 'Festival', kind: 'festival' },
  arsa('Antalya', 4), { name: 'Sürpriz', kind: 'surpriz' }, arsa('Muğla', 4), arsa('Aydın', 4, 1),
  { name: 'Fırsat', kind: 'firsat' },
  ulasim('Liman'),
  arsa('Kadıköy', 5), arsa('Beşiktaş', 5), arsa('Üsküdar', 5, 1),
  { name: 'Trafik Kontrolü', kind: 'trafik', tax: 100 },
  arsa('Çankaya', 6), arsa('Karşıyaka', 6), { name: 'Lüks Vergisi', kind: 'vergi', tax: 100 }, arsa('Bornova', 6, 1),
  { name: 'Fırsat', kind: 'firsat' },
  ulasim('Havalimanı'),
  { name: 'Sürpriz', kind: 'surpriz' },
  arsa('Nişantaşı', 7), arsa('Bebek', 7, 1),
]

/** Kira çarpanları: 0-4 ev, 5 = otel. Bölgenin tamamı sahibindeyse evsiz kira iki katıdır. */
export const RENT_FACTOR = [1, 5, 15, 35, 50, 70]
export const ULASIM_RENT = [0, 25, 50, 100, 200]
export const START_CASH = 1500
export const PASS_START = 200

export type CardEffect =
  | { kind: 'para'; amount: number }
  | { kind: 'herkesten'; amount: number }
  | { kind: 'git'; square: number }
  | { kind: 'geri'; steps: number }
  | { kind: 'ulasim' }
  | { kind: 'bakim'; house: number; hotel: number }
export interface Card { text: string; effect: CardEffect }

export const FIRSAT: Card[] = [
  { text: 'Mahalle yarışmasında ikinci oldun. 100 altın kazandın.', effect: { kind: 'para', amount: 100 } },
  { text: 'Kiracın erken ödeme yaptı. 150 altın al.', effect: { kind: 'para', amount: 150 } },
  { text: 'Başlangıç karesine ilerle.', effect: { kind: 'git', square: 0 } },
  { text: 'Festivale davetlisin, Festival karesine git.', effect: { kind: 'git', square: 20 } },
  { text: 'Yeni evin hayırlı olsun! Her oyuncudan 20 altın al.', effect: { kind: 'herkesten', amount: 20 } },
  { text: 'Çatı tamiri: her ev için 25, her otel için 100 altın öde.', effect: { kind: 'bakim', house: 25, hotel: 100 } },
  { text: 'Eski bir birikimin çıktı. 50 altın al.', effect: { kind: 'para', amount: 50 } },
]
export const SURPRIZ: Card[] = [
  { text: 'Yolu yanlış saptın, 3 kare geri git.', effect: { kind: 'geri', steps: 3 } },
  { text: 'En yakın ulaşım noktasına git.', effect: { kind: 'ulasim' } },
  { text: 'Hız sınırını aştın. 50 altın ceza.', effect: { kind: 'para', amount: -50 } },
  { text: 'Kadıköy\'de bir çay içmeye git.', effect: { kind: 'git', square: 27 } },
  { text: 'Fidan bağışı yaptın. 100 altın öde.', effect: { kind: 'para', amount: -100 } },
  { text: 'Piyango değil ama şanslı günün: 120 altın al.', effect: { kind: 'para', amount: 120 } },
  { text: 'Ev bakımı: her ev için 40, her otel için 115 altın öde.', effect: { kind: 'bakim', house: 40, hotel: 115 } },
]
