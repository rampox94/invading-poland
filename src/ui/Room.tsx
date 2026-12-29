import { useEffect, useRef, useState } from 'react'
import { countPresent, MAX_GOAL, MAX_PLAYERS, MIN_PLAYERS } from '../game/engine'
import type { PlayerId, View } from '../game/types'
import type { HostTable } from '../net/host'
import type { Problem } from '../net/problem'
import { Icon } from './Icon'
import { Invite } from './Invite'
import { Away, Button, Name, Points, Row, Screen, Sheet } from './parts'
import { Permissions } from './Permissions'

/** La stanza di chi ospita: prima della partita e, durante, per far entrare o rientrare qualcuno. */
export function Room({ table, onPlay, onClosed }: { table: HostTable; onPlay(): void; onClosed(): void }) {
  const [selected, setSelected] = useState<PlayerId | null>(null)
  const [isClosing, setClosing] = useState(false)
  const [help, setHelp] = useState<Problem | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const { view } = table
  const { players, goal, phase } = view
  const isPlaying = phase !== 'lobby' && phase !== 'over'
  const missing = MIN_PLAYERS - countPresent(view)
  // Al completo il QR serve solo a chi deve rientrare, o a chi prende il posto di un bot.
  const canEnter = players.length < MAX_PLAYERS || players.some(p => !p.connected || p.isBot)

  // Chi arriva si vede subito, anche se la lista è lunga.
  const count = useRef(players.length)
  useEffect(() => {
    if (players.length > count.current) list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
    count.current = players.length
  }, [players.length])

  if (help)
    return (
      <Permissions
        title={help.kind === 'denied' ? `${help.what}: permesso negato` : 'I telefoni non si raggiungono'}
        text={
          help.kind === 'denied'
            ? 'Senza questo permesso non posso collegare i telefoni.'
            : 'Si sono scambiati i dati, ma il collegamento non parte. Di solito manca un permesso su uno dei due: controllate questa pagina su entrambi.'
        }
        action="Riprova"
        onAction={() => setHelp(null)}
      />
    )
  return (
    <Screen className="fixed">
      <header className="top">
        <button type="button" className="square" aria-label="Chiudi la stanza" onClick={() => setClosing(true)}>
          <Icon name="door" />
        </button>
        <span className="count" role="img" aria-label={`${players.length} giocatori su ${MAX_PLAYERS}`}>
          <Icon name="people" />
          {players.length}/{MAX_PLAYERS}
        </span>
        {isPlaying ? (
          <p className="goal">
            Si vince a <output>{goal}</output>
            <Icon name="card" />
          </p>
        ) : (
          <div className="goal" role="group" aria-label="Punti per vincere">
            <button type="button" aria-label="Un punto in meno" disabled={goal === 1} onClick={() => table.setGoal(goal - 1)}>
              −
            </button>
            <div>
              <output>{goal}</output>
              <Icon name="card" />
              <small>per vincere</small>
            </div>
            <button type="button" aria-label="Un punto in più" disabled={goal === MAX_GOAL} onClick={() => table.setGoal(goal + 1)}>
              +
            </button>
          </div>
        )}
      </header>
      {canEnter && <Invite onLink={link => table.welcome(link)} onHelp={setHelp} />}
      <ul className="list people" ref={list}>
        {players.map(p => (
          <Row
            key={p.id}
            onClick={p.isHost ? undefined : () => setSelected(p.id)}
            end={
              <>
                {!p.connected && <Away />}
                {isPlaying && p.isJudge && <Icon name="gavel" label="Giudice" />}
                {isPlaying ? <Points count={p.score} /> : p.isHost && <small>Ospita</small>}
              </>
            }
          >
            <Name view={view} player={p} />
          </Row>
        ))}
        {missing > 0 && players.length < MAX_PLAYERS && (
          <li>
            <button type="button" className="row free" onClick={() => table.addBot()}>
              <span className="bot">
                <Icon name="robot" />
                Aggiungi un bot
              </span>
            </button>
          </li>
        )}
      </ul>
      {isPlaying ? (
        <Button onClick={onPlay}>Torna al gioco</Button>
      ) : (
        <Button disabled={missing > 0} onClick={() => (table.start(), onPlay())}>
          {missing > 0 ? `Per iniziare ${missing === 1 ? 'manca 1 giocatore' : `mancano ${missing} giocatori`}` : 'Inizia la partita'}
        </Button>
      )}
      {selected !== null && <PlayerSheet table={table} view={view} id={selected} onClose={() => setSelected(null)} />}
      {isClosing && (
        <Sheet title="Chiudere la stanza?" text="La partita finisce per tutti e non si può riprendere." onClose={() => setClosing(false)}>
          <Button look="danger" onClick={() => (table.close(), onClosed())}>
            Chiudi la stanza
          </Button>
          <Button look="plain" onClick={() => setClosing(false)}>
            Annulla
          </Button>
        </Sheet>
      )}
    </Screen>
  )
}

/** Cosa può fare chi ospita con un giocatore, soprattutto se non risponde. */
export function PlayerSheet(props: {
  table: HostTable
  view: View
  id: PlayerId
  /** Porta al QR. Manca se è già sullo schermo. */
  onReconnect?(): void
  onClose(): void
}) {
  const { table, view, id, onReconnect, onClose } = props
  const player = view.players.find(p => p.id === id)
  if (!player) return null
  const { name, connected, isJudge, isWaiting } = player
  const { phase } = view
  const isInCharge = isJudge && phase !== 'lobby' && phase !== 'over'
  const then = (action: () => void) => () => (action(), onClose())

  const reason = `${isInCharge && phase === 'judge' ? 'Sta giudicando. ' : ''}Forse ha cambiato app o bloccato il telefono. Carte e punti restano suoi.`
  const text = connected ? undefined : onReconnect ? reason : `${reason} Per rientrare deve inquadrare il QR in questa schermata.`
  return (
    <Sheet title={connected ? name : `${name} non risponde`} text={text} onClose={onClose}>
      {!connected && onReconnect && <Button onClick={then(onReconnect)}>Ricollega {name}</Button>}
      {isWaiting && (
        <Button look="line" onClick={then(() => table.skip(id))}>
          Salta {name} in questo turno
        </Button>
      )}
      {isInCharge &&
        (phase === 'result' ? (
          <Button look="line" onClick={then(() => table.move({ type: 'close' }))}>
            Chiudi il turno
          </Button>
        ) : (
          <>
            {phase !== 'announce' && <p>Se peschi un altro giudice, il turno si annulla e le carte giocate tornano in mano.</p>}
            <Button look="line" onClick={then(() => table.skip(id))}>
              Pesca un altro giudice
            </Button>
          </>
        ))}
      {!isInCharge && (
        <Button look="danger" onClick={then(() => table.remove(id))}>
          Togli {name} dalla partita
        </Button>
      )}
      <Button look="plain" onClick={onClose}>
        {connected ? 'Annulla' : 'Aspetta ancora'}
      </Button>
    </Sheet>
  )
}
