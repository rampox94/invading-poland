// Le regole del gioco. Nessuna dipendenza da rete o interfaccia.

import type { Action, BlackCard, Cancelled, GameState, Player, PlayerId, Submission, WhiteCard } from './types.ts'

export const MIN_PLAYERS = 3
export const MAX_PLAYERS = 10
export const HAND_SIZE = 10
export const DEFAULT_GOAL = 7
export const MAX_GOAL = 20
export const MAX_NAME = 20

/** Numero casuale tra 0 incluso e 1 escluso, come Math.random. */
export type Random = () => number

/** Mossa non permessa. Il messaggio è pensato per chi gioca. */
export class InvalidMove extends Error {}

function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new InvalidMove(message)
}

export function createGame(cards: { black: BlackCard[]; white: WhiteCard[] }, host: { key: string; name: string }): GameState {
  const empty: GameState = {
    phase: 'lobby',
    goal: DEFAULT_GOAL,
    round: 0,
    players: [],
    nextId: 1,
    judge: null,
    lastJudge: null,
    cancelled: null,
    black: null,
    waiting: [],
    submissions: [],
    winner: null,
    blackPile: { deck: [...cards.black], discards: [] },
    whitePile: { deck: [...cards.white], discards: [] },
  }
  return reduce(empty, { type: 'join', ...host })
}

/** Applica una mossa e restituisce la nuova partita. Lancia InvalidMove se non è permessa. */
export function reduce(previous: GameState, action: Action, random: Random = Math.random): GameState {
  const state = structuredClone(previous)
  switch (action.type) {
    case 'join':
      join(state, action.key, action.name, random)
      break
    case 'disconnect':
      find(state, action.by).connected = false
      break
    case 'play':
      play(state, action.by, action.cards, random)
      break
    case 'begin':
      ensure(state.phase === 'announce' && action.by === state.judge, 'Ora non puoi iniziare il turno.')
      startRound(state, random)
      break
    case 'open':
      open(state, action.by, action.choice)
      break
    case 'reveal':
      reveal(state, action.by)
      break
    case 'choose':
      choose(state, action.by, action.choice)
      break
    case 'close':
      ensure(state.phase === 'result', 'Il turno non è finito.')
      ensure(action.by === state.judge || isHost(state, action.by), 'Tocca al giudice o a chi ospita.')
      closeRound(state, random)
      break
    case 'goal':
      ensure(isHost(state, action.by), 'Può farlo solo chi ospita.')
      ensure(state.phase === 'lobby' || state.phase === 'over', 'La partita è già iniziata.')
      ensure(Number.isInteger(action.goal) && action.goal >= 1 && action.goal <= MAX_GOAL, `Scegli da 1 a ${MAX_GOAL} punti.`)
      state.goal = action.goal
      break
    case 'start':
      ensure(isHost(state, action.by), 'Può farlo solo chi ospita.')
      ensure(state.phase === 'lobby' || state.phase === 'over', 'La partita è già iniziata.')
      start(state, random)
      break
    case 'addBot':
      ensure(isHost(state, action.by), 'Può farlo solo chi ospita.')
      ensure(countPresent(state) < MIN_PLAYERS, `I bot servono solo per arrivare a ${MIN_PLAYERS} giocatori.`)
      sit(state, { key: '', name: action.name, isBot: true })
      break
    case 'skip':
      ensure(isHost(state, action.by), 'Può farlo solo chi ospita.')
      skip(state, action.player, random)
      break
    case 'remove':
      ensure(isHost(state, action.by), 'Può farlo solo chi ospita.')
      ensure(!isHost(state, action.player), 'Chi ospita non può uscire dalla partita.')
      remove(state, action.player, random)
      break
  }
  return state
}

export const isHost = (state: GameState, id: PlayerId) => state.players[0]?.id === id

function find(state: GameState, id: PlayerId): Player {
  const player = state.players.find(p => p.id === id)
  ensure(player, 'Questo giocatore non è nella partita.')
  return player
}

function join(state: GameState, key: string, name: string, random: Random) {
  ensure(key, 'Manca l’identificativo del giocatore.')
  const known = state.players.find(p => p.key === key)
  if (known) {
    known.connected = true
    return
  }
  if (state.players.length >= MAX_PLAYERS) makeRoom(state, random)
  sit(state, { key, name, isBot: false })
}

/** Al completo, un bot lascia il posto a una persona. Se possibile non il giudice, che farebbe annullare il turno. */
function makeRoom(state: GameState, random: Random) {
  const bots = state.players.filter(p => p.isBot)
  const leaving = bots.find(p => p.id !== state.judge) ?? bots[0]
  if (leaving) remove(state, leaving.id, random)
}

