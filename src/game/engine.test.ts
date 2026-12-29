import { describe, expect, test } from 'vitest'
import { createGame, HAND_SIZE, InvalidMove, reduce } from './engine.ts'
import type { Action, BlackCard, GameState, PlayerId } from './types.ts'
import { viewFor } from './view.ts'

/** Generatore ripetibile: a parità di seme la partita è sempre la stessa. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

const blacks = (count: number, pick = 1): BlackCard[] =>
  Array.from({ length: count }, (_, i) => ({ text: `Nera ${i} ${Array(pick).fill('_').join(' ')}`, pick }))
const whites = (count: number) => Array.from({ length: count }, (_, i) => `<bianca ${i}>`)

function table(players = 4, { black = blacks(30), white = whites(300) } = {}) {
  const random = seeded(players)
  let state = createGame({ black, white }, { key: 'segreto-1', name: 'G1' })
  const game = {
    get state() {
      return state
    },
    do(action: Action) {
      state = reduce(state, action, random)
      return state
    },
    playFor(id: PlayerId) {
      const cards = state.players.find(p => p.id === id)!.hand.slice(0, state.black!.pick)
      return game.do({ type: 'play', by: id, cards })
    },
    everyonePlays() {
      for (const id of [...state.waiting]) game.playFor(id)
      return state
    },
    /** Il giudice scopre e rivela tutte le risposte. */
    readAll() {
      state.submissions.forEach((_, choice) => {
        game.do({ type: 'open', by: state.judge!, choice })
        game.do({ type: 'reveal', by: state.judge! })
      })
      return state
    },
    finishRound(choice = 0) {
      game.everyonePlays()
      game.readAll()
      return game.do({ type: 'choose', by: state.judge!, choice })
    },
    /** Il giudice chiude il turno, il nuovo inizia il suo. */
    nextRound() {
      game.do({ type: 'close', by: state.judge! })
      return game.begin()
    },
    begin() {
      return state.phase === 'announce' ? game.do({ type: 'begin', by: state.judge! }) : state
    },
  }
  for (let n = 2; n <= players; n++) game.do({ type: 'join', key: `segreto-${n}`, name: `G${n}` })
  return game
}

function started(...options: Parameters<typeof table>) {
  const game = table(...options)
  game.do({ type: 'start', by: 1 })
  game.begin()
  return game
}

const player = (state: GameState, id: PlayerId) => state.players.find(p => p.id === id)!

/** Ogni carta esiste una volta sola, ovunque si trovi. */
function allCards(state: GameState) {
  const { whitePile, blackPile } = state
  return {
    white: [...whitePile.deck, ...whitePile.discards, ...state.players.flatMap(p => p.hand), ...state.submissions.flatMap(s => s.cards)].sort(),
    black: [...blackPile.deck, ...blackPile.discards, ...(state.black ? [state.black] : [])].map(c => c.text).sort(),
  }
}

/** Come sopra, ma senza ordinare: per i controlli ripetuti a ogni mossa. */
function hasAllCards({ whitePile, blackPile, players, submissions, black }: GameState, total: { white: number; black: number }) {
  const whites = new Set([...whitePile.deck, ...whitePile.discards])
  let count = whitePile.deck.length + whitePile.discards.length
  for (const { hand } of players) for (const card of (count += hand.length, hand)) whites.add(card)
  for (const { cards } of submissions) for (const card of (count += cards.length, cards)) whites.add(card)
  const blacks = blackPile.deck.length + blackPile.discards.length + (black ? 1 : 0)
  return whites.size === total.white && count === total.white && blacks === total.black
}

