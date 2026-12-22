import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/**
 * 3D view filling `el`: z is up, floor grid at z = 0, colors follow the
 * system's light or dark setting.
 *   front  side the model is seen from: 1 = from +y, -1 = from -y
 *   grid   size of the floor grid in mm (10 mm squares)
 */
export function createViewer(el, { front = -1, grid: gridSize = 400 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 10000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(150, 250 * front, 300);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(-200, -100 * front, 100);
  scene.add(sun, fill);

  // calls fn(dark) now and whenever the color scheme changes
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  const onScheme = (fn) => {
    fn(scheme.matches);
    scheme.addEventListener("change", () => fn(scheme.matches));
  };

  const floor = new THREE.Group();
  scene.add(floor);
  onScheme((dark) => {
    for (const g of floor.children) g.dispose();
    floor.clear();
    const grid = new THREE.GridHelper(gridSize, gridSize / 10, ...(dark ? [0x5a5a60, 0x3a3a3f] : [0x999999, 0xcccccc]));
    grid.rotation.x = Math.PI / 2;
    grid.material.transparent = true;
    grid.material.opacity = dark ? 0.6 : 0.35;
    floor.add(grid);
  });

  function resize() {
    const { clientWidth: w, clientHeight: h } = el;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(el);
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

  /** Points the camera at an object so that it fits the view. */
  function frame(object) {
    object.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(object);
    if (bb.isEmpty()) return;
    const c = bb.getCenter(new THREE.Vector3());
    // further away on narrow (portrait) views, so the whole model fits
    const r = bb.getSize(new THREE.Vector3()).length() * Math.max(1, 1.1 / camera.aspect);
    controls.target.copy(c);
    camera.position.set(c.x + r * 0.9, c.y + r * 1.4 * front, c.z + r * 0.8);
    floor.position.set(c.x, c.y, 0);
    controls.update();
  }

  return { scene, camera, controls, renderer, floor, frame, onScheme };
}

/**
 * Geometry of a mesh: { vertices (xyz…), triangles (abc…), normals? }, or a
 * flat list of coordinates with 9 numbers per triangle.
 */
export function toGeometry(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(m.vertices ?? m, 3));
  if (m.triangles) g.setIndex(new THREE.Uint32BufferAttribute(m.triangles, 1));
  if (m.normals) g.setAttribute("normal", new THREE.Float32BufferAttribute(m.normals, 3));
  else g.computeVertexNormals();
  return g;
}

/** Replaces the content of a group by these meshes. */
export function replaceMeshes(group, meshes, material) {
  for (const c of group.children) c.geometry.dispose();
  group.clear();
  for (const m of meshes) group.add(new THREE.Mesh(toGeometry(m), material));
}
