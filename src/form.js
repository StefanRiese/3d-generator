import { esc } from "./util.js";

/**
 * The settings form: a switch between the kinds, presets, and one row per
 * setting. A setting is
 *   { key, label, group, value, hint?, main?, when?, enabled?, type?, … }
 *     main     always visible; every other group is folded into a line of its own,
 *              marked "changed" while one of its settings differs from the default
 *     when     (P) → show the row; enabled: (P) → its inputs can be used
 *     type     none: slider with number field (min, max, step)
 *              "number": number field only (min, max?, step), with an optional
 *                button: action = { label, value: () => new value }
 *              "checkbox" (0 / 1)
 *              "choice": buttons, options = [{ v, label }]
 *              "select": drop-down, options = [{ v, label }]
 *              "text": text field; maxLength?, placeholder?
 *              "list": table, columns = [{ f, label, type?, min, max, step, when? }],
 *                kept as text "a:b:c;…"; newItem, itemLabel; a column's type is
 *                none (number), "text", or "select" with options = [{ v, label }]
 *              or a key of `types`
 *
 * A setting whose default is a string is kept as text, every other one as a number.
 *
 * types: { name: (p, value, onChange, kind) → { row, get, set, context?, hooks? } }
 *   context(P) runs whenever a setting changed; an editor that rebuilds its
 *   row calls hooks.after() afterwards, which puts the ↺ button back.
 * onNew runs before onChange when the whole design is replaced.
 */
