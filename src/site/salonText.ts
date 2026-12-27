import { t } from '../i18n'
import type { MessageKey } from '../i18n/tr'
import type { Salon } from './salons'

/** Salon adları sunucudan Türkçe gelir; ekranda kimliğine göre seçili dilde gösterilir. */
const KEY: Record<string, string> = {
  'okey-acemi': 'acemi', 'okey-orta': 'orta', 'okey-usta': 'usta',
  '101-acemi': 'acemi', '101-orta': 'orta', '101-usta': 'usta',
  'tavla-caylak': 'caylak', 'tavla-kahve': 'kahve', 'tavla-usta': 'tusta',
}

export const salonName = (salon: Pick<Salon, 'id' | 'name'>) => (KEY[salon.id] ? t(`sl.ad.${KEY[salon.id]}` as MessageKey) : salon.name)
export const salonNote = (salon: Pick<Salon, 'id' | 'note'>) => (KEY[salon.id] ? t(`sl.not.${KEY[salon.id]}` as MessageKey) : salon.note)
