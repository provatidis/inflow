# in flow

**in flow** is a quiet companion for solo writing and study, with room for meditation or time to yourself. Begin with a small step, stay with it, and leave a place to pick up next time.

[Use the public app](https://provatidis.com/inflow/)

## Features

- Optional intention and help choosing a starting point
- 15, 25, and 45 minute presets, one and two hours, and custom durations
- Open-ended sessions that count time spent until you choose to finish
- A gentle time marker that keeps your session open, with an optional firm ending
- A quiet session view with pause, resume, and a hideable clock
- With the clock hidden, water keeps the time: two restless lines slowly settle, until at your chosen time they lie together as the app's own mark. In an open-ended session they only grow calmer the longer you stay
- After a session with the clock hidden, one question: how long did that feel? Only then does it tell you how long it was
- Your sea: every session of a minute or more leaves a line on the water, with no totals or streaks. The latest is nearest and older ones recede towards the horizon, without gaps for days away. Touch a line to remember it, let one or all of them go, or save the sea as a picture. Every saved picture carries the app's address, small, at its foot
- An optional bell that sounds once at your chosen time, the same bell that begins a sit
- An optional next-time note, brought back as your starting point for the same activity
- Light and dark themes
- Browser-local saving for preferences and session recovery
- Confirmations and messages inside the page, without browser popups

## Sit together

`dist/sit/` is a page for meditating with others, each in their own home. The app links to it below the Begin button, and it is published at https://provatidis.com/inflow/sit/.

Someone chooses a length and a start and shares the link, which holds the whole sit. Each person is one line on the water and one tone in the bell that begins it. The screen goes dark, a quiet sea stands for everyone present, and the silence after it is the end. Anyone who prefers silence can choose only the bell, before the sit or by touching the dark screen during it; the same bell then comes back softly to end their sit. Then each person says how long it felt, may leave one word, and can keep the sit as a picture.

A sit can also be for someone. Their name travels in the link that the others receive. Afterwards any of the sitters can give them a second link, which opens to their own bright line with everyone who sat around it, the words that were left for them, and the bell those people make. That link holds everything it shows, but no name and nothing about how long the sit felt to anyone.

The link stays open afterwards. Someone who comes later finds the lines of everyone who sat there, fainter the longer ago it was, and can sit the same length with them, with their tones in the bell and the sea. Then their own line stays for whoever comes next. Each line stays for 30 days.

A sit can also follow the dawn. Its link then holds a morning rather than a time, and everyone sits at their own sunrise, so the sit travels around the world with the light. When it reaches you, the lines of those it reached before you are already on the water. The page works out the sunrise itself, first from the browser's time zone and, if you ask, from your exact location. The location is used once, on the page, and is never sent or kept; the browser only remembers the time of that sunrise. Where the sun does not rise that day the sit begins when it comes closest, and where it never sets, when it is lowest. The relay cannot tell such a sit from any other.

People sense each other through a small relay in `relay/`, a Cloudflare Worker with one Durable Object per sit. It knows which seats are taken and how long the sit felt from each, with no names, start times or lengths, and it never learns whom a sit is for. Words pass through without being kept. About two hours after the last person leaves, everything is forgotten but the lines themselves: for each, its place on the water, how long the sit felt, and the day. Each line is forgotten after 30 days. If the relay cannot be reached, the sit still begins and ends on time. Only this page uses the relay; the timer never does.

To try it locally, run the site as below and the relay beside it:

```sh
cd relay && npx wrangler dev --var ALLOWED_ORIGINS:http://localhost:8765
```

Then open http://localhost:8765/sit/. To check it:

```sh
node tests/bell.test.mjs
node tests/link.test.mjs
node tests/dawn.test.mjs
node tests/relay.test.mjs
node relay/check.mjs
```

The two relay checks need Node.js 22.13 or later, and the last one needs the relay running. The relay is published separately from the site, with `npx wrangler deploy` in `relay/`.

## Run locally

The app uses plain HTML, CSS, and JavaScript modules. No package installation or build step is needed.

With Python 3 installed, run this command from the repository root:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8765 in a browser. Use an HTTP server rather than opening the HTML file directly, so JavaScript modules load correctly.

## Check the timer

With Node.js 18 or later:

```sh
node tests/timer.test.mjs
node tests/waves.test.mjs
node tests/sea.test.mjs
node tests/water.test.mjs
node tests/app.test.mjs
node --check dist/app.mjs
node --check dist/timer.mjs
node --check dist/waves.mjs
node --check dist/sea/sea.mjs
node --check dist/water/water.mjs
node --check dist/water/sw.js
```

The checks cover duration validation, timed and open-ended sessions, gentle and firm endings, felt time, precise pause/resume, alarm scheduling, next-time notes, session restoration, and migration from earlier versions. App checks use a small DOM harness against the shipped HTML and event handlers; device and visual testing are separate.

## Project layout

- `dist/index.html`: page structure and logo
- `dist/styles.css`: responsive layouts and themes
- `dist/app.mjs`: interactions, persistence, and the optional bell
- `dist/timer.mjs`: timer state and duration logic
- `dist/waves.mjs`: the water that keeps the time while the clock is hidden
- `dist/sea/`: the page with a line for every past session
- `dist/water/`: the new first screen, on trial under the name Lines on Water (see below)
- `tests/timer.test.mjs`: timer behavior checks
- `tests/waves.test.mjs`: checks of the water's shape
- `tests/sea.test.mjs`: checks of the lines in the sea and their words
- `tests/water.test.mjs`: checks of the new first screen: its hours, measures, words, and what it keeps for use without the internet
- `tests/app.test.mjs`: app interaction and persistence checks
- `.github/workflows/pages.yml`: checks and publishes the app on GitHub Pages

`dist/` is the editable source as well as the published static site; it is intentionally committed.

## The new first screen

`dist/water/` is a new first screen on trial. Nothing links to it, and the rest of the app doesn't depend on it.

- `water.mjs`: every moment of a stay, its words, and what a touch does
- `scene.mjs`: the sky, the water and the lines
- `hours.mjs`: the colours of the day. The sun rises and sets with the real one, worked out from the browser's time zone, and the moon has tonight's shape. Location is never asked for.
- `measure.mjs`: how long a drawn line is, and how lengths are said
- `sound.mjs`: the bell and the sea. While a bell is still to come, the page also plays a tone too low and quiet to hear, because phones put silent pages to sleep when the screen is dark.
- `sw.js`: keeps the page's own files in the browser, so that it opens without the internet. It asks for the newest version first.
- `letters-*.woff2`: the Commissioner typeface, under the SIL Open Font License in `letters-license.txt`

It uses the timer, the bell and the sea of the app. A stay leaves its line in the same sea as every other session. Its own choices are kept in this browser under `in-flow-water`.

## Publishing

The `Publish GitHub Pages` workflow checks the timer and publishes `dist/` to https://provatidis.com/inflow/ whenever changes are pushed to `main`. It can also be run manually from the repository's Actions tab. No build step is needed.

## Local data and sound

Intentions, preferences, and session state stay in each browser's local storage. They are not committed to this repository or shared with other visitors. Each session of a minute or more also leaves a line there: when it began, how long it was, where it paused, where your chosen time ended if you went on, and how long it felt if you answered. What the session was for is not kept with it. Your sea shows these lines beside the sits you have sat in the same browser, keeps the latest thousand, and lets you remove one or all of them. A browser or device going to sleep may delay the bell.

Choose **Open ended** to count active time without an alarm. For a timed session, **When time is up** contains the bell and ending options. **Keep going when time is up** is on by default for new sessions; the clock shows additional time without moving you to another screen. Switch it off for a firm ending.

When finishing, you can leave an optional starting point. Saving it brings that note back on your next visit for the same activity. Finishing without a note clears the previous starting point. Existing sessions from earlier app versions are migrated with their original timing behavior.
