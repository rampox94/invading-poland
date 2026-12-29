import { botMove, botName, botPause } from '../game/bots'
import { createGame, InvalidMove, isHost, reduce } from '../game/engine'
import type { Action, BlackCard, GameState, PlayerId, View, WhiteCard } from '../game/types'
import { viewFor } from '../game/view'
import type { Connection } from './link'
import { log } from './log'
import { Table, type Me, type Move, type ToGuest } from './table'

const SAVED = 'partita'
const SAVE_VERSION = 2
/** Il tempo di far partire l'ultimo messaggio prima di chiudere. */
const GOODBYE_MS = 500

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** La partita, sul telefono di chi ospita: applica le mosse e manda a ciascuno solo ciò che può vedere. */
export class HostTable extends Table {
  view: View
  private readonly links = new Map<PlayerId, Connection>()
  /** Cosa sta per fare ogni bot. */
  private readonly plans = new Map<PlayerId, { what: string; timer: ReturnType<typeof setTimeout> }>()

  private constructor(private state: GameState, private readonly store: Store) {
    super()
    this.view = viewFor(state, this.me)
    this.save()
    this.wakeBots()
  }

  static create(cards: { black: BlackCard[]; white: WhiteCard[] }, me: Me, store: Store = localStorage) {
    return new HostTable(createGame(cards, me), store)
  }

  /** La partita interrotta, se c'è. Tutti gli altri devono collegarsi di nuovo. */
  static resume(store: Store = localStorage): HostTable | null {
    try {
      const saved = JSON.parse(store.getItem(SAVED) ?? 'null')
      if (saved?.version !== SAVE_VERSION) return null
      const state: GameState = saved.state
      for (const player of state.players) player.connected = isHost(state, player.id) || player.isBot
      return new HostTable(state, store)
    } catch {
      return null
    }
  }

  static hasSaved(store: Store = localStorage) {
    try {
      return JSON.parse(store.getItem(SAVED) ?? 'null')?.version === SAVE_VERSION
    } catch {
      return false
    }
  }

  move(move: Move) {
    this.act({ ...move, by: this.me })
  }
  start() {
    this.act({ type: 'start', by: this.me })
  }
  setGoal(goal: number) {
    this.act({ type: 'goal', by: this.me, goal })
  }
  addBot() {
    this.act({ type: 'addBot', by: this.me, name: botName(this.state) })
  }
  skip(player: PlayerId) {
    this.act({ type: 'skip', by: this.me, player })
  }
  remove(player: PlayerId) {
    const link = this.links.get(player)
    this.links.delete(player)
    this.act({ type: 'remove', by: this.me, player })
    if (link) this.dismiss(link, 'Chi ospita ti ha tolto dalla partita.')
  }

  /** Chiude la stanza per tutti e dimentica la partita. */
  close() {
    for (const link of this.links.values()) this.dismiss(link, 'Chi ospita ha chiuso la partita.')
    this.links.clear()
    // Una mossa in ritardo salverebbe di nuovo la partita appena dimenticata.
    for (const { timer } of this.plans.values()) clearTimeout(timer)
    this.plans.clear()
    this.store.removeItem(SAVED)
  }

  /** Accoglie un telefono appena collegato, che deve presentarsi. */
  welcome(link: Connection) {
    let id: PlayerId | null = null
    const isCurrent = () => id !== null && this.links.get(id) === link
    link.events = {
      message: data => {
        if (id === null) id = this.meet(link, data)
        else if (isCurrent()) this.receive(link, id, data)
      },
      silent: isSilent => {
        if (!isCurrent()) return
        const player = this.state.players.find(p => p.id === id)!
        log(`${player.name}: ${isSilent ? 'non risponde' : 'risponde di nuovo'}`)
        this.act(isSilent ? { type: 'disconnect', by: id! } : { type: 'join', key: player.key, name: player.name })
      },
      failed: () => {
        if (!isCurrent()) return
        log(`Giocatore ${id}: collegamento perso`)
        this.links.delete(id!)
        this.act({ type: 'disconnect', by: id! })
      },
    }
  }

