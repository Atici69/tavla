import type { SyntheticEvent } from 'react'
import lessons from '../../scripts/lessons.json'
import AdSlot from './AdSlot'
import Tutorial from './Tutorial'

/** Only one lesson plays at a time. */
function pauseOthers(event: SyntheticEvent<HTMLVideoElement>) {
  document.querySelectorAll('video').forEach((video) => { if (video !== event.currentTarget) video.pause() })
}

export default function Learn({ onExit, onPlay }: { onExit: () => void; onPlay: () => void }) {
  return (
    <main className="stack-page">
      <section className="panel center">
        <h2>Tavla öğren</h2>
        <p>Önce dört kısa adımda tahtada kendin dene, sonra istersen videoları izle.</p>
        <button className="ghost" onClick={onExit}>← Lobiye dön</button>
      </section>
      <Tutorial onDone={onPlay} />
      <section className="panel center"><h3>Video dersler</h3><p className="muted">Beş kısa videoda temel kurallar. Videolar sessiz ve yazılıdır.</p></section>
      {lessons.map((lesson) => (
        <section key={lesson.id} className="panel lesson">
          <h3>{lesson.title}</h3>
          <video controls playsInline muted preload="none" poster={`/ders/${lesson.id}.jpg`} src={`/ders/${lesson.id}.mp4`} onPlay={pauseOthers} />
          <p>{lesson.summary}</p>
          <details>
            <summary>Yazılı anlatım</summary>
            <ul>{lesson.scenes.map((scene) => <li key={scene.text}>{scene.text}</li>)}</ul>
          </details>
        </section>
      ))}
      <button className="gold big" onClick={onPlay}>Bilgisayara karşı oynamaya başla</button>
      <AdSlot place="lobi" />
    </main>
  )
}
