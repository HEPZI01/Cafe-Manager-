'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(5);

vm.runInContext('cup = ["beans", "milk"]; player.x = HATCH_X + 12; serve();', h.sandbox);
const wrong = vm.runInContext('({ satisfaction, cup: cup.length })', h.sandbox);
if (wrong.satisfaction !== 2 || wrong.cup !== 0) {
  throw new Error('Wrong drink did not cost satisfaction: ' + JSON.stringify(wrong));
}

vm.runInContext('loadLevel(1); timeLeft = 0.02;', h.sandbox);
h.tick(5);
if (!h.elements.get('message').textContent.includes('Press R to retry')) {
  throw new Error('Timeout failure state missing: ' + h.elements.get('message').textContent);
}

vm.runInContext('restartLevel();', h.sandbox);
const state = vm.runInContext('({ state: runState, timeLeft, satisfaction, orders: orderIndex })', h.sandbox);
if (state.state !== 'play' || state.timeLeft !== 120 || state.satisfaction !== 3 || state.orders !== 0) {
  throw new Error('Recovery failed: ' + JSON.stringify(state));
}
console.log('damage ok - wrong drink and timeout fail, restart restores the shift');
