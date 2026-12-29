import { useEffect, useRef, useState, type ReactNode } from 'react'
import { countPresent, MIN_PLAYERS } from '../game/engine'
import type { PlayerView, View, WhiteCard } from '../game/types'
import type { Move, Table } from '../net/table'
import { useDealt } from './hooks'
import { Dots, Icon } from './Icon'
import { Judge } from './Judge'
import { fly } from './motion'
import { Away, Black, Button, Name, PeopleButton, Points, Row, Screen } from './parts'
import { Pile } from './Pile'

/** Quello che può fare in più chi ospita. */
export interface HostControls {
  onRoom(): void
  onRestart(): void
  onAbsent(player: PlayerView): void
}

/** Quello che serve a ogni schermata del turno. */
export interface Turn {
  view: View
  me: PlayerView
  /** Manca solo se è appena uscito dalla partita. */
  judge?: PlayerView
  move(move: Move): void
  /** La fascia bianca del giudice, in alto. */
  band: ReactNode
  controls?: HostControls
}

/** La partita dal punto di vista di un giocatore, che ospiti o no. */
export function Game({ table, view, controls }: { table: Table; view: View; controls?: HostControls }) {
  const turn: Turn = {
    view,
    me: view.players.find(p => p.id === view.me)!,
    judge: view.players.find(p => p.isJudge),
    move: move => table.move(move),
    band: <Band view={view} controls={controls} />,
    controls,
  }
  // La chiave azzera scelte e animazioni a ogni turno.
  switch (view.phase) {
    case 'lobby':
      return <Lobby view={view} />
    case 'announce':
      return <Announce key={`${view.round} ${turn.judge?.id}`} {...turn} />
    case 'answer':
      return turn.me.isWaiting ? <Hand key={view.round} {...turn} notice={table.notice?.id} /> : <Waiting key={view.round} {...turn} />
    case 'judge':
      return turn.me.isJudge ? <Judge key={view.round} {...turn} /> : <Listen key={view.round} {...turn} />
    case 'result':
      return <Result key={view.round} {...turn} />
    case 'over':
      return <Final view={view} controls={controls} />
  }
}

const hostOf = (view: View) => view.players.find(p => p.isHost)!
const byScore = (view: View) => [...view.players].sort((a, b) => b.score - a.score)
/** Il giudice le ha rivelate tutte. */
const isAllShown = (view: View) =>
  view.answers.length === view.players.filter(p => p.hasPlayed).length && view.answers.every(a => a.isShown)

function Band({ view, controls }: { view: View; controls?: HostControls }) {
  const judge = view.players.find(p => p.isJudge)
  const isMine = judge?.id === view.me
  const isAway = !!judge && !judge.connected
  const isReading = view.phase === 'judge'
  const title =
    !judge ? 'Il giudice è uscito'
    : isMine ? 'Giudichi tu'
    : isAway ? `${judge.name} non risponde`
    : isReading ? `${judge.name} sta ${isAllShown(view) ? 'scegliendo' : 'leggendo'}`
    : `Giudica ${judge.name}`
  const detail = isMine && isReading ? (isAllShown(view) ? 'Scegli la migliore' : 'Leggi ad alta voce, poi rivela') : `Turno ${view.round}`
  const content = (
    <>
      <Icon name={isAway && !isMine ? 'unlink' : 'gavel'} />
      <span>
        <b key={title}>{title}</b>
        <small>{detail}</small>
      </span>
    </>
  )
  return (
    <header className="band">
      {isAway && controls ? (
        <button type="button" className="who" onClick={() => controls.onAbsent(judge)}>
          {content}
        </button>
      ) : (
        <div className="who">{content}</div>
      )}
      {controls && <PeopleButton onClick={controls.onRoom} />}
    </header>
  )
}

function Lobby({ view }: { view: View }) {
  return (
    <Screen>
      <h1>Sei al tavolo</h1>
      <p>La partita inizia quando {hostOf(view).name} dà il via.</p>
      <ul className="list">
        {view.players.map(p => (
          <Row key={p.id} end={p.isHost ? <small>Ospita</small> : !p.connected && <Away />}>
            <Name view={view} player={p} />
          </Row>
        ))}
      </ul>
      <div className="grow" />
      <p className="small">Tenete la pagina aperta: se cambiate app il telefono potrebbe scollegarsi.</p>
    </Screen>
  )
}

function whyCancelled({ cancelled }: View): string | null {
  if (!cancelled) return null
  const { why, judge } = cancelled
  if (why === 'unanswered') return 'Turno annullato: nessuno ha risposto.'
  const reason = why === 'absent' ? `${judge} non risponde` : why === 'left' ? `${judge} non è più in partita` : 'cambia il giudice'
  return `Turno annullato: ${reason}. Le carte giocate tornano in mano.`
}

