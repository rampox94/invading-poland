import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import type { BlackCard, PlayerView, View, WhiteCard } from '../game/types'
import { fill } from './fill'
import { Icon } from './Icon'

export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <main className={`screen ${className}`}>{children}</main>
}

type Look = 'ink' | 'paper' | 'line' | 'danger' | 'plain'
export function Button(props: { children: ReactNode; onClick(): void; look?: Look; disabled?: boolean }) {
  return (
    <button type="button" className={`button ${props.look ?? 'ink'}`} disabled={props.disabled} onClick={props.onClick}>
      {props.children}
    </button>
  )
}

/** Il dorso delle carte. */
export const Back = () => (
  <span className="back">
    Invading
    <br />
    Poland
  </span>
)

export function Phrase({ card, cards = [] }: { card: BlackCard; cards?: WhiteCard[] }) {
  return fill(card, cards).map((piece, i) =>
    'text' in piece ? piece.text
    : piece.answer === null ? <span key={i} className="blank" role="img" aria-label="spazio vuoto" />
    : <u key={`${i} ${piece.answer}`}>{piece.answer}</u>,
  )
}

export function Black(props: { card: BlackCard; cards?: WhiteCard[]; className?: string; isBack?: boolean; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={props.ref} className={`black ${props.className ?? ''}`}>
      {props.isBack ? <Back /> : <Phrase card={props.card} cards={props.cards} />}
    </div>
  )
}

/** Un nome. Accanto a quello di un bot c'è un robot. */
export function Name({ player, view }: { player: PlayerView; /** Se c'è, segna anche il proprio nome. */ view?: View }) {
  if (!player.isBot) return view?.me === player.id ? `${player.name} (tu)` : player.name
  return (
    <span className="bot">
      <Icon name="robot" label="Bot" />
      {player.name}
    </span>
  )
}

export const Points = ({ count }: { count: number }) => (
  <span className="points" role="img" aria-label={`${count} ${count === 1 ? 'punto' : 'punti'}`}>
    {count}
    <Icon name="card" />
  </span>
)

export const Away = () => (
  <span className="away">
    <Icon name="unlink" />
    Non risponde
  </span>
)

/** Una riga di una lista: un nome, o una risposta, e a destra come sta messo. */
export function Row({ children, end, onClick }: { children: ReactNode; end?: ReactNode; onClick?(): void }) {
  const content = (
    <>
      <span>{children}</span>
      <span className="end">{end}</span>
    </>
  )
  return (
    <li>
      {onClick ? (
        <button type="button" className="row" onClick={onClick}>
          {content}
        </button>
      ) : (
        <div className="row">{content}</div>
      )}
    </li>
  )
}

export const PeopleButton = ({ onClick }: { onClick(): void }) => (
  <button type="button" className="square" aria-label="Giocatori" onClick={onClick}>
    <Icon name="people" />
  </button>
)

/** Pannello che sale dal basso. Si chiude anche toccando fuori. */
export function Sheet({ title, text, children, onClose }: { title: string; text?: string; children: ReactNode; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={title}
      onCancel={onClose}
      onClick={event => event.target === dialog.current && onClose()}
    >
      <div>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {children}
      </div>
    </dialog>
  )
}