export function createForm(form, { kinds, store, types = {}, migrate, onNew, onChange }) {
  const first = Object.keys(kinds)[0];
  const values = Object.fromEntries(Object.entries(kinds).map(([k, d]) => [k, { ...d.defaults }]));
  const editors = { list: listEditor, ...types };
  let kind = first;
  let inputs = {};
  let summary = "", summaryEl;
  const unfolded = new Set(); // folded groups the user opened; they stay open when the form is made anew

  // ---------------------------------------------------------- saved designs
  /** Known settings of one kind from [key, value] pairs, on top of its defaults. */
  function settingsOf(k, entries) {
    const { params, defaults } = kinds[k];
    const out = { ...defaults };
    for (const [key, v] of entries) {
      const p = params.find((x) => x.key === key);
      if (!p) continue;
      if (p.type === "list" || typeof p.value === "string") out[key] = String(v);
      else if (v !== "" && v !== null && Number.isFinite(Number(v))) out[key] = Number(v);
    }
    return out;
  }

  // the last design of every kind is kept in the browser; a shared link wins
  function readStored() {
    try {
      let st = JSON.parse(localStorage.getItem(store) ?? "null");
      if (st && migrate) st = migrate(st);
      if (!st || typeof st !== "object") return;
      for (const k of Object.keys(kinds)) {
        if (st.values?.[k] && typeof st.values[k] === "object") values[k] = settingsOf(k, Object.entries(st.values[k]));
      }
      if (Object.hasOwn(kinds, st.kind)) kind = st.kind;
    } catch { /* no storage or broken entry: start from the defaults */ }
  }
  function save() {
    values[kind] = params();
    try {
      localStorage.setItem(store, JSON.stringify({ kind, values }));
    } catch { /* storage full or blocked */ }
  }

  function readHash() {
    const h = location.hash.slice(1);
    if (!h) return;
    const q = new URLSearchParams(h);
    kind = Object.hasOwn(kinds, q.get("kind")) ? q.get("kind") : first;
    values[kind] = settingsOf(kind, q);
  }
  /** What differs from the defaults, as the part of the link behind "#". */
  function hash() {
    const q = new URLSearchParams();
    if (kind !== first) q.set("kind", kind);
    const d = kinds[kind].defaults;
    for (const [k, v] of Object.entries(params())) if (v !== d[k]) q.set(k, v);
    return q.toString();
  }

  // ---------------------------------------------------------- rows
  function changed() {
    syncReverts();
    onChange();
  }
  // a change that may show or hide other rows
  function switched() {
    sync();
    changed();
  }

  function kindSwitch() {
    const several = Object.keys(kinds).length > 1, presets = kinds[kind].presets ?? [];
    if (!several && !presets.length) return null;
    const fs = document.createElement("fieldset");
    fs.innerHTML = `<legend>${several ? "Make" : "Preset"}</legend>
      ${several ? `<div class="seg kinds" role="group" aria-label="What to make">${Object.entries(kinds)
        .map(([k, d]) => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${esc(d.label)}</button>`).join("")}</div>` : ""}
      ${presets.length ? `<select id="presets" aria-label="Start from a preset"><option value="">Start from a preset…</option>${presets
        .map((x, i) => `<option value="${i}">${esc(x.name)}</option>`).join("")}</select>` : ""}`;
    // a preset replaces all settings of this kind: its values on top of the defaults
    fs.querySelector("#presets")?.addEventListener("change", (e) => {
      const preset = e.target.value === "" ? null : presets[Number(e.target.value)];
      if (preset) replace({ ...kinds[kind].defaults, ...preset.values });
    });
    fs.querySelectorAll("button[data-kind]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.kind !== kind) open(b.dataset.kind);
    }));
    return fs;
  }

  function choiceRow(row, p, value, hint) {
    row.classList.add("choice");
    row.innerHTML = `<label>${p.label}</label><div class="seg" role="group" aria-label="${esc(p.label)}">${p.options
      .map((o) => `<button type="button" data-v="${o.v}">${o.label}</button>`).join("")}</div>${hint}`;
    let v = value;
    const btns = [...row.querySelectorAll("button")];
    const show = () => btns.forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.v) === v));
    btns.forEach((b) => b.addEventListener("click", () => { v = Number(b.dataset.v); show(); switched(); }));
    show();
    return { get: () => v, set: (x) => { v = x; show(); }, controls: btns };
  }

  function selectRow(row, p, value, hint, id) {
    row.classList.add("choice");
    row.innerHTML = `<label for="${id}">${p.label}</label><select id="${id}">${p.options
      .map((o) => `<option value="${o.v}">${o.label}</option>`).join("")}</select>${hint}`;
    const sel = row.querySelector("select");
    const set = (x) => {
      sel.value = x;
      if (sel.selectedIndex < 0) sel.value = p.value; // unknown value in a link
    };
    set(value);
    sel.addEventListener("change", switched);
    return { get: () => Number(sel.value), set, controls: [sel] };
  }

  function checkRow(row, p, value, hint, id) {
    row.classList.add("check");
    row.innerHTML = `<label for="${id}"><input type="checkbox" id="${id}" /> ${p.label}</label>${hint}`;
    const check = row.querySelector("input");
    check.checked = !!value;
    check.addEventListener("change", switched);
    return { get: () => (check.checked ? 1 : 0), set: (x) => { check.checked = !!x; }, controls: [check] };
  }

  function textRow(row, p, value, hint, id) {
    row.classList.add("text");
    row.innerHTML = `<label for="${id}">${p.label}</label><input type="text" id="${id}" maxlength="${p.maxLength ?? 200}"
      placeholder="${esc(p.placeholder ?? "")}" />${hint}`;
    const input = row.querySelector("input");
    input.value = value;
    input.addEventListener("input", changed);
    return { get: () => input.value, set: (x) => { input.value = x; }, controls: [input] };
  }

  function numberRow(row, p, value, hint, id) {
    const slider = p.type !== "number";
    const range = `min="${p.min}"${p.max === undefined ? "" : ` max="${p.max}"`} step="${p.step}"`;
    if (!slider) row.classList.add("plain");
    row.innerHTML = `<label for="${id}">${p.label}</label>
      ${slider ? `<input type="range" ${range} aria-label="${esc(`${p.group} ${p.label}`)}" />`
        : p.action ? `<button type="button" class="act">${esc(p.action.label)}</button>` : "<span></span>"}
      <input type="number" id="${id}" ${range} />${hint}`;
    const num = row.querySelector('input[type="number"]'), sl = row.querySelector('input[type="range"]');
    const act = row.querySelector(".act");
    const set = (x) => { num.value = x; if (sl) sl.value = x; };
    set(value);
    sl?.addEventListener("input", () => { num.value = sl.value; changed(); });
    num.addEventListener("input", () => { if (sl) sl.value = num.value; changed(); });
    act?.addEventListener("click", () => { set(p.action.value()); changed(); });
    return {
      get: () => {
        const v = Number(num.value);
        return Number.isFinite(v) && num.value !== "" ? Math.min(Math.max(v, p.min), p.max ?? Infinity) : p.value;
      },
      set, controls: [sl, num, act].filter(Boolean), showsDefault: true,
    };
  }

  function buildForm(vals) {
    form.innerHTML = "";
    inputs = {};
    const head = kindSwitch();
    if (head) form.append(head);
    const { params: list } = kinds[kind];
    // main settings always visible, the other groups one by one folded away
    const folds = document.createElement("div");
    folds.id = "folds";
    let fs;
    for (const p of list) {
      if (!fs || fs.dataset.group !== p.group || !!fs.closest(".fold") === !!p.main) {
        fs = document.createElement("fieldset");
        fs.dataset.group = p.group;
        fs.innerHTML = `<legend>${p.group}</legend>`;
        if (p.main) form.append(fs);
        else folds.append(fold(p.group, fs));
      }
      const id = `p-${p.key}`;
      const hint = p.hint ? `<div class="hint">${p.hint}</div>` : "";
      let entry;
      if (editors[p.type]) {
        entry = editors[p.type](p, vals[p.key], changed, kind);
      } else {
        const row = document.createElement("div");
        row.className = "row";
        const make = { choice: choiceRow, select: selectRow, checkbox: checkRow, text: textRow }[p.type] ?? numberRow;
        entry = { row, ...make(row, p, vals[p.key], hint, id) };
      }
      inputs[p.key] = { ...entry, p };
      fs.append(entry.row);
    }
    // what the design needs, right below the main settings
    summaryEl = document.createElement("p");
    summaryEl.id = "summary";
    summaryEl.setAttribute("aria-live", "polite");
    form.append(summaryEl);
    setSummary(summary);
    if (folds.childElementCount) form.append(folds);
    for (const [k, entry] of Object.entries(inputs)) addRevert(k, entry);
    sync();
    syncReverts();
  }

  /** A line with the name of the group that opens its settings. */
  function fold(group, fs) {
    const d = document.createElement("details");
    d.className = "fold";
    d.innerHTML = `<summary>${group}<span class="changed">changed</span></summary>`;
    d.open = unfolded.has(group);
    d.addEventListener("toggle", () => (d.open ? unfolded.add(group) : unfolded.delete(group)));
    d.append(fs);
    return d;
  }

  // small ↺ behind each setting, shown once it differs from the default
  function addRevert(key, entry) {
    const def = kinds[kind].defaults[key];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "revert";
    btn.innerHTML = REVERT_ICON;
    btn.setAttribute("aria-label", `Reset ${entry.p.group}: ${entry.p.label} to default`);
    btn.title = entry.showsDefault ? `Reset to default (${def})` : "Reset to default";
    btn.addEventListener("click", () => { entry.set(def); switched(); });
    entry.revert = btn;
    // lists: in the header row; others: on the setting's line, before the hint
    const place = () => {
      const head = entry.row.querySelector(".obj-head span:last-child");
      if (head) head.append(btn);
      else entry.row.insertBefore(btn, entry.row.querySelector(":scope > .hint"));
    };
    if (entry.hooks) entry.hooks.after = place;
    place();
  }

  function syncReverts() {
    const d = kinds[kind].defaults;
    for (const [k, entry] of Object.entries(inputs)) entry.revert.classList.toggle("off", entry.get() === d[k]);
  }

  /** Shows the rows that apply to the current settings and hides the others. */
  function sync() {
    const P = params();
    for (const { row, p, controls } of Object.values(inputs)) {
      if (p.enabled) controls?.forEach((c) => (c.disabled = !p.enabled(P)));
      row.hidden = p.when ? !p.when(P) : false;
    }
    for (const entry of Object.values(inputs)) entry.context?.(P);
    for (const fs of form.querySelectorAll("fieldset[data-group]")) {
      fs.hidden = ![...fs.querySelectorAll(":scope > .row")].some((r) => !r.hidden);
      const d = fs.closest(".fold");
      if (d) d.hidden = fs.hidden;
    }
  }

  // ---------------------------------------------------------- outside
  /** The current settings: { key: value }. */
  function params() {
    return Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.get()]));
  }
  /** Replaces the whole design of the current kind. */
  function replace(vals) {
    buildForm(vals);
    onNew();
    onChange();
  }
  /** The settings of any kind, also of one that is not shown. */
  function valuesOf(k) {
    return k === kind ? params() : { ...values[k] };
  }
  /** Shows a kind; `vals` replace its settings (missing ones: defaults), without them it stays as it was. */
  function open(k, vals) {
    if (!Object.hasOwn(kinds, k)) throw new Error(`unknown kind ${k}`);
    values[kind] = params();
    if (vals) values[k] = { ...kinds[k].defaults, ...vals };
    if (k !== kind) summary = "";
    kind = k;
    replace(values[k]);
  }
  function setSummary(html) {
    summary = html;
    summaryEl.innerHTML = html;
    summaryEl.hidden = !html;
  }

  readStored();
  readHash();
  buildForm(values[kind]);
  return {
    get kind() { return kind; },
    params, valuesOf, open, replace, sync, hash, save, setSummary,
    reset: () => replace(kinds[kind].defaults),
  };
}

const REVERT_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 6.5A5 5 0 1 1 3 9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M2 3v4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// editor for a list setting ("a:b:c;…"), one input per column (p.columns)
function listEditor(p, value, onChange) {
  const hooks = {};
  const cols = p.columns;
  const item = p.itemLabel ?? "item";
  const parse = (v) => String(v ?? "").split(";").map((e) => e.split(":")).filter((f) => f.length === cols.length)
    .map((f) => Object.fromEntries(cols.map((c, k) => [c.f, c.type === "text" ? f[k] : Number(f[k])])));
  const valid = (o) => cols.every((c) => c.type === "text" || (c.type === "select" && c.options.some((x) => x.v === o[c.f])) || (c.type !== "select" && Number.isFinite(o[c.f]) && o[c.f] >= (c.min ?? 0)));
  const format = (list) => list.filter(valid)
    .map((o) => cols.map((c) => (c.type === "text" ? String(o[c.f]).replace(/[:;]/g, " ") : o[c.f])).join(":")).join(";");
  // columns may depend on other settings (when, label as a function); hidden
  // columns keep their values
  let ctx = {};
  const label = (c) => (typeof c.label === "function" ? c.label(ctx) : c.label);
  const shown = () => cols.filter((c) => !c.when || c.when(ctx));
  const signature = () => shown().map((c) => `${c.f}:${label(c)}`).join(",");
  const row = document.createElement("div");
  row.className = "row list";
  let list = parse(value);
  const render = () => {
    const vis = shown();
    const template = vis.map((c) => (c.type ? "minmax(0, 1.6fr)" : "minmax(0, 1fr)")).join(" ") + " 30px";
    row.innerHTML = `<div class="obj-head" style="grid-template-columns:${template}">${vis.map((c) => `<span>${label(c)}</span>`).join("")}<span></span></div>
      ${list.map((o, i) => `<div class="obj" data-i="${i}" style="grid-template-columns:${template}">
        ${vis.map((c) => c.type === "text"
          ? `<input type="text" data-f="${c.f}" value="${esc(o[c.f])}" aria-label="${item} ${i + 1} ${label(c)}" />`
          : c.type === "select"
          ? `<select data-f="${c.f}" aria-label="${item} ${i + 1} ${label(c)}">${c.options.map((x) =>
            `<option value="${x.v}"${x.v === o[c.f] ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select>`
          : `<input type="number" data-f="${c.f}" min="${c.min}" max="${c.max}" step="${c.step}" value="${o[c.f]}" aria-label="${item} ${i + 1} ${label(c)}" />`).join("")}
        <button type="button" class="del" aria-label="Remove ${item} ${i + 1}">×</button></div>`).join("")}
      <button type="button" class="add">Add ${item}</button>${p.hint ? `<div class="hint">${p.hint}</div>` : ""}`;
    row.querySelectorAll(".obj").forEach((el) => {
      const i = Number(el.dataset.i);
      el.querySelectorAll("input, select").forEach((inp) => inp.addEventListener("input", () => {
        const c = cols.find((x) => x.f === inp.dataset.f);
        list[i][c.f] = c.type === "text" ? inp.value : Number(inp.value);
        onChange();
      }));
      el.querySelector(".del").addEventListener("click", () => { list.splice(i, 1); render(); onChange(); });
    });
    row.querySelector(".add").addEventListener("click", () => {
      const o = { ...p.newItem };
      for (const c of cols) if (c.type === "text") o[c.f] = `${o[c.f] ?? item} ${list.length + 1}`;
      list.push(o);
      render();
      onChange();
    });
    hooks.after?.();
  };
  render();
  const context = (P) => {
    const before = signature();
    ctx = P;
    if (signature() !== before) render();
  };
  return { row, hooks, context, get: () => format(list), set: (v) => { list = parse(v); render(); } };
}
