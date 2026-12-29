<div align="center">

# Invading Poland

**Il gioco di carte più scorretto da fare tra amici, ognuno con il suo telefono.**<br>
Niente app, niente account, niente server. E se siete in pochi, giocano i bot.

[![Gioca ora](https://img.shields.io/badge/Gioca_ora-d4213d?style=for-the-badge)](https://rampox94.github.io/invading-poland/)

[![Pubblicazione](https://github.com/rampox94/invading-poland/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/rampox94/invading-poland/actions/workflows/pages.yml)
![Giocatori: da 1 a 10](https://img.shields.io/badge/giocatori-1--10-111)
[![Carte: CC BY-NC-SA 2.0 IT](https://img.shields.io/badge/carte-CC_BY--NC--SA_2.0_IT-111)](CREDITS.md)

<img src="docs/home.png" width="24%" alt="La schermata iniziale, con il nome e i pulsanti Crea una partita ed Entra">
<img src="docs/mano.png" width="24%" alt="Una carta nera da completare e le carte bianche in mano">
<img src="docs/giudice.png" width="24%" alt="Il giudice sceglie la risposta migliore">
<img src="docs/risultato.png" width="24%" alt="Il punto va a un bot, Nonno Modem">

</div>

Versione web in italiano di un gioco ispirato a Cards Against Humanity: una carta nera con una frase da completare, dieci carte bianche in mano e un giudice che sceglie la risposta migliore.

> [!WARNING]
> Umorismo nero e volgare, per un pubblico adulto. Nessuna carta è stata esclusa per il contenuto.

## In breve

- **Si gioca nella stessa stanza**, da 3 a 10 giocatori, con i telefoni sullo stesso Wi-Fi.
- **Ci si collega con un QR e un suono:** i telefoni si parlano direttamente, via WebRTC.
- **I bot riempiono i posti vuoti:** si può giocare anche in due, o da soli.
- **159 carte nere e 662 bianche**, in italiano.
- **La partita si riprende** se chi ospita ricarica la pagina, e chi si scollega ritrova carte e punti.

## Come si gioca

### Collegarsi

1. Aprite tutti [la pagina del gioco](https://rampox94.github.io/invading-poland/) e scrivete il vostro nome.
2. Una persona tocca **Crea una partita**: sul suo telefono compare un QR.
3. Gli altri, uno alla volta, alzano il volume, toccano **Entra** e inquadrano il QR. Il telefono risponde con un suono, e quando diventa verde siete dentro.
4. Quando ci siete tutti, chi ospita inizia la partita.

Se la stanza è rumorosa, chi ospita tocca **Usa due QR**: al posto del suono, chi entra mostra un secondo QR e chi ospita lo inquadra. Chi arriva tardi, o deve rientrare, usa lo stesso QR: chi ospita lo trova toccando l'icona dei giocatori.

La prima volta il telefono chiede dei permessi. Da Android 17 serve anche "Dispositivi nelle vicinanze": la pagina spiega come darlo.

### Giocare

1. Il giudice inizia il turno e compare una carta nera. Gli altri la completano con le loro carte bianche.
2. Il giudice scopre le risposte una alla volta, le legge ad alta voce e poi le rivela a tutti.
3. Sceglie la migliore: chi l'ha giocata prende un punto e giudica il turno dopo.
4. Vince chi arriva per primo a 7 punti. Il numero si cambia prima di iniziare.

### Giocare con i bot

Finché i giocatori collegati sono meno di 3, nella stanza chi ospita trova **Aggiungi un bot**. Vale anche a partita iniziata, se qualcuno se ne va: il bot gioca dal turno successivo.

- Giocano carte a caso, fanno punti e possono vincere.
- Le loro risposte si riconoscono solo dopo la scelta del giudice.
- Il giudice è sempre una persona. Solo se ce n'è una sola possono giudicare anche i bot.
- Se il tavolo è al completo e arriva una persona, un bot le lascia il posto.

### Limiti

- La partita vive nel telefono di chi ospita. Se ricarica la pagina, tocca **Riprendi la tua partita** e tutti inquadrano di nuovo il QR. Se se ne va, la partita finisce.
- Tenete la pagina aperta: cambiando app o bloccando il telefono ci si può scollegare.
- Alcune reti Wi-Fi per ospiti e le VPN impediscono ai telefoni di vedersi.

## Sviluppo

Serve Node 22 o successivo. Il gioco è fatto con React, TypeScript e Vite.

```sh
npm install
npm run dev     # prova sul computer
npm test
npm run build
```

| Cartella | Contenuto |
|---|---|
| [`src/game/`](src/game) | Le regole e i bot, senza rete né interfaccia |
| [`src/net/`](src/net) | Il collegamento tra i telefoni e lo scambio delle mosse |
| [`src/ui/`](src/ui) | Le schermate |
| [`src/data/`](src/data) | Le carte |
| [`scripts/sounds/`](scripts/sounds) | Per ascoltare e misurare i suoni di collegamento |
| [`plans/`](plans/invading-poland-web.md) | Il piano del progetto, con le scelte e i motivi |

Il sito è su GitHub Pages e lo pubblica il workflow [`pages.yml`](.github/workflows/pages.yml) da `main`.

## Crediti

- **Gioco:** creato da [marcopetreri](https://github.com/marcopetreri/invading-poland). Questo fork aggiunge i bot.
- **Carte:** traduzione italiana ed espansione della comunità, con licenza CC BY-NC-SA 2.0 IT. Vanno citati gli autori e non se ne può fare un uso commerciale. Nomi e modifiche sono in [`CREDITS.md`](CREDITS.md).

Progetto non affiliato a Cards Against Humanity.
