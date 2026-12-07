# Cafe Manager

A two-level service simulation set behind a small cafe counter. Read each
ticket, collect the right two ingredients, carry them to the hatch, and keep the
room satisfied while the shift clock runs down.

## Run it

Open `index.html` in a browser. Click **Start Game** (or press `Enter` / `Space`) on the welcome screen to begin your shift. No build step, dependencies or network access.

## Controls

| Action | Input |
| --- | --- |
| Move along the counter | `A` / `D` or `&larr;` / `&rarr;` |
| Take an ingredient / serve at the hatch | `Space` or `Enter` |
| Dump the current cup | `Q` |
| Restart the shift | `R` or the restart button |

You can also click or tap the canvas to take or serve. Responsive touch controls (`Left`, `Take / Serve`, `Right`, `Dump Cup`, `Restart`) appear automatically on mobile and touch screens.

## How a shift works

- Three tickets hang along the overhead rail. The left ticket is the current order (`NOW SERVING`) with live ingredient match indicators; the next two are queued.
- Walk to a labelled canister (`Beans`, `Milk`, `Water`, or `Cocoa`) and press `Space` / `Enter` to add that ingredient. A cup holds exactly two ingredients, displayed both above the barista and in the **Your Cup** tray.
- Walk to the **Serve** hatch on the far right and press `Space` / `Enter` to serve. The cup is compared against the ticket; order does not matter.
- A correct cup scores 120 points and rings the service bell. In Rush Hour, serving quickly adds up to 40 more speed-tip points.
- A wrong cup shakes the counter, spills the drink, and costs one satisfaction point. You start each shift with three.
- Press `Q` to dump a mistaken cup before serving it.

## Levels

**Training Shift** — four orders, three minutes, no order timer and no moving obstacles. On-screen step guidance highlights the next required canister or the serve hatch so you can learn the counter layout and recipe pairings.

**Rush Hour** — six orders, two minutes, and every order has 16 seconds of patience. Two animated service trolleys cross marked patrol lanes in the aisle; being struck spills an ingredient, triggers impact feedback, and costs a satisfaction point. A trolley hit grants a short invulnerability recovery window.

## Scoring

- 120 per correct order.
- Up to 40 bonus points for serving the current order early in Rush Hour.
- 8 points per remaining second when a shift is cleared.
- 600 for clearing Training Shift, 1000 for clearing Rush Hour.
- 150 per satisfaction point still intact when Rush Hour is cleared.
- Best total (and new personal best highlights) is saved in the browser.

The shift fails if the clock reaches zero or satisfaction reaches zero. Finish all orders in both shifts to win.

## Tests

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
node tests/blocker.js
node tests/welcome.js
node tests/gameplay.js
```

Built with plain HTML, CSS and JavaScript. No assets or libraries.
