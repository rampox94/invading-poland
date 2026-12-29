export interface BlackCard {
  /** Ogni "_" è uno spazio da riempire. Senza spazi, la risposta segue la domanda. */
  text: string
  /** Quante carte bianche si giocano. */
  pick: number
}

/** Le carte bianche sono il loro testo: nel mazzo non ce ne sono due uguali. */
export type WhiteCard = string
export type PlayerId = number

export interface Player {
  id: PlayerId
  /** Segreto tra il giocatore e chi ospita: permette di rientrare con le proprie carte. */
  key: string
  name: string
  score: number
  hand: WhiteCard[]
  /** I bot stanno sul telefono di chi ospita: ci sono sempre. */
  connected: boolean
  isBot: boolean
}

export interface Submission {
  player: PlayerId
  cards: WhiteCard[]
  /** Quando il giudice l'ha scoperta: 1 è la prima. Null se è ancora coperta. */
  opened: number | null
  /** Il giudice l'ha fatta vedere anche agli altri. */
  isShown: boolean
}

/** Perché l'ultimo turno è stato annullato. `absent`, `changed` e `left` riguardano il giudice. */
export interface Cancelled {
  why: 'absent' | 'changed' | 'left' | 'unanswered'
  judge: string
}

interface Pile<Card> {
  deck: Card[]
  discards: Card[]
}

/**
 * - `lobby`: si aspettano i giocatori
 * - `announce`: si sa chi è il nuovo giudice, che inizia il turno quando vuole
 * - `answer`: tutti tranne il giudice scelgono le carte
 * - `judge`: il giudice scopre le risposte una alla volta, le rivela e sceglie la migliore
 * - `result`: si vede chi ha vinto il turno, finché il giudice non lo chiude
 * - `over`: qualcuno ha raggiunto il punteggio
 */
export type Phase = 'lobby' | 'announce' | 'answer' | 'judge' | 'result' | 'over'

/** Tutta la partita. Sta solo sul telefono di chi ospita e si può salvare come JSON. */
export interface GameState {
  phase: Phase
  goal: number
  round: number
  /** In ordine di arrivo. Il primo è chi ospita. */
  players: Player[]
  nextId: PlayerId
  judge: PlayerId | null
  /** Chi ha giudicato il turno precedente: se si pesca il giudice, tocca a un altro. */
  lastJudge: PlayerId | null
  cancelled: Cancelled | null
  black: BlackCard | null
  /** Chi deve ancora giocare in questo turno. */
  waiting: PlayerId[]
  submissions: Submission[]
  winner: PlayerId | null
  blackPile: Pile<BlackCard>
  whitePile: Pile<WhiteCard>
}

export type Action =
  /** Entra un giocatore nuovo, o ne rientra uno già conosciuto. */
  | { type: 'join'; key: string; name: string }
  | { type: 'disconnect'; by: PlayerId }
  | { type: 'play'; by: PlayerId; cards: WhiteCard[] }
  // Solo il giudice. `choice` è la posizione della risposta.
  | { type: 'begin'; by: PlayerId }
  | { type: 'open'; by: PlayerId; choice: number }
  /** Fa vedere a tutti la risposta appena scoperta. */
  | { type: 'reveal'; by: PlayerId }
  | { type: 'choose'; by: PlayerId; choice: number }
  /** Chiude il turno. Può farlo anche chi ospita, se il giudice non risponde. */
  | { type: 'close'; by: PlayerId }
  // Solo chi ospita
  | { type: 'goal'; by: PlayerId; goal: number }
  | { type: 'start'; by: PlayerId }
  /** Un bot occupa un posto, finché si è in meno del minimo. */
  | { type: 'addBot'; by: PlayerId; name: string }
  /** Salta chi non risponde. Se è il giudice se ne pesca un altro, e il turno in corso si annulla. */
  | { type: 'skip'; by: PlayerId; player: PlayerId }
  | { type: 'remove'; by: PlayerId; player: PlayerId }

export interface PlayerView {
  id: PlayerId
  name: string
  score: number
  connected: boolean
  isBot: boolean
  isHost: boolean
  isJudge: boolean
  /** Manca ancora la sua risposta in questo turno. */
  isWaiting: boolean
  hasPlayed: boolean
}

export interface AnswerView {
  /** Null se è ancora coperta. */
  cards: WhiteCard[] | null
  isShown: boolean
  /** Null finché il giudice non sceglie. */
  player: PlayerId | null
}

/** Quello che un giocatore può vedere, e che riceve da chi ospita. */
export interface View {
  me: PlayerId
  phase: Phase
  goal: number
  round: number
  players: PlayerView[]
  black: BlackCard | null
  hand: WhiteCard[]
  /** Le carte che ho giocato in questo turno. */
  played: WhiteCard[] | null
  /** Mentre il giudice legge: a lui tutte, coperte o no; agli altri solo quelle rivelate, nell'ordine in cui le hanno viste. */
  answers: AnswerView[]
  winner: PlayerId | null
  cancelled: Cancelled | null
}
