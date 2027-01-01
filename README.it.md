# LUMEN · Mission Control

[English](README.md) · **Italiano**

Gioco web di programmazione a blocchi per gli istituti professionali e tecnici, ambientato nello spazio: la sonda **L-07** deve riaccendere i fari di **33 settori** in **5 mondi** e gli studenti compongono il programma trascinando blocchi, vedendo riga per riga il **Python equivalente** che nasce dai blocchi.

Il pannello Python è **solo in lettura**: non si modifica il codice, si modifica il programma. La traduzione è sempre sincronizzata e l'evidenziazione è incrociata (blocco ↔ riga). Il gioco è completamente **bilingue italiano / inglese**, con cambio lingua in qualsiasi momento dalle bandierine nella barra in alto.

Nessun backend, nessun account: l'applicazione è un sito statico e salva progressi, bozze e preferenze nel `localStorage` del dispositivo.

**Gioca online: [https://g-petti.github.io/lumen/](https://g-petti.github.io/lumen/)**

![LUMEN: blocchi, scena spaziale e pannello Python sincronizzato](docs/screenshot-it.png)

---

## In breve

- **33 settori, 5 mondi, 99 stelle**: missioni brevi che introducono sequenze, cicli, condizioni e procedure un passo alla volta, più **10 rompicapi Brutale** per chi vuole una vera sfida.
- **Blocchi ↔ Python sempre sincronizzati**: il codice Python è generato dai blocchi a ogni modifica, con una console che racconta ogni passo e una mappa che collega ogni blocco alla sua riga.
- **Primo settore guidato**: una guida interattiva legge il programma reale e accompagna lo studente alla prima vittoria.
- **Bilingue italiano / inglese**: interfaccia, blocchi, Python generato, suggerimenti, messaggi del motore, storia e tutti i 33 settori sono tradotti; si sceglie la lingua dalle due bandierine tonde.
- **Modalità docente con editor dei settori integrato**: creare, duplicare, modificare e provare settori, importare/esportare `levels.json`, con le modifiche salvate in una bozza locale.
- **Accessibile e responsive**: pannelli ridimensionabili, testo regolabile, scorciatoie da tastiera, trascinamento con mouse e touch, utilizzabile fino a 360 px di larghezza.
- **Statico e privato**: nessun server, nessun tracciamento; tutto gira nel browser.

---

## Come si gioca

1. **Componi** – **trascina** un blocco dalla palette e rilascialo nel programma: una linea luminosa mostra il punto esatto in cui verrà inserito (in cima, tra due blocchi, in fondo o dentro Ripeti, Se, Finché e Procedura). In alternativa, tocca un blocco della palette per aggiungerlo in fondo. Per spostare un blocco del programma trascinalo afferrandolo in **qualsiasi punto** (non solo dalla maniglia), anche dentro o fuori dai contenitori; i menu interni (numero di ripetizioni, capsula della condizione) non avviano il trascinamento. **Non ci sono pulsanti accanto ai blocchi**: per eliminare un blocco trascinalo sul **cestino unico in alto**; l'intestazione resta agganciata in alto durante il trascinamento, il cestino si illumina di rosso e mostra «Rilascia per eliminare» quando il blocco è sopra. Dopo un'eliminazione il messaggio in basso offre **Annulla**. Un clic sul cestino a riposo svuota il programma, con conferma; trascinare un blocco della palette sul cestino non fa nulla. Funziona con mouse e touch; rilasciare fuori dal programma annulla il trascinamento.
2. **Esegui** – `Esegui` avvia l'animazione, `Passo` esegue un'istruzione alla volta, `Azzera` riporta la sonda alla posizione iniziale. Si può scegliere la velocità (0,5×, 1×, 2×) e mettere in pausa in qualsiasi momento.
3. **Osserva e ottimizza** – durante l'esecuzione il blocco attivo e la riga Python corrispondente si illuminano insieme; la console di esecuzione racconta ogni passo. Meno blocchi si usano, più stelle si conquistano.

**Condizioni a capsula** – Nei blocchi `Se` e `Finché` la condizione non è una frase da selezionare intera: è una capsula di due parole brevi. La prima dice cosa guarda la sonda (`davanti` o `il faro`), la seconda cosa deve risultare (`libero`/`bloccato` per davanti, `c’è`/`non c’è` per il faro). Diventano menu solo le parole che in quel settore possono cambiare; le altre restano testo fisso. I nomi interni non cambiano mai, quindi i programmi salvati funzionano in entrambe le lingue.

### Guida interattiva del primo settore

Il settore **01 Primo contatto** è accompagnato da una guida passo passo che legge lo stato reale del programma:

1. evidenzia *Avanti* nella palette e il programma vuoto;
2. dopo il primo blocco chiede *Accendi*, poi di nuovo *Avanti* e *Accendi*;
3. quando la sequenza è completa indica **Esegui**;
4. alla prima vittoria compare un riepilogo che spiega come si guadagnano le stelle.

La guida avanza da sola quando il programma corrisponde, segnala i blocchi in più da togliere e non blocca mai l'interfaccia. Si può chiudere con la ✕ («Salta») e riaprire dalla guida in alto a destra con **«Rivedi la guida del settore 01»** (in inglese «Review the guide for sector 01»), che riazzera solo il primo settore. Una volta completata o saltata non ricompare da sola (`tutorialDone` è salvato).

### Stelle e avanzamento

- 3★ se il programma richiede al massimo `par` blocchi, 2★ fino a `par2`, 1★ per qualsiasi soluzione funzionante.
- Le stelle tengono il risultato migliore; il record di blocchi è il minimo.
- **Tutti i settori sono sempre giocabili**: nessun lucchetto, nessuna catena «completa il precedente».
- Quando il programma fallisce, un riquadro di diagnosi spiega cosa non va nella lingua attiva e offre un suggerimento; se il programma è incompleto lo dice, invece di mostrare un esito fuorviante.

### I 33 settori in 5 mondi

| Mondo | Capitolo | Settori |
| --- | --- | --- |
| 1 · Orbita bassa | Sequenza | 01 Primo contatto · 02 Curva di rotta · 03 Bussola · 04 Scala di luce · 05 Il circuito cieco · 06 Lo scarabeo di luce |
| 2 · Cintura di asteroidi | Cicli | 07 Pioggia di meteore · 08 Vento solare · 09 Anello di luce · 10 Doppia orbita · 11 La rosa dei quattro venti · 12 L'ingranaggio a due tempi |
| 3 · Orbite instabili | Sensori e decisioni | 13 Fari a sorpresa · 14 Bordo instabile · 15 Fermati al faro · 16 Faro cieco · 17 Il faro memoria · 18 Il pettine del dragone |
| 4 · Spazio profondo | Procedure | 19 Modulo orbitale · 20 Rastrello orbitale · 21 Giostra di luce · 22 Chiamata di ritorno · 23 L'eco della procedura · 24 La greca di Ettore |
| 5 · Orizzonte di luce | Sfide di trasferimento | 25 Spirale · 26 Soglia · 27 Alba su Marte · 28 La doppia scalinata · 29 La spirale di Ettore · 30 Il serpentone · 31 L'orologio a tre anelli · 32 Il ricamo di L-07 · 33 Anello finale |

Ogni settore ha: id, mondo, nome, capitolo, riassunto, obiettivo, riga di diario, concetto chiave (con esempio Python opzionale), strumenti, condizioni, griglia (piattaforma/fari/partenza), soglie `par`/`par2`, **difficoltà** (`1` Base · `2` Media · `3` Tosta · `4` Brutale), sfida e una soluzione di riferimento (usata dai test).

La **difficoltà** è mostrata sulla mappa come quattro rombi (pieni fino al livello), con l'etichetta nella scheda del settore selezionato e nella scheda dell'obiettivo in gioco (`title`/`aria-label` accessibili); le card **Brutale** portano anche un'etichetta ben visibile. Se un vecchio JSON o una bozza non hanno il campo, il validatore applica un default per mondo (1→Base, 2–3→Media, 4–5→Tosta).

Ogni mondo offre **almeno due settori Brutale**, in fondo al capitolo dopo gli strumenti: *Il circuito cieco* e *Lo scarabeo di luce* (Sequenza), *La rosa dei quattro venti* e *L'ingranaggio a due tempi* (Cicli), *Il faro memoria* e *Il pettine del dragone* (Sensori), *L'eco della procedura* e *La greca di Ettore* (Procedure), *L'orologio a tre anelli* e *Il ricamo di L-07* (Sfide). Sono rompicapi in cui la soluzione di riferimento dà 3★, ma una soluzione corretta ma non ottimale prende comunque 1★ o 2★. Nel Mondo 5, prima dell'*Anello finale* (che resta l'ultimo settore e il finale della storia), ci sono quattro Brutale — **La spirale di Ettore**, **Il serpentone**, **L'orologio a tre anelli** e **Il ricamo di L-07** — preceduti da **La doppia scalinata** (Tosta).

### Mappa dei settori

![LUMEN: mappa dei settori con mondi, settori e scheda del settore selezionato](docs/map-it.png)

La mappa (si apre dal nome del settore nella barra in alto) elenca tutti i 33 settori raggruppati per mondo, mostra le stelle ottenute, la difficoltà e l'etichetta Brutale, e presenta la riga di diario e il riassunto del settore selezionato. La **Modalità docente** si attiva dal fondo della mappa.

---

## Lingue (italiano / inglese)

- **Selettore a bandierine** – due bandierine tonde disegnate a mano in SVG (Italia e Regno Unito) nella barra in alto, accanto ai pulsanti `A−`/`A+`. La lingua attiva ha un anello luminoso ambra; i tooltip e le etichette accessibili dicono «Italiano» e «English» («Lingua attuale: …» / «Passa a …» nella lingua attiva). Il gruppo resta ordinato anche su telefoni stretti fino a 360 px.
- **Primo avvio** – italiano se la lingua preferita del browser è l'italiano; **inglese per tutte le altre lingue del browser**. Da lì in poi vale la scelta salvata, come per le altre impostazioni.
- **Cambio lingua** – aggiorna `<html lang>`, il titolo della scheda e la meta description. Programma, stelle e progressi restano; viene azzerata solo l'ultima esecuzione (tracciato, esito nella scena, riquadro di diagnosi o completamento, console), così non resta a schermo nessun messaggio nella vecchia lingua.
- **Tutto ciò che si vede è tradotto** – barra, palette, nomi dei blocchi, capsule delle condizioni, Python generato e console, guida interattiva, guida rapida (`?`), mappa dei settori, scena/HUD, scheda di completamento, messaggi di errore del motore, suggerimenti, stati del pannello Python, editor e avvisi.
- **Blocchi e Python in inglese**:

| Concetto | Italiano | Inglese | Python (IT) | Python (EN) |
| --- | --- | --- | --- | --- |
| Muovi | Avanti | Forward | `avanti()` | `forward()` |
| Accendi | Accendi | Light | `accendi()` | `light()` |
| Gira | Gira a destra / sinistra | Turn right / Turn left | `gira_a_destra()` / `gira_a_sinistra()` | `turn_right()` / `turn_left()` |
| Ciclo | Ripeti | Repeat | `for _ in range(n):` | `for _ in range(n):` |
| Condizione | Se / Finché | If / While | `if …:` / `while …:` | `if …:` / `while …:` |
| Procedura | Procedura / Passo | Procedure / Call | `def passo():` / `passo()` | `def step():` / `step()` |
| Sensori | il faro c’è / davanti libero | beacon on / ahead clear | `su_faro()` / `davanti_libero()` | `on_beacon()` / `ahead_clear()` |
| Negazioni | il faro non c’è / davanti bloccato | beacon off / ahead blocked | `not su_faro()` / `not davanti_libero()` | `not on_beacon()` / `not ahead_clear()` |

  I nomi interni (`avanti`, `su_faro`, `s01-primo-contatto`, …) non cambiano: programmi e stelle salvati in una lingua funzionano anche nell'altra. Il tokenizer Python e il parser usato dai test riconoscono i nomi di entrambe le lingue.

- **Contenuti dei settori** – i dati italiani di riferimento stanno in `public/levels.json`; la traduzione inglese vive in un file separato, `public/levels.en.json` (nomi, obiettivi, riassunti, righe di diario, concetti ed esempi Python, mondi, titolo della storia ed epilogo). I testi inglesi si applicano **al momento della visualizzazione**: un campo viene tradotto solo finché il testo italiano corrente è ancora quello ufficiale. Se un docente modifica un settore, la vista inglese mostra il testo modificato così com'è scritto; i campi non modificati di quel settore ricevono comunque la traduzione inglese. I settori nuovi o personalizzati restano nella lingua in cui sono stati scritti.
- **Caricamento** – `levels.json` e `levels.en.json` vengono letti a runtime; se il file inglese non è raggiungibile o non è valido, l'app avvisa e usa la copia inglese inclusa nel bundle (oppure l'italiano per i settori assenti da un overlay parziale).

Il README inglese è [README.md](README.md). I due file non mescolano le lingue: ogni lingua ha la propria pagina e le proprie schermate.

---

## Il pannello Python

- È **generato** dai blocchi a ogni modifica: nessun editor, nessuna conversione inversa, nessun `textarea` o `contenteditable`.
- Mostra il nome del file (`missione_01.py` in italiano, `mission_01.py` in inglese), lo stato della traduzione (sincronizzato, in esecuzione, in pausa, completato, errore, incompleto, in attesa) e il numero di righe.
- Passando il mouse su una riga si evidenzia il blocco collegato e viceversa; facendo clic sulla riga si seleziona il blocco.
- Durante l'esecuzione la riga attiva mostra un'etichetta (`in esecuzione`, `verifica`, `chiamata`, `definizione`, `errore`).
- La scheda `Blocco ↔ Python` riassume in ogni istante quale blocco corrisponde a quale riga.
- La console di esecuzione elenca i passi già compiuti con numero di passo, messaggio e riga Python; la barra inferiore mostra l'avanzamento.
- Il codice mostrato è Python valido: indentazione di 4 spazi, `pass` nelle strutture vuote, `for _ in range(n):`, `if`/`while` con `and`/`or`/`not`, `def passo():` (italiano) o `def step():` (inglese) e relative chiamate.
- Il pannello si nasconde e si riapre con l'icona occhio in alto (o `P`). Quando è nascosto diventa `inert` e non è raggiungibile da tastiera. La preferenza è salvata.

---

## Interfaccia e accessibilità

- **Pannelli ridimensionabili** – le maniglie tra i pannelli si trascinano col mouse o si regolano da tastiera (`←`/`→`, `Shift` per passi da 32 px, `Home`/`End`, `Invio` per ripristinare). Doppio clic ripristina la larghezza predefinita. La scena non scende mai sotto i 430 px; le larghezze sono salvate.
- **Testo regolabile** – pulsanti `A−`/`A+` in alto o tasti `−`/`+` (`=`): cinque livelli dal 90% al 130%, salvati.
- **Scorciatoie globali** – vedi la guida rapida (`?` in alto a destra). I tasti singoli sono ignorati mentre si scrive in campi di testo o menu.
- **Tastiera** – ogni blocco è focalizzabile: `Invio`/`Spazio` seleziona, `Canc`/`Backspace` elimina (come trascinarlo sul cestino), `Alt`+`↑`/`↓` sposta. Le finestre sono dialoghi modali con focus e chiusura con `Esc`.
- **Drag touch** – su touch il trascinamento parte dal corpo del blocco; lo scorrimento avviene dalle zone vuote.
- **Layout** – a tre colonne su desktop; sotto i 1080 px i pannelli si impilano in una colonna scorrevole e le maniglie scompaiono; il layout regge fino a **360 px** di larghezza.

### Scorciatoie da tastiera

| Tasti | Azione |
| --- | --- |
| `Ctrl`/`⌘` + `Invio` | Esegui, metti in pausa o riprendi |
| `P` | Mostra o nascondi il pannello Python |
| `Esc` | Chiude la finestra attiva, il riepilogo di missione o annulla un trascinamento |
| `+` o `=` / `−` o `_` | Ingrandisce / riduce il testo |
| `Alt` + `↑` / `↓` | Sposta su / giù il blocco selezionato |
| `Canc` / `Backspace` | Elimina il blocco selezionato (come trascinarlo sul cestino) |

![LUMEN su telefono: layout impilato con le bandierine e la guida passo passo](docs/mobile-it.png)

---

## Storia: il Prof. Ettore Netto

La storia è presente nel menu mappa (in alto) e nel testo della card di ogni mondo: il Prof. **Ettore Netto** è un docente di informatica in un istituto professionale, e la Missione Alba parte per Marte. I diari di ogni settore compaiono nella mappa quando selezioni un settore. La card di ogni mondo viene mostrata **una sola volta**; l'epilogo compare alla prima vittoria dell'«Anello finale». L'ultima riga della storia è firmata «G.». In inglese il titolo è *Dawn Mission — Prof. Netto’s Diary*.

---

## Livelli: file e editor

I livelli vivono in `public/levels.json` e vengono letti a **runtime** (nessuna ricompilazione): il validatore controlla struttura, id univoci, strumenti, condizioni, celle di griglia, start e soluzioni di riferimento (3★). Se il file non è raggiungibile o non è valido, la copia predefinita viene usata e l'errore viene segnalato — i messaggi di validazione seguono la lingua attiva. `public/levels.en.json` è l'overlay inglese opzionale descritto sopra.

La **Modalità docente** (dalla mappa o dalla guida rapida) apre l'**editor** integrato:

- **Guida all'apertura** – il riquadro «Come si usa l'editor» riassume in 4 passi numerati come scegliere un settore, modificare testi e dati, usare la griglia e provare/salvare. Si chiude con «Ho capito» o la ✕, si riapre con il pulsante **Guida** e, con «Non mostrare più», non ricompare più (`lumen-editor-guide-v1`).
- **Elenco settori** – a sinistra, ogni settore mostra numero, nome e mondo; i pulsanti **Nuovo settore**, **Duplica**, **Su**, **Giù**, **Elimina** (con conferma «Confermi?»). I nuovi settori vengono creati nella lingua attiva.
- **Scheda Settore** – testi e dati: nome, mondo, capitolo, riassunto, obiettivo, riga di diario, concetto, strumenti, condizioni, `par`/`par2`, difficoltà, sfida. La scheda **Storia** modifica titolo, epilogo, mondi e loro card.
- **Griglia** – tre modalità chiare e colorate: **Piattaforma** (azzurro), **Fari** (ambra), **Partenza** (verde); una frase spiega sempre cosa fa il clic. La griglia cresce da sola cliccando una cella.
- **Anteprima** – la scena vive dentro il proprio riquadro e «Prova soluzione» mostra esito, blocchi, passi e stelle.
- **File** – «Scarica copia» (copia di `levels.json`), «Importa file», «Salva su file» (dove il browser lo consente), «Ripristina» (due clic di conferma). Ogni modifica è già salvata in questo browser come **bozza locale** (`lumen-levels-draft-v1`, indicatore «salvato qui»), applicata subito al gioco e ritrovata al ricaricamento.
- **Chiusura** – pulsante **Chiudi ✕** sempre visibile (su schermi stretti è il primo in alto), tasto `Esc` o clic sullo sfondo.

L'overlay inglese traduce solo i campi che coincidono ancora con il testo ufficiale italiano, quindi ciò che un docente scrive nell'editor viene mostrato così com'è in entrambe le lingue.

---

## Salvataggi

Tutto vive in `localStorage`, chiave `lumen-save-v1` (versione 2):

- `levelIndex` – settore corrente;
- `programs` – bozza del programma per ogni settore;
- `progress` – stelle, record di blocchi e completamento per settore;
- `settings` – larghezza dei pannelli, testo, velocità, visibilità del pannello Python e **lingua** (`it`/`en`);
- `teacherMode`, `seenWorlds`, `tutorialDone`, `tutorialCelebrated`.

Gli stati v1 vengono migrati (`unlockAll` → `teacherMode`). I salvataggi vecchi senza lingua restano in italiano; valori corrotti o mancanti vengono sostituiti in modo sicuro. Lo stato dell'esecuzione, i modali, il blocco selezionato, i toast e lo snapshot di «Annulla» non vengono salvati. Al caricamento i dati vengono normalizzati e **letti in modo difensivo**: larghezze entro i limiti, scala testo e velocità tra i valori ammessi, settore entro i 33, programmi ricostruiti blocco per blocco (tipi sconosciuti scartati, id duplicati rigenerati, ripetizioni 1–10, condizioni non valide sostituite, figli di blocchi non contenitore ignorati). Un salvataggio illeggibile non impedisce l'avvio; se la **bozza dell'editor** è invalida compare un avviso con **«Ricomincia»**, che cancella bozza e progressi locali e ricarica i livelli originali. I dati restano sul dispositivo, non vengono inviati da nessuna parte.

---

## Avvio locale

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

`dist/` è completamente statico e usa percorsi relativi (`base: './'`): può essere pubblicato su GitHub Pages, Netlify, un server scolastico o servito da qualsiasi web server.

I font (Space Grotesk e JetBrains Mono) sono caricati da Google Fonts; senza rete l'interfaccia usa i font di sistema.

---

## Test

```bash
npm test
```

La suite (Vitest) copre:

- `blocks.test.ts` – operazioni sull'albero dei blocchi (spostamenti, cicli, protezioni);
- `python.test.ts` – generazione del Python, righe sintetiche (`pass`), mappa blocco→riga, tokenizer;
- `engine.test.ts` – simulazione, condizioni, errori, limiti, stelle, tutte le soluzioni di riferimento dei 33 settori;
- `hints.test.ts` – motivi della diagnosi e scelta dei suggerimenti;
- `scroll.test.ts` – helper di scorrimento;
- `levels.test.ts` – integrità dei 33 settori, ordine nei 5 mondi, validatore, fallback, serializzazione;
- `i18n.test.ts` – parità di chiavi e segnaposto dei dizionari, rilevamento della lingua del browser, traduzione di blocchi/condizioni/Python in entrambe le lingue, simulazione e diagnosi in inglese, copertura di `levels.en.json` (tutti i 33 id, i mondi, la storia), regole di localizzazione (testi modificati dal docente e settori personalizzati), caricamento e fallback dell'overlay inglese, errori di validazione localizzati;
- `store.test.ts` – editing, inserimento in uno slot preciso (trascinamento dalla palette), eliminazione con «Annulla», avvio di tutti i settori, impostazioni, esecuzione/pausa/passo, salvataggio record, tutorial, cambio lingua (programma, stelle e progressi restano; runtime azzerato), persistenza, migrazione e lettura difensiva dei salvataggi corrotti;
- `draft.test.ts` – bozza locale dell'editor (salvataggio, validazione, export).

I test esistenti in italiano restano invariati dove possibile; il comportamento inglese è coperto da test dedicati.

---

## Architettura

```text
src/
  main.tsx              punto di ingresso (React 19 + StrictMode); bootstrap dei livelli
  App.tsx               layout, ridimensionamento, timer di esecuzione, scorciatoie, toast
  styles.css            CSS scritto a mano (tema spaziale, animazioni, responsive, bandierine)
  components/
    TopBar.tsx          settore, mondo, stelle, toggle Python (icona occhio), mappa, guida, bandierine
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
    HelpModal.tsx       guida rapida, blocchi/sensori, scorciatoie, per chi insegna
    Icons.tsx           icone SVG
  game/
    types.ts            tipi di dominio (blocchi, livelli, programmi, storia)
    blocks.ts           operazioni immutabili sull'albero + etichette di blocchi e condizioni nelle due lingue
    python.ts           generazione del Python, righe sintetiche, mappa blocco→riga, tokenizer
    engine.ts           simulatore puro: traccia di frame precalcolata, condizioni, stelle, diagnosi
    hints.ts            suggerimenti e motivi della diagnosi
    i18n.ts             i18n interno: dizionari it/en, t(), rilevamento lingua del browser
    scroll.ts           helper di scorrimento per editor e scena
    levels.ts           loader/validatore runtime, registry live, fallback, overlay inglese, localizzazione
    draft.ts            bozza locale dell'editor (salvataggio e import/export)
    store.ts            stato Zustand + persistenza + regole di gioco + azioni di lingua
    *.test.ts           test Vitest
  ../public/
    levels.json         livelli, mondi e storia in italiano (fonte di riferimento)
    levels.en.json      overlay inglese (nomi, testi, concetti, storia)
  ../docs/              schermate usate dai README
```

### Motore di esecuzione

- `simulate(level, program, lang)` è una funzione pura: esegue il programma una volta e restituisce una **traccia precalcolata** di frame (`start`, azioni `move`/`turn`/`light`, `check` delle condizioni, `def`, `call`, poi `success`/`incomplete`/`error`, con `probe`, `lit`, `blockId`, `line`, `step`, `message`, `tone`). `message` è generato nella lingua richiesta.
- Riproduzione, pausa, passo singolo, evidenziazione di blocco e riga e console leggono **solo** i frame: il motore non viene mai rieseguito durante l'animazione.
- `step` conta solo le azioni; le condizioni e gli eventi di struttura non consumano passi. La pausa e il passo singolo funzionano su qualunque frame.
- Limiti di sicurezza: 400 azioni, 4000 operazioni, ricorsione massima 40. Un `avanti()` verso una cella inesistente è un errore fatale; `accendi()` senza faro o su un faro già acceso consuma un passo e produce un avviso, senza interrompere il programma.
- Condizioni: `su_faro()` è vero solo se sotto la sonda c'è un faro **spento**; `davanti_libero()` è vero se la cella davanti esiste. Le negazioni sono `not_su_faro` e `not_davanti_libero` (in Python `not su_faro()`, `not davanti_libero()`; in inglese `not on_beacon()`, `not ahead_clear()`).
- `def passo():` (in inglese `def step():`) registra la procedura quando viene incontrata: una chiamata prima della definizione è un errore, come in Python. È consentita una sola procedura per settore.
- `starsFor(level, program)` calcola 3★/2★/1★ in base al numero di blocchi; lo store la applica solo alle missioni riuscite.
- `diagnoseRun(level, program, sim, lang)` spiega i fallimenti e i programmi incompleti nella lingua attiva e propone un suggerimento; cambiando lingua la diagnosi salvata viene azzerata.

### Store (Zustand 5)

Un unico store contiene stato persistito (settore, programmi, progressi, impostazioni, modalità docente, tutorial, lingua) e stato transitorio (frame, indice, playback, selezione, hover, modali, toast, snapshot per «Annulla»). Ogni modifica al programma azzera la traccia in corso; `insertBlockAt(kind, parentId, index)` inserisce un nuovo blocco in uno slot preciso, `deleteBlock` salva uno snapshot e `undoDelete` lo ripristina (qualsiasi altra modifica o il cambio settore lo invalidano). `setLanguage(lang)` salva la nuova lingua, azzera il runtime e aggiorna `<html lang>`, titolo e meta description. Le azioni principali sono coperte da test.

### Internazionalizzazione

`src/game/i18n.ts` è un piccolo strato interno senza librerie esterne: dizionari `it`/`en` affiancati (l'oggetto inglese è tipizzato `Record<DictKey, string>`, quindi una chiave mancante fa fallire la build TypeScript), una funzione `t(lang, key, params)` con segnaposto `{name}` e `detectLanguage()`, che guarda le lingue preferite del browser (italiano solo per `it*`, inglese per tutto il resto). L'hook `useI18n()` dello store restituisce la lingua corrente e un traduttore stabile. I livelli usano l'overlay separato `levels.en.json`, applicato al momento della visualizzazione da `localizeLevel`, `localizeWorld` e `localizeStory`.

### Stack

React 19, TypeScript 5.8 (strict, `noUnusedLocals`), Vite 7, Zustand 5, Vitest 3. Nessuna libreria di DnD o di animazione: drag & drop con Pointer Events e calcolo degli slot via DOM, grafica in SVG e CSS.

---

## Deploy statico

```bash
npm run build
# pubblica il contenuto di dist/ sul tuo hosting statico
```

Non servono variabili d'ambiente, redirect o funzioni server: `dist/index.html` e gli asset in `dist/assets/` bastano (più `dist/levels.json`, `dist/levels.en.json` e la favicon). Il repository include un workflow GitHub Actions (`.github/workflows/deploy.yml`) che a ogni push su `main` esegue i test, compila e pubblica su GitHub Pages.

---

## Crediti e licenza

- **LUMEN** è stato ideato e realizzato da **g-petti**.
- Font: **Space Grotesk** e **JetBrains Mono** da [Google Fonts](https://fonts.google.com/), usati con licenza SIL Open Font License; senza rete vengono usati i font di sistema.
- Nessuna libreria esterna di interfaccia, drag-and-drop, animazione o i18n: React, Zustand e Vite sono le uniche dipendenze.

Il codice e i contenuti di questo repository sono rilasciati con **GNU Affero General Public License v3.0 (AGPL-3.0)** — vedi [LICENSE](LICENSE) e [NOTICE](NOTICE).

In breve:

- chiunque, **aziende comprese**, può usare, copiare, modificare, ospitare e anche rivendere LUMEN;
- **la citazione dell'autore è obbligatoria**: ogni copia e ogni versione modificata devono mantenere l'avviso di copyright, il credito «LUMEN by g-petti» e un link al repository originale;
- se una versione modificata viene **distribuita o messa a disposizione attraverso la rete**, il suo codice sorgente completo deve essere pubblicato con la stessa licenza AGPL-3.0: le versioni modificate non possono diventare proprietarie;
- le modifiche tenute **private e mai condivise** non devono essere pubblicate.
