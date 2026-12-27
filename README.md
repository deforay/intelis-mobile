# InteLIS Mobile

The Android app for [InteLIS](https://github.com/deforay/intelis), the open-source lab information system.

Staff at clinics and laboratories use the app to:

- register HIV Viral Load (VL) and Early Infant Diagnosis (EID) samples, also without a network connection
- enter results in the laboratory
- read results, and open the result report

The app sends and receives samples when the tablet has a connection.

[Privacy Policy](https://deforay.github.io/intelis-mobile/privacy.html) · [Terms](https://deforay.github.io/intelis-mobile/terms.html)

## Protection of patient data

- The database on the tablet is encrypted. Android's secure storage keeps the key.
- A 4-digit PIN locks the app after 5 minutes in the background. After 5 wrong PINs, the app asks for the password.
- The app talks to InteLIS over `https` only.
- Android blocks screenshots of the app.
- The app deletes old samples that InteLIS already has.

## Start

You need Node.js, the Android SDK and Java.

```
npm install
npm test
npm run typecheck
INTELIS_TEST_BUILD=1 npx expo run:android
```

`INTELIS_TEST_BUILD=1` makes a test build. A test build accepts `http://` and allows screenshots. Never publish a test build.

## Folders

| Folder | Content |
|---|---|
| `src/app` | Pages |
| `src/forms` | Fields and rules of the VL and EID forms |
| `src/samples` | Saving, sending and receiving samples |
| `src/session` | Sign-in, PIN and lock |
| `src/db` | The encrypted database |
| `src/server` | Calls to InteLIS |
| `src/ui` | Buttons, fields and messages |
| `modules` | Android code of the app |
| `docs` | The web pages with the Privacy Policy and the Terms |

[UPDATES.md](UPDATES.md) describes how a change reaches the tablets.

## Licence

[GNU Affero General Public License v3.0](LICENSE.md)
