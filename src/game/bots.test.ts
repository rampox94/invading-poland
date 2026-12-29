import { describe, expect, test } from 'vitest'
import { BOT_NAMES, botMove, botName, botPause } from './bots.ts'
import { createGame, HAND_SIZE, InvalidMove, MAX_NAME, reduce } from './engine.ts'
import type { Action, BlackCard, GameState, PlayerId } from './types.ts'
import { viewFor } from './view.ts'

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

const black = [1, 1, 1, 2, 2, 3].flatMap((pick, i): BlackCard[] =>
  Array.from({ length: 4 }, (_, n) => ({ text: `Nera ${i}-${n} ${Array(pick).fill('_').join(' ')}`, pick })),
)
const white = Array.from({ length: 300 }, (_, i) => `<bianca ${i}>`)

function table(people: number, bots: number, seed = 1) {
  const random = seeded(seed)
  let state = createGame({ black, white }, { key: 'segreto-1', name: 'G1' })
  const game = {
    get state() {
      return state
    },
    get bots() {
      return state.players.filter(p => p.isBot).map(p => p.id)
    },
    do(action: Action) {
      state = reduce(state, action, random)
      return state
    },
    addBot: () => game.do({ type: 'addBot', by: 1, name: botName(state, random) }),
    /** Una persona fa la prima mossa possibile, un bot quella che sceglie. */
    step() {
      if (state.phase === 'result') return game.do({ type: 'close', by: 1 })
      const by = state.phase === 'answer' ? state.waiting[0] : state.judge!
      // Le persone giocano come i bot: qui conta solo che la mossa sia permessa.
      return game.do({ ...botMove(state, by, random)!, by })
    },
    until(isThere: (state: GameState) => boolean) {
      for (let i = 0; i < 2000 && !isThere(state); i++) game.step()
      expect(isThere(state)).toBe(true)
      return state
    },
  }
  for (let n = 2; n <= people; n++) game.do({ type: 'join', key: `segreto-${n}`, name: `G${n}` })
  for (let n = 0; n < bots; n++) game.addBot()
  return game
}

const isBot = (state: GameState, id: PlayerId | null) => state.players.find(p => p.id === id)!.isBot

describe('posti', () => {
  test('i bot arrivano solo fino a 3, e li aggiunge solo chi ospita', () => {
    const game = table(1, 0)
    expect(() => game.do({ type: 'start', by: 1 })).toThrow('almeno 3')
    game.addBot()
    expect(() => game.do({ type: 'addBot', by: 2, name: 'Altro' })).toThrow('solo chi ospita')
    game.addBot()
    expect(() => game.addBot()).toThrow('solo per arrivare a 3')
    expect(game.do({ type: 'start', by: 1 }).phase).toBe('announce')
    expect(() => table(3, 1)).toThrow(InvalidMove)
  })

  test('a partita iniziata un bot prende il posto di chi manca, dal turno successivo', () => {
    const game = table(3, 0)
    game.do({ type: 'start', by: 1 })
    game.until(s => s.phase === 'result')
    game.do({ type: 'disconnect', by: 3 })
    game.addBot()
    expect(game.state.players.at(-1)).toMatchObject({ isBot: true, hand: [], connected: true })
    game.until(s => s.phase === 'answer')
    expect(game.state.players.at(-1)!.hand).toHaveLength(HAND_SIZE)
  })

  test('al completo un bot lascia il posto a una persona, poi non entra più nessuno', () => {
    const game = table(1, 2)
    for (let n = 2; n <= 8; n++) game.do({ type: 'join', key: `segreto-${n}`, name: `G${n}` })
    expect(game.bots).toHaveLength(2)
    game.do({ type: 'join', key: 'nona', name: 'G9' })
    expect(game.bots).toHaveLength(1)
    game.do({ type: 'join', key: 'decima', name: 'G10' })
    expect(game.bots).toHaveLength(0)
    expect(game.state.players).toHaveLength(10)
    expect(() => game.do({ type: 'join', key: 'undicesima', name: 'G11' })).toThrow('al completo')
  })

  test('al completo non se ne va il bot che giudica, se ce n’è un altro', () => {
    const game = table(1, 2)
    game.do({ type: 'start', by: 1 })
    game.until(s => s.phase === 'answer' && isBot(s, s.judge))
    const { judge } = game.state
    for (let n = 2; n <= 9; n++) game.do({ type: 'join', key: `segreto-${n}`, name: `G${n}` })
    expect(game.bots).toEqual([judge])
    expect(game.state.cancelled).toBeNull()
  })

  test('nessuno può entrare al posto di un bot', () => {
    const game = table(1, 1)
    expect(() => game.do({ type: 'join', key: '', name: 'Furbo' })).toThrow('Manca')
  })

  test('nomi diversi e non troppo lunghi', () => {
    for (const name of BOT_NAMES) expect(name.length).toBeLessThanOrEqual(MAX_NAME)
    for (let seed = 0; seed < 50; seed++) expect(new Set(table(1, 2, seed).state.players.map(p => p.name)).size).toBe(3)
  })
})

