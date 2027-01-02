'use strict';
// Fag fra start. De kan rettes og slettes i appen. days: 0 = mandag, 6 = søndag. color: plads i COLORS i app.js.
const START_SUBJECTS = [
  { id: 'dansk', name: 'Dansk', color: 0, days: [] },
  { id: 'matematik', name: 'Matematik', color: 1, days: [] },
  { id: 'engelsk', name: 'Engelsk', color: 2, days: [] },
];

// Emner med spørgsmål, der hører til et fag. id'erne må ikke ændres, for brugerens noter er gemt under dem.
const TOPICS = [
  { id: 'novelle', subject: 'dansk', name: 'Novelle og novellegenre', lessons: [
    { name: "Lektion 1: Litterære genrer", questions: [
      { id: 'novelle-1', title: "1. Forklar: \"Litteratur er eksistentielle problemstillinger udtrykt i et fiktivt univers og i et kunstnerisk udarbejdet sprog\"",
        hint: "Del sætningen i tre, og forklar én del ad gangen.",
        7: "Store livsspørgsmål (kærlighed, død, identitet) fortalt i en opdigtet verden.",
        10: "Tre dele: indhold (eksistentielle problemer), ramme (fiktivt univers), form (kunstnerisk sprog, fx billedsprog og symboler).",
        12: "Form og indhold hænger sammen: Sproget skaber betydning. Analysér både hvad teksten siger, og hvordan." },
      { id: 'novelle-2', title: "2. Forklar: Fiktionen skildrer en mulig indre eller ydre virkelighed",
        hint: "Hvad kan et kamera filme, og hvad kan det ikke?",
        7: "Ydre = steder og handlinger. Indre = tanker og følelser.",
        10: "\"Mulig\" = ikke sket, men kunne ske i tekstens verden. Vises med ydre og indre syn.",
        12: "De kan spejle hinanden, fx når et mørkt miljø viser en persons sindstilstand." },
      { id: 'novelle-3', title: "3. Forklar: Fælles overenskomst mellem forfatter og læser",
        hint: "Hvorfor er en falsk nyhed værre end en opdigtet roman?",
        7: "Begge ved, at historien er opdigtet, så forfatteren lyver ikke.",
        10: "Det kaldes fiktionskontrakten. Sagprosa har en faktakontrakt, hvor vi forventer sandhed.",
        12: "Kontrakten styrer, hvordan vi vurderer teksten. Faktion og autofiktion udfordrer den bevidst." },
      { id: 'novelle-4', title: "4. Forklar: At læse med et dobbeltblik (tjek definitionen i teksten, linje 1-36)",
        hint: "Hvornår bliver du revet med af en film, og hvornår lægger du mærke til klipningen?",
        7: "Man lever sig ind i historien og husker samtidig, at den er opdigtet.",
        10: "Det ene blik er indlevelse, det andet er analyse.",
        12: "Oplevelsen giver ideen til en fortolkning, og analysen finder belæg for den." },
      { id: 'novelle-5', title: "5. Den episke genre",
        hint: "Hvem fortæller, og hvad har ændret sig til sidst?",
        7: "Fortællende tekst, hvor der sker en udvikling.",
        10: "Har fortæller, personer, handling, tid og sted. Dramatik bæres af replikker, lyrik ofte af stemning og sprog.",
        12: "Fortælleren og synsvinklen styrer, hvad vi ved, og hvem vi holder med. Én hovedperson er typisk, ikke et krav." },
      { id: 'novelle-6', title: "6. Romanen og \"flere handlingstråde\"",
        hint: "Find A- og B-plot i en serie, du kender.",
        7: "Lang, kompleks fortælling, hvor flere ting sker ved siden af hinanden.",
        10: "A-plot = hovedhandling, B-plot = sidehandling. Plads til personudvikling og samfund.",
        12: "B-plottet kan spejle eller være kontrast til A-plottets tema." },
      { id: 'novelle-7', title: "7. Novellen og \"enkelt handlingstråd\"",
        hint: "Genfortæl handlingen i én sætning. Hvad får du ikke at vide?",
        7: "Kort fortælling med ét forløb, få personer og kort tid.",
        10: "Fokus på ét psykologisk, eksistentielt eller socialt problem. Meget er underforstået.",
        12: "Detaljer vejer tungt: titel, symboler, slutning. 1. person og datid er almindeligt, men ikke et genrekrav." },
      { id: 'novelle-8', title: "8. Eventyr og \"stereotype personer\"",
        hint: "Skriv én egenskab ud for hver person i et eventyr.",
        7: "\"Der var engang\", magi, tretal, godt mod ondt. Personerne er faste typer.",
        10: "Personerne står for egenskaber som mod og grådighed. Ofte mønstret hjemme-ude-hjem.",
        12: "Typerne gør konflikten almenmenneskelig. Skeln mellem folkeeventyr og kunsteventyr (fx H.C. Andersen)." },
      { id: 'novelle-9', title: "9. Forklar genremodellen",
        hint: "Placer tre tekster, du kender, i modellen.",
        7: "Genre = fiktion (opdigtet), sagprosa (virkelighed), faktion (blanding). Fiktion = epik, lyrik, dramatik. Epik = roman, novelle, eventyr, myte.",
        10: "Faktion er forbundet med begge sider, fordi den blander fakta med fiktionens fortælleteknik.",
        12: "Genre skaber forventninger hos læseren. Modellen er forenklet, for tekster kan krydse grænser." },
    ] },
    { name: "Lektion 2: Novellegenren", questions: [
      { id: 'novelle-10', title: "10. Novellens vigtigste kendetegn",
        hint: "Hvordan var livet før, og bliver det som før til sidst?",
        7: "Kort, én handling, få personer, ét sted, kort tid og en uhørt begivenhed.",
        10: "Begivenheden kommer udefra og fører til et vendepunkt, hvor personen må vælge og handle. Stedets og tidens enhed.",
        12: "Startsituation > uhørt begivenhed > vendepunkt > valg > konsekvens > afslutning. Begivenheden afslører, hvem personen er under pres." },
      { id: 'novelle-11', title: "11. Klassisk og moderne novelle",
        hint: "Er den novelle, I læser nu, mest klassisk eller moderne? Find to belæg.",
        7: "Klassisk: klar start, vendepunkt og slutning. Moderne: hverdag og ofte åben start og slutning.",
        10: "Små hverdagssituationer erstatter ofte den uhørte begivenhed. Åben slutning gør læseren medskabende.",
        12: "Skift fra ydre dramatik til indre, underforstået konflikt. Moderne noveller kan stadig have klassiske træk." },
    ] },
  ] },
];

