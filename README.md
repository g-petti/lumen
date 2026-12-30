# LUMEN · Mission Control

Gioco web di programmazione a blocchi per gli istituti professionali. Il tema è spaziale: la sonda **L-07** deve riaccendere i fari di **33 settori** in **5 mondi**, e gli studenti compongono il programma trascinando blocchi e vedono, riga per riga, il **Python equivalente** che nasce dai blocchi.

Il pannello Python è **solo in lettura**: non si modifica il codice, si modifica il programma. La traduzione è sempre sincronizzata e l'evidenziazione è incrociata (blocco ↔ riga).

Nessun backend, nessun account: l'applicazione è un sito statico e salva progressi, bozze e preferenze nel `localStorage` del dispositivo.

---

## Avvio rapido

Requisiti: **Node.js 20 o superiore** (testato con Node 22) e npm.

```bash
npm install        # solo la prima volta
npm run dev        # sviluppo → http://127.0.0.1:5173
```

Per la versione di produzione:

```bash
npm run build      # type-check (tsc) + bundle statico in dist/
npm run preview    # anteprima del bundle → http://127.0.0.1:4173
```

`dist/` è completamente statico e usa percorsi relativi (`base: './'`): può essere pubblicato su GitHub Pages, Netlify, un server scolastico o aperto dietro qualsiasi web server.

I font (Space Grotesk e JetBrains Mono) sono caricati da Google Fonts; senza rete l'interfaccia usa i font di sistema.

---

## Come si gioca

1. **Componi** – **trascina** un blocco dalla palette e rilascialo nel programma: una linea luminosa mostra il punto esatto in cui verrà inserito (in cima, tra due blocchi, in fondo o dentro Ripeti, Se, Finché e Procedura). In alternativa, tocca un blocco della palette per aggiungerlo in fondo. Per spostare un blocco del programma trascinalo afferrandolo in **qualsiasi punto** (non solo dalla maniglia), anche dentro o fuori dai contenitori; i menu interni (numero di ripetizioni, capsula della condizione) non avviano il trascinamento. **Non ci sono pulsanti accanto ai blocchi**: per eliminare un blocco trascinalo sul **cestino unico in alto**; l'intestazione «Blocchi» resta agganciata in alto durante il trascinamento, il cestino si illumina di rosso e mostra «Rilascia per eliminare» quando il blocco è sopra. Dopo un'eliminazione il messaggio in basso offre **Annulla**. Un clic sul cestino a riposo svuota il programma, con conferma; trascinare un blocco della palette sul cestino non fa nulla. Funziona con mouse e touch; rilasciare fuori dal programma annulla il trascinamento.
2. **Esegui** – `Esegui` avvia l'animazione, `Passo` esegue un'istruzione alla volta, `Azzera` riporta la sonda alla posizione iniziale. Si può scegliere la velocità (0,5×, 1×, 2×) e mettere in pausa in qualsiasi momento.
3. **Osserva e ottimizza** – durante l'esecuzione il blocco attivo e la riga Python corrispondente si illuminano insieme; la console di esecuzione racconta ogni passo. Meno blocchi si usano, più stelle si conquistano.

**Condizioni a capsula** – Nei blocchi `Se` e `Finché` la condizione non è una frase da selezionare intera: è una capsula di due parole brevi. La prima dice cosa guarda la sonda (`davanti` o `il faro`), la seconda cosa deve risultare (`libero`/`bloccato` per davanti, `c’è`/`non c’è` per il faro). Diventano menu solo le parole che in quel settore possono cambiare; le altre restano testo fisso. I nomi interni e il Python (`davanti_libero()`, `not su_faro()`, `while`) restano invariati.

### Guida interattiva del primo settore

Il settore **01 Primo contatto** è accompagnato da una guida passo passo che legge lo stato reale del programma:

1. evidenzia *Avanti* nella palette e il programma vuoto;
2. dopo il primo blocco chiede *Accendi*, poi di nuovo *Avanti* e *Accendi*;
3. quando la sequenza è completa indica **Esegui**;
4. alla prima vittoria compare un riepilogo che spiega come si guadagnano le stelle.

