# Piano pilota di correzione retributiva

Gli scenari del report mostrano che nessuna correzione retributiva è sicura di ripagarsi con la sola retention: la
risposta dipende dall'entità dell'effetto della retribuzione e da quanto costa davvero una sostituzione. Un pilota
lo stabilisce per la vostra organizzazione, **se è disegnato per farlo**. Una correzione data ad alcuni e poi
confrontata con tutti gli altri non risponde a nulla: la sezione 4 del report mostra come questi confronti ingannano.

## 1. La decisione che il pilota informa

| | |
|---|---|
| Gruppo | [es. sotto 0,92 della fascia, contratti a tempo determinato] |
| Persone ammissibili | [n] |
| Correzione | [a 0,92 / 0,95 del punto medio di fascia] |
| Costo annuo se estesa a tutti gli ammissibili | [EUR] |
| Costo di sostituzione di pareggio dagli scenari | [x% della retribuzione] |
| Costo di sostituzione secondo il controllo di gestione | [y% della retribuzione] |
| Decisione dopo il pilota | Estendere / fermare / cambiare l'obiettivo |

## 2. Disegno: partenza scaglionata estratta a sorte

Tutti gli ammissibili ricevono la correzione; l'ordine si estrae a sorte, per team, così i team ancora in attesa
fanno da confronto.

| Ondata | Team | Correzione dal | Estratti il |
|---|---|---|---|
| 1 | [metà dei team, estratti a sorte] | [data] | [data, testimone] |
| 2 | [gli altri] | [data + 6 mesi] | |

Perché per team e non per persona: nei team si parla, e un aumento a un collega e non a un altro cambia come si
sentono entrambi. Perché alla fine tutti: la correzione è giustificata comunque dalla parità retributiva (Direttiva
(UE) 2023/970); il pilota decide solo l'ordine.

## 3. Che cosa si misura

| Misura | Definizione | Lettura a |
|---|---|---|
| Dimissioni | Uscite volontarie per mese-persona, ondata 1 contro ondata 2, nei sei mesi prima dell'avvio dell'ondata 2 | Mese 6 |
| Placebo | Lo stesso confronto nei sei mesi **prima** dell'avvio dell'ondata 1; non deve mostrare nulla | Mese 0 |
| Costo | Aumenti pagati | Ogni mese |

Il confronto è il rapporto tra i tassi di dimissione delle due ondate, dopo rispetto a prima (differenza nelle
differenze), con un intervallo bootstrap per team, come nella sezione 4 del report.

## 4. Che cosa vale come risposta

Da scrivere prima dell'estrazione.

| Se l'effetto è | Allora |
|---|---|
| Almeno [z]% di dimissioni in meno (l'effetto a cui la correzione va in pari al costo di sostituzione del controllo di gestione) | Estendere |
| Minore, con intervallo che include lo zero | Correggere per ragioni di parità retributiva, non come misura di retention; smettere di contarla come tale |
| Il placebo mostra una differenza | Le ondate non erano confrontabili; non leggere il risultato |

**Verifica della potenza prima di partire.** Un rapporto tra tassi si giudica sul numero di dimissioni, non di
persone. Per distinguere un taglio del 25% da nessun effetto con potenza dell'80% al 5%, le due ondate devono
contare insieme circa 380 dimissioni; per un dimezzamento, circa 65. Con [n] persone e [r] dimissioni l'anno, sei
mesi ne danno circa [n × r / 2]. Se sono molte meno, ditelo in anticipo: il pilota potrà solo mostrare se l'effetto è
grande, e la decisione poggerà sulla parità retributiva e sugli scenari più che sul pilota.

## 5. Approvazioni

| Ruolo | Nome | Data |
|---|---|---|
| Responsabile reward | | |
| Controllo di gestione | | |
| Direttore HR | | |
| Rappresentanze dei lavoratori informate | | |
