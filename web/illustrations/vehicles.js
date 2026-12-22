import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Gera as imagens de src/assets/vehicles. Os parâmetros do endereço estão no README.
const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 480), H = +(q.get('h') || 300), N = +(q.get('n') || 60), VIEW = +(q.get('view') || 4.6);
const C = { wall: '#f8fafd', wall2: '#e2e9f4', roof: '#b4c6e2', blue: '#2f6fe0', yellow: '#ff8a2b', kraft: '#e0ad74', tape: '#fff1d6', dark: '#2b3f49' };
const scene = new T.Scene();
const mats = {};
const mat = (c) => mats[c] ??= new T.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0 });
const add = (g, c, x, y, z, p = scene) => { const m = new T.Mesh(g, mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
const box = (w, h, d, c, x, y, z, r = 0.08, p = scene) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), c, x, y + h / 2, z, p);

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
function pickup(x, z, rot = 0, body = C.wall, s = 1) {
  const g = new T.Group(), b = (...a) => box(...a, g);
  b(3, 0.5, 1.2, body, 0, 0.32, 0, 0.14); b(1.15, 0.62, 1.1, body, 0.32, 0.78, 0, 0.2); b(0.7, 0.34, 1.13, C.dark, 0.32, 0.92, 0, 0.05); b(0.06, 0.32, 0.9, C.dark, 0.9, 0.92, 0, 0.02);
  b(1.2, 0.06, 0.95, C.roof, -0.9, 0.8, 0, 0.02); b(1.25, 0.24, 0.08, body, -0.88, 0.78, 0.55, 0.03); b(1.25, 0.24, 0.08, body, -0.88, 0.78, -0.55, 0.03); b(0.08, 0.24, 1.18, body, -1.47, 0.78, 0, 0.03);
  b(3.01, 0.12, 1.22, C.yellow, 0, 0.5, 0, 0.03); b(0.05, 0.14, 0.2, C.wall2, 1.5, 0.6, 0.4, 0.02); b(0.05, 0.14, 0.2, C.wall2, 1.5, 0.6, -0.4, 0.02);
  for (const wx of [0.95, -0.95]) for (const wz of [0.56, -0.56]) { const w = add(new T.CylinderGeometry(0.29, 0.29, 0.2, 28), C.dark, wx, 0.29, wz, g); w.rotation.x = Math.PI / 2; const c = add(new T.CylinderGeometry(0.13, 0.13, 0.22, 20), C.wall2, wx, 0.29, wz, g); c.rotation.x = Math.PI / 2; }
  g.position.set(x, 0.04, z); g.rotation.y = rot; g.scale.setScalar(s); scene.add(g);
  g.updateMatrixWorld(); return g;
}
const object = q.get('object') || 'van';
if (object === 'pickup') { pickup(0, 0); parcel(-0.75, 0.86, 0.05, 0.62); parcel(-1.2, 0.86, -0.2, 0.4); }
if (object === 'van') van(0.05, 0, 0, C.wall, 1.12);
if (object === 'truck') van(0.15, 0, 0, C.wall, 0.95, true);

const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const cam = new T.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW * H / W / 2, -VIEW * H / W / 2, 1, 300);
cam.position.set(80, 72, 80); cam.lookAt(0, 0.85, 0);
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
const out = document.getElementById('image'); out.width = W; out.height = H; const ctx = out.getContext('2d'), im = ctx.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4; const a = sum[s + 3] / 255 || 1; for (let k = 0; k < 3; k++) im.data[d + k] = sum[s + k] / a; im.data[d + 3] = sum[s + 3] / N; }
ctx.putImageData(im, 0, 0);
const blob = await new Promise((r) => out.toBlob(r, 'image/webp', 0.86));
const link = document.getElementById('save'); link.href = URL.createObjectURL(blob); link.download = `${object}.webp`; link.hidden = false;
document.title = 'Pronto, ' + Math.round(blob.size / 1024) + ' KB';