La guida avanza da sola quando il programma corrisponde, segnala i blocchi in più da togliere e non blocca mai l'interfaccia. Si può chiudere con la ✕ («Salta») e riaprire dalla guida in alto a destra con **«Rivedi la guida del settore 01»**, che riazzera solo il primo settore. Una volta completata o saltata non ricompare da sola (`tutorialDone` è salvato).

### Stelle e avanzamento

- 3★ se il programma richiede al massimo `par` blocchi, 2★ fino a `par2`, 1★ per qualsiasi soluzione funzionante.
- Le stelle vanno al massimo tra quelle già ottenute; il record di blocchi è il minimo.
- **Tutti i settori sono sempre giocabili**: nessun lucchetto, nessuna catena «completa il precedente». Il progressivo non sblocca nulla.

### I 33 settori in 5 mondi

| Mondo | Capitolo | Settori |
| --- | --- | --- |
| 1 · Orbita bassa | Sequenza | 01 Primo contatto · 02 Curva di rotta · 03 Bussola · 04 Scala di luce · 05 Il circuito cieco · 06 Lo scarabeo di luce |
| 2 · Cintura di asteroidi | Cicli e trasferimenti | 07 Pioggia di meteore · 08 Vento solare · 09 Anello di luce · 10 Doppia orbita · 11 La rosa dei quattro venti · 12 L'ingranaggio a due tempi |
| 3 · Orbite instabili | Sensori | 13 Fari a sorpresa · 14 Bordo instabile · 15 Fermati al faro · 16 Faro cieco · 17 Il faro memoria · 18 Il pettine del dragone |
| 4 · Spazio profondo | Procedure | 19 Modulo orbitale · 20 Rastrello orbitale · 21 Giostra di luce · 22 Chiamata di ritorno · 23 L'eco della procedura · 24 La greca di Ettore |
| 5 · Orizzonte di luce | Sfide di trasferimento | 25 Spirale · 26 Soglia · 27 Alba su Marte · 28 La doppia scalinata · 29 La spirale di Ettore · 30 Il serpentone · 31 L'orologio a tre anelli · 32 Il ricamo di L-07 · 33 Anello finale |

Ogni settore ha: id, mondo, nome, capitolo, riassunto, obiettivo, riga di diario, concetto chiave (con esempio Python opzionale), strumenti, condizioni, griglia (piattaforma/fari/partenza), soglie `par`/`par2`, **difficoltà** (`1` Base · `2` Media · `3` Tosta · `4` Brutale), sfida e una soluzione di riferimento (usata dai test).

La **difficoltà** è mostrata sulla mappa come quattro rombi (pieni fino al livello), con l'etichetta nella scheda del settore selezionato e nella scheda dell'obiettivo in gioco (`title`/`aria-label` accessibili); le card **Brutale** portano anche un'etichetta ben visibile. Se un vecchio JSON o una bozza non hanno il campo, il validatore applica un default per mondo (1→Base, 2–3→Media, 4–5→Tosta).

