import { esc } from "./util.js";

const AUTHOR = "https://github.com/StefanRiese";
const DONATE = "https://www.paypal.com/paypalme/stefanriese";

/**
 * Builds the page: settings and downloads on the left, 3D view on the right,
 * links in its lower right corner. Returns the elements to fill.
 *   title, sub   heading and the line below it (plain text)
 *   logo         image next to the heading
 *   repo         repository name, for the source and changelog links
 *   version      shown behind the changelog link
 *   credits      HTML of a second line of links, e.g. for third-party parts
 */
export function mountPage({ title, sub, logo = "./logo.svg", repo, version, credits }) {
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${text}</a>`;
  const source = `${AUTHOR}/${repo}`;
  document.body.insertAdjacentHTML("afterbegin", `
  <aside id="panel">
    <div id="settings">
      <header>
        <h1><img src="${esc(logo)}" alt="" width="36" height="36" /> ${esc(title)}</h1>
        <p class="sub">${esc(sub)}</p>
      </header>
      <form id="params" autocomplete="off"></form>
      <div class="actions">
        <button type="button" id="reset" class="secondary">Reset to defaults</button>
        <button type="button" id="share" class="secondary">Copy link</button>
      </div>
    </div>
    <section id="downloads">
      <h2>Download</h2>
      <div id="dl"></div>
    </section>
  </aside>
  <main id="viewer">
    <div id="status" role="status" hidden></div>
    <div id="toggles"></div>
  </main>
  <footer id="links">
    <p>${link(source, "Source on GitHub")} · ${link(`${source}/blob/main/CHANGELOG.md`, `Changelog v${esc(version)}`)} ·
      Made by ${link(AUTHOR, "Stefan Riese")} · ${link(DONATE, "Buy me a coffee")}</p>
    ${credits ? `<p>${credits}</p>` : ""}
  </footer>`);
  const $ = (id) => document.getElementById(id);
  const status = $("status");
  const share = $("share");
  share.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      share.textContent = "Link copied";
    } catch {
      share.textContent = "Copy failed"; // no clipboard access, e.g. on plain http
    }
    setTimeout(() => (share.textContent = "Copy link"), 1500);
  });
  return {
    form: $("params"), viewer: $("viewer"), toggles: $("toggles"), downloads: $("dl"), reset: $("reset"),
    /** Message in the upper left corner of the view; cls: "", "busy" or "error". */
    setStatus(text, cls = "") {
      status.textContent = text;
      status.className = cls;
      status.hidden = !text;
    },
  };
}

/**
 * Tabs above the form that split a page into areas, e.g. single parts and a planner.
 * items = [{ label, onClick }], or { label, href } for an area that is a page of its own.
 * Returns show(index), which marks the area that is open.
 */
export function addAreas(form, items) {
  const nav = document.createElement("nav");
  nav.id = "areas";
  nav.setAttribute("aria-label", "Areas");
  const tabs = items.map(({ label, href, onClick }) => {
    const t = document.createElement(href ? "a" : "button");
    if (href) t.href = href;
    else {
      t.type = "button";
      t.addEventListener("click", () => { if (!t.hasAttribute("aria-current")) onClick(); });
    }
    t.textContent = label;
    return t;
  });
  nav.append(...tabs);
  form.before(nav);
  return (index) => tabs.forEach((t, i) => (i === index ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current")));
}

/** Checkbox in the upper right corner of the view; returns its input. */
export function addToggle(root, label, checked, onChange) {
  const el = document.createElement("label");
  el.innerHTML = `<input type="checkbox" /> ${esc(label)}`;
  const input = el.querySelector("input");
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  root.append(el);
  return input;
}

/** Slider (0 to 1) in the upper right corner of the view; returns its input. */
export function addSlider(root, label, value, onChange) {
  const el = document.createElement("label");
  el.className = "slider";
  el.innerHTML = `${esc(label)} <input type="range" min="0" max="1" step="0.01" />`;
  const input = el.querySelector("input");
  input.value = value;
  input.addEventListener("input", () => onChange(Number(input.value)));
  root.append(el);
  return input;
}

/**
 * Foldable list in the view with one checkbox per part, to hide single parts.
 * show(names, hidden) lists the parts; `hidden` is the set of names switched
 * off, changed in place before onChange is called.
 */
export function addPartList(root, onChange) {
  const el = document.createElement("details");
  el.id = "show";
  el.open = true;
  el.innerHTML = '<summary>Show</summary><div id="parts"></div>';
  root.append(el);
  const list = el.querySelector("div");
  return {
    show(names, hidden) {
      list.replaceChildren();
      for (const name of names) {
        addToggle(list, name, !hidden.has(name), (on) => {
          if (on) hidden.delete(name); else hidden.add(name);
          onChange();
        });
      }
    },
  };
}