/** A tutto schermo, finché il nuovo giudice non inizia il turno. */
function Announce({ view, me, judge, move, controls }: Turn) {
  const before = whyCancelled(view)
  const isMine = me.isJudge
  return (
    <main className="announce" role="status">
      {controls && <PeopleButton onClick={controls.onRoom} />}
      <Icon name="gavel" />
      {before && <p>{before}</p>}
      <p>{isMine ? 'Tocca a te' : `Il ${view.round ? 'prossimo' : 'primo'} giudice è`}</p>
      <h1 className={isMine || judge!.name.length > 8 ? 'long' : ''}>{isMine ? 'giudicare' : judge?.name}</h1>
      <div className="low">
        {isMine ? (
          <Button onClick={() => move({ type: 'begin' })}>Inizia il turno</Button>
        ) : judge?.isBot && countPresent(view) < MIN_PLAYERS ? (
          // Un bot non può dire a voce che manca qualcuno.
          controls ? <Button onClick={controls.onRoom}>Mancano giocatori: aggiungine</Button> : <p>Mancano giocatori: aspettiamo chi ospita.</p>
        ) : judge?.connected ? (
          <p>
            Aspettiamo che {judge.name} inizi il turno <Dots label="In attesa" />
          </p>
        ) : (
          <p>
            <Icon name="unlink" />
            {judge?.name} non risponde
          </p>
        )}
      </div>
    </main>
  )
}

function Hand({ view, move, band, notice }: Turn & { notice?: number }) {
  const card = view.black!
  const { pick } = card
  const [chosen, setChosen] = useState<WhiteCard[]>([])
  const [isSent, setSent] = useState(false)
  useEffect(() => setSent(false), [notice]) // mossa rifiutata: si può riprovare
  const black = useRef<HTMLDivElement>(null)
  const hand = useRef<HTMLDivElement>(null)
  const isBack = useDealt(black)

  const toggle = (white: WhiteCard) => {
    if (isSent) return
    setChosen(
      chosen.includes(white) ? chosen.filter(c => c !== white)
      : pick === 1 ? [white]
      : chosen.length < pick ? [...chosen, white]
      : chosen,
    )
  }
  const play = async () => {
    const flying = fly(chosen.map(c => hand.current!.children[view.hand.indexOf(c)]), black.current!)
    setSent(true)
    await flying
    move({ type: 'play', cards: chosen })
  }
  const missing = pick - chosen.length
  return (
    <Screen className="fixed">
      {band}
      <Black ref={black} className="tall" card={card} cards={isSent ? [] : chosen} isBack={isBack} />
      <div className="hand" ref={hand} role="group" aria-label="Le tue carte">
        {view.hand.map(white => {
          const at = chosen.indexOf(white)
          return (
            <button
              key={white}
              type="button"
              className={`white ${isSent && at >= 0 ? 'gone' : ''}`}
              aria-pressed={at >= 0}
              onClick={() => toggle(white)}
            >
              {white}
              {pick > 1 && at >= 0 && <b>{at + 1}</b>}
            </button>
          )
        })}
      </div>
      <Button disabled={missing > 0 || isSent} onClick={() => void play()}>
        {missing === 0 ? (pick === 1 ? 'Gioca questa carta' : 'Gioca queste carte')
        : pick === 1 ? 'Scegli una carta'
        : `Scegli ${missing === pick ? pick : `ancora ${missing}`} ${missing === 1 ? 'carta' : 'carte'}`}
      </Button>
    </Screen>
  )
}

function Waiting({ view, me, band, controls }: Turn) {
  const missing = view.players.filter(p => p.isWaiting)
  const black = useRef<HTMLDivElement>(null)
  const isBack = useDealt(black, !view.played) // chi ha giocato la carta nera l'ha già vista girarsi
  return (
    <Screen>
      {band}
      <Black ref={black} className="tall" card={view.black!} cards={view.played ?? []} isBack={isBack} />
      <h2>{missing.length === 1 ? `Manca ancora ${missing[0].name}` : `Mancano ancora in ${missing.length}`}</h2>
      {!me.isJudge && !view.played && <p>Tu giochi dal prossimo turno.</p>}
      <ul className="list">
        {view.players
          .filter(p => !p.isJudge)
          .map(p => (
            <Row
              key={p.id}
              onClick={controls && !p.connected && p.isWaiting ? () => controls.onAbsent(p) : undefined}
              end={
                p.hasPlayed ? <Icon name="check" label="Ha giocato" />
                : !p.connected ? <Away />
                : p.isWaiting ? <Dots label="Sta scegliendo" />
                : <small>Dal prossimo turno</small>
              }
            >
              <Name view={view} player={p} />
            </Row>
          ))}
      </ul>
    </Screen>
  )
}

