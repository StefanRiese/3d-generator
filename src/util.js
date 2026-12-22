const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
/** Text made safe for use in HTML and in attributes. */
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ENTITIES[c]);
