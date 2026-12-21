// Panel-complete Yggdrasil states for the balance checks (used by tools/ygg-past-end-loops.mjs --panel-states).
//
// State k (0..5): panels 1..k complete (open, every milestone, every single upgrade, every repeatable at the level its
// own last milestone amount pays, both challenges done; k = 5 also every trial tier), panel k + 1 open but empty,
// the world panel at position k / 5 of its span (YG total there, every world upgrade that total pays, cheapest
// first). Research, circuit and Ramus stages stay empty.
export const PANEL_ORDER = ["cinis", "germen", "radix", "ramus", "arbor"];
// Antimatter exponent each state should reach: the doom end, then each panel's end target (owner, 2026-12-21).
export const PANEL_TARGETS = [9e15, 1e17, 1e18, 1e19, 1e20, 1e25];
// Real days per panel WITH the root circuit (owner, 2026-12-21; AD celestial spacing, total 75 d = 1.5 x T).
export const PANEL_DAY_TARGETS = [5, 4.5, 19, 25.5, 21];

// The pacing targets assume a normal-mode root circuit layout at 60% of its placement cap
// (circuit-placement-design.md 2.5). Its exponent-equivalent share (EEL, log10 of the antimatter exponent factor) at
// state k: the cap of panel k + 1 at its start (k = 5: Arbor at its end). placement = placement-data.mjs.
export const MODEL_LAYOUT_RATIO = 0.6;
export function layoutModelLog(k, placement) {
  const { cap } = k >= 5 ? placement.stageValues("arbor", 1) : placement.stageValues(PANEL_ORDER[k], 0);
  return MODEL_LAYOUT_RATIO * cap;
}

export function applyPanelComplete(k, s, core, data) {
  const D = v => new Decimal(v);
  const lastGoal = id => core.SECTION[id].goals.at(-1).amount;
  const levelPaid = (id, log) => {
    const cap = core.upgradeCap(id);
    let level = 0;
    while ((cap === null || level < cap) && core.upgradeCostLog(id, level) <= log && level < 10000) level++;
    return level;
  };
  s.unlocked = true;
  PANEL_ORDER.forEach((id, index) => {
    const panel = s.panels[id];
    const complete = index < k;
    panel.open = index <= k;
    const total = complete ? D(lastGoal(id)) : D(0);
    panel.total = total;
    panel.amount = total;
    const upgrades = {};
    if (complete) {
      const log = Math.log10(lastGoal(id));
      for (const row of core.SECTION[id].upgrades) {
        upgrades[row.id] = row.repeating ? levelPaid(row.id, log) : 1;
      }
    }
    panel.upgrades = upgrades;
    panel.challenges = Object.fromEntries(core.SECTION[id].challenges.map(c => [c.id, complete]));
  });
  s.trials = Object.fromEntries(Object.keys(core.TRIALS).map(id => [id, k >= 5 ? 5 : 0]));
  // World: YG total at position k / 5, upgrades bought cheapest first with that total as a budget per row.
  const ygTotal = k === 0 ? D(0) : D(data.amountAt("world", k / 5, core.KNOBS));
  s.ygTotal = ygTotal;
  s.yg = D(0);
  const worldLog = ygTotal.gt(0) ? ygTotal.log10() : -Infinity;
  const main = {};
  for (const row of core.SECTION.world.upgrades) {
    const level = row.repeating ? levelPaid(row.id, worldLog) : (core.upgradeCostLog(row.id, 0) <= worldLog ? 1 : 0);
    if (level) main[row.id] = level;
  }
  s.main.upgrades = main;
  core.syncMilestones(s);
  return s;
}
