import { newYearState } from './rewards'

/** Yılbaşı döneminde ekranda hafif kar. Hareket azaltma tercih edilmişse gösterilmez. */
export default function Snow() {
  if (!newYearState(Date.now()).theme) return null
  return <div className="kar" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(i * 1.3) % 12}s`, animationDuration: `${9 + (i % 5) * 2}s`, fontSize: `${10 + (i % 4) * 4}px` }}>❄</i>)}</div>
}