/** I bot hanno la chiave vuota, che `join` rifiuta: nessuno può entrare al posto loro. */
function sit(state: GameState, { key, name: rawName, isBot }: Pick<Player, 'key' | 'name' | 'isBot'>) {
  const name = rawName.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
  ensure(name, 'Scrivi un nome.')
  ensure(state.players.length < MAX_PLAYERS, `La partita è al completo: massimo ${MAX_PLAYERS} giocatori.`)
  const isTaken = (text: string) => state.players.some(p => p.name.toLowerCase() === text.toLowerCase())
  let free = name
  for (let n = 2; isTaken(free); n++) free = `${name} ${n}`
  // A partita iniziata riceve le carte dal turno successivo.
  state.players.push({ id: state.nextId++, key, name: free, score: 0, hand: [], connected: true, isBot })
}

function start(state: GameState, random: Random) {
  requirePlayers(state)
  const { blackPile, whitePile } = state
  const champion = state.winner
  clearTable(state)
  whitePile.discards.push(...state.players.flatMap(p => p.hand))
  blackPile.deck = shuffle([...blackPile.deck, ...blackPile.discards], random)
  whitePile.deck = shuffle([...whitePile.deck, ...whitePile.discards], random)
  blackPile.discards = []
  whitePile.discards = []
  for (const player of state.players) {
    player.score = 0
    player.hand = []
  }
  state.round = 0
  // Chi ha vinto la partita precedente è il primo giudice di quella nuova.
  announce(state, random, champion)
}

export const countPresent = ({ players }: { players: { connected: boolean }[] }) => players.filter(p => p.connected).length

function requirePlayers(state: GameState) {
  ensure(countPresent(state) >= MIN_PLAYERS, `Servono almeno ${MIN_PLAYERS} giocatori collegati. Chi ospita può aggiungere un bot.`)
}

/** Chi può fare il giudice. Leggere ad alta voce è da persone: i bot giudicano solo se ce n'è una sola. */
function candidates(state: GameState): Player[] {
  const present = state.players.filter(p => p.connected)
  const people = present.filter(p => !p.isBot)
  return people.length > 1 ? people : present
}

/** Le carte giocate vanno negli scarti. */
function clearTable(state: GameState) {
  if (state.black) state.blackPile.discards.push(state.black)
  state.whitePile.discards.push(...state.submissions.flatMap(s => s.cards))
  state.black = null
  state.submissions = []
  state.waiting = []
  state.winner = null
}

/** Diventa giudice `heir`, se c'è. Altrimenti si pesca. */
function announce(state: GameState, random: Random, heir: PlayerId | null = null) {
  clearTable(state)
  state.lastJudge = state.judge
  state.judge = candidates(state).some(p => p.id === heir) ? heir : pickJudge(state, random, [state.lastJudge])
  state.cancelled = null
  state.phase = 'announce'
}

/** A caso tra chi può giudicare, se possibile non tra gli esclusi. Il primo escluso è il più importante. */
function pickJudge(state: GameState, random: Random, excluded: (PlayerId | null)[]): PlayerId {
  const present = candidates(state)
  for (let count = excluded.length; ; count--) {
    const free = present.filter(p => !excluded.slice(0, count).includes(p.id))
    if (free.length || !count) return free[Math.floor(random() * free.length)].id
  }
}

function startRound(state: GameState, random: Random) {
  requirePlayers(state)
  state.cancelled = null
  state.black = draw(state.blackPile, random) ?? null

  const present = state.players.filter(p => p.connected)
  for (const player of present) {
    while (player.hand.length < HAND_SIZE) {
      const card = draw(state.whitePile, random)
      if (card === undefined) break
      player.hand.push(card)
    }
  }
  state.waiting = present.filter(p => p.id !== state.judge).map(p => p.id)
  state.round++
  state.phase = 'answer'
}

function play(state: GameState, by: PlayerId, cards: WhiteCard[], random: Random) {
  ensure(state.phase === 'answer' && state.waiting.includes(by), 'Ora non puoi giocare carte.')
  const player = find(state, by)
  const pick = state.black!.pick
  ensure(Array.isArray(cards) && cards.length === pick, pick === 1 ? 'Scegli una carta.' : `Scegli ${pick} carte.`)
  ensure(new Set(cards).size === cards.length && cards.every(c => player.hand.includes(c)), 'Non hai queste carte.')
  player.hand = player.hand.filter(c => !cards.includes(c))
  state.submissions.push({ player: by, cards: [...cards], opened: null, isShown: false })
  stopWaitingFor(state, by, random)
}

