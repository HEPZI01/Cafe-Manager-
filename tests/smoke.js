'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(20);

const startX = vm.runInContext('player.x', h.sandbox);
vm.runInContext('input.right = true;', h.sandbox);
h.tick(30);
vm.runInContext('input.right = false;', h.sandbox);
const movedX = vm.runInContext('player.x', h.sandbox);
if (movedX <= startX) throw new Error('Movement failed: ' + startX + ' -> ' + movedX);

vm.runInContext('player.x = 126; act();', h.sandbox);
if (vm.runInContext('cup.length', h.sandbox) !== 1) throw new Error('First ingredient was not taken');
vm.runInContext('player.x = 470; act();', h.sandbox);
if (vm.runInContext('cup.length', h.sandbox) !== 2) throw new Error('Second ingredient was not taken');

vm.runInContext('player.x = HATCH_X + 12; act();', h.sandbox);
if (vm.runInContext('orderIndex', h.sandbox) !== 1) throw new Error('Correct cup was not served');

vm.runInContext('restartLevel();', h.sandbox);
h.tick(2);
const state = vm.runInContext('({ level: levelIndex, orders: orderIndex, cup: cup.length, satisfaction, x: player.x })', h.sandbox);
if (state.level !== 0 || state.orders !== 0 || state.cup !== 0 || state.satisfaction !== 3) {
  throw new Error('Restart failed: ' + JSON.stringify(state));
}
console.log('smoke ok - movement, cup building, serving and restart');
