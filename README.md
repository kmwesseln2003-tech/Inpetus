# Inpetus

Inpetus analyzes a volleyball swing from several camera angles and suggests what to work on, with drills. It covers indoor and beach, and runs in the browser on a phone or a computer. Videos stay on the device.

## Run it

You need Node 20 or newer.

```
npm install
npm run setup   # copies the body tracker and downloads its model, about 25 MB
npm start
```

Open the address it prints. A phone on the same Wi-Fi can use the second address.

## Use it

1. The page opens on an example swing.
2. Choose **Add videos** and pick up to three clips of a swing. Side and behind work best.
3. For each clip, move to the frame where the hand meets the ball and tap the hitter. If the clip is in slow motion, say how slow.
4. Read the focus, the drills and the full list of checks. If the app picked a wrong moment, correct it under **A moment looks wrong**.

Film at 60 frames per second or more, hold the phone still, and keep the whole body in the picture.

## How it is built

Plain HTML, CSS and JavaScript modules, with no build step. `npm test` runs the tests, which check each measurement against a stick figure with known angles.

| File | Job |
| --- | --- |
| `app/js/video.js` | Reads stills around contact |
| `app/js/pose.js` | Follows the hitter with MediaPipe Pose |
| `app/js/camera.js` | Cancels camera movement |
| `app/js/events.js`, `metrics.js` | Finds the moments and measures them |
| `app/js/rubric.js` | Ranges, advice, drills and sources |
| `app/js/coach.js` | Combines angles and picks the focus |
| `app/js/main.js`, `editor.js`, `draw.js` | The interface |

The coaching method and its limits are in [docs/METHOD.md](docs/METHOD.md). Example video credits are in [app/sample/README.md](app/sample/README.md).
