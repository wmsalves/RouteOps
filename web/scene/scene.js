import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Gera as imagens de src/assets/scene. Os parâmetros do endereço estão no README.
const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 2400), H = +(q.get('h') || 1500), N = +(q.get('n') || 90), VIEW = +(q.get('view') || 47);
const CX = +(q.get('cx') || 0), CZ = +(q.get('cz') || 0);
const C = { ground: '#e1e8f3', road: '#c2cede', mark: '#eef3fb', lot: '#edf1f8', wall: '#f8fafd', wall2: '#e2e9f4', roof: '#b4c6e2', glass: '#6f9bdc',
  blue: '#2f6fe0', blue2: '#1e55bd', yellow: '#ff8a2b', kraft: '#e0ad74', tape: '#fff1d6', tree: '#c3d3ea', tree2: '#a9c0e0', trunk: '#a3adbd', dark: '#2b3f49', orange: '#ff7a3d', brick: '#8fb2ea' };
const scene = new T.Scene();
scene.background = new T.Color(C.ground);
const mats = {};
const mat = (c) => mats[c] ??= new T.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0 });
const add = (g, c, x, y, z, p = scene) => { const m = new T.Mesh(g, mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
const box = (w, h, d, c, x, y, z, r = 0.08, p = scene) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), c, x, y + h / 2, z, p);
const cyl = (r, h, c, x, y, z, p = scene, r2 = r) => add(new T.CylinderGeometry(r2, r, h, 40), c, x, y + h / 2, z, p);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];

const floor = add(new T.PlaneGeometry(300, 300), C.ground, 0, 0, 0); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
const LINES = [-40, -28, -16, -4, 8, 20, 32, 44], RW = 2.7;
for (const v of LINES) {
  box(RW, 0.04, 120, C.road, v, 0, 0, 0.01); box(120, 0.041, RW, C.road, 0, 0, v, 0.01);
}
for (const v of LINES) for (let t = -46; t < 46; t += 1.5) {
  if (LINES.some((l) => Math.abs(l - t) < 2)) continue;
  box(0.1, 0.02, 0.7, C.mark, v, 0.04, t, 0.01); box(0.7, 0.02, 0.1, C.mark, t, 0.04, v, 0.01);
}
const lot = (x, z) => box(9, 0.16, 9, C.lot, x, 0, z, 0.6);

