# Headless checks

Run from the project root with Node (no packages required):

```
node tests/smoke.js
node tests/progression.js
node tests/damage.js
node tests/blocker.js
```

`harness.js` stubs the DOM and canvas and runs the real fixed-step update loop.
The progression check builds every ticket's ingredients, serves it, and clears
both shifts. The damage check covers a wrong drink, a shift timeout, and
restart recovery. The blocker check covers trolley spills and a satisfaction
wipeout.