/** Quando non manca più nessuno, passa la parola al giudice. */
function stopWaitingFor(state: GameState, id: PlayerId, random: Random) {
  state.waiting = state.waiting.filter(w => w !== id)
  if (state.waiting.length) return
  if (!state.submissions.length) return cancelRound(state, random, 'unanswered')
  // Mescolate, così l'ordine non rivela chi ha risposto prima.
  state.submissions = shuffle(state.submissions, random)
  state.phase = 'judge'
}

/** Scoperta dal giudice, ma non ancora rivelata agli altri. */
const isPrivate = (s: Submission) => s.opened !== null && !s.isShown

function answerAt(state: GameState, choice: number): Submission {
  const answer = Number.isInteger(choice) ? state.submissions[choice] : undefined
  ensure(answer, 'Questa risposta non esiste.')
  return answer
}

function open(state: GameState, by: PlayerId, choice: number) {
  ensure(state.phase === 'judge' && by === state.judge, 'Ora non puoi scoprire le risposte.')
  const answer = answerAt(state, choice)
  ensure(answer.opened === null, 'Questa risposta è già scoperta.')
  ensure(!state.submissions.some(isPrivate), 'Prima rivela agli altri quella che hai scoperto.')
  answer.opened = Math.max(0, ...state.submissions.map(s => s.opened ?? 0)) + 1
}

function reveal(state: GameState, by: PlayerId) {
  ensure(state.phase === 'judge' && by === state.judge, 'Ora non puoi rivelare le risposte.')
  const answer = state.submissions.find(isPrivate)
  ensure(answer, 'Prima scopri una risposta.')
  answer.isShown = true
}

function choose(state: GameState, by: PlayerId, choice: number) {
  ensure(state.phase === 'judge' && by === state.judge, 'Ora non puoi scegliere.')
  const best = answerAt(state, choice)
  ensure(state.submissions.every(s => s.isShown), 'Prima rivela tutte le risposte.')
  const player = find(state, best.player)
  player.score++
  state.winner = player.id
  state.phase = 'result'
}

function closeRound(state: GameState, random: Random) {
  const winner = state.players.find(p => p.id === state.winner)
  if (winner && winner.score >= state.goal) state.phase = 'over'
  else announce(state, random, state.winner)
}

function skip(state: GameState, id: PlayerId, random: Random) {
  if (id === state.judge) {
    if (state.phase === 'answer' || state.phase === 'judge') return cancelRound(state, random, find(state, id).connected ? 'changed' : 'absent')
    if (state.phase === 'announce') return replaceJudge(state, random)
  }
  ensure(state.phase === 'answer' && state.waiting.includes(id), 'Non stiamo aspettando questo giocatore.')
  stopWaitingFor(state, id, random)
}

/** Il turno non è ancora iniziato: cambia solo il giudice. */
function replaceJudge(state: GameState, random: Random) {
  state.judge = pickJudge(state, random, [state.judge, state.lastJudge])
}

/** Nessun punto: le carte giocate tornano in mano e si pesca un altro giudice. */
function cancelRound(state: GameState, random: Random, why: Cancelled['why']) {
  const judge = find(state, state.judge!).name
  for (const { player, cards } of state.submissions) find(state, player).hand.push(...cards)
  state.submissions = []
  announce(state, random)
  state.cancelled = { why, judge }
}

function remove(state: GameState, id: PlayerId, random: Random) {
  const player = find(state, id)
  if (id === state.judge && (state.phase === 'answer' || state.phase === 'judge')) cancelRound(state, random, 'left')

  // A turno finito la sua risposta resta sul tavolo, altrimenti sparisce con lui.
  if (state.phase === 'answer' || state.phase === 'judge') {
    state.whitePile.discards.push(...state.submissions.filter(s => s.player === id).flatMap(s => s.cards))
    state.submissions = state.submissions.filter(s => s.player !== id)
  }
  state.whitePile.discards.push(...player.hand)
  player.hand = []
  state.players.splice(state.players.indexOf(player), 1)
  if (state.judge === id) {
    if (state.phase === 'announce') replaceJudge(state, random)
    else state.judge = null
  }

  if (state.phase === 'answer' && state.waiting.includes(id)) stopWaitingFor(state, id, random)
  else if (state.phase === 'judge' && !state.submissions.length) cancelRound(state, random, 'unanswered')
}

function draw<Card>(pile: { deck: Card[]; discards: Card[] }, random: Random): Card | undefined {
  if (!pile.deck.length) {
    pile.deck = shuffle(pile.discards, random)
    pile.discards = []
  }
  return pile.deck.pop()
}

function shuffle<T>(items: T[], random: Random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