describe('giudice', () => {
  test('con almeno due persone non giudica mai un bot, anche quando vince', () => {
    let botWins = 0
    for (let seed = 0; seed < 60; seed++) {
      const game = table(2, 1, seed)
      game.do({ type: 'goal', by: 1, goal: 5 })
      game.do({ type: 'start', by: 1 })
      while (game.state.phase !== 'over') {
        if (game.state.phase === 'result' && isBot(game.state, game.state.winner)) botWins++
        expect(isBot(game.state, game.state.judge)).toBe(false)
        game.step()
      }
      // Anche rigiocando dopo la vittoria di un bot.
      expect(isBot(game.do({ type: 'start', by: 1 }), game.state.judge)).toBe(false)
    }
    expect(botWins).toBeGreaterThan(20)
  })

  test('da soli giudica chi ha vinto, persona o bot', () => {
    const judges = new Set<boolean>()
    const game = table(1, 2)
    game.do({ type: 'goal', by: 1, goal: 20 })
    game.do({ type: 'start', by: 1 })
    for (let i = 0; i < 12; i++) {
      const { winner } = game.until(s => s.phase === 'result')
      game.step()
      expect(game.state.judge).toBe(winner)
      judges.add(isBot(game.state, winner))
      game.until(s => s.phase === 'answer')
    }
    expect(judges.size).toBe(2)
  })

  test('se resta una persona sola, può giudicare un bot', () => {
    const judges = new Set<boolean>()
    for (let seed = 0; seed < 30; seed++) {
      const game = table(2, 1, seed)
      game.do({ type: 'start', by: 1 })
      game.do({ type: 'disconnect', by: 2 })
      game.addBot()
      game.until(s => s.phase === 'result')
      judges.add(isBot(game.step(), game.state.judge))
    }
    expect(judges).toContain(true)
  })
})

describe('mosse', () => {
  test('partite intere: ogni mossa è permessa, qualcuno vince e possono vincere anche i bot', () => {
    const champions = new Set<boolean>()
    for (let seed = 0; seed < 100; seed++) {
      const game = table(1, 2, seed)
      game.do({ type: 'goal', by: 1, goal: 3 })
      game.do({ type: 'start', by: 1 })
      const { winner } = game.until(s => s.phase === 'over')
      champions.add(isBot(game.state, winner))
    }
    expect(champions.size).toBe(2)
  })

  test('non tocca a lui: aspetta', () => {
    const game = table(2, 1)
    const [bot] = game.bots
    expect(botMove(game.state, bot)).toBeNull()
    game.do({ type: 'start', by: 1 })
    expect(botMove(game.state, bot)).toBeNull()
    game.until(s => s.phase === 'judge')
    expect(botMove(game.state, bot)).toBeNull()
    game.until(s => s.phase === 'result')
    expect(botMove(game.state, bot)).toBeNull()
  })

  test('il bot giudice non inizia il turno se mancano giocatori', () => {
    const game = table(1, 2)
    game.do({ type: 'start', by: 1 })
    game.until(s => s.phase === 'announce' && isBot(s, s.judge))
    const { judge } = game.state
    expect(botMove(game.state, judge!)).toEqual({ type: 'begin' })
    game.do({ type: 'remove', by: 1, player: game.bots.find(id => id !== judge)! })
    expect(botMove(game.state, judge!)).toBeNull()
  })

  test('prima di passare oltre lascia il tempo di leggere', () => {
    const game = table(1, 2)
    game.do({ type: 'start', by: 1 })
    game.until(s => s.phase === 'judge' && isBot(s, s.judge))
    const pause = () => botPause(game.state, botMove(game.state, game.state.judge!)!)
    const first = pause()
    game.step() // scopre
    expect(pause()).toBeLessThan(1000)
    game.step() // rivela
    const second = pause()
    expect(second).toBeGreaterThan(first)
    game.step()
    game.step()
    expect(pause()).toBeGreaterThan(second)
  })
})

test('finché il giudice non sceglie, niente dice quali risposte sono dei bot', () => {
  const game = table(2, 1)
  game.do({ type: 'start', by: 1 })
  game.until(s => s.phase === 'judge' && s.submissions.every(x => x.isShown))
  for (const { id } of game.state.players)
    for (const answer of viewFor(game.state, id).answers) expect(answer).toEqual({ cards: answer.cards, isShown: true, player: null })
  game.step()
  const { answers, players } = viewFor(game.state, 1)
  expect(answers.some(a => players.find(p => p.id === a.player)!.isBot)).toBe(true)
})