Ogni mondo offre **almeno due settori Brutale**, in fondo al capitolo dopo gli strumenti: *Il circuito cieco* e *Lo scarabeo di luce* (Sequenza), *La rosa dei quattro venti* e *L'ingranaggio a due tempi* (Cicli), *Il faro memoria* e *Il pettine del dragone* (Sensori), *L'eco della procedura* e *La greca di Ettore* (Procedure), *L'orologio a tre anelli* e *Il ricamo di L-07* (Sfide). Sono rompicapi in cui la soluzione di riferimento dà 3★, ma una soluzione corretta ma non ottimale prende comunque 1★ o 2★. Nel Mondo 5, prima dell'*Anello finale* (che resta l'ultimo settore e il finale della storia), ci sono quattro Brutale — **La spirale di Ettore**, **Il serpentone**, **L'orologio a tre anelli** e **Il ricamo di L-07** — preceduti da **La doppia scalinata** (Tosta).

---

## Storia: il Prof. Ettore Netto

La storia è presente nel menu mappa (in alto) e nel testo della card di ogni mondo: il Prof. **Ettore Netto** è un docente di informatica in un istituto professionale, e la Missione Alba parte per Marte. I diari di ogni settore compaiono nella mappa quando selezioni un settore. La card di ogni mondo viene mostrata **una sola volta**; l'epilogo compare alla prima vittoria dell'«Anello finale». L'ultima riga della storia è firmata «G.».

---

## Il pannello Python

- È **generato** dai blocchi a ogni modifica: nessun editor, nessuna conversione inversa, nessun `textarea` o `contenteditable`.
- Mostra il nome del file (`missione_05.py`), lo stato della traduzione (sincronizzato, in esecuzione, in pausa, completato, errore) e il numero di righe.
- Passando il mouse su una riga si evidenzia il blocco collegato e viceversa; facendo clic sulla riga si seleziona il blocco.
- Durante l'esecuzione la riga attiva mostra un'etichetta (`in esecuzione`, `verifica`, `chiamata`, `definizione`, `errore`).
- La scheda `Blocco ↔ Python` riassume in ogni istante quale blocco corrisponde a quale riga.
- La console di esecuzione elenca i passi già compiuti con numero di passo, messaggio e riga Python; la barra inferiore mostra l'avanzamento.
- Il codice mostrato è Python valido: indentazione di 4 spazi, `pass` nelle strutture vuote, `for _ in range(n):`, `if`/`while` con `and`/`or`/`not`, `def passo():` e chiamate `passo()`.
- Il pannello si nasconde e si riapre con l'icona occhio in alto (o `P`): è l'unico segnale. Quando è nascosto diventa `inert` e non è raggiungibile da tastiera. La preferenza è salvata.

---

## Interfaccia e accessibilità

- **Pannelli ridimensionabili** – le maniglie tra i pannelli si trascinano col mouse o si regolano da tastiera (`←`/`→`, `Shift` per passi da 32 px, `Home`/`End`, `Invio` per ripristinare). Doppio clic ripristina la larghezza predefinita. La scena non scende mai sotto i 430 px; le larghezze sono salvate.
- **Testo regolabile** – pulsanti `A−`/`A+` in alto o tasti `−`/`+` (`=`): cinque livelli dal 90% al 130%, salvati.
- **Scorciatoie globali** – vedi la guida (`?` in alto a destra). I tasti singoli sono ignorati mentre si scrive in campi di testo o menu.
- **Tastiera** – ogni blocco è focalizzabile: `Invio`/`Spazio` seleziona, `Canc`/`Backspace` elimina (come trascinarlo sul cestino), `Alt`+`↑`/`↓` sposta. Le finestre sono dialoghi modali con focus e chiusura con `Esc`.
- **Drag touch** – su touch il trascinamento parte dal corpo del blocco; lo scorrimento avviene dalle zone vuote.
- **Layout** – a tre colonne su desktop; sotto i 1080 px i pannelli si impilano in una colonna scorrevole e le maniglie scompaiono; il layout regge fino a 390 px di larghezza.

### Scorciatoie da tastiera

| Tasti | Azione |
| --- | --- |
| `Ctrl`/`⌘` + `Invio` | Esegui, metti in pausa o riprendi |
| `P` | Mostra o nascondi il pannello Python |
| `Esc` | Chiude la finestra attiva, il riepilogo di missione o annulla un trascinamento |
| `+` o `=` / `−` o `_` | Ingrandisce / riduce il testo |
| `Alt` + `↑` / `↓` | Sposta su / giù il blocco selezionato |
| `Canc` / `Backspace` | Elimina il blocco selezionato (come trascinarlo sul cestino) |

---

## Livelli: file e editor

I livelli vivono in `public/levels.json` e vengono letti a **runtime** (nessuna ricompilazione): il validatore controlla struttura, id univoci, strumenti, condizioni, celle di griglia, start e soluzioni di riferimento (3★). Se il file non è raggiungibile o non è valido, la copia predefinita viene usata e l'errore viene segnalato.

La **Modalità docente** (dalla mappa o dalla guida) apre l'**editor** integrato:

- **Guida all'apertura** – il riquadro «Come si usa l'editor» riassume in 4 passi numerati come scegliere un settore, modificare testi e dati, usare la griglia e provare/salvare. Si chiude con «Ho capito» o la ✕, si riapre con il pulsante **Guida** e, con «Non mostrare più», non ricompare più (`lumen-editor-guide-v1`).
- **Elenco settori** – a sinistra, ogni settore mostra numero, nome e mondo; i pulsanti con testo **Nuovo settore**, **Duplica**, **Su**, **Giù**, **Elimina** (con conferma «Confermi?»).
- **Scheda Settore** – testi e dati: nome, mondo, capitolo, riassunto, obiettivo, riga di diario, concetto, strumenti, condizioni, `par`/`par2`, difficoltà, sfida. La scheda **Storia** modifica titolo, epilogo, mondi e loro card.
- **Griglia** – tre modalità chiare e colorate: **Piattaforma** (azzurro), **Fari** (ambra), **Partenza** (verde); una frase spiega sempre cosa fa il clic. La griglia cresce da sola cliccando una cella.
- **Anteprima** – la scena vive dentro il proprio riquadro e «Prova soluzione» mostra esito, blocchi, passi e stelle.
- **File** – «Scarica copia» (copia di `levels.json`), «Importa file», «Salva su file» (dove il browser lo consente), «Ripristina» (due clic di conferma). Ogni modifica è già salvata in questo browser come **bozza locale** (`lumen-levels-draft-v1`, indicatore «salvato qui»), applicata subito al gioco e ritrovata al ricaricamento.
- **Chiusura** – pulsante **Chiudi ✕** sempre visibile (su schermi stretti è il primo in alto), tasto `Esc` o clic sullo sfondo.

---

## Salvataggi

Tutto vive in `localStorage`, chiave `lumen-save-v1` (versione 2):

- `levelIndex` – settore corrente;
- `programs` – bozza del programma per ogni settore;
- `progress` – stelle, record di blocchi e completamento per settore;
- `settings` – larghezza dei pannelli, testo, velocità e visibilità del pannello Python;
- `teacherMode`, `seenWorlds`, `tutorialDone`.

Gli stati v1 vengono migrati (`unlockAll` → `teacherMode`). Lo stato dell'esecuzione, i modali, il blocco selezionato, i toast e lo snapshot di «Annulla» non vengono salvati. Al caricamento i dati vengono normalizzati e **letti in modo difensivo**: larghezze entro i limiti, scala testo e velocità tra i valori ammessi, settore entro i 33, programmi ricostruiti blocco per blocco (tipi sconosciuti scartati, id duplicati rigenerati, ripetizioni 1–10, condizioni non valide sostituite, figli di blocchi non contenitore ignorati). Un salvataggio illeggibile non impedisce l'avvio; se la **bozza dell'editor** è invalida compare un avviso con **«Ricomincia»**, che cancella bozza e progressi locali e ricarica i livelli originali. I dati restano sul dispositivo, non vengono inviati da nessuna parte.

---

## Architettura

```text
src/
  main.tsx              punto di ingresso (React 19 + StrictMode); bootstrap dei livelli
  App.tsx               layout, ridimensionamento, timer di esecuzione, scorciatoie, toast
  styles.css            CSS scritto a mano (tema spaziale, animazioni, responsive)
  components/
    TopBar.tsx          settore, mondo, stelle, toggle Python (icona occhio), mappa, guida
    BlocksPanel.tsx     programma, palette trascinabile, cestino unico (svuota / trascina per eliminare), obiettivo e concetto (fold)
    BlockDrag.tsx       trascinamento unificato palette→programma, blocco→programma e blocco→cestino, ghost, drop indicator
    ProgramEditor.tsx   albero dei blocchi, capsula condizione, indicatore di rilascio (senza pulsanti per blocco)
    Guide.tsx           guida interattiva del settore 01 (spotlight, passi, celebrazione)
    Stage.tsx           viewport, HUD, card di mondo, overlay di completamento, epilogo, trasporto
    Scene.tsx           scena SVG animata (piattaforma isometrica, fari, sonda, pianeta, stelle)
    PythonPanel.tsx     codice Python, tokenizzazione, mappa blocco↔riga, console
    Resizer.tsx         maniglia accessibile per ridimensionare i pannelli
    LevelPicker.tsx     mappa dei 33 settori in 5 mondi + dettaglio del settore selezionato
    LevelEditor.tsx     editor dei settori (Modalità docente)
    HelpModal.tsx       guida rapida, blocchi/sensori, scorciatoie
    Icons.tsx           icone SVG
  game/
    types.ts            tipi di dominio (blocchi, livelli, programmi, storia)
    blocks.ts           operazioni immutabili sull'albero (aggiungi, sposta, modifica, conta)
    python.ts           generazione del Python, righe sintetiche, mappa blocco→riga, tokenizer
    engine.ts           simulatore puro: traccia di frame precalcolata, condizioni, stelle
    levels.ts           loader/validatore runtime, registry live, fallback, serializzazione
    draft.ts            bozza locale dell'editor (salvataggio e import/export)
    store.ts            stato Zustand + persistenza + regole di gioco
    *.test.ts            test Vitest (motore, blocchi, Python, livelli, store, bozza)
```

### Motore di esecuzione

- `simulate(level, program)` è una funzione pura: esegue il programma una volta e restituisce una **traccia precalcolata** di frame (`start`, azioni `move`/`turn`/`light`, `check` delle condizioni, `def`, `call`, poi `success`/`incomplete`/`error`, con `probe`, `lit`, `blockId`, `line`, `step`, `message`, `tone`).
- Riproduzione, pausa, passo singolo, evidenziazione di blocco e riga e console leggono **solo** i frame: il motore non viene mai rieseguito durante l'animazione.
- `step` conta solo le azioni; le condizioni e gli eventi di struttura non consumano passi. La pausa e il passo singolo funzionano su qualunque frame.
- Limiti di sicurezza: 400 azioni, 4000 operazioni, ricorsione massima 40. Un `avanti()` verso una cella inesistente è un errore fatale; `accendi()` senza faro o su un faro già acceso consuma un passo e produce un avviso, senza interrompere il programma.
- Condizioni: `su_faro()` è vero solo se sotto la sonda c'è un faro **spento**; `davanti_libero()` è vero se la cella davanti esiste. Le negazioni sono `not_su_faro` e `not_davanti_libero`.
- `def passo():` registra la procedura quando viene incontrata: una chiamata prima della definizione è un errore, come in Python. È consentita una sola procedura per settore.
- `starsFor(level, program)` calcola 3★/2★/1★ in base al numero di blocchi; lo store la applica solo alle missioni riuscite.

### Store (Zustand 5)

Un unico store contiene stato persistito (settore, programmi, progressi, impostazioni, modalità docente, tutorial) e stato transitorio (frame, indice, playback, selezione, hover, modali, toast, snapshot per «Annulla»). Ogni modifica al programma azzera la traccia in corso; `insertBlockAt(kind, parentId, index)` inserisce un nuovo blocco in uno slot preciso, `deleteBlock` salva uno snapshot e `undoDelete` lo ripristina (qualsiasi altra modifica o il cambio settore lo invalidano). Le azioni principali sono coperte da test.

### Stack

React 19, TypeScript 5.8 (strict, `noUnusedLocals`), Vite 7, Zustand 5, Vitest 3. Nessuna libreria di DnD o di animazione: drag & drop con Pointer Events e calcolo degli slot via DOM, grafica in SVG e CSS.

---

## Test

```bash
npm test
```

La suite copre:

- `blocks.test.ts` – operazioni sull'albero dei blocchi (spostamenti, cicli, protezioni);
- `python.test.ts` – traduzione Python, righe sintetiche (`pass`), mappa blocco→riga, tokenizer;
- `engine.test.ts` – simulazione, condizioni, errori, limiti, stelle, tutte le soluzioni di riferimento;
- `levels.test.ts` – integrità dei 33 settori, ordine nei 5 mondi, validatore, fallback, serializzazione;
- `store.test.ts` – editing, inserimento in uno slot preciso (trascinamento dalla palette), eliminazione con «Annulla», avvio di tutti i settori, impostazioni, esecuzione/pausa/passo, salvataggio record, tutorial, persistenza, migrazione e lettura difensiva dei salvataggi corrotti;
- `draft.test.ts` – bozza locale dell'editor (salvataggio, validazione, export).

---

## Deploy statico

```bash
npm run build
# pubblica il contenuto di dist/ sul tuo hosting statico
```

Non servono variabili d'ambiente, redirect o funzioni server: `dist/index.html` e gli asset in `dist/assets/` bastano (più `dist/levels.json`).
