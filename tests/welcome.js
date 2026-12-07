'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { harness } = require('./harness');

const gameSource = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');

// 1. Click dismissal flow
{
  const h = harness({ welcomeScreen: true });
  vm.createContext(h.sandbox);
  vm.runInContext(gameSource, h.sandbox, { filename: 'game.js' });
  h.tick(60);

  const pre = vm.runInContext('({ active: startScreenActive, timeLeft, x: player.x })', h.sandbox);
  if (!pre.active || pre.timeLeft !== 180) {
    throw new Error('Welcome screen did not hold shift timer: ' + JSON.stringify(pre));
  }
  if (!h.document.body.classList.contains('welcome-open')) {
    throw new Error('welcome-open body class missing while welcome screen active');
  }

  // Movement key should be ignored while welcome screen is active
  h.window.trigger('keydown', { code: 'ArrowRight', repeat: false, preventDefault() {} });
  h.tick(10);
  if (vm.runInContext('player.x', h.sandbox) !== pre.x) {
    throw new Error('Player moved while welcome screen was active');
  }

  h.elements.get('start-btn').trigger('click');
  h.tick(30);
  const post = vm.runInContext('({ active: startScreenActive, timeLeft })', h.sandbox);
  if (post.active || post.timeLeft >= 180) {
    throw new Error('Start button did not begin shift: ' + JSON.stringify(post));
  }
  if (!h.elements.get('start-screen').classList.contains('is-hidden')) {
    throw new Error('Start screen missing is-hidden class');
  }
  if (h.elements.get('start-screen').getAttribute('aria-hidden') !== 'true') {
    throw new Error('Start screen missing aria-hidden="true"');
  }
  if (h.document.body.classList.contains('welcome-open')) {
    throw new Error('welcome-open class was not removed after start');
  }
}

// 2. Enter key dismissal flow without triggering immediate act()
{
  const h = harness({ welcomeScreen: true });
  vm.createContext(h.sandbox);
  vm.runInContext(gameSource, h.sandbox, { filename: 'game.js' });
  h.tick(10);

  vm.runInContext('player.x = 126;', h.sandbox);
  h.window.trigger('keydown', { code: 'Enter', repeat: false, preventDefault() {} });
  h.tick(5);
  const state = vm.runInContext('({ active: startScreenActive, cupLen: cup.length })', h.sandbox);
  if (state.active || state.cupLen !== 0) {
    throw new Error('Enter key welcome dismissal failed or triggered act(): ' + JSON.stringify(state));
  }
}

console.log('welcome ok - start screen holds shift, click and Enter launch gameplay cleanly');
