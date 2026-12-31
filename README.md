# Amar Safar (web)

The website of the Amar Safar app: daily Zikr, prayer and Ramadan tracker. It uses the same Firebase
account and the same data as the phone app.

Plain HTML, CSS and JavaScript. There is no build step: the files in this folder are the site.

## Run it on your computer

    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` as a file does not work.

## Publish with GitHub Pages

1. Settings, General, Danger Zone, Change visibility: make the repository public (Pages on the free
   GitHub plan needs a public repository).
2. Settings, Pages, Source: "Deploy from a branch", branch `main`, folder `/ (root)`, Save.
3. The site appears at https://raselhossen125.github.io/Amol-Safar-Web/ after a few minutes.

## Firebase (project `amol-safar`)

* Authentication, Settings, Authorized domains: add `raselhossen125.github.io`. Google sign-in does
  not work on the site without it.
* The Firestore rules are the ones the app uses (each user reads and writes only their own data).
* `js/config.js` holds the project identifiers. These are public by design. If Firebase rejects the
  API key on the web, add a Web app in the Firebase console and paste its `apiKey` there.

## When the data is saved

Every tap is saved in the browser first. It is uploaded after the list is edited, after about 30 quiet
seconds of counting, when the tab is hidden or shown again, and from "Sync now". A tab that is closed
at once may upload on the next visit instead.

## Differences from the phone app

* No home-screen widgets (a website cannot have them). The site can be installed from the browser menu.
* No reminders while the site is closed. Settings can make a calendar file with a daily reminder.
* The assistant is off until `aiBackendUrl` in `js/config.js` is set. The server in the app
  repository must also allow requests from this site (CORS) before it can be used from a browser.

## Files

* `js/data` storage, sync and reports (ported from the app; keep them in step with it)
* `js/ui` screens, report pictures and PDF
* `js/gen` translations, Zikr guide and places, generated from the app by `tools/dump.dart`
* `vendor/firebase.js` Firebase 12.19.0 bundled from `tools/vendor-entry.js` with esbuild

When you change files, raise `CACHE` in `sw.js`.
