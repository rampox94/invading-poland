import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { BlackCard, View } from '../game/types'
import { GuestTable } from './client'
import { HostTable } from './host'
import type { Connection, LinkEvents } from './link'

/** Due capi di un collegamento finto: quello che entra da una parte esce dall'altra. */
class Wire implements Connection {
  events: LinkEvents = {}
  isClosed = false
  other!: Wire
  received: any[] = []

  static pair() {
    const [a, b] = [new Wire(), new Wire()]
    a.other = b
    b.other = a
    return [a, b]
  }
  send(data: unknown) {
    if (this.isClosed) return
    const copy = JSON.parse(JSON.stringify(data))
    this.other.received.push(copy)
    this.other.events.message?.(copy)
  }
  close() {
    if (this.isClosed) return
    this.isClosed = true
    if (this.other.isClosed) return
    this.other.isClosed = true
    this.other.events.failed?.()
  }
}

const cards = {
  black: Array.from({ length: 40 }, (_, i): BlackCard => ({ text: `Nera ${i} _`, pick: 1 })),
  white: Array.from({ length: 200 }, (_, i) => `<bianca ${i}>`),
}

function memory() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

function connect(host: HostTable, guest: GuestTable) {
  const [near, far] = Wire.pair()
  host.welcome(near)
  guest.connect(far)
  return { near, far }
}

function room(guests = 3) {
  const store = memory()
  const host = HostTable.create(cards, { key: 'segreto-host', name: 'Marta' }, store)
  const players = Array.from({ length: guests }, (_, i) => {
    const guest = new GuestTable({ key: `segreto-${i}`, name: `G${i}` })
    return { guest, ...connect(host, guest) }
  })
  return { store, host, players }
}

