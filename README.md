# Factory Cost Walk (VR trial)

A Google Cardboard VR web game for Management Accounting & Control (Sessions 3-6): cost classification, the cost sheet and activity-based costing, set in **Pedalwala Cycles Ltd**, Ludhiana.

Live: https://vardasardana.github.io/factory-cost-walk/

## How students play
1. Open the link (or scan the QR code) in Chrome (Android) or Safari (iPhone). Nothing to install.
2. Tap **Start in Cardboard VR** (or the blue goggles button later). On iPhone, allow "Motion & Orientation" when asked.
3. Turn the phone sideways and put it in the Cardboard.
4. Look around by turning your head. Point the centre dot at a glowing **?** and press the Cardboard button (or keep looking for about 2 seconds).
5. Move by choosing the green arrows on the floor; blue arrows go back.
Without a headset: tap **Start**, then drag or turn the phone to look, and tap things to choose them.

Rooms: Factory Gate → Raw Material Store & Dispatch (4 costs) → Machine Shop (5 costs) → Costing Office (1 cost + 6 cost-sheet lines) → ABC Hall (3 drivers + 3 board questions) → Dispatch Yard (score, accuracy, time, optional name saved on the phone). 22 questions, 100 points each, one attempt, feedback after every answer. About 8-12 minutes.

## Editing questions (`public/data/questions.json`, or `data/questions.json` on the live site)
- `items`: the costs to tag (`room` = store / machine / office, `amount`, `answer` = one of `categories`, `explain`).
- `costsheet.steps`: the cost-sheet lines. The game adds up the tagged amounts itself and **skips any step whose `value` does not match** its own arithmetic, so edit amounts and steps together.
- `abc`: products, activities (cost, driver counts for Roadster and Racer, driver options) and the board questions.
- Bad entries are skipped, never crash the game, and are listed on the start screen and in the browser console.
- `public/data/config.json`: gaze time (`fuse_ms`), points, field of view. `LEADERBOARD_URL` (empty = off) would post results to an Apps Script web app, as in the Accounting Arcade.

## Develop
`npm install`, `npm run dev`; `npm run build` makes `dist/` (relative paths, any static host). Tests (need `npm run preview` on port 4180): `node tests/play.mjs` (full play-through bot with normal and VR screenshots), `node tests/phone.mjs` (portrait touch), `node tests/broken.mjs` (data check).

Tech: three.js with its own Cardboard stereo mode and gyro look (works on iPhone Safari, which has no WebXR), gaze cursor with fuse, teleport with fade, canvas-text panels (Fredoka, Atkinson Hyperlegible), WebAudio sound, Okabe-Ito colours.
