const TYPES = { stl: "model/stl", step: "model/step", "3mf": "model/3mf", png: "image/png" };

/** Hands data (Blob, ArrayBuffer, string) to the browser as a file download. */
export function saveFile(name, data) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: TYPES[name.split(".").pop()] ?? "" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/**
 * The buttons of the download section. Items: { label, file, make, primary, part }.
 *   make     returns the file's content, or a promise of it
 *   file     file name, or a function returning it (called after make)
 *   primary  wide accent button on top
 *   part     items of the same part share one row: name, then one button each
 */
export function createDownloads(root, onError) {
  let items = [], buttons = [], signature = "";

  const button = (i) => {
    const x = items[i];
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = x.label;
    if (x.primary) b.className = "primary";
    if (x.part) b.setAttribute("aria-label", `${x.part} (${x.label})`);
    b.addEventListener("click", async () => {
      const item = items[i], before = signature; // the item of the latest build
      b.disabled = true;
      b.textContent = "Preparing…";
      try {
        const data = await item.make();
        saveFile(typeof item.file === "function" ? item.file() : item.file, data);
      } catch (e) {
        onError(e);
      } finally {
        b.textContent = item.label;
        if (signature === before) b.disabled = !enabled;
      }
    });
    return b;
  };

  let enabled = false;
  function enable(on) {
    enabled = on;
    for (const b of buttons) b.disabled = !on;
  }

  /** Shows these items; the buttons stay the same elements while their labels do. */
  function show(list) {
    items = list;
    const sig = JSON.stringify(list.map((x) => [x.label, x.part, !!x.primary]));
    if (sig === signature) return;
    signature = sig;
    buttons = list.map((_, i) => button(i));
    const rows = new Map(), grid = document.createElement("div"), top = [];
    grid.className = "grid";
    list.forEach((x, i) => {
      if (x.primary) { top.push(buttons[i]); return; }
      if (!x.part) { grid.append(buttons[i]); return; }
      if (!rows.has(x.part)) {
        const row = document.createElement("div");
        row.className = "dlrow";
        const name = document.createElement("span");
        name.textContent = x.part;
        row.append(name);
        rows.set(x.part, row);
      }
      rows.get(x.part).append(buttons[i]);
    });
    root.replaceChildren(...top, ...rows.values(), ...(grid.children.length ? [grid] : []));
    enable(enabled);
  }

  return { show, enable };
}
