# Richiesta di dati all'HRIS

**A:** [team HRIS / paghe]
**Da:** [nome, ruolo]
**Data:** [data]
**Oggetto:** Estrazione dipendenti per la people review trimestrale, al [fine trimestre]

Vi chiediamo una riga per ogni persona in forza in qualsiasi momento tra il **[data inizio]** e il **[data fine]**,
comprese le persone uscite nel periodo, in formato CSV.

## Campi

| Colonna | Definizione | Perché serve |
|---|---|---|
| `employee_id` | Pseudonimo, stabile tra un'estrazione e l'altra | Seguire le persone tra i trimestri |
| `hire_date` | Primo giorno del rapporto in corso | Anzianità; ingresso ritardato nell'analisi di sopravvivenza |
| `exit_date` | Ultimo giorno di lavoro, vuoto se ancora in forza | Turnover |
| `exit_type` | Volontaria (dimissioni) / involontaria (licenziamento, scadenza del termine, pensionamento) | Volontario e involontario si riportano separati |
| `exit_reason` | Come registrato all'uscita; "non registrato" se manca | La quota mancante si riporta, non si nasconde |
| `country`, `department`, `job_level` | Alla data di fine o all'uscita | Dove si concentra il turnover; categorie del divario retributivo |
| `gender` | Come registrato; compreso "non registrato" | Divario retributivo (Direttiva (UE) 2023/970, art. 9); audit di equità del modello |
| `age_band` | Under 30 / 30-44 / 45 e oltre | Audit di equità del modello (non la data di nascita) |
| `contract_type` | Tempo indeterminato / determinato | Segnale di rischio |
| `work_model` | In sede / ibrido / da remoto | Segnale di rischio |
| `fte` | FTE contrattuale | Retribuzione riportata al tempo pieno |
| `base_salary` | RAL a tempo pieno, in EUR | Posizionamento retributivo; divario |
| `salary_band_mid` | Punto medio della fascia della persona | Compa-ratio |
| `months_since_promotion` | Mesi dall'ultimo cambio di livello | Segnale di rischio |
| `performance_rating` | Ultima valutazione, sulla scala aziendale | Turnover di persone ad alto rendimento |
| `engagement_score` | Ultimo punteggio della survey, se collegato con chiave riservata | Segnale di rischio; aggregato, mai mostrato per persona |

**Date di riferimento.** Retribuzione, valutazione, engagement e promozioni devono essere i valori **alla data in cui
il modello calcola il rischio**, non quelli di oggi. Una valutazione data dopo le dimissioni porta l'esito dentro il
predittore.

## Cosa **non** serve

Nomi, contatti, indirizzi, codici fiscali, dati bancari, assenze o dati sanitari, procedimenti disciplinari, commenti
liberi.

## Trattamento

Conservati in [luogo], accesso limitato a [ruoli], usati solo per la people review, cancellati dopo [periodo, come da
registro dei trattamenti, riferimento [rif]]. I risultati si riportano per gruppi di almeno [10] persone.
