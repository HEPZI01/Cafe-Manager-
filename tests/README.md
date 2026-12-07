# Headless checks

Run from the project root with Node (no packages required):

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
node tests/blocker.js
node tests/welcome.js
node tests/gameplay.js
```

`harness.js` stubs the DOM and canvas and runs the real fixed-step update loop.
The progression check builds every ticket's ingredients, serves it, and clears
both shifts. The damage check covers a wrong drink, a shift timeout, and
restart recovery. The blocker check covers trolley spills and a satisfaction
wipeout. The welcome check verifies start-screen timer hold and launch controls,
and the gameplay check covers training guidance, cup dumping, Rush Hour tips,
order expiry, invulnerability recovery, and effect cleanup.
