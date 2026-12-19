# Glossario IT — free-exercise-db

Terminologia **vincolante** per la traduzione italiana degli esercizi. Ogni
traduzione generata (manuale o assistita) deve rispettare questi termini per
garantire coerenza nel catalogo e nella ricerca.

## Convenzioni generali

- **Registro**: italiano standard, impersonale, stile istruzioni tecniche.
  Usare l'infinito o l'imperativo diretto ("Solleva", "Mantieni", "Riporta"),
  non il "tu"/"lei".
- **Istruzioni**: `translations.it.instructions` è una riscrittura clinica
  indipendente (non una traduzione 1:1 dei passi inglesi). Rivolgersi al
  paziente con l'imperativo ("Sdraiati supino", "Mantieni 20-30 secondi"),
  indicare la posizione di partenza, il movimento, il dosaggio tipico e, se
  utile, il criterio di sicurezza (es. "interrompi se compaiono formicolii").
- **Descrizione**: `translations.it.description` è una sola frase con scopo
  clinico e indicazioni principali (es. "Rinforzo dei rotatori esterni…;
  indicato nella tendinopatia della cuffia dei rotatori").
- **Nomi esercizio**: usare il nome comune italiano quando esiste
  (es. *Clamshell → Conchiglia (clamshell) in decubito laterale*); il nome descrive il movimento e la posizione, così che il fisioterapista lo trovi cercando il gesto o il distretto; mantenere
  invariati i nomi propri di attrezzi/prodotti e le sigle (es. *EZ*, *TKE*).
- **Unità**: mantenere le unità originali; non convertire libre/pollici.
- **Niente inglese residuo**, salvo termini entrati nell'uso tecnico
  (es. *core*, *stretching*, *jerk*, *snatch*).

## Muscoli (`primaryMuscles` / `secondaryMuscles`)

| EN | IT |
|---|---|
| abdominals | addominali |
| abductors | abduttori |
| adductors | adduttori |
| biceps | bicipiti |
| calves | polpacci |
| chest | pettorali |
| forearms | avambracci |
| glutes | glutei |
| hamstrings | femorali |
| lats | dorsali / gran dorsale |
| lower back | lombari |
| middle back | dorsali medi |
| neck | collo |
| quadriceps | quadricipiti |
| shoulders | spalle / deltoidi |
| traps | trapezi |
| triceps | tricipiti |

## Attrezzatura (`equipment`)

| EN | IT |
|---|---|
| body only | a corpo libero |
| barbell | bilanciere |
| dumbbell | manubri |
| cable | cavi |
| machine | macchina |
| kettlebells | kettlebell |
| bands | elastici |
| medicine ball | palla medica |
| exercise ball | fitball / palla svizzera |
| foam roll | foam roller |
| e-z curl bar | bilanciere EZ |
| other | altro |
| (null) | (nessuna) |

## Livello (`level`) / Meccanica (`mechanic`) / Forza (`force`)

| EN | IT |
|---|---|
| beginner / intermediate / expert | principiante / intermedio / avanzato |
| compound / isolation | multiarticolare / monoarticolare |
| push / pull / static | spinta / trazione / statica |
| (null) | (nessuna) |

## Azioni ricorrenti (verbi)

| EN | IT |
|---|---|
| Begin / Start | Inizia / Parti |
| Extend | Estendi / Distendi |
| Flex | Fletti |
| Bend | Piega |
| Lower / Raise | Abbassa / Solleva |
| Press / Push | Spingi |
| Pull | Tira |
| Rotate | Ruota |
| Squeeze / Contract | Contrai |
| Release / Relax | Rilascia |
| Hold | Mantieni |
| Lift | Solleva |
| Return to the starting position | Riporta alla posizione di partenza |
| Repeat | Ripeti |
| Reverse the motion | Inverti il movimento |
| Straighten the arm/leg | Distendi il braccio/la gamba |
| Keep the elbows close to the torso | Mantieni i gomiti vicini al busto |
| Range of motion | range di movimento |
| Keep your back straight | Mantieni la schiena dritta |
| Engage your core | Attiva il core |
| Slowly / Controlled | Lentamente / in modo controllato |

## Tag fisioterapia (`physiotherapy.tags`)

Tag di contesto clinico, in italiano, minuscoli. Usare un sottoinsieme di:

`ginocchio`, `anca`, `caviglia`, `piede`, `spalla`, `gomito`, `polso`, `mano`,
`collo`, `schiena`, `lombare`, `core`, `equilibrio`, `propriocezione`,
`mobilita`, `allungamento`, `forza`, `stabilizzazione`, `riabilitazione-post-operatoria`,
`postura`, `respirazione`, `deambulazione`, `controllo-motorio`, `catena-cinetica`,
`isometria`, `eccentrica`, `concentrica`, `bassa-intensita`, `carico-progressivo`.

## Classificazione `physiotherapy.suitable`

Impostare `true` quando l'esercizio è utilizzabile in ambito riabilitativo
(es. mobilizzazione, rinforzo terapeutico, propriocettiva, allungamento,
controllo motorio, recupero funzionale). Impostare `false` per esercizi
puramente di performance/fitness (es. massimali olimpici, powerlifting
competitivo, plyometriche di alto impatto, bodybuilding isolato).

In caso di dubbio: privilegiare la prudenza (`false`) e segnalare con il tag
`review`.

## Classificazione fisioterapica (`physiotherapy`)

| Campo | Valori |
|---|---|
| `regions` (distretto) | cervicale, spalla, gomito, polso-mano, dorsale, lombare, core, anca, ginocchio, caviglia-piede |
| `goals` (obiettivo) | mobilita, allungamento, rinforzo, controllo-motorio, equilibrio, rilascio-miofasciale, neurodinamica, respirazione, aerobico, pliometria |
| `position` (posizione del paziente) | supino, prono, decubito-laterale, seduto, in-piedi, quadrupedia, in-ginocchio |
| tag aggiuntivi | con-operatore, pnf, ritorno-sport |