describe('ingresso', () => {
  test('servono 3 giocatori collegati', () => {
    const game = table(3)
    game.do({ type: 'disconnect', by: 3 })
    expect(() => game.do({ type: 'start', by: 1 })).toThrow('almeno 3')
    game.do({ type: 'join', key: 'segreto-3', name: 'G3' })
    expect(game.do({ type: 'start', by: 1 }).phase).toBe('announce')
    expect(game.begin().phase).toBe('answer')
  })

  test('entrano al massimo 10 giocatori', () => {
    const game = table(10)
    expect(() => game.do({ type: 'join', key: 'altro', name: 'Undicesimo' })).toThrow('al completo')
  })

  test('nomi ripuliti e mai doppi', () => {
    const game = table(1)
    game.do({ type: 'join', key: 'a', name: '  Anna   Maria ' })
    game.do({ type: 'join', key: 'b', name: 'anna maria' })
    expect(game.state.players.map(p => p.name)).toEqual(['G1', 'Anna Maria', 'anna maria 2'])
    expect(() => game.do({ type: 'join', key: 'c', name: '   ' })).toThrow('Scrivi un nome')
  })

  test('chi entra a partita iniziata gioca dal turno successivo', () => {
    const game = started(3)
    game.do({ type: 'join', key: 'tardi', name: 'Tardi' })
    expect(game.state.waiting).not.toContain(4)
    expect(player(game.state, 4).hand).toEqual([])
    game.finishRound()
    game.nextRound()
    expect(player(game.state, 4).hand).toHaveLength(HAND_SIZE)
  })
})