  private get me(): PlayerId {
    return this.state.players[0].id
  }

  /** Primo messaggio: chi è? Restituisce null se non può entrare. */
  private meet(link: Connection, data: unknown): PlayerId | null {
    const { type, key, name } = (data ?? {}) as Record<string, unknown>
    if (type !== 'hello' || typeof key !== 'string' || typeof name !== 'string' || key.length > 100) return null
    if (key === this.state.players[0].key) {
      this.dismiss(link, 'Questo telefono ospita già la partita.')
      return null
    }
    const error = this.attempt({ type: 'join', key, name })
    if (error) {
      this.dismiss(link, error)
      return null
    }
    const player = this.state.players.find(p => p.key === key)!
    this.links.get(player.id)?.close() // è rientrato prima che cadesse il vecchio collegamento
    this.links.set(player.id, link)
    log(`${player.name}: al tavolo`)
    this.publish()
    return player.id
  }

  private receive(link: Connection, by: PlayerId, data: unknown) {
    const { type, cards, choice } = (data ?? {}) as Record<string, unknown>
    let action: Action
    // Ricostruita campo per campo: da fuori arrivano solo queste mosse, e sempre a nome di chi le manda.
    if (type === 'play') action = { type, by, cards: cards as WhiteCard[] }
    else if (type === 'open' || type === 'choose') action = { type, by, choice: choice as number }
    else if (type === 'begin' || type === 'reveal' || type === 'close') action = { type, by }
    else return
    const error = this.attempt(action)
    if (error) this.tell(link, { type: 'refused', text: error })
    else this.publish()
  }

  /** Mossa fatta su questo telefono. */
  private act(action: Action): boolean {
    const error = this.attempt(action)
    if (error) this.warn(error)
    else this.publish()
    return !error
  }

  private attempt(action: Action): string | null {
    try {
      this.state = reduce(this.state, action)
      return null
    } catch (error) {
      if (error instanceof InvalidMove) return error.message
      throw error
    }
  }

  private publish() {
    this.save()
    this.view = viewFor(this.state, this.me)
    for (const [id, link] of this.links) this.tell(link, { type: 'view', view: viewFor(this.state, id) })
    this.wakeBots()
    this.changed()
  }

  /** Ogni bot che ha qualcosa da fare la fa dopo una pausa. Se nel frattempo il gioco va avanti, ci ripensa. */
  private wakeBots() {
    const { players, round } = this.state
    const moves = new Map(players.filter(p => p.isBot).map(p => [p.id, botMove(this.state, p.id)]))
    for (const [id, { what, timer }] of this.plans) {
      if (what === `${round} ${moves.get(id)?.type}`) continue
      clearTimeout(timer)
      this.plans.delete(id)
    }
    for (const [id, move] of moves) {
      if (!move || this.plans.has(id)) continue
      const timer = setTimeout(() => this.playBot(id), botPause(this.state, move))
      this.plans.set(id, { what: `${round} ${move.type}`, timer })
    }
  }

  private playBot(id: PlayerId) {
    this.plans.delete(id)
    const move = botMove(this.state, id)
    const error = move && this.attempt({ ...move, by: id })
    if (error) log(`Bot ${id}: ${error}`)
    else if (move) this.publish()
  }

  private save() {
    try {
      this.store.setItem(SAVED, JSON.stringify({ version: SAVE_VERSION, state: this.state }))
    } catch (error) {
      log(`Partita non salvata: ${error}`)
    }
  }

  private tell(link: Connection, message: ToGuest) {
    link.send(message)
  }

  private dismiss(link: Connection, text: string) {
    this.tell(link, { type: 'bye', text })
    link.events = {}
    setTimeout(() => link.close(), GOODBYE_MS)
  }
}
