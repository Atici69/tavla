import { getSettings } from './settings'

export type Sound = 'dice' | 'move' | 'hit' | 'turn' | 'win' | 'lose'

let audio: AudioContext | null = null

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  audio ??= new Ctor()
  if (audio.state === 'suspended') void audio.resume().catch(() => { /* kullanıcı etkileşimi bekleniyor */ })
  return audio
}

function tone(ctx: AudioContext, at: number, freq: number, length: number, gain: number, type: OscillatorType = 'sine') {
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  amp.gain.setValueAtTime(gain, at)
  amp.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(amp).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

function knock(ctx: AudioContext, at: number, gain: number) {
  // Ahşaba vuran pul: kısa, filtreli gürültü.
  const length = 0.06
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const amp = ctx.createGain()
  source.buffer = buffer
  filter.type = 'lowpass'
  filter.frequency.value = 1400
  amp.gain.value = gain
  source.connect(filter).connect(amp).connect(ctx.destination)
  source.start(at)
}

/** Ses dosyası indirmeden, tarayıcıda üretilen kısa efektler. Ayarlardan kapatılabilir. */
export function playSound(sound: Sound) {
  if (!getSettings().sound) return
  const ctx = context()
  if (!ctx) return
  const now = ctx.currentTime
  try {
    if (sound === 'dice') for (let i = 0; i < 4; i += 1) knock(ctx, now + i * 0.07 + Math.random() * 0.02, 0.5)
    else if (sound === 'move') knock(ctx, now, 0.7)
    else if (sound === 'hit') { knock(ctx, now, 0.9); knock(ctx, now + 0.08, 0.6) }
    else if (sound === 'turn') tone(ctx, now, 660, 0.18, 0.06)
    else if (sound === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(ctx, now + i * 0.12, f, 0.3, 0.08, 'triangle'))
    else if (sound === 'lose') [392, 330].forEach((f, i) => tone(ctx, now + i * 0.18, f, 0.35, 0.06, 'triangle'))
  } catch { /* ses çalınamazsa oyun etkilenmez */ }
}
