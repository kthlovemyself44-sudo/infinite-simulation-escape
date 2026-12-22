// Page script for tools/bignum-perf.mjs --scan: the balance summary and the "자원 +N" drawer at the longest numbers the
// game can write. First as they are (with 5 s of layout-shift watching), then with every row set to the longest forms
// (display only: the shell stops reading the engine). A fault is text out of its box, cut, or over another cell.
// Result in window.__res; faults must be empty everywhere (ead7177 failed at 390 and 412 px: "<RM> + <iM>i").
// Lanes: "?review=atlas&phase=ygg-complete" (RM in the drawer) and "?review=atlas" (RM in the summary).
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  window.__res = null;
  const shifts = [];
  new PerformanceObserver(list => shifts.push(...list.getEntries().map(e => e.value))).observe({ type: "layout-shift" });
  const textRects = el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].filter(r => r.width > 1);
  };
  const crosses = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6;
  const faults = (cells, box) => {
    const list = [...document.querySelectorAll(cells)].filter(el => el.offsetWidth).map(el => ({ el, rects: textRects(el) }));
    return list.flatMap(({ el, rects }, i) => {
      const out = [];
      const text = el.textContent.trim();
      const limit = Math.min(el.closest(box).getBoundingClientRect().right, window.innerWidth);
      if (rects.some(r => r.right > limit + 1)) out.push(`out: ${text}`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "hidden") out.push(`cut: ${text}`);
      for (const other of list.slice(i + 1)) {
        if (rects.some(a => other.rects.some(b => crosses(a, b)))) out.push(`over: ${text} / ${other.el.textContent.trim()}`);
      }
      return out;
    });
  };
  const measure = () => ({
    stacked: Boolean(document.querySelector(".own-summary.is-stacked")),
    faults: [...faults(".own-resource-ledger--extra dt,.own-resource-ledger--extra dd", ".own-resource-ledger>div"),
      ...faults(".own-summary dt,.own-summary dd", ".own-summary")],
    smallestFont: Math.min(...[...document.querySelectorAll(".own-resource-ledger--extra dd")]
      .map(el => parseFloat(getComputedStyle(el).fontSize))),
  });
  const findShell = vm => (vm.summaryRows && vm.resources ? vm : vm.$children.map(findShell).find(Boolean));
  const run = async () => {
    await sleep(6000);
    const drawer = document.querySelector(".own-wallet-drawer");
    if (drawer) drawer.open = true;
    await sleep(1500);
    const result = { now: measure() };
    shifts.length = 0;
    await sleep(5000);
    result.layoutShift = shifts.reduce((a, b) => a + b, 0);
    const shell = findShell(document.querySelector(".own-shell").__vue__.$root);
    EventHub.ui.offAll(shell);
    for (const value of ["9.99e999,999,999", "9.99e9.999e99"]) {
      shell.resources = shell.resources.map(row => ({ ...row, value: row.id === "im" ? "9.99e308" : value,
        flow: `+${value}/s`, trend: "up" }));
      shell.energy = value;
      shell.production = value;
      await sleep(1200);
      result[value] = measure();
    }
    return result;
  };
  run().then(result => { window.__res = result; }, error => { window.__res = `ERR ${error.stack}`; });
  return "started";
})();
