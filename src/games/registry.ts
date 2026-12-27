import type { GameId, GameModule } from './core/types'
import { domino } from './domino/rules'
import { kizma } from './kizma/rules'
import { emlak } from './emlak/rules'
import { satranc } from './satranc/rules'
import { dama } from './dama/rules'
import { dorttas } from './dorttas/rules'
import { reversi } from './reversi/rules'

export interface GameInfo {
  id: GameId
  name: string
  line: string
  emoji: string
  /** Oyun türü: masa, strateji, bulmaca. */
  kind: 'masa' | 'strateji'
  /** Kısa kurallar (yardım bölümü). */
  help: string[]
  /** Açık masa kodlarının ön eki (4 harf). */
  prefix: string
}

// Modüller farklı durum tipleri taşır; kayıt defterinde ortak arayüzle tutulur.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameModule<any, any>

export const GAMES: Record<string, { module: AnyGame; info: GameInfo }> = {}

export function register(module: AnyGame, info: Omit<GameInfo, 'id'>) {
  GAMES[module.id] = { module, info: { ...info, id: module.id } }
}

register(domino, {
  name: 'Domino', line: 'Uyan taşı uca koy, elini ilk bitiren kazansın.', emoji: '🁫', kind: 'masa', prefix: 'DOMN',
  help: [
    '28 taş vardır; her oyuncuya 7 taş dağıtılır, kalanlar yığında bekler.',
    'En büyük çifti olan başlar ve ilk hamlede o taşı oynar.',
    'Sırası gelen, elindeki taşı yoldaki iki uçtan birine, sayıları eşleşecek biçimde koyar.',
    'Oynayacak taşın yoksa yığından çekersin; yığın bitmişse pas geçersin.',
    'Elini ilk bitiren kazanır ve rakiplerin elinde kalan noktaların toplamını puan olarak alır.',
    'Kimse oynayamazsa el kapanır; elinde en az nokta kalan kazanır.',
  ],
})
register(kizma, {
  name: 'Kızma Birader', line: 'Zarı at, piyonlarını eve ilk sen götür.', emoji: '🎲', kind: 'masa', prefix: 'KIZM',
  help: [
    'Her oyuncunun 4 piyonu vardır; amaç dördünü de yolu dolaşıp bitiş evine götürmektir.',
    'Piyonu yola çıkarmak için 6 atmak gerekir. 6 atan bir kez daha zar atar.',
    'Bütün piyonların evdeyse 6 için 3 hakkın vardır.',
    'Rakibin piyonunun bulunduğu kareye gelirsen o piyon başa döner.',
    'Kendi piyonunun üstüne gelemezsin; bitiş evine tam sayıyla girilir.',
  ],
})
register(emlak, {
  name: 'Emlak Ustası', line: 'Arsa al, ev ve otel dik, kira topla.', emoji: '🏘️', kind: 'masa', prefix: 'EMLK',
  help: [
    'Herkes 1.500 altınla başlar. Altın oyun içi puandır, gerçek parayla ilgisi yoktur.',
    'İki zar atıp ilerlersin. Boş bir arsaya gelirsen satın alabilirsin; başkasının arsasına gelirsen kira ödersin.',
    'Bir bölgenin bütün arsaları sendeyse kira iki katına çıkar ve ev dikebilirsin; 4 evden sonra otel gelir.',
    'Başlangıç karesinden her geçişte 200 altın alırsın. Vergiler Festival kumbarasında birikir, Festival karesine gelen hepsini alır.',
    'Çift atan bir kez daha atar. Borcunu ödeyemeyen evlerini ve arsalarını bankaya yarı fiyatına satar; yetmezse iflas eder.',
    'Tek oyuncu kalınca ya da her oyuncu 30 tur oynayınca en zengin oyuncu kazanır.',
  ],
})

register(satranc, {
  name: 'Satranç', line: 'Şahı mat et, ustalığını göster.', emoji: '♟️', kind: 'strateji', prefix: 'SATR',
  help: [
    'Beyaz başlar. Her taş kendi biçimiyle hareket eder; amaç rakip şahı kaçamayacağı biçimde tehdit etmektir (mat).',
    'Rok: şah ve kale hiç oynamadıysa, aradaki kareler boşsa ve şah tehdit altından geçmiyorsa yapılır.',
    'Geçerken alma: iki kare ilerleyen piyon, yanındaki rakip piyon tarafından bir sonraki hamlede alınabilir.',
    'Son sıraya ulaşan piyon vezir, kale, fil ya da ata dönüşür.',
    'Pat, 50 hamle boyunca piyon oynanmaması ve taş alınmaması, aynı konumun üç kez tekrarı ve mat edecek taş kalmaması beraberliktir.',
  ],
})
register(dama, {
  name: 'Dama', line: 'Türk daması: alma zorunlu, dama uzaktan alır.', emoji: '⛀', kind: 'strateji', prefix: 'DAMA',
  help: [
    'Her oyuncunun 16 taşı vardır. Beyaz başlar.',
    'Taşlar bir kare ileri ya da yana gider, geri gidemez.',
    'Rakip taşın ardındaki kare boşsa üstünden atlayıp alırsın. Alma zorunludur; birden çok yol varsa en çok taş alan yol oynanır.',
    'Son sıraya ulaşan taş dama olur. Dama dört yönde istediği kadar gider, uzaktaki taşı da alır.',
    'Taşları biten ya da oynayacak hamlesi kalmayan kaybeder. İkişer dama kalırsa ya da 50 hamle taş alınmazsa berabere.',
  ],
})
register(dorttas, {
  name: 'Dört Taş', line: 'Dört taşını yan yana diz.', emoji: '🔴', kind: 'strateji', prefix: 'DORT',
  help: [
    'Taşını bir sütuna bırakırsın, taş o sütunun en altındaki boş kareye düşer.',
    'Yatay, dikey ya da çapraz dört taşını yan yana ilk dizen kazanır.',
    'Tahta dolar ve kimse dizemezse oyun berabere biter.',
  ],
})
register(reversi, {
  name: 'Reversi', line: 'Rakip taşlarını kendi rengine çevir.', emoji: '⚫', kind: 'strateji', prefix: 'REVR',
  help: [
    'Siyah başlar. Taşını, rakip taşlarını kendi iki taşının arasında bırakacak bir kareye koyarsın; aradaki taşlar senin rengine döner.',
    'Bir hamlede birden çok yönde taş çevrilebilir.',
    'Oynayacak yerin yoksa sıra rakibe geçer. İkiniz de oynayamazsanız oyun biter.',
    'Tahtada en çok taşı olan kazanır.',
  ],
})

export const gameIds = () => Object.keys(GAMES) as GameId[]
export const isGameId = (id: string): id is GameId => id in GAMES
/** Her oyunun 8 açık masası: ön ek + 2 rakam (Okey kod biçimine uyar). */
export const publicTables = (id: GameId) => Array.from({ length: 8 }, (_, i) => `${GAMES[id].info.prefix}${2 + Math.floor(i / 8)}${2 + (i % 8)}`)
