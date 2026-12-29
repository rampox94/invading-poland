import { isHost } from './engine.ts'
import type { AnswerView, GameState, PlayerId, View } from './types.ts'

/** L'unico punto che decide cosa può vedere un giocatore: a lui si manda solo questo. */
export function viewFor(state: GameState, id: PlayerId): View {
  const me = state.players.find(p => p.id === id)
  if (!me) throw new Error(`Giocatore ${id} sconosciuto`)
  return {
    me: id,
    phase: state.phase,
    goal: state.goal,
    round: state.round,
    // Campo per campo: aggiungerne uno segreto a Player non deve bastare a diffonderlo.
    players: state.players.map(p => ({
      id: p.id,
      name: p.name,
      score: p.score,
      connected: p.connected,
      isBot: p.isBot,
      isHost: isHost(state, p.id),
      isJudge: p.id === state.judge,
      isWaiting: state.waiting.includes(p.id),
      hasPlayed: state.submissions.some(s => s.player === p.id),
    })),
    black: state.black,
    hand: me.hand,
    played: state.submissions.find(s => s.player === id)?.cards ?? null,
    answers: answersFor(state, id),
    winner: state.winner,
    cancelled: state.cancelled,
  }
}

function answersFor({ phase, judge, submissions }: GameState, id: PlayerId): AnswerView[] {
  if (phase === 'result' || phase === 'over') return submissions.map(({ cards, isShown, player }) => ({ cards, isShown, player }))
  if (phase !== 'judge') return []
  if (id === judge) return submissions.map(({ cards, opened, isShown }) => ({ cards: opened === null ? null : cards, isShown, player: null }))
  return submissions
    .filter(s => s.isShown)
    .sort((a, b) => a.opened! - b.opened!)
    .map(({ cards }) => ({ cards, isShown: true, player: null }))
}