type Seat = { view: View | null; move: HostTable['move'] }
const seats = (r: ReturnType<typeof room>): Seat[] => [r.host, ...r.players.map(p => p.guest)]
const judgeOf = (all: Seat[]) => all.find(s => s.view!.players.find(p => p.isJudge)?.id === s.view!.me)!
const everyonePlays = (all: Seat[]) => {
  for (const seat of all)
    if (seat.view!.players.find(p => p.id === seat.view!.me)!.isWaiting) seat.move({ type: 'play', cards: [seat.view!.hand[0]] })
}
const begin = (all: Seat[]) => judgeOf(all).move({ type: 'begin' })
const readAll = (all: Seat[]) => {
  const judge = judgeOf(all)
  judge.view!.answers.forEach((_, choice) => (judge.move({ type: 'open', choice }), judge.move({ type: 'reveal' })))
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test('una partita intera passa dai collegamenti fino alla vittoria', () => {
  const r = room()
  r.host.setGoal(2)
  r.host.start()
  const all = seats(r)
  for (let round = 0; round < 20 && r.host.view.phase !== 'over'; round++) {
    expect(all.map(s => s.view!.phase)).toEqual(Array(4).fill('announce'))
    begin(all)
    everyonePlays(all)
    expect(all.map(s => s.view!.phase)).toEqual(Array(4).fill('judge'))
    readAll(all)
    judgeOf(all).move({ type: 'choose', choice: 0 })
    judgeOf(all).move({ type: 'close' })
  }
  expect(all.map(s => s.view!.phase)).toEqual(Array(4).fill('over'))
  expect(new Set(all.map(s => s.view!.winner)).size).toBe(1)
})

test('a ogni telefono arrivano solo la propria mano e nessun identificativo segreto', () => {
  const r = room()
  r.host.start()
  begin(seats(r))
  everyonePlays(seats(r))
  r.players.forEach(({ far, guest }, i) => {
    const sent = JSON.stringify(far.received)
    expect(sent).not.toContain('segreto')
    for (const other of seats(r)) if (other !== guest) for (const card of other.view!.hand) expect(sent, `ospite ${i}`).not.toContain(card)
    for (const message of far.received) if (message.view.phase === 'judge') for (const answer of message.view.answers) expect(answer).toEqual({ cards: null, isShown: false, player: null })
  })
})

test('un ospite non può agire a nome di altri né usare i comandi di chi ospita', () => {
  const r = room()
  const { far } = r.players[0]
  const before = JSON.stringify(r.host.view)
  for (const type of ['start', 'goal', 'skip', 'remove', 'join', 'disconnect']) far.send({ type, by: 1, player: 3, goal: 1, key: 'x', name: 'x' })
  for (const junk of [null, 4, 'ciao', [], {}, { type: 'hello', key: 'segreto-1', name: 'Finto' }]) far.send(junk)
  expect(JSON.stringify(r.host.view)).toBe(before)

  r.host.start()
  begin(seats(r))
  const seat = r.players.find(p => p.guest.view!.players.find(x => x.id === p.guest.view!.me)!.isWaiting)!
  const otherId = r.host.view.players.find(p => p.isWaiting && p.id !== seat.guest.view!.me)!.id
  seat.far.send({ type: 'play', by: otherId, cards: [seat.guest.view!.hand[0]] })
  const played = r.host.view.players.filter(p => p.hasPlayed).map(p => p.id)
  expect(played).toEqual([seat.guest.view!.me])
})

test('una mossa non valida avvisa solo chi l’ha fatta', () => {
  const r = room()
  const [a, b] = r.players
  a.guest.move({ type: 'choose', choice: 0 })
  expect(a.guest.notice?.text).toBe('Ora non puoi scegliere.')
  expect(b.guest.notice).toBeNull()
  expect(r.host.notice).toBeNull()
  a.far.send({ type: 'play', cards: 'non un elenco' })
  expect(a.guest.notice?.id).toBe(2)
})

test('chi ricarica la pagina ritrova le sue carte, anche prima che cada il vecchio collegamento', () => {
  const r = room()
  r.host.start()
  begin(seats(r))
  const { guest, near } = r.players[0]
  const again = new GuestTable({ key: 'segreto-0', name: 'Altro nome' })
  connect(r.host, again)
  expect(near.isClosed).toBe(true)
  expect(again.view!.hand).toEqual(guest.view!.hand)
  expect(again.view!.me).toBe(guest.view!.me)
  expect(r.host.view.players).toHaveLength(4)
  expect(r.host.view.players.every(p => p.connected)).toBe(true)
})

test('silenzio e caduta segnano il giocatore come assente, il ritorno lo recupera', () => {
  const r = room()
  const { near, far, guest } = r.players[0]
  const isThere = () => r.host.view.players[1].connected
  near.events.silent!(true)
  expect(isThere()).toBe(false)
  near.events.silent!(false)
  expect(isThere()).toBe(true)
  far.events.silent!(true)
  expect(guest.status).toBe('weak')
  far.close()
  expect(isThere()).toBe(false)
  r.players[1].near.close()
  expect(r.players[1].guest.status).toBe('lost')
})

test('la partita riprende dopo una ricarica di chi ospita', () => {
  const r = room()
  r.host.start()
  begin(seats(r))
  const hands = r.players.map(p => p.guest.view!.hand)
  const resumed = HostTable.resume(r.store)!
  expect(resumed.view.hand).toEqual(r.host.view.hand)
  expect(resumed.view.players.map(p => p.connected)).toEqual([true, false, false, false])
  r.players.forEach(({ guest }) => connect(resumed, guest))
  expect(r.players.map(p => p.guest.view!.hand)).toEqual(hands)
  expect(resumed.view.players.every(p => p.connected)).toBe(true)
  expect(HostTable.resume({ ...memory(), getItem: () => '{rotto' })).toBeNull()
})

test('togliere un giocatore o chiudere la stanza saluta e chiude il collegamento', () => {
  const r = room()
  r.host.remove(r.players[0].guest.view!.me)
  expect(r.players[0].guest.goodbye).toMatch('tolto')
  expect(r.players[1].guest.goodbye).toBeNull()
  r.host.close()
  expect(r.players[1].guest.goodbye).toMatch('chiuso')
  vi.runAllTimers()
  expect(r.players.every(p => p.near.isClosed)).toBe(true)
  expect(HostTable.hasSaved(r.store)).toBe(false)
})

test('l’undicesimo giocatore viene rifiutato con una spiegazione', () => {
  const r = room(10)
  expect(r.host.view.players).toHaveLength(10)
  expect(r.players[9].guest.goodbye).toMatch('al completo')
})

test('da soli con due bot la partita va avanti fino alla fine, e chiusa non torna', () => {
  const r = room(0)
  r.host.setGoal(2)
  r.host.addBot()
  r.host.addBot()
  r.host.addBot()
  expect(r.host.notice?.text).toMatch('solo per arrivare a 3')
  r.host.start()
  const isMine = () => r.host.view.players[0].isJudge
  for (let i = 0; i < 400 && r.host.view.phase !== 'over'; i++) {
    const { phase, answers } = r.host.view
    if (phase === 'announce' && isMine()) begin([r.host])
    else if (phase === 'answer') everyonePlays([r.host])
    else if (phase === 'judge' && isMine()) {
      readAll([r.host])
      r.host.move({ type: 'choose', choice: answers.length - 1 })
    } else if (phase === 'result') r.host.move({ type: 'close' })
    vi.advanceTimersByTime(1000)
  }
  expect(r.host.view.phase).toBe('over')
  expect(r.host.notice?.id).toBe(1)

  r.host.start()
  r.host.close()
  vi.runAllTimers()
  expect(HostTable.hasSaved(r.store)).toBe(false)
})

test('dopo una ricarica di chi ospita i bot sono ancora al tavolo e giocano', () => {
  const r = room(1)
  r.host.addBot()
  r.host.start()
  begin(seats(r))
  const resumed = HostTable.resume(r.store)!
  expect(resumed.view.players.map(p => p.connected)).toEqual([true, false, true])
  expect(resumed.view.players[2].hasPlayed).toBe(false)
  vi.advanceTimersByTime(10_000)
  expect(resumed.view.players[2].hasPlayed).toBe(true)
})