function tree(x, z, s = 1) {
  cyl(0.09 * s, 0.6 * s, C.trunk, x, 0.1, z);
  const c = pick([C.tree, C.tree2]);
  for (const [dx, y, dz, r] of [[0, 1.05, 0, 0.52], [0.28, 0.85, 0.12, 0.34], [-0.24, 0.88, 0.2, 0.36]]) add(new T.SphereGeometry(r * s, 24, 18), c, x + dx * s, y * s, z + dz * s);
}
function windows(w, h, d, x, y, z, rows, cols, c = C.glass) {
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const yy = y + (i + 0.5) * (h / rows) - 0.24, k = (j + 0.5) / cols - 0.5;
    box(w / cols * 0.52, 0.48, 0.08, c, x + k * w, yy, z + d / 2, 0.03); box(0.08, 0.48, d / cols * 0.52, c, x + w / 2, yy, z + k * d, 0.03);
  }
}
function tower(x, z, w, h, d, c = C.wall) {
  box(w, h, d, c, x, 0.12, z, 0.14); windows(w, h - 0.7, d, x, 0.5, z, Math.round(h / 0.95), Math.max(2, Math.round(w / 0.85)));
  box(w * 0.86, 0.12, d * 0.86, C.roof, x, h + 0.1, z, 0.04); box(0.7, 0.4, 0.55, C.wall2, x - w * 0.18, h + 0.2, z, 0.06);
}
function gable(w, h, d, c, x, y, z) {
  const s = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]);
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }); g.translate(0, 0, -d / 2);
  return add(g, c, x, y, z);
}
function house(x, z, turn = false, roof = C.roof) {
  const g = new T.Group(); scene.add(g); g.position.set(x, 0, z); if (turn) g.rotation.y = Math.PI / 2;
  const before = scene.children.length;
  box(1.9, 1.25, 2.1, C.wall, 0, 0.12, 0, 0.08); gable(2.25, 0.95, 2.35, roof, 0, 1.37, 0);
  box(0.42, 0.75, 0.08, C.blue, 0.35, 0.12, 1.05, 0.04); box(0.45, 0.42, 0.08, C.glass, -0.4, 0.6, 1.05, 0.03);
  box(0.08, 0.42, 0.45, C.glass, 0.95, 0.6, 0.45, 0.03); box(0.08, 0.42, 0.45, C.glass, 0.95, 0.6, -0.45, 0.03);
  if (turn) box(0.42, 0.75, 0.08, C.blue, 0.35, 0.12, -1.05, 0.04);
  while (scene.children.length > before) g.add(scene.children[before]);
}
function shop(x, z, c) {
  box(3.2, 1.7, 2.6, C.wall, x, 0.12, z, 0.1); box(3.3, 0.2, 2.7, C.roof, x, 1.8, z, 0.06);
  box(2.5, 0.85, 0.08, C.glass, x, 0.25, z + 1.3, 0.04);
  for (let i = 0; i < 6; i++) { const a = box(0.48, 0.1, 0.8, i % 2 ? C.wall : c, x - 1.25 + i * 0.5, 1.28, z + 1.62, 0.03); a.rotation.x = 0.38; }
}
/** Olha para +x; o baú traz a marca. */
function van(x, z, rot = 0, body = C.wall, s = 1, truck = false) {
  const g = new T.Group(), b = (...a) => box(...a, g);
  const L = truck ? 2.9 : 1.75;
  b(L, truck ? 1.55 : 1.2, 1.2, body, -0.45, 0.3, 0, 0.12);
  b(L + 0.02, 0.2, 1.22, C.yellow, -0.45, 0.62, 0, 0.03);
  const f = L / 2 - 0.45;
  b(0.95, truck ? 1.0 : 0.72, 1.14, truck ? C.blue : body, f + 0.42, 0.3, 0, 0.16); if (!truck) { const w = b(0.6, 0.55, 1.1, body, f + 0.18, 0.9, 0, 0.16); w.rotation.z = 0; }
  const y = truck ? 0.82 : 0.95;
  b(0.06, 0.36, 0.92, C.dark, f + (truck ? 0.89 : 0.47), y, 0, 0.02); b(0.42, 0.32, 1.16, C.dark, f + (truck ? 0.5 : 0.2), y + 0.02, 0, 0.04);
  b(0.05, 0.14, 0.2, C.yellow, f + 0.89, 0.46, 0.38, 0.02); b(0.05, 0.14, 0.2, C.yellow, f + 0.89, 0.46, -0.38, 0.02);
  for (const wx of [f + 0.4, -0.45 - L / 2 + 0.45]) for (const wz of [0.56, -0.56]) {
    const w = add(new T.CylinderGeometry(0.27, 0.27, 0.2, 28), C.dark, wx, 0.27, wz, g); w.rotation.x = Math.PI / 2;
    const c = add(new T.CylinderGeometry(0.12, 0.12, 0.22, 20), C.wall2, wx, 0.27, wz, g); c.rotation.x = Math.PI / 2;
  }
  g.position.set(x, 0.04, z); g.rotation.y = rot; g.scale.setScalar(s); scene.add(g);
}
function parcel(x, y, z, s = 0.7) { box(s, s * 0.8, s, C.kraft, x, y, z, 0.05); box(s * 1.01, s * 0.81, s * 0.2, C.tape, x, y, z, 0.01); }
function pin(x, z, c = C.orange, s = 1) {
  add(new T.SphereGeometry(0.62 * s, 40, 30), c, x, 2.5 * s, z); add(new T.ConeGeometry(0.5 * s, 1.5 * s, 40), c, x, 1.45 * s, z).rotation.x = Math.PI;
  add(new T.SphereGeometry(0.27 * s, 30, 20), '#ffffff', x + 0.29 * s, 2.72 * s, z + 0.29 * s); cyl(0.55 * s, 0.05, '#ffffff', x, 0.05, z); cyl(0.36 * s, 0.07, c, x, 0.05, z);
}

