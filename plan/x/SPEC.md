# Morgenens story som opslag på X – specifikation

Status: plan godkendt af Morten 30/11-2026 (»udmærket. Lad os gå igang«).

## Formål
Kl. 9 lægges dagens story på Facebook og Instagram. Samme billede lægges nu også som et
almindeligt opslag på @mrmesserschmidt på X. Aftenens story kommer ikke på X. X-appen
»X-stikprøve« bruges ikke (den er i dvale); vi bruger appen »MrMessersch…«.

## Indhold
Samme høje billede som storyen (JPEG). Kort tekst med link efter dagens type:
- podcast: »Ny episode af Ikke et ord om politik: <titel>« + link til afsnittets side
- youtube: videoens titel + link til videoen
- benzin: »Dagens benzin- og dieselpriser« + https://dfpriser.dk
- el: »Dagens elpriser« + https://dfpriser.dk/el
- mortensaften: »Ugens Mortens aften« + https://mortensaften.dk
Typer uden godkendt X-tekst (fx to-kroner) lægges ikke på X.

## Sikkerhed og drift
- Egen kontakt X_TILSTAND: fra (standard), kladde (tekst vises på kladdesiden, intet sendes), live.
- Kun når storyen selv er live, kommer den på X.
- Højst ét X-opslag pr. dag. Fejler X, påvirkes Facebook og Instagram ikke.
- Egen frist på 15 sekunder til X. Fejl vises på kladdesiden.
- Nøgler i Vercel: X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET (OAuth 1.0a, læse og skrive).
- Pris: 0,20 dollar pr. opslag med link, ca. 6 dollar om måneden.
