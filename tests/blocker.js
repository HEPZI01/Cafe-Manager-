'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(5);

vm.runInContext('loadLevel(1); blockerGrace = 0; cup = ["beans"]; player.invuln = 0; player.x = level.blockers[0].x + 4;', h.sandbox);
h.tick(3);
const hit = vm.runInContext('({ satisfaction, cup: cup.length, invuln: player.invuln })', h.sandbox);
if (hit.satisfaction !== 2) throw new Error('Trolley did not cost satisfaction: ' + JSON.stringify(hit));
if (hit.cup !== 0) throw new Error('Trolley did not spill the cup');
if (hit.invuln <= 0) throw new Error('Trolley hit did not grant invulnerability');

vm.runInContext('loadLevel(0);', h.sandbox);
for (let i = 0; i < 3; i++) {
  vm.runInContext('cup = ["beans", "milk"]; player.x = HATCH_X + 12; serve();', h.sandbox);
  h.tick(1);
}
const failed = vm.runInContext('({ state: runState, satisfaction })', h.sandbox);
if (failed.state !== 'fail' || failed.satisfaction !== 0) {
  throw new Error('Satisfaction depletion did not fail the shift: ' + JSON.stringify(failed));
}

vm.runInContext('restartLevel();', h.sandbox);
const recovered = vm.runInContext('({ state: runState, satisfaction, cup: cup.length })', h.sandbox);
if (recovered.state !== 'play' || recovered.satisfaction !== 3 || recovered.cup !== 0) {
  throw new Error('Blocker test recovery failed: ' + JSON.stringify(recovered));
}
console.log('blocker ok - trolley spills, satisfaction depletes, restart recovers');
