function makeElement(id, options = {}) {
  const classes = new Set();
  const attrs = {};
  const handlers = {};
  return {
    id, textContent: '', innerHTML: '', className: '',
    style: {},
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) {
          classes.add(name);
        } else {
          classes.delete(name);
        }
      },
      contains(name) { return classes.has(name); }
    },
    dataset: id === 'start-screen' && options.welcomeScreen ? { screen: 'welcome' } : {},
    width: 960, height: 540,
    getContext() {
      return new Proxy({}, {
        get(t, k) { return k in t ? t[k] : () => {}; },
        set(t, k, v) { t[k] = v; return true; }
      });
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    appendChild() {},
    addEventListener(ev, fn) { handlers[ev] = fn; },
    trigger(ev, payload) { if (handlers[ev]) handlers[ev](payload); },
    setPointerCapture() {}
  };
}
function harness(options = {}) {
  const elements = new Map();
  const windowListeners = {};
  const bodyClasses = new Set();
  const document = {
    body: {
      classList: {
        add(c) { bodyClasses.add(c); },
        remove(c) { bodyClasses.delete(c); },
        contains(c) { return bodyClasses.has(c); }
      }
    },
    getElementById(id) { if (!elements.has(id)) elements.set(id, makeElement(id, options)); return elements.get(id); },
    querySelectorAll() { return []; },
    createElement() { return makeElement('created', options); },
    addEventListener() {}
  };
  const window = {
    addEventListener(ev, fn) { windowListeners[ev] = fn; },
    trigger(ev, payload) { if (windowListeners[ev]) windowListeners[ev](payload); },
    devicePixelRatio: 1
  };
  let frame = null;
  let clock = 0;
  const sandbox = { document, window, console, requestAnimationFrame(cb) { frame = cb; } };
  return { elements, window, document, sandbox, tick(frames) {
    for (let i = 0; i < frames; i++) {
      clock += 1000 / 60;
      const cb = frame; frame = null; cb(clock);
    }
  } };
}
module.exports = { harness };
