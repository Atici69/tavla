import type { BackgammonState } from './engine'

/** Etkileşimli dersin adımları. Her adımda beyaz (oyuncu) belli bir zarla hedefi gerçekleştirir. */
export interface TutorialStep {
  id: string
  title: string
  text: string
  hint: string
  state: BackgammonState
  done: (state: BackgammonState) => boolean
}

type Layout = [index: number, owner: 'white' | 'black', count: number][]

function position(layout: Layout, dice: number[], extra: Partial<BackgammonState> = {}): BackgammonState {
  const points = Array.from({ length: 24 }, () => ({ owner: null as BackgammonState['points'][number]['owner'], count: 0 }))
  for (const [index, owner, count] of layout) points[index] = { owner, count }
  return { points, bar: { white: 0, black: 0 }, borneOff: { white: 0, black: 0 }, currentPlayer: 'white', dice, winner: null, ...extra }
}

const START: Layout = [[0, 'white', 2], [11, 'white', 5], [16, 'white', 3], [18, 'white', 5], [23, 'black', 2], [12, 'black', 5], [7, 'black', 3], [5, 'black', 5]]

export const TUTORIAL: TutorialStep[] = [
  {
    id: 'kapi',
    title: '1. Kapı yap',
    text: 'Pullar beyaz için sağ alttaki eve doğru ilerler. Zar 3 ve 1 geldi. İki pulu aynı haneye koyarsan o hane "kapı" olur ve rakip oraya giremez.',
    hint: 'Üstten 3 pullu haneden bir pulu 3 ileri, 5 pullu haneden bir pulu 1 ileri taşı. İkisi de aynı haneye düşer.',
    state: position(START, [3, 1]),
    done: (s) => s.points[19].owner === 'white' && s.points[19].count >= 2,
  },
  {
    id: 'kirma',
    title: '2. Rakibi kır',
    text: 'Tek başına duran pul "açık"tır. Rakibin açık pulunun üstüne gelirsen onu kırarsın ve pul ortadaki bara gider.',
    hint: 'Siyahın tek pulu var. Zarlardan birini kullanarak üstüne bas.',
    state: position([[9, 'white', 2], [11, 'white', 4], [16, 'white', 3], [18, 'white', 6], [12, 'black', 1], [14, 'black', 4], [7, 'black', 3], [5, 'black', 5], [23, 'black', 2]], [3, 5]),
    done: (s) => s.bar.black >= 1,
  },
  {
    id: 'giris',
    title: '3. Kırık pulu oyuna sok',
    text: 'Kırılan pulun varsa önce onu oyuna sokmalısın. Bar\'daki pul rakibin evinden, zarın gösterdiği haneden girer.',
    hint: 'Ortadaki parlayan pulu sürükle ya da dokun, sonra yanan haneye bırak.',
    state: position([[11, 'white', 4], [16, 'white', 3], [18, 'white', 5], [12, 'black', 5], [7, 'black', 3], [5, 'black', 5], [0, 'black', 2]], [4, 2], { bar: { white: 3, black: 0 } }),
    done: (s) => s.bar.white < 3,
  },
  {
    id: 'toplama',
    title: '4. Pulları topla',
    text: 'Bütün pulların evine girince toplamaya başlarsın. Zar, pulun çıkış kapısına uzaklığını gösterir. On beş pulu ilk toplayan kazanır.',
    hint: 'Yanan pulları "Pulu topla" düğmesiyle ya da tahtanın altındaki alana sürükleyerek topla.',
    state: position([[18, 'white', 3], [19, 'white', 3], [20, 'white', 3], [21, 'white', 2], [22, 'white', 2], [23, 'white', 2], [3, 'black', 5], [2, 'black', 5], [1, 'black', 5]], [6, 3]),
    done: (s) => s.borneOff.white >= 2,
  },
]
