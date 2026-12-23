# 3d-generator

Shared parts of browser-based generators for 3D-printable models: the page, the settings form,
the 3D view, the build loop and the downloads. A generator only brings its settings and its geometry.

Used by [skadis-generator](https://github.com/StefanRiese/skadis-generator) (where the look comes from),
[maze-box-generator](https://github.com/StefanRiese/maze-box-generator)
and [gridfinity-generator](https://github.com/StefanRiese/gridfinity-generator).

## Use

```sh
npm install three github:StefanRiese/3d-generator#v0.3.0
```

`index.html` only needs the title, the icon, `src/style.css` and `src/main.js`; the page is built by the script.

```css
/* src/style.css */
@import "3d-generator/style.css";
```

```js
// vite.config.js
import { defineConfig } from "vite";
import { generatorConfig } from "3d-generator/vite";
export default defineConfig(generatorConfig());
```

```js
// src/main.js
import * as THREE from "three";
import { createGenerator, replaceMeshes } from "3d-generator";
import { writeSTL } from "3d-generator/stl";
import { version } from "../package.json";

const params = [
  { group: "Size", main: true, key: "width", label: "Width", value: 40, min: 10, max: 200, step: 1 },
];
const model = new THREE.Group();
const material = new THREE.MeshStandardMaterial({ color: 0xd9661a, roughness: 0.6 });

createGenerator({
  page: { title: "My Generator", sub: "All values in mm.", repo: "my-generator", version },
  store: "my-generator",
  kinds: { part: { label: "Part", params, defaults: { width: 40 }, presets: [] } },
  setup: ({ viewer }) => viewer.scene.add(model),
  build({ P }) {
    const mesh = makePart(P); // { vertices: [x, y, z, …], triangles: [a, b, c, …] }
    replaceMeshes(model, [mesh], material);
    return { model, mesh, warnings: [], summary: `Part <strong>${P.width} mm</strong> wide` };
  },
  exports: ({ P, result }) => [
    { label: "Part (.stl)", file: `part_${P.width}.stl`, make: () => writeSTL("part", [result.mesh]) },
  ],
});
```

## What is in it

| File | Content |
|---|---|
| `src/generator.js` | `createGenerator`: puts everything together, builds after every change |
| `src/page.js` | page layout, links box, tabs for areas, options in the corner of the 3D view (checkbox, slider, part list) |
| `src/form.js` | settings form: kinds, presets, all setting types, reset per setting, link and browser storage |
| `src/viewer.js` | three.js view with lights and floor grid, light and dark |
| `src/downloads.js` | download buttons |
| `src/worker.js` | `connectWorker` / `serveWorker`: calls into a web worker (`3d-generator/worker` in the worker) |
| `src/stl.js` | binary STL, also in Node (`3d-generator/stl`) |
| `src/vite.js` | base Vite config (`3d-generator/vite`) |
| `src/style.css` | the look (`3d-generator/style.css`) |

Mark only the few settings that nearly everyone needs with `main: true`. Every other group becomes a folded line, so give the
groups names that say what is in them. A page with more than one task gets tabs with `addAreas`.

The options are described in the comments above each function.

## Change it

`npm test` checks the parts that run without a browser. To try a change in a generator before releasing it, run
`npm install ../3d-generator` there; do not commit that. Release: update `CHANGELOG.md` and the version in
`package.json`, tag `vx.y.z`, then install the new tag in the generators. They stay on their tag until then.

## License

[MIT](LICENSE)
