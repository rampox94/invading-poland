# Invading Poland

Versione web, giocabile tra amici nella stessa stanza, di un gioco di carte in italiano ispirato a Cards Against Humanity. Il piano è in [`plans/invading-poland-web.md`](plans/invading-poland-web.md).

## Come si gioca

La pagina è <https://marcopetreri.github.io/invading-poland/>. Si gioca da 3 a 10, ognuno con il suo telefono collegato allo stesso Wi-Fi: niente app e niente account. Se siete in meno di 3, i posti che mancano li prendono i bot.

**Collegarsi**
1. Aprite tutti la pagina e scrivete il vostro nome.
2. Una persona tocca "Crea una partita": sul suo telefono compare un QR.
3. Gli altri, uno alla volta, alzano il volume, toccano "Entra" e inquadrano il QR. Il telefono risponde con un suono, e quando diventa verde siete dentro.
4. Quando ci siete tutti, chi ospita inizia la partita.

Se la stanza è rumorosa, chi ospita tocca "Usa due QR": al posto del suono, chi entra mostra un secondo QR e chi ospita lo inquadra. Chi arriva tardi, o deve rientrare, usa lo stesso QR: chi ospita lo trova toccando l'icona dei giocatori.

**Giocare**
1. Il giudice inizia il turno e compare una carta nera. Gli altri la completano con le loro carte bianche.
2. Il giudice scopre le risposte una alla volta, le legge ad alta voce e poi le rivela a tutti.
3. Sceglie la migliore: chi l'ha giocata prende un punto e giudica il turno dopo.
4. Vince chi arriva per primo a 7 punti. Il numero si cambia prima di iniziare.

**Giocare con i bot**
- Finché i giocatori collegati sono meno di 3, nella stanza chi ospita trova "Aggiungi un bot". Vale anche a partita iniziata, se qualcuno se ne va: il bot gioca dal turno successivo.
- I bot giocano carte a caso, fanno punti e possono vincere. Le loro risposte si riconoscono solo dopo la scelta del giudice.
- Il giudice è sempre una persona. Solo se ce n'è una sola possono giudicare anche i bot.
- Se il tavolo è al completo e arriva una persona, un bot le lascia il posto.

La prima volta il telefono chiede dei permessi. Da Android 17 serve anche "Dispositivi nelle vicinanze": la pagina spiega come darlo.

**Limiti**
- La partita vive nel telefono di chi ospita, senza server. Se ricarica la pagina, tocca "Riprendi la tua partita" e tutti inquadrano di nuovo il QR: carte e punti restano. Se se ne va, la partita finisce.
- Tenete la pagina aperta: cambiando app o bloccando il telefono ci si può scollegare. Chi si scollega rientra con le sue carte e i suoi punti.
- Alcune reti Wi-Fi per ospiti e le VPN impediscono ai telefoni di vedersi.

## Sviluppo

Serve Node 22 o successivo.

```sh
npm install
npm run dev     # prova sul computer
npm test
npm run build
```

- `src/data/`: le carte. Hanno una licenza propria, CC BY-NC-SA 2.0 IT: autori e modifiche sono in [`CREDITS.md`](CREDITS.md).
- `src/game/`: le regole, senza rete né interfaccia.
- `src/net/`: il collegamento tra i telefoni e lo scambio delle mosse.
- `src/ui/`: le schermate.
- `scripts/sounds/`: per ascoltare e misurare i suoni di collegamento.

Ogni aggiornamento di `main` viene pubblicato su GitHub Pages.
