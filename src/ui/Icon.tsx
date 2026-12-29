const SHAPES = {
  people: (
    <>
      <circle cx="8.5" cy="7.2" r="3.8" />
      <path d="M1.2 20c0-4.6 3-7.4 7.3-7.4s7.3 2.8 7.3 7.4z" />
      <circle cx="17" cy="8.4" r="3" />
      <path d="M17.8 20h5.2c0-3.9-2.3-6.4-5.8-6.4-.8 0-1.5.1-2.2.4 1.7 1.4 2.7 3.5 2.8 6z" />
    </>
  ),
  check: <path className="stroke" strokeWidth="3.6" d="M4 12.8l5.2 5.2L20 6.6" />,
  qr: (
    <>
      <path fillRule="evenodd" d="M2 2h9v9H2zM5 5v3h3V5zM13 2h9v9h-9zM16 5v3h3V5zM2 13h9v9H2zM5 16v3h3v-3z" />
      <path d="M13 13h4v4h-4zM18 18h4v4h-4zM18 13h4v3h-4zM13 19h3v3h-3z" />
    </>
  ),
  sound: (
    <>
      <path d="M2 8.5h4.5L13 3v18l-6.5-5.5H2z" />
      <path className="stroke" strokeWidth="2.6" d="M16.5 8.5a5 5 0 0 1 0 7M19.4 5.5a9.2 9.2 0 0 1 0 13" />
    </>
  ),
  mic: (
    <>
      <rect x="8.6" y="1.8" width="6.8" height="12.4" rx="3.4" />
      <path className="stroke" strokeWidth="2.4" d="M4.8 11.2a7.2 7.2 0 0 0 14.4 0M12 18.6V22" />
    </>
  ),
  card: <rect x="5" y="2" width="14" height="20" rx="3" transform="rotate(8 12 12)" />,
  door: (
    <>
      <path fillRule="evenodd" d="M3 2.5h11v19H3zM10.6 12a1.3 1.3 0 1 0 0 .1z" />
      <path className="stroke" strokeWidth="2.8" d="M17 12h5M19.4 8.8L22.6 12l-3.2 3.2" />
    </>
  ),
  gavel: (
    <>
      <g transform="rotate(45 14 8)">
        <rect x="9" y="4" width="10" height="8" />
        <rect x="6.6" y="2.8" width="3" height="10.4" rx="1.1" />
        <rect x="18.4" y="2.8" width="3" height="10.4" rx="1.1" />
        <rect x="12.6" y="11" width="2.8" height="13" rx="1.2" />
      </g>
      <rect x="11.5" y="19.6" width="11.5" height="3.2" rx="1.2" />
    </>
  ),
  robot: (
    <>
      <path className="stroke" strokeWidth="2.4" d="M12 7V3.4" />
      <circle cx="12" cy="2.8" r="1.8" />
      <path
        fillRule="evenodd"
        d="M6 6.5h12a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9.5a3 3 0 0 1 3-3zM8.5 10.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8zM15.5 10.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8zM8 16.2v1.9h8v-1.9z"
      />
      <path d="M0 11.5h1.8v5H0zM22.2 11.5H24v5h-1.8z" />
    </>
  ),
  unlink: (
    <path
      className="stroke"
      strokeWidth="2.8"
      d="M10.4 6.6l1.7-1.7a4.6 4.6 0 0 1 6.6 6.6L17 13.2M13.6 17.4l-1.7 1.7a4.6 4.6 0 0 1-6.6-6.6L7 10.8M3.5 3.5l17 17"
    />
  ),
}

/** Con `label` la legge anche chi usa la lettura dello schermo. Senza, è solo decorazione. */
export function Icon({ name, label }: { name: keyof typeof SHAPES; label?: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {SHAPES[name]}
    </svg>
  )
}

export function Dots({ label }: { label: string }) {
  return (
    <span className="dots" role="img" aria-label={label}>
      <i />
      <i />
      <i />
    </span>
  )
}
