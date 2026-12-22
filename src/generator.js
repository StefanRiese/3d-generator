import { mountPage } from "./page.js";
import { createForm } from "./form.js";
import { createViewer } from "./viewer.js";
import { createDownloads } from "./downloads.js";

/**
 * A whole generator page. The app supplies its settings and the geometry:
 *   page      see mountPage
 *   store     localStorage key of the last design
 *   kinds     what can be made: { key: { label, params, defaults, presets } }
 *   types     extra setting types, see createForm
 *   migrate   turns an older stored entry into { kind, values }
 *   view      see createViewer
 *   delay     ms to wait after a change before building
 *   setup     called once with { page, form, viewer, refresh } before the first build
 *   build     ({ kind, P }) → { model, warnings, message, summary }, may be async
 *               model     object the camera is pointed at
 *               warnings  list of texts; message: shown when there are none
 *               summary   HTML shown below the main settings
 *   exports   ({ kind, P, result }) → download items, see createDownloads;
 *             result is what build returned, or null before the first build
 */
export function createGenerator({ page: about, store, kinds, types, migrate, view, delay = 350, setup, build, exports }) {
  const page = mountPage(about);
  const viewer = createViewer(page.viewer, view);
  const downloads = createDownloads(page.downloads, (e) => page.setStatus(`Export failed: ${e.message}`, "error"));

  let framed = false; // the camera stays where the user put it until something new is made
  let building = false, queued = false, changes = 0, timer, result = null;

  const form = createForm(page.form, {
    kinds, store, types, migrate,
    onNew: () => { framed = false; result = null; },
    onChange: () => {
      changes++;
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    },
  });

  async function run() {
    if (building) { queued = true; return; }
    building = true;
    const started = changes;
    form.sync();
    const kind = form.kind, P = form.params();
    const hash = form.hash();
    history.replaceState(null, "", `${location.pathname}${location.search}${hash ? "#" + hash : ""}`);
    form.save();
    page.setStatus("Building…", "busy");
    try {
      downloads.enable(false);
      downloads.show(exports({ kind, P, result }));
      const r = await build({ kind, P });
      const current = started === changes; // nothing changed meanwhile
      if (current) result = r;
      form.sync();
      if (!framed) { viewer.frame(r.model); framed = current; }
      if (r.summary !== undefined) form.setSummary(r.summary);
      const warnings = r.warnings ?? [];
      page.setStatus(warnings.length ? `Built with warnings: ${warnings.join(", ")}` : r.message ?? "", warnings.length ? "error" : "");
      if (current) {
        downloads.show(exports({ kind, P, result }));
        downloads.enable(true);
      }
    } catch (e) {
      console.error(e);
      page.setStatus(`Error: ${e.message}`, "error");
    } finally {
      building = false;
      if (queued) { queued = false; run(); }
    }
  }

  /** Builds again without a changed setting; frame: point the camera at the result. */
  function refresh({ frame = false } = {}) {
    if (frame) framed = false;
    return run();
  }

  page.reset.addEventListener("click", () => form.reset());
  const app = { page, form, viewer, refresh };
  setup?.(app);
  run();
  return app;
}