// Eksamensplan, der lægges ind én gang, hvis brugeren ikke har en plan i forvejen.
const START_PLAN = { id: '2027-01', text: `Eksamensplan januar 2027
Ca. 15 timer om ugen. Hverdage: 2 blokke (75 + 45 min). Fredag: 1 time. Lørdag: 4 timer. Søndag: 2 timer. Flyt rundt, hvis skole eller job kræver det.
Søndag 3. januar: start
[ ] Skriv alle 12 danskemner og 5 engelskemner ind nederst, og farv dem grøn, gul eller rød
[ ] Lav en liste over manglende psykologilektioner
[ ] Find ud af, hvad billedkunst kræver
Uge 1: 4.-10. januar
[ ] Man 4: Dansk emne 1 + mat emne 1
[ ] Tir 5: Engelsk emne 1 + grammatik
[ ] Ons 6: Dansk emne 2 + psykologi
[ ] Tor 7: Engelsk emne 2 + mat emne 2
[ ] Fre 8: Dansk emne 3
[ ] Lør 9: Skriftlig dansk på tid + engelsk emne 3 + psykologi
[ ] Søn 10: Mat opgaver + billedkunst
Uge 2: 11.-17. januar
[ ] Man 11: Dansk emne 4 + mat emne 3
[ ] Tir 12: Engelsk emne 4 + grammatik
[ ] Ons 13: Dansk emne 5 + psykologi
[ ] Tor 14: Engelsk emne 5 + mat emne 4
[ ] Fre 15: Dansk emne 6
[ ] Lør 16: Skriftlig engelsk på tid + mat emne 5 + psykologi
[ ] Søn 17: Ret lørdagens opgave + billedkunst
Uge 3: 18.-24. januar
[ ] Man 18: Dansk emne 7 + mat opgavesæt
[ ] Tir 19: Svageste engelskemne + grammatik
[ ] Ons 20: Dansk emne 8 + psykologi
[ ] Tor 21: Næstsvageste engelskemne + mat opgaver
[ ] Fre 22: Dansk emne 9
[ ] Lør 23: Skriftlig dansk på tid + mat opgavesæt + psykologi
[ ] Søn 24: Ret lørdagens opgave + billedkunst
Uge 4: 25.-31. januar
[ ] Man 25: Dansk emne 10 + mat opgavesæt
[ ] Tir 26: Engelsk repetition + grammatik
[ ] Ons 27: Dansk emne 11 + psykologi
[ ] Tor 28: Engelsk repetition + mat opgaver
[ ] Fre 29: Dansk emne 12
[ ] Lør 30: Skriftlig engelsk på tid + mat prøvesæt + psykologi
[ ] Søn 31: Status og plan for februar` };
