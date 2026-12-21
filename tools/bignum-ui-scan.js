// Page script for tools/bignum-perf.mjs --scan: 360 px checks on every screen of the shell.
// - overflow: number text outside the viewport or its card, clipped number boxes, page side-scroll
// - flicker: a button whose enabled/bought look changes and changes back within 0.8 s (the steady guard's hold)
// - notation: big values in each notation and both exponent thresholds (no NaN, Infinity or "Infinite")
// Result in window.__res.
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const scanOverflow = () => {
    const root = document.querySelector(".own-scroll") || document.body;
    const bad = [];
    const vw = document.documentElement.clientWidth;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!/\d/u.test(n.textContent)) continue;
      const el = n.parentElement;
      if (!el || el.closest("footer,nav,svg,details:not([open]),.own-sr,.CodeMirror")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const card = el.closest("button,article,li,section,label,.sp-buy");
      const cr = card?.getBoundingClientRect();
      for (const rr of range.getClientRects()) {
        if (rr.width === 0) continue;
        if (rr.right > vw + 0.5 || rr.left < -0.5) bad.push(`vp:${n.textContent.trim().slice(0, 30)}`);
        else if (cr && cr.width > 20 && (rr.right > cr.right + 1 || rr.left < cr.left - 1)) {
          bad.push(`card:${n.textContent.trim().slice(0, 30)}`);
        }
      }
    }
    for (const el of root.querySelectorAll("*")) {
      const cs = getComputedStyle(el);
      if (el.clientWidth <= 2 || cs.clipPath.startsWith("inset") ||
        el.closest("details:not([open]),svg,.CodeMirror,.own-sr")) continue;
      if (el.scrollWidth > el.clientWidth + 1 && !["visible", "auto", "scroll"].includes(cs.overflowX) &&
        /\d/u.test(el.textContent)) bad.push(`cut:${String(el.className || el.tagName).slice(0, 30)}:${el.textContent.trim().slice(0, 20)}`);
    }
    if (document.documentElement.scrollWidth > vw + 1) bad.push("page-hscroll");
    return [...new Set(bad)];
  };
  // Samples every button's look for `ms`; counts on->off->on or off->on->off within 800 ms.
  const scanFlicker = async ms => {
    const look = b => `${b.disabled}|${[...b.classList].filter(c => /able|bought|active|ready|afford|dim|off|on/u.test(c)).sort().join(".")}`;
    const history = new Map();
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const now = performance.now();
      document.querySelectorAll(".own-shell button").forEach((b, i) => {
        const key = `${i}:${b.textContent.trim().slice(0, 12)}`;
        const h = history.get(key) ?? [];
        const v = look(b);
        if (!h.length || h.at(-1).v !== v) h.push({ v, t: now });
        history.set(key, h);
      });
      await sleep(50);
    }
    const flickers = [];
    for (const [key, h] of history) {
      for (let i = 2; i < h.length; i++) {
        if (h[i].v === h[i - 2].v && h[i].t - h[i - 1].t < 800) flickers.push(key);
      }
    }
    return [...new Set(flickers)];
  };
  // Runs on the settings screen: the exponent thresholds go through the screen's own selects.
  const notationCheck = async () => {
    const comma = document.getElementById("own-digits-comma");
    const nested = document.getElementById("own-digits-notation");
    const pick = async (el, value) => {
      el.value = String(value);
      el.dispatchEvent(new Event("change"));
      await sleep(100);
    };
    const values = ["1e12345", "1e10000000000", "1e9000000000000000", "1.5e+10000000000000000", "4.86e+1e+20", "2e+1e+22", "4.86e+1e+25"]
      .map(t => new Decimal(t));
    const out = {};
    const keep = { notation: player.options.notation, comma: comma.value, nested: nested.value };
    for (const key of ["scientific", "engineering", "mixedScientific", "logarithm", "letters"]) {
      Notation[key].setAsCurrent();
      for (const [c, n] of [[5, 9], [3, 15]]) {
        await pick(nested, n);
        await pick(comma, c);
        await pick(nested, n);
        out[`${key} ${c}/${n}`] = values.map(v => format(v, 2, 2));
      }
    }
    Notations.find(keep.notation).setAsCurrent();
    await pick(nested, keep.nested);
    await pick(comma, keep.comma);
    const bad = Object.entries(out).filter(([, list]) => list.some(t => /NaN|Infinit|undefined/u.test(t)));
    return { samples: out, bad: bad.map(([k]) => k), sampleText: document.querySelector(".utils-digit-sample")?.textContent };
  };
  const run = async () => {
    await sleep(1500);
    const overflow = {};
    const flicker = {};
    let notation = null;
    let screens = 0;
    const tabs = [...document.querySelectorAll("button.own-nav__tab")].map(b => b.dataset.tab);
    for (const g of tabs) {
      document.querySelector(`button.own-nav__tab[data-tab="${g}"]`)?.click();
      await sleep(300);
      const n = document.querySelectorAll(".own-subnav button").length;
      for (let i = 0; i < Math.max(1, n); i++) {
        const s = [...document.querySelectorAll(".own-subnav button")][i];
        s?.click();
        await sleep(600);
        const name = `${g}/${s?.textContent.trim() || ""}`;
        const a = scanOverflow();
        if (a.length) {
          await sleep(1200);
          const b = scanOverflow();
          if (b.length) overflow[name] = b;
        }
        const f = await scanFlicker(2500);
        if (f.length) flicker[name] = f;
        if (!notation && document.getElementById("own-digits-notation")) notation = await notationCheck();
        screens++;
      }
    }
    return { screens, overflow, flicker, notation, hidden: document.hidden };
  };
  window.__res = null;
  setTimeout(async () => {
    try { window.__res = await run(); } catch (e) { window.__res = `ERR ${e.stack}`; }
  }, 0);
  return "started";
})();