describe('partita', () => {
  test('dalla prima mano alla vittoria, poi si rigioca', () => {
    const game = table(4)
    game.do({ type: 'goal', by: 1, goal: 3 })
    game.do({ type: 'start', by: 1 })
    game.begin()
    do game.finishRound()
    while (game.nextRound().phase !== 'over')
    const champion = game.state.winner!
    expect(game.state.round).toBeGreaterThanOrEqual(3)
    expect(player(game.state, champion).score).toBe(3)
    expect(viewFor(game.state, 1).answers).toHaveLength(3)
    expect(() => game.do({ type: 'close', by: 1 })).toThrow(InvalidMove)

    game.do({ type: 'start', by: 1 })
    expect(game.state.players.map(p => p.score)).toEqual([0, 0, 0, 0])
    expect(game.state.judge).toBe(champion)
    expect(game.begin().round).toBe(1)
    expect(allCards(game.state)).toEqual(allCards(table(4).state))
  })

  test('ogni turno 10 carte a testa e un punto a chi vince', () => {
    const game = started(5)
    for (let i = 0; i < 4; i++) {
      expect(game.state.players.map(p => p.hand.length)).toEqual(Array(5).fill(HAND_SIZE))
      const before = game.state.players.reduce((sum, p) => sum + p.score, 0)
      game.finishRound()
      expect(game.state.players.reduce((sum, p) => sum + p.score, 0)).toBe(before + 1)
      game.nextRound()
    }
  })

  test('chi vince il turno è il giudice di quello dopo, e lo inizia lui', () => {
    const game = started(5)
    for (let i = 0; i < 6; i++) {
      const old = game.state.judge!
      const { winner } = game.finishRound(i % 4)
      expect(winner).not.toBe(old)
      game.do({ type: 'close', by: old })
      expect(game.state).toMatchObject({ phase: 'announce', judge: winner, lastJudge: old, black: null, submissions: [] })
      expect(() => game.do({ type: 'begin', by: old })).toThrow('Ora non puoi')
      game.do({ type: 'begin', by: winner! })
      expect(game.state.black).not.toBeNull()
      expect(game.state.waiting).not.toContain(winner)
    }
  })

  test('se il vincitore non c’è, il giudice si pesca tra gli altri', () => {
    const seen = new Set<PlayerId>()
    for (let i = 0; i < 40; i++) {
      const game = started(5)
      const old = game.state.judge!
      game.finishRound(i % 4)
      const winner = game.state.winner!
      if (winner === 1) continue
      game.do(i % 2 ? { type: 'disconnect', by: winner } : { type: 'remove', by: 1, player: winner })
      const next = reduce(game.state, { type: 'close', by: old }, seeded(i))
      expect(next.phase).toBe('announce')
      expect([old, winner]).not.toContain(next.judge)
      seen.add(next.judge!)
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  test('il giudice scopre una risposta alla volta e la rivela prima della prossima', () => {
    const game = started(4)
    game.everyonePlays()
    const judge = game.state.judge!
    const other = game.state.players.find(p => p.id !== judge)!.id
    const seenBy = (id: PlayerId) => viewFor(game.state, id).answers
    expect(seenBy(judge)).toEqual(Array(3).fill({ cards: null, isShown: false, player: null }))
    expect(seenBy(other)).toEqual([])
    expect(() => game.do({ type: 'reveal', by: judge })).toThrow('Prima scopri')
    expect(() => game.do({ type: 'choose', by: judge, choice: 0 })).toThrow('Prima rivela tutte')

    game.do({ type: 'open', by: judge, choice: 2 })
    expect(seenBy(judge).map(a => a.cards)).toEqual([null, null, game.state.submissions[2].cards])
    expect(seenBy(other)).toEqual([])
    expect(() => game.do({ type: 'open', by: judge, choice: 0 })).toThrow('Prima rivela')
    expect(() => game.do({ type: 'open', by: judge, choice: 2 })).toThrow('già scoperta')
    expect(() => game.do({ type: 'reveal', by: other })).toThrow('Ora non puoi')
    game.do({ type: 'reveal', by: judge })
    expect(seenBy(other)).toEqual([{ cards: game.state.submissions[2].cards, isShown: true, player: null }])

    game.do({ type: 'open', by: judge, choice: 0 })
    game.do({ type: 'reveal', by: judge })
    // Gli altri le vedono nell'ordine in cui sono state rivelate.
    expect(seenBy(other).map(a => a.cards)).toEqual([2, 0].map(i => game.state.submissions[i].cards))
    expect(() => game.do({ type: 'choose', by: judge, choice: 2 })).toThrow('Prima rivela tutte')
    game.do({ type: 'open', by: judge, choice: 1 })
    game.do({ type: 'reveal', by: judge })
    expect(game.do({ type: 'choose', by: judge, choice: 2 }).phase).toBe('result')
  })

  test('le carte con più spazi tengono l’ordine scelto', () => {
    const game = started(3, { black: blacks(5, 3) })
    const id = game.state.waiting[0]
    const [a, b, c] = player(game.state, id).hand
    expect(() => game.do({ type: 'play', by: id, cards: [a, b] })).toThrow('Scegli 3 carte')
    game.do({ type: 'play', by: id, cards: [c, a, b] })
    expect(viewFor(game.state, id).played).toEqual([c, a, b])
    expect(player(game.state, id).hand).toHaveLength(HAND_SIZE - 3)
  })

  test('mazzi finiti: si rimescolano gli scarti', () => {
    const game = table(3, { black: blacks(2), white: whites(34) })
    game.do({ type: 'goal', by: 1, goal: 20 })
    const before = allCards(game.state)
    game.do({ type: 'start', by: 1 })
    game.begin()
    for (let i = 0; i < 25; i++) {
      expect(game.state.black).not.toBeNull()
      expect(game.state.players.every(p => p.hand.length === HAND_SIZE)).toBe(true)
      game.finishRound()
      game.nextRound()
    }
    expect(allCards(game.state)).toEqual(before)
  })

  test('salvata e riaperta è identica', () => {
    const game = started(4)
    game.playFor(game.state.waiting[0])
    expect(JSON.parse(JSON.stringify(game.state))).toEqual(game.state)
  })
})

describe('assenze', () => {
  test('chi rientra ritrova carte e punti e può ancora giocare', () => {
    const game = started(4)
    const id = game.state.waiting[1]
    const before = player(game.state, id)
    game.do({ type: 'disconnect', by: id })
    game.do({ type: 'join', key: before.key, name: 'Altro nome' })
    expect(player(game.state, id)).toEqual(before)
    expect(game.playFor(id).submissions).toHaveLength(1)
  })

  test('chi ospita salta un assente e il turno prosegue', () => {
    const game = started(4)
    const [a, b, absent] = game.state.waiting
    game.do({ type: 'disconnect', by: absent })
    game.playFor(a)
    game.playFor(b)
    expect(game.state.phase).toBe('answer')
    expect(() => game.do({ type: 'skip', by: 2, player: absent })).toThrow('solo chi ospita')
    game.do({ type: 'skip', by: 1, player: absent })
    expect(game.state.phase).toBe('judge')
    expect(game.state.submissions).toHaveLength(2)
  })

  test.each(['absent', 'changed', 'left'] as const)('manca il giudice (%s): turno annullato, carte in mano e un altro giudice', why => {
    const game = started(5)
    if (game.state.judge === 1) {
      game.finishRound()
      game.nextRound()
    }
    const scores = game.state.players.map(p => p.score)
    const judge = player(game.state, game.state.judge!)
    game.everyonePlays()
    game.do({ type: 'open', by: judge.id, choice: 0 })
    if (why === 'absent') game.do({ type: 'disconnect', by: judge.id })
    game.do({ type: why === 'left' ? 'remove' : 'skip', by: 1, player: judge.id })
    expect(game.state).toMatchObject({ phase: 'announce', winner: null, black: null, cancelled: { why, judge: judge.name } })
    expect(game.state.judge).not.toBe(judge.id)
    expect(game.state.players.every(p => p.hand.length === HAND_SIZE)).toBe(true)
    if (why !== 'left') expect(game.state.players.map(p => p.score)).toEqual(scores)
    expect(game.begin()).toMatchObject({ phase: 'answer', cancelled: null })
  })

  test('il giudice annunciato non risponde: se ne pesca un altro, non quello di prima', () => {
    const game = started(5)
    const old = game.state.judge!
    game.finishRound()
    game.do({ type: 'close', by: old })
    const absent = game.state.judge!
    if (absent === 1) return
    game.do({ type: 'skip', by: 1, player: absent })
    expect([old, absent]).not.toContain(game.state.judge)
    const other = game.state.judge!
    if (other !== 1) game.do({ type: 'remove', by: 1, player: other })
    expect(game.state.players.some(p => p.id === game.state.judge)).toBe(true)
    expect(game.begin().phase).toBe('answer')
  })

  test('chi ospita chiude il turno se il giudice sparisce dopo aver scelto', () => {
    const game = started(4)
    if (game.state.judge === 1) {
      game.finishRound()
      game.nextRound()
    }
    const { judge, winner } = game.finishRound()
    game.do({ type: 'disconnect', by: judge! })
    const guest = game.state.players.find(p => p.id !== 1 && p.id !== judge)!.id
    expect(() => game.do({ type: 'close', by: guest })).toThrow('Tocca al giudice')
    expect(game.do({ type: 'close', by: 1 })).toMatchObject({ phase: 'announce', judge: winner })
  })

  test('togliere chi ha risposto mentre il giudice legge non blocca il turno', () => {
    const game = started(5)
    game.everyonePlays()
    const judge = game.state.judge!
    game.do({ type: 'open', by: judge, choice: 0 })
    const { player: gone } = game.state.submissions.find(s => s.player !== 1)!
    game.do({ type: 'remove', by: 1, player: gone })
    expect(game.state.submissions).toHaveLength(3)
    if (game.state.submissions.some(s => s.opened)) game.do({ type: 'reveal', by: judge })
    game.state.submissions.forEach((s, choice) => {
      if (s.opened) return
      game.do({ type: 'open', by: judge, choice })
      game.do({ type: 'reveal', by: judge })
    })
    expect(game.do({ type: 'choose', by: judge, choice: 1 }).phase).toBe('result')
  })

  test('se escono tutti quelli che devono rispondere il turno si annulla', () => {
    const game = started(3)
    const old = game.state.judge!
    for (const id of [...game.state.waiting]) game.do({ type: 'skip', by: 1, player: id })
    expect(game.state).toMatchObject({ phase: 'announce', cancelled: { why: 'unanswered' } })
    expect(game.state.judge).not.toBe(old)
  })

  test('chi ospita non può essere tolto', () => {
    expect(() => started(5).do({ type: 'remove', by: 1, player: 1 })).toThrow(InvalidMove)
  })
})

describe('mosse non valide', () => {
  test('non cambiano la partita', () => {
    const game = started(4)
    const [a, b] = game.state.waiting
    const judge = game.state.judge!
    const mine = player(game.state, a).hand
    const theirs = player(game.state, b).hand
    const before = structuredClone(game.state)
    const wrong: Action[] = [
      { type: 'play', by: judge, cards: [player(game.state, judge).hand[0]] },
      { type: 'play', by: a, cards: [theirs[0]] },
      { type: 'play', by: a, cards: [] },
      { type: 'play', by: a, cards: [mine[0], mine[1]] },
      { type: 'play', by: a, cards: null as never },
      { type: 'play', by: 99, cards: [mine[0]] },
      { type: 'choose', by: judge, choice: 0 },
      { type: 'open', by: judge, choice: 0 },
      { type: 'reveal', by: judge },
      { type: 'begin', by: judge },
      { type: 'close', by: 1 },
      { type: 'start', by: 1 },
      { type: 'goal', by: 1, goal: 3 },
      { type: 'disconnect', by: 99 },
    ]
    for (const action of wrong) expect(() => game.do(action), JSON.stringify(action)).toThrow(InvalidMove)
    expect(game.state).toEqual(before)

    game.playFor(a)
    expect(() => game.playFor(a)).toThrow('Ora non puoi')
    game.everyonePlays()
    expect(() => game.do({ type: 'choose', by: a, choice: 0 })).toThrow('Ora non puoi')
    for (const type of ['open', 'choose'] as const)
      for (const choice of [-1, 3, 0.5, NaN, '0' as never]) expect(() => game.do({ type, by: judge, choice })).toThrow('non esiste')
  })

  test('la stessa carta non vale due volte', () => {
    const game = started(3, { black: blacks(5, 2) })
    const id = game.state.waiting[0]
    const [card] = player(game.state, id).hand
    expect(() => game.do({ type: 'play', by: id, cards: [card, card] })).toThrow('Non hai')
  })
})

const VIEW_FIELDS = 'answers,black,cancelled,goal,hand,me,phase,played,players,round,winner'

/** Nessuno vede carte altrui, mazzi o identificativi segreti. */
function checkSecrecy(state: GameState) {
  const isJudged = state.phase === 'result' || state.phase === 'over'
  const leaks: string[] = []
  for (const me of state.players) {
    const view = viewFor(state, me.id)
    const text = JSON.stringify(view)
    const canSee = (s: GameState['submissions'][number]) =>
      isJudged || s.isShown || s.player === me.id || (me.id === state.judge && s.opened !== null)
    const allowed = new Set([...me.hand, ...state.submissions.filter(canSee).flatMap(s => s.cards)])
    leaks.push(...(text.match(/<bianca \d+>/g) ?? []).filter(card => !allowed.has(card)))
    if (text.includes('segreto-')) leaks.push('identificativo segreto')
    if (Object.keys(view).sort().join() !== VIEW_FIELDS) leaks.push('campi in più')
    if (!isJudged && view.answers.some(a => a.player !== null)) leaks.push('autore di una risposta')
  }
  expect(leaks).toEqual([])
}

describe('segretezza', () => {
  test('gli autori si scoprono solo dopo la scelta', () => {
    const game = started(4)
    game.playFor(game.state.waiting[0])
    checkSecrecy(game.state)
    expect(viewFor(game.state, game.state.judge!).answers).toEqual([])
    game.everyonePlays()
    checkSecrecy(game.state)
    expect(viewFor(game.state, game.state.judge!).answers.map(a => a.player)).toEqual([null, null, null])
    game.readAll()
    checkSecrecy(game.state)
    expect(viewFor(game.state, game.state.waiting[0] ?? 1).answers.every(a => a.player === null)).toBe(true)
    game.do({ type: 'choose', by: game.state.judge!, choice: 1 })
    const view = viewFor(game.state, 1)
    expect(view.answers[1].player).toBe(view.winner)
  })

  test('l’ordine delle risposte non segue quello di gioco', () => {
    const orders = new Set<string>()
    for (let seed = 0; seed < 30; seed++) {
      const random = seeded(seed)
      let state = started(4).state
      const played = [...state.waiting]
      for (const by of played) state = reduce(state, { type: 'play', by, cards: [player(state, by).hand[0]] }, random)
      orders.add(state.submissions.map(s => played.indexOf(s.player)).join())
    }
    expect(orders.size).toBe(6)
  })
})

test('300 partite a caso: nessuna carta persa, nessun segreto, nessun blocco', () => {
  let finished = 0
  for (let seed = 1; seed <= 300; seed++) {
    const random = seeded(seed)
    const pickOne = <T>(items: T[]): T => items[Math.floor(random() * items.length)]
    const black = [...blacks(6), ...blacks(3, 2), ...blacks(2, 3)]
    let state = createGame({ black, white: whites(130) }, { key: 'segreto-h', name: 'Host' })
    let keys = 1
    const attempt = (action: Action) => {
      try {
        state = reduce(state, action, random)
      } catch (error) {
        if (!(error instanceof InvalidMove)) throw error
      }
    }
    attempt({ type: 'goal', by: 1, goal: 3 })
    for (let move = 0; move < 500 && state.phase !== 'over'; move++) {
      const anyone = pickOne(state.players)
      const chance = random()
      if (chance < 0.06) attempt({ type: 'join', key: `segreto-${keys++}`, name: 'Ospite' })
      else if (chance < 0.12 && anyone.id !== 1) attempt({ type: 'disconnect', by: anyone.id })
      else if (chance < 0.18) attempt({ type: 'join', key: anyone.key, name: anyone.name })
      else if (chance < 0.2) attempt({ type: 'remove', by: 1, player: anyone.id })
      else if (chance < 0.24) attempt({ type: 'skip', by: 1, player: anyone.id })
      else if (state.phase === 'lobby') attempt(state.players.length < 4 ? { type: 'join', key: `segreto-${keys++}`, name: 'Ospite' } : { type: 'start', by: 1 })
      else if (state.phase === 'answer') {
        const by = random() < 0.9 ? pickOne(state.waiting) : anyone.id
        attempt({ type: 'play', by, cards: player(state, by).hand.slice(0, state.black!.pick) })
      } else if (state.phase === 'judge') {
        const by = state.judge!
        const covered = state.submissions.findIndex(s => s.opened === null)
        if (state.submissions.some(s => s.opened !== null && !s.isShown)) attempt({ type: 'reveal', by })
        else attempt(covered >= 0 ? { type: 'open', by, choice: covered } : { type: 'choose', by, choice: Math.floor(random() * 4) })
      } else if (state.phase === 'announce') {
        const judge = player(state, state.judge!)
        attempt(judge.connected ? { type: 'begin', by: judge.id } : { type: 'skip', by: 1, player: judge.id })
      } else attempt({ type: 'close', by: 1 })

      if (move % 5 === 0) checkSecrecy(state)
      // Un solo `expect` per mossa: qui se ne fanno decine di migliaia.
      const judgeIsThere = state.players.some(p => p.id === state.judge)
      const problems = [
        !hasAllCards(state, { white: 130, black: 11 }) && 'carte perse o doppie',
        state.players.some(p => p.hand.length > HAND_SIZE) && 'troppe carte in mano',
        // C'è sempre un modo per andare avanti, anche se qualcuno sparisce.
        state.phase === 'answer' && !state.waiting.length && 'non si aspetta nessuno',
        state.phase === 'judge' && !state.submissions.length && 'niente da giudicare',
        ['announce', 'answer', 'judge'].includes(state.phase) && !judgeIsThere && 'manca il giudice',
        state.submissions.filter(s => s.opened !== null && !s.isShown).length > 1 && 'due risposte scoperte insieme',
      ]
      if (problems.some(Boolean)) expect(problems.filter(Boolean), `partita ${seed}, mossa ${move}`).toEqual([])
    }
    if (state.phase === 'over') finished++
  }
  expect(finished).toBeGreaterThan(200)
}, 30_000) // le macchine di GitHub sono lente
