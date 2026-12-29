// Cosa fanno i bot e con che ritmo. Giocano a caso: a far ridere ci pensano le carte.

import { countPresent, MIN_PLAYERS, type Random } from './engine.ts'
import type { GameState, PlayerId, WhiteCard } from './types.ts'

/** Al massimo 20 caratteri, come i nomi di chi gioca. */
export const BOT_NAMES = [
  'Tostapane',
  'Nonno Modem',
  'Zia Lavatrice',
  'Ro Berto',
  'Bot Tiglia',
  'Bot Tone',
  'Citofono',
  'Autovelox',
  'Frullatore',
  'Don Wi-Fi',
  'Suor Tablet',
  'Cugino Router',
  'Friggitrice',
  'Bancomat',
]

const pickOne = <T>(items: T[], random: Random): T => items[Math.floor(random() * items.length)]

export function botName({ players }: GameState, random: Random = Math.random): string {
  const free = BOT_NAMES.filter(name => !players.some(p => p.name === name))
  return pickOne(free.length ? free : BOT_NAMES, random)
}

export type BotMove =
  | { type: 'play'; cards: WhiteCard[] }
  | { type: 'open' | 'choose'; choice: number }
  | { type: 'begin' | 'reveal' }

/** La prossima mossa di un bot, o null se non tocca a lui. Il turno finito lo chiude chi ospita, quando ha letto tutto. */
export function botMove(state: GameState, id: PlayerId, random: Random = Math.random): BotMove | null {
  const { phase, judge, waiting, black, submissions } = state
  if (phase === 'answer' && waiting.includes(id)) {
    const hand = [...state.players.find(p => p.id === id)!.hand]
    const cards = Array.from({ length: black!.pick }, () => hand.splice(Math.floor(random() * hand.length), 1)[0])
    return { type: 'play', cards }
  }
  if (id !== judge) return null
  if (phase === 'announce') return countPresent(state) < MIN_PLAYERS ? null : { type: 'begin' }
  if (phase !== 'judge') return null
  if (submissions.some(s => s.opened !== null && !s.isShown)) return { type: 'reveal' }
  const covered = submissions.findIndex(s => s.opened === null)
  if (covered >= 0) return { type: 'open', choice: covered }
  return { type: 'choose', choice: Math.floor(random() * submissions.length) }
}

/** Il tempo di leggere l'annuncio del nuovo giudice. */
const ANNOUNCE_MS = 4000
/** Ogni bot ci pensa un tempo diverso. */
const THINK_MS = { least: 2500, most: 9000 }
const REVEAL_MS = 600
/** Prima della prima risposta, e in più prima di scegliere la migliore. */
const SUSPENSE_MS = 2500
/** Per leggere una frase: un attimo per accorgersene, poi un tanto a lettera. */
const readingTime = (length: number) => 1500 + 45 * length

/** Quanti millisecondi aspetta un bot prima della sua mossa. */
export function botPause({ black, submissions }: GameState, { type }: BotMove, random: Random = Math.random): number {
  if (type === 'begin') return ANNOUNCE_MS
  if (type === 'play') return THINK_MS.least + random() * (THINK_MS.most - THINK_MS.least)
  if (type === 'reveal') return REVEAL_MS
  // Chi ascolta deve finire di leggere l'ultima risposta rivelata.
  const last = Math.max(...submissions.map(s => s.opened ?? 0))
  const shown = submissions.find(s => s.opened === last && s.isShown)
  const reading = shown ? readingTime(black!.text.length + shown.cards.join('').length) : 0
  return type === 'open' ? reading || SUSPENSE_MS : reading + SUSPENSE_MS
}
