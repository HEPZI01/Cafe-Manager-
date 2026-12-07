'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');
const h = harness();
vm.createContext(h.sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), h.sandbox, { filename: 'game.js' });
h.tick(5);

const firstLevelOrders = vm.runInContext('orders.length', h.sandbox);
for (let i = 0; i < firstLevelOrders; i++) {
  vm.runInContext('cup = currentRecipe().items.slice(); player.x = HATCH_X + 12; serve(); syncHud();', h.sandbox);
  h.tick(1);
}
if (h.elements.get('level').textContent !== '2 / 2') {
  throw new Error('Level 1 did not clear: ' + h.elements.get('message').textContent);
}

const secondLevelOrders = vm.runInContext('orders.length', h.sandbox);
for (let i = 0; i < secondLevelOrders; i++) {
  vm.runInContext('cup = currentRecipe().items.slice(); player.x = HATCH_X + 12; serve(); syncHud();', h.sandbox);
  h.tick(1);
}
const final = vm.runInContext('({ state: runState, score, delivered: orderIndex })', h.sandbox);
if (final.state !== 'win') throw new Error('Shift did not complete: ' + JSON.stringify(final));
if (!h.elements.get('message').textContent.includes('Shift complete')) throw new Error('Completion message missing');
if (final.score <= 0) throw new Error('Score was not awarded');
console.log('progression ok - both shifts cleared, completion reached');