function pickup(x, z, rot = 0, body = C.wall, s = 1) {
  const g = new T.Group(), b = (...a) => box(...a, g);
  b(3, 0.5, 1.2, body, 0, 0.32, 0, 0.14); b(1.15, 0.62, 1.1, body, 0.32, 0.78, 0, 0.2); b(0.7, 0.34, 1.13, C.dark, 0.32, 0.92, 0, 0.05); b(0.06, 0.32, 0.9, C.dark, 0.9, 0.92, 0, 0.02);
  b(1.2, 0.06, 0.95, C.roof, -0.9, 0.8, 0, 0.02); b(1.25, 0.24, 0.08, body, -0.88, 0.78, 0.55, 0.03); b(1.25, 0.24, 0.08, body, -0.88, 0.78, -0.55, 0.03); b(0.08, 0.24, 1.18, body, -1.47, 0.78, 0, 0.03);
  b(3.01, 0.12, 1.22, C.yellow, 0, 0.5, 0, 0.03); b(0.05, 0.14, 0.2, C.wall2, 1.5, 0.6, 0.4, 0.02); b(0.05, 0.14, 0.2, C.wall2, 1.5, 0.6, -0.4, 0.02);
  for (const wx of [0.95, -0.95]) for (const wz of [0.56, -0.56]) { const w = add(new T.CylinderGeometry(0.29, 0.29, 0.2, 28), C.dark, wx, 0.29, wz, g); w.rotation.x = Math.PI / 2; const c = add(new T.CylinderGeometry(0.13, 0.13, 0.22, 20), C.wall2, wx, 0.29, wz, g); c.rotation.x = Math.PI / 2; }
  g.position.set(x, 0.04, z); g.rotation.y = rot; g.scale.setScalar(s); scene.add(g);
  g.updateMatrixWorld(); return g;
}
const obj = q.get('object');
if (obj) {
  scene.clear(); scene.background = null;
  if (obj === 'pickup') { pickup(0, 0); parcel(-0.75, 0.86, 0.05, 0.62); parcel(-1.2, 0.86, -0.2, 0.4); }
  if (obj === 'van') van(0.05, 0, 0, C.wall, 1.12);
  if (obj === 'truck') van(0.15, 0, 0, C.wall, 0.95, true);
  
} else {
// Centro de distribuição: galpão, docas voltadas para a rua, esteira e pátio.
lot(-10, 2);
box(5.6, 3.1, 8, C.wall, -11.5, 0.12, 2, 0.14); box(5.7, 0.55, 8.1, C.blue, -11.5, 2.55, 2, 0.1);
for (let i = 0; i < 7; i++) box(5.3, 0.14, 0.85, C.roof, -11.5, 3.12, -1.4 + i * 1.13, 0.05);
for (let i = 0; i < 4; i++) { box(0.1, 1.5, 1.2, C.wall2, -8.68, 0.3, -0.9 + i * 1.95, 0.04); for (let k = 0; k < 3; k++) box(0.12, 0.05, 1.1, C.roof, -8.67, 0.65 + k * 0.4, -0.9 + i * 1.95, 0.01); box(0.8, 0.1, 1.5, C.yellow, -8.35, 1.95, -0.9 + i * 1.95, 0.03); }
van(-6.75, -0.9, 0, C.wall, 1, true); van(-6.95, 3.0, 0, C.wall); van(-6.95, 4.95, 0, C.wall);
box(3.4, 0.1, 0.9, C.dark, -6.9, 0.75, 1.05, 0.04); for (const dx of [-1.3, 0, 1.3]) for (const dz of [-0.36, 0.36]) box(0.1, 0.7, 0.1, C.roof, -6.9 + dx, 0.1, 1.05 + dz, 0.02);
box(3.5, 0.16, 0.08, C.blue, -6.9, 0.78, 1.5, 0.03); parcel(-7.9, 0.85, 1.05); parcel(-6.8, 0.85, 1.05, 0.6); parcel(-5.8, 0.85, 1.05);

// Praça no centro.
lot(2, 2); cyl(2, 0.12, C.wall2, 2, 0.14, 2); cyl(1.45, 0.3, C.wall, 2, 0.2, 2); cyl(1.2, 0.33, C.glass, 2, 0.2, 2); cyl(0.3, 1, C.wall, 2, 0.3, 2); cyl(0.7, 0.14, C.wall, 2, 1.2, 2);
for (const [x, z] of [[-1.4, -1.3], [0.4, -1.7], [5.4, -1.4], [5.6, 0.7], [-1.5, 1.6], [-1.3, 5.4], [1, 5.6], [5.4, 5.5], [3.4, 5.5], [3.2, -1.6], [5.5, 3.2]]) tree(x, z, 1.15);

// Centro da cidade e bairros.
lot(-10, -10); tower(-12.2, -11.8, 2.6, 7.4, 2.6); tower(-8.4, -12.2, 2.8, 5.2, 2.4, C.wall2); tower(-12.2, -7.6, 2.6, 4.2, 2.4); tower(-8.2, -8, 2.4, 6, 2.4); tree(-10.3, -6.6); tree(-6.4, -10);
lot(2, -10); tower(-0.4, -12, 2.6, 5.2, 2.6); tower(4.2, -12.2, 3, 3.6, 2.4, C.wall2); shop(0, -7.6, C.orange); shop(4, -7.6, C.blue); tree(2, -10.5); tree(6, -9.8);
lot(14, -10); house(11.4, -12.4, false, C.brick); house(14.4, -12.4); house(17, -12.2, false, C.brick); house(11.4, -7.8); house(14.4, -7.8, false, C.brick); house(17, -7.8); for (const x of [12.9, 15.8]) { tree(x, -10); tree(x, -6.4, 0.8); }
lot(14, 2); shop(12, -0.2, C.yellow); shop(16, -0.2, C.orange); house(11.6, 4.4, false, C.brick); house(14.4, 4.4); house(17, 4.4, false, C.brick); tree(14, 2); tree(17.6, 2); tree(10.4, 2);
lot(2, 14); house(-0.8, 11.6); house(2, 11.6, false, C.brick); house(4.8, 11.6); house(-0.8, 16.2, false, C.brick); house(2, 16.2); house(4.8, 16.2, false, C.brick); tree(0.6, 14); tree(3.4, 14); tree(6, 14);
lot(-10, 14); box(8, 2.4, 3.6, C.wall, -10, 0.12, 11.8, 0.12); for (let i = 0; i < 7; i++) box(0.9, 0.12, 3.3, C.roof, -13.3 + i * 1.1, 2.5, 11.8, 0.04); windows(8, 1.7, 3.6, -10, 0.4, 11.8, 1, 5); cyl(1.4, 2.4, C.wall, -12, 0.12, 16.2); cyl(1.4, 2.4, C.wall2, -8.6, 0.12, 16.2); cyl(1.1, 0.1, C.roof, -12, 2.5, 16.2); cyl(1.1, 0.1, C.roof, -8.6, 2.5, 16.2);
lot(14, 14); for (const dx of [-2.8, 0, 2.8]) { house(14 + dx, 11.6, false, dx ? C.brick : C.roof); tree(14 + dx, 14, 1); house(14 + dx, 16.2, false, dx ? C.roof : C.brick); }
for (const bx of [-34, -22, -10, 2, 14, 26, 38]) for (const bz of [-34, -22, -10, 2, 14, 26, 38]) {
  if (Math.abs(bx - 2) <= 12 && Math.abs(bz - 2) <= 12) continue;
  lot(bx, bz); const k = rnd();
  if (bx + bz < -18) { tower(bx - 2.3, bz - 2.3, 2.7, 3 + rnd() * 5, 2.7); tower(bx + 2.2, bz - 2.2, 2.6, 2.5 + rnd() * 3.5, 2.6, C.wall2); tower(bx - 2, bz + 2.2, 2.6, 2.5 + rnd() * 2.5, 2.4); tree(bx + 2, bz + 2); tree(bx + 3.4, bz + 3, 0.8); }
  else if (k < 0.75) for (const dx of [-2.8, 0, 2.8]) { house(bx + dx, bz - 2.4, false, pick([C.roof, C.roof, C.brick])); house(bx + dx, bz + 2.2, false, pick([C.roof, C.brick])); tree(bx + dx + 1.4, bz, 0.9); }
  else { for (let i = 0; i < 10; i++) tree(bx - 3.6 + rnd() * 7.2, bz - 3.6 + rnd() * 7.2, 0.9 + rnd() * 0.5); }
}

// A rota sai do CD, passa pelo centro e termina no bairro.
const P = [[-4.62, 1.05], [-4, 1.05], [-4, -4], [8, -4], [8, 8], [2, 8]], RL = '#ff6a13';
for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]); box(dx + 0.46, 0.09, dz + 0.46, RL, (a[0] + b[0]) / 2, 0.05, (a[1] + b[1]) / 2, 0.04); }
{ const g = pickup(1.6, -4, 0, C.blue, 1.35); box(0.62, 0.5, 0.62, C.kraft, -0.75, 0.86, 0.05, 0.05, g); box(0.4, 0.34, 0.4, C.kraft, -1.2, 0.86, -0.2, 0.04, g); }
pin(-4, -3.2, C.blue, 0.95); pin(8, -1.2, C.orange, 1.15); pin(8, 5.2, C.orange, 1.15); pin(2, 8, C.orange, 1.15);
van(-16.3, 5, Math.PI / 2, C.wall2); van(20, 3, -Math.PI / 2, C.wall2); van(12.5, 8.4, Math.PI, C.wall2, 1, true); van(-10, -3.4, Math.PI, C.wall2); van(13, -16, 0, C.wall2);

}
const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const cam = new T.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW * H / W / 2, -VIEW * H / W / 2, 1, 300);
cam.position.set(80 + CX, 72, 80 + CZ); cam.lookAt(CX, obj ? 0.85 : 0, CZ);
const light = new T.DirectionalLight('#ffffff', 1); light.castShadow = true; light.shadow.mapSize.set(4096, 4096); light.shadow.bias = -0.0006; light.shadow.normalBias = 0.03;
Object.assign(light.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 220 }); scene.add(light, light.target);
const amb = new T.HemisphereLight('#ffffff', '#c9dcea', 1); scene.add(amb);
// Média de muitas luzes: um sol suave e o céu inteiro, que escurece os cantos como argila de verdade.
const gl = renderer.getContext(), sum = new Float32Array(W * H * 4), buf = new Uint8Array(W * H * 4);
for (let i = 0; i < N; i++) {
  const sun = i % 2 === 0;
  if (sun) { light.position.set(-38 + (Math.random() - 0.5) * 12, 62, 46 + (Math.random() - 0.5) * 12); light.color.set('#fff3e2'); light.intensity = 3.5; amb.intensity = 1.45; }
  else { const a = i * 2.39996, y = 0.25 + 0.75 * ((i + 0.5) / N), r = Math.sqrt(1 - y * y); light.position.set(Math.cos(a) * r * 90, y * 90, Math.sin(a) * r * 90); light.color.set('#e4f0ff'); light.intensity = 3.3; amb.intensity = 1.35; }
  renderer.render(scene, cam); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  for (let k = 0; k < sum.length; k++) sum[k] += buf[k];
  if (i % 10 === 0) { document.title = `${i}/${N}`; await new Promise((r) => setTimeout(r)); }
}
const out = document.getElementById('scene'); out.width = W; out.height = H; const ctx = out.getContext('2d'), im = ctx.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4; const a = sum[s + 3] / 255 || 1; for (let k = 0; k < 3; k++) im.data[d + k] = sum[s + k] / a; im.data[d + 3] = sum[s + 3] / N; }
ctx.putImageData(im, 0, 0);
const blob = await new Promise((r) => out.toBlob(r, 'image/webp', 0.86));
window.sceneImage = blob;
const link = document.getElementById('save'); link.href = URL.createObjectURL(blob); link.download = `${obj || 'scene'}.webp`; link.hidden = false;
document.title = 'Pronto, ' + Math.round(blob.size / 1024) + ' KB';
