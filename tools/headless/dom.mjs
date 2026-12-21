// Minimal browser globals for running the engine's game logic in Node (no rendering).
const any = () => {
  const f = function () {};
  const p = new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => "";
      if (k === "then") return undefined;
      if (k === "length") return 0;
      if (k === Symbol.iterator) return function* () {};
      if (!(k in t)) t[k] = any();
      return t[k];
    },
    set(t, k, v) { t[k] = v; return true; },
    apply: () => any(),
    construct: () => any(),
  });
  return p;
};
globalThis.window = globalThis;
globalThis.self = globalThis;
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k), clear: () => store.clear(), key: i => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};
const doc = any();
doc.getElementById = () => any();
doc.querySelector = () => any();
doc.querySelectorAll = () => [];
doc.getElementsByClassName = () => [];
doc.getElementsByTagName = () => [];
doc.createElement = () => any();
doc.addEventListener = () => {};
doc.removeEventListener = () => {};
doc.hidden = false;
doc.visibilityState = "visible";
globalThis.document = doc;
try { Object.defineProperty(globalThis, "navigator", { value: { platform: "Linux", userAgent: "node", language: "en", onLine: false, clipboard: any() }, configurable: true }); } catch {}
// SIM_QUERY picks a review lane ("?review=atlas&phase=collapse"); lanes need the owner flag, set here for the run.
const query = process.env.SIM_QUERY ?? "";
if (query) store.set("infinite-simulation-original:owner:v1", "c33303c5c1e8818912f14a48185ca6a10208a52cbafed2f1133180bc6aa523c2");
globalThis.location = { href: `http://localhost/${query}`, search: query, hash: "", pathname: "/", host: "localhost", hostname: "localhost", protocol: "http:", reload() {} };
globalThis.history = { replaceState() {}, pushState() {} };
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
globalThis.getComputedStyle = () => any();
globalThis.HTMLElement = class {};
globalThis.Element = class {};
globalThis.Node = class {};
globalThis.Image = class {};
globalThis.Audio = class { play() { return Promise.resolve(); } pause() {} };
globalThis.AudioContext = class {};
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.alert = () => {};
globalThis.confirm = () => true;
globalThis.open = () => null;
globalThis.innerWidth = 1280; globalThis.innerHeight = 800;
globalThis.screen = { width: 1280, height: 800 };
globalThis.devicePixelRatio = 1;
globalThis.process.env.VUE_APP_DEV = "false";
globalThis.getSelection = () => any();
globalThis.scrollTo = () => {};
globalThis.focus = () => {};
globalThis.blur = () => {};
globalThis.FileReader = class { readAsText() {} };
globalThis.Blob = globalThis.Blob ?? class {};
globalThis.URL.createObjectURL = () => "";
globalThis.sessionStorage = globalThis.localStorage;
