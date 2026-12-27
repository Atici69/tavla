#!/usr/bin/env node
/**
 * Basit yük testi: N masa açar (Dört Taş, bilgisayara karşı), her masada hamle yapar ve
 * hamleden sunucunun yeni durumu göndermesine kadar geçen süreyi ölçer.
 * Kullanım: node scripts/yuk-testi.mjs https://onizleme-adresi 50
 * Canlı siteye karşı çalıştırma; önizleme ya da yerel (wrangler dev) adresi kullan.
 */
const base = process.argv[2] ?? 'http://127.0.0.1:8787'
const tables = Number(process.argv[3] ?? 20)
const movesPerTable = Number(process.argv[4] ?? 5)
const wsBase = base.replace(/^http/, 'ws')
const code = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')
const times = []
let failed = 0

async function guest() {
  const r = await fetch(`${base}/api/platform/misafir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ okey: crypto.randomUUID(), name: 'Yuk' }) })
  return (await r.json()).tokens.okey
}

async function table() {
  const token = await guest()
  return new Promise((resolve) => {
    const ws = new WebSocket(`${wsBase}/ws/oyun/dorttas/${code()}?token=${token}&name=Yuk&oyuncu=2&seviye=kolay`)
    let sent = 0, at = 0, done = false, mySeat = -1
    const finish = () => { if (!done) { done = true; ws.close(); resolve() } }
    const timer = setTimeout(() => { failed += 1; finish() }, 30_000)
    ws.onopen = () => ws.send(JSON.stringify({ t: 'start' }))
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.t === 'fatal') { failed += 1; clearTimeout(timer); finish(); return }
      if (m.t !== 'state' || !m.view) return
      mySeat = m.seat
      if (at && m.view.turn !== mySeat) { times.push(performance.now() - at); at = 0 }
      if (m.view.result || sent >= movesPerTable) { clearTimeout(timer); finish(); return }
      if (m.view.turn === mySeat && !at) {
        const cols = [0, 1, 2, 3, 4, 5, 6].filter((c) => m.view.board[c] === -1)
        at = performance.now(); sent += 1
        ws.send(JSON.stringify({ t: 'action', action: { t: 'drop', col: cols[Math.floor(Math.random() * cols.length)] } }))
      }
    }
    ws.onerror = () => { failed += 1; clearTimeout(timer); finish() }
  })
}

const started = performance.now()
await Promise.all(Array.from({ length: tables }, table))
times.sort((a, b) => a - b)
const pct = (p) => (times.length ? Math.round(times[Math.min(times.length - 1, Math.floor(times.length * p))]) : 0)
console.log(JSON.stringify({ base, tables, moves: times.length, failed, p50_ms: pct(0.5), p95_ms: pct(0.95), max_ms: pct(1), total_s: Math.round((performance.now() - started) / 100) / 10 }))
