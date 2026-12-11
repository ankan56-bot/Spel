# Server för Utmana (Firebase)

Målet: två spelare på olika iPads spelar samma 6 givar, samtidigt eller inom 24 timmar. När den sista spelaren är klar visas resultatet för båda, och den som blev klar först får en push-notis ("pling").

## Det här finns redan i appen

- **js/challenge.js** innehåller hela Utmana: sidorna, IMP-räkningen, statistiken och flödet för spel på olika iPads (skapa med kod, gå med, väntar-läge, pling, notis).
- Serverlagret är ett litet gränssnitt. Testversionen (`?server=local`, två flikar som "två iPads") och Firebase-versionen ska se likadana ut:

  | Funktion | Gör |
  |---|---|
  | `create(rec)` | Sparar en ny utmaning med kod, givar och skaparens namn |
  | `join(code, name)` | Lägger till spelare 2 och returnerar utmaningen |
  | `submit(code, p, results, done)` | Sparar spelarens resultat, och `done` när alla 6 är spelade |
  | `subscribe(code, fn)` | Anropar `fn(rec)` vid varje ändring och returnerar en avsluta-funktion |

  `rec = { code, created, expires, deals, players:[{name}], results:[[…],[…]], done:[tid|0, tid|0] }`
- Firebase-versionen läggs i `js/challenge-server.js` och sätter `window.ChallengeServer = {…}`. Utmana använder den automatiskt.
- **sw.js** är en service worker som bara visar push-notiser och öppnar resultatet vid tryck. Den cachar ingenting, så nya versioner syns direkt.
- **manifest.webmanifest** finns. På iPad kommer push-notiser bara fram om appen är tillagd på hemskärmen (Dela → Lägg till på hemskärmen, iPadOS 16.4 eller senare).

## Datamodell i Firestore

```
users/{uid}                     name, fcmTokens: [..], updated
challenges/{code}               created, expires, deals[6], uids:[uidA, uidB], players:[{uid,name}], done:{uid: tid}
challenges/{code}/results/{uid} results[6], done (tid eller null)
```

- Inloggning sker med **anonym inloggning** (Firebase Auth) och ett valt namn, så ingen e-post eller inget lösenord behövs.
- Resultaten ligger i ett eget dokument per spelare. Då kan reglerna hindra att någon läser motståndarens resultat innan båda är klara.
- En vänlista kan läggas till senare (`users/{uid}/friends/{uid}`).

## Säkerhetsregler

Reglerna finns i `firestore.rules`:

- Bara de två spelarna kan läsa utmaningen.
- Man skriver bara sina egna resultat, och bara före `expires`.
- Motståndarens resultat kan läsas först när båda har `done`.

## Pling (push)

`functions/index.js` är en Cloud Function som körs när ett resultatdokument blir klart. Om båda är klara skickar den en notis till spelaren som blev klar först, via FCM (Firebase Cloud Messaging). Cloud Functions kräver Blaze-planen (betala per användning). Den fria kvoten räcker gott.

Om appen är öppen behövs ingen push: `subscribe` märker ändringen direkt och spelar plinget.

## Det som behövs från Jonas

1. Ett Firebase-projekt med en webbapp registrerad. Skicka webbkonfigurationen (`apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`).
2. Slå på **Authentication → Anonymous**.
3. Slå på **Firestore** (region europe-west, till exempel eur3).
4. Slå på **Cloud Messaging** och skapa en **Web Push-nyckel (VAPID)**. Skicka den publika nyckeln.
5. För plinget när appen är stängd: Blaze-planen, för Cloud Functions.

Därefter skriver jag `js/challenge-server.js`, lägger in reglerna och funktionen och testar med två iPads.