/** Gli altri, mentre il giudice legge: vedono solo le risposte che lui rivela. */
function Listen({ view, judge, band }: Turn) {
  return (
    <Screen className="fixed">
      {band}
      {view.answers.length ? (
        <Pile card={view.black!} answers={view.answers.map(a => a.cards!)} isComplete={isAllShown(view)} />
      ) : (
        <h2>{judge?.isBot ? 'Le risposte compaiono una alla volta.' : 'Ascoltate: le risposte compaiono quando le rivela.'}</h2>
      )}
    </Screen>
  )
}

/** Il tempo di guardare la carta vincente prima di sapere di chi è, poi quello di festeggiare. */
const NAME_AFTER_MS = 1500
const REST_AFTER_MS = 2400

function Result({ view, me, judge, move, band }: Turn) {
  const [step, setStep] = useState<'card' | 'name' | 'rest'>('card')
  useEffect(() => {
    const timers = [setTimeout(() => setStep('name'), NAME_AFTER_MS), setTimeout(() => setStep('rest'), REST_AFTER_MS)]
    return () => timers.forEach(clearTimeout)
  }, [])
  const best = view.answers.find(a => a.player === view.winner)
  const winner = view.players.find(p => p.id === view.winner)
  const isMine = view.winner === view.me
  const isLast = !!winner && winner.score >= view.goal
  // Se il giudice non c'è più, o è un bot, il turno lo chiude chi ospita.
  const isJudgeThere = !!judge?.connected && !judge.isBot
  const canClose = me.isJudge || (me.isHost && !isJudgeThere)
  const authorOf = (id: number | null) => {
    const author = view.players.find(p => p.id === id)
    return author ? <Name view={view} player={author} /> : 'Chi è uscito'
  }
  const rest = step === 'rest' ? 'appear' : 'unseen'
  return (
    <Screen className="fixed">
      {band}
      <div className="body">
        <div className={step === 'card' ? 'unseen won' : 'won'} role="status">
          <h2 className={winner?.isBot ? 'bot' : ''}>
            {isMine ? 'Il punto è tuo' : 'Punto a'}
            {winner?.isBot && <Icon name="robot" label="un bot" />}
          </h2>
          <h1 className={winner?.isBot ? 'long' : ''}>{isMine ? 'Hai vinto!' : (winner?.name ?? 'Chi è uscito')}</h1>
        </div>
        <Black className="best" card={view.black!} cards={best?.cards ?? []} />
        <div className={`rest ${rest}`}>
          {isLast && <h2>{isMine ? `Sei a ${winner.score}: vinci la partita!` : `${winner.name} è a ${winner.score} e vince la partita!`}</h2>}
          <ul className="list">
            {view.answers
              .filter(a => a !== best)
              .map(({ cards, player }, i) => (
                <Row key={i} end={authorOf(player)}>
                  <small>{cards!.join(' / ')}</small>
                </Row>
              ))}
          </ul>
          <p className="scores">
            {byScore(view).map(p => (
              <span key={p.id}>
                {p.isJudge && <Icon name="gavel" label="Giudice" />}
                <Name player={p} />
                <Points count={p.score} />
              </span>
            ))}
          </p>
        </div>
      </div>
      {canClose ? (
        <div className={rest}>
          <Button onClick={() => move({ type: 'close' })}>{isLast ? 'Vai alla classifica' : 'Chiudi il turno'}</Button>
        </div>
      ) : (
        <p className={rest}>
          {isJudgeThere ? judge.name : hostOf(view).name} chiude il turno quando vuole <Dots label="In attesa" />
        </p>
      )}
    </Screen>
  )
}

function Final({ view, controls }: { view: View; controls?: HostControls }) {
  const ranking = byScore(view)
  const winner = view.players.find(p => p.id === view.winner) ?? ranking[0]
  const top = Math.max(1, ranking[0].score)
  return (
    <Screen>
      <div className="winner">
        <p>Vince la partita</p>
        <h1 style={{ fontSize: `${Math.min(4.75, 22 / winner.name.length)}rem` }}>{winner.name}</h1>
        <p>
          con {winner.score} {winner.score === 1 ? 'punto' : 'punti'} in {view.round} {view.round === 1 ? 'turno' : 'turni'}
        </p>
      </div>
      <h2>Classifica</h2>
      <ol className="ranking">
        {ranking.map(p => (
          <li key={p.id}>
            <span>
              <Name player={p} />
            </span>
            <i style={{ width: `${(p.score / top) * 100}%` }} />
            <Points count={p.score} />
          </li>
        ))}
      </ol>
      <div className="grow" />
      {controls ? (
        <>
          <Button onClick={controls.onRestart}>Gioca ancora</Button>
          <Button look="line" onClick={controls.onRoom}>
            Torna alla stanza
          </Button>
        </>
      ) : (
        <p>{hostOf(view).name} può far partire un’altra partita.</p>
      )}
    </Screen>
  )
}
