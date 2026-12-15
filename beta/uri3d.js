/* Uri in 3D. Loaded by chat.js ON DEMAND (only when the admin's look is "3d", and only the first time a waiting scene or a joke needs him), never with the page.
   One shared WebGL renderer draws every Uri on the screen, one after another, into small 2D canvases, so the chat never holds more than one GL context.
   The little canvases are made by chat.js (class "u3" + data-* with the pose); this file only animates them. If anything fails here chat.js draws the classic flat Uri.
   The poses are the ones of the flat scenes (the hand targets are in the same svg units), so the props the scenes draw stay in his hands. */
import * as THREE from "./three.module.min.js";
import { RoundedBoxGeometry } from "./three-rbox.js";
import { GLTFLoader } from "./GLTFLoader.js";
import { clone as skClone } from "./SkeletonUtils.js";

const S = 11;                                                   // svg units per 3d unit
let R = null, scene = null, cam = null, lost = false, raf = 0, last = 0;
const insts = new Set(), faceCache = new Map();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function init() {
  if (R) return !lost;
  try {
    const c = document.createElement("canvas");
    R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!R.getContext()) throw new Error("no gl");
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NoToneMapping; R.setClearColor(0x000000, 0); R.setPixelRatio(1);
    c.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xeaf0ff, 0x4a5388, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(-4, 9, 8); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fa6ff, 1.4); rim.position.set(6, 4, -6); scene.add(rim);
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60); cam.position.set(0, 0, 30);
    return true;
  } catch (e) { R = null; return false; }
}
export const alive = () => !!R && !lost;

/* ---- the new Uri: a real 3D character (uri.glb: a soft body with his speech-bubble head, a face made of separate parts, and a few animations).
   It is loaded once; every little canvas gets its own clone. If the file cannot be loaded, the procedural Uri below is drawn instead. */
let G = null, gP = null, gId = "";
// A character = a .glb + an optional manifest (chars/<id>.json). The face parts keep these names (EyeL/R, EyeShineL/R, EyeHappyL/R, EyeBlinkL/R, CheekL/R,
// MouthSmile/Small/Flat/O/Laugh, MouthTongue, UriSpark); the arms are named in the manifest ("arms": [[upper, lower, hand] of the character's right, of the left]).
const DEF = { glb: "./uri.glb", k: 0, shoulderY: 1.64, idle: "Idle", walk: "Walk", arms: [["UpperArmR", "LowerArmR", "FistR"], ["UpperArmL", "LowerArmL", "FistL"]] };
export function ready(id) {
  id = /^[a-z0-9_-]{1,24}$/.test(id || "") ? id : "uri";
  if (gP && gId === id) return gP;
  gId = id; G = null;
  return gP = new Promise(res => {
    const load = m => { try { new GLTFLoader().load(new URL(m.glb, import.meta.url).href, g => { try { G = gSetup(g, m); } catch (e) { G = null; } res(); }, undefined, () => res()); } catch (e) { res(); } };
    if (id === "uri") return load(DEF);
    fetch(new URL("./chars/" + id + ".json", import.meta.url).href).then(r => r.ok ? r.json() : Promise.reject(new Error("no manifest")))
      .then(j => load(Object.assign({}, DEF, j, { glb: "./chars/" + String(j.glb || id + ".glb").replace(/[^\w.\-]/g, "") })))
      .catch(() => { gP = null; gId = ""; ready("uri").then(res); });
  });
}
let GK = 1.16;                                                    // the scale that puts his shoulders where the flat scenes' Uri has them
function gSetup(g, m) {
  const clip = re => g.animations.find(a => new RegExp(re + "$").test(a.name));
  const idle = clip(m.idle), walk = clip(m.walk);
  if (!idle) throw new Error("no idle");
  g.scene.updateMatrixWorld(true);
  const ub = g.scene.getObjectByName(m.arms[0][0]), w = new THREE.Vector3(); if (ub) ub.getWorldPosition(w);
  GK = m.k || (ub && w.y > .1 ? m.shoulderY / w.y : 1.16);
  return { scene: g.scene, idle, walk, m };
}
const GEST = {                                                    // [left hand, right hand] in the scene's units (x to the right, y up from the feet)
  none: [[-1.25, 1.05, .5], [1.25, 1.05, .5]], wave: [[-1.25, 1.05, .5], [1.5, 2.9, .4]], cheer: [[-1.2, 3.3, .4], [1.2, 3.3, .4]],
  present: [[-1.8, 1.7, .8], [1.8, 1.7, .8]], think: [[-1.25, 1.05, .5], [.5, 2.1, .95]], point: [[-1.25, 1.05, .5], [2.0, 2.05, .8]], up: [[-1.25, 1.05, .5], [1.15, 3.0, .7]], hold: [[-.8, 1.4, 1.0], [.8, 1.4, 1.0]],
};
const FACES = {
  happy: ["EyeL", "EyeR", "EyeShineL", "EyeShineR", "MouthSmile", "CheekL", "CheekR"],
  smile: ["EyeL", "EyeR", "EyeShineL", "EyeShineR", "MouthSmall", "CheekL", "CheekR"],
  think: ["EyeL", "EyeR", "EyeShineL", "EyeShineR", "MouthSmall"],
  wow: ["EyeL", "EyeR", "EyeShineL", "EyeShineR", "MouthO"],
  sleepy: ["EyeBlinkL", "EyeBlinkR", "MouthSmall", "CheekL", "CheekR"],
  blink: ["EyeBlinkL", "EyeBlinkR", "MouthSmile", "CheekL", "CheekR"],
  laugh: ["EyeHappyL", "EyeHappyR", "MouthLaugh", "MouthTongue", "CheekL", "CheekR"],
};
const FACE_ALL = ["EyeL", "EyeR", "EyeShineL", "EyeShineR", "EyeHappyL", "EyeHappyR", "EyeBlinkL", "EyeBlinkR", "CheekL", "CheekR", "MouthSmile", "MouthSmall", "MouthFlat", "MouthO", "MouthLaugh", "MouthTongue"];
const EYES = ["EyeL", "EyeR", "EyeShineL", "EyeShineR"];
function buildG(accent, spark) {
  const A = color(accent, "#7c93ff"), W = new THREE.Color(0xffffff), K = new THREE.Color(0x000000);
  const model = skClone(G.scene), holder = new THREE.Group(), root = new THREE.Group();
  const mats = [];
  model.traverse(n => {
    if (!n.isMesh) return;
    n.frustumCulled = false;
    n.material = n.material.clone(); mats.push(n.material);
    const m = n.material, nm = m.name;                            // the suit follows the app's colour; the face ink too
    if (nm === "Main") m.color.copy(A).lerp(W, .08);
    else if (nm === "Main2") m.color.copy(A).lerp(W, .55);
    else if (nm === "UriInk") m.color.copy(A).multiplyScalar(.78).lerp(K, .06);
  });
  holder.scale.setScalar(GK); holder.add(model); root.add(holder);
  const part = {}; FACE_ALL.forEach(n => { part[n] = model.getObjectByName(n); });
  const sp = model.getObjectByName("UriSpark"); if (sp) sp.visible = !!spark;
  const mixer = new THREE.AnimationMixer(model), idle = mixer.clipAction(G.idle).play(); idle.setEffectiveWeight(1);
  let walk = null; if (G.walk) { walk = mixer.clipAction(G.walk).play(); walk.setEffectiveWeight(0); }
  mixer.update(.4); root.updateMatrixWorld(true);
  // how a step to the right/up on the screen moves a part inside the head bone
  const head = part.EyeL && part.EyeL.parent, base = {}, rmap = new THREE.Matrix3();
  if (head) rmap.setFromMatrix4(new THREE.Matrix4().copy(head.matrixWorld).invert());
  EYES.forEach(n => { if (part[n]) base[n] = part[n].position.clone(); });
  const bone = n => model.getObjectByName(n);
  let arms = G.m.arms.map((nm, i) => {                           // [0] is the arm on the viewer's left (the character's right)
    const up = bone(nm[0]), lo = bone(nm[1]), fi = bone(nm[2]), pw = new THREE.Vector3(), lw = new THREE.Vector3(), fw = new THREE.Vector3();
    if (!up || !lo || !fi) return null;
    up.getWorldPosition(pw); lo.getWorldPosition(lw); fi.getWorldPosition(fw);
    return { up, lo, fi, L1: pw.distanceTo(lw), L2: lw.distanceTo(fw), restLo: lo.position.clone(), restFi: fi.position.clone(), s: i ? 1 : -1 };
  });
  if (arms.some(a => !a)) arms = null;                           // a character without arms to move is still drawn (the animation moves them)
  root.userData = { g: true, upper: root, holder, mixer, idle, walk, part, base, rmap, arms, mats, spark: sp };
  return root;
}
const _P = new THREE.Vector3(), _A = new THREE.Vector3(), _B = new THREE.Vector3(), _Q = new THREE.Quaternion(), _WQ = new THREE.Quaternion(), _PQ = new THREE.Quaternion();
function aim(bone, child, target) {                               // turn a bone so that its child lies on the line to the target
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false);
  bone.getWorldPosition(_A); child.getWorldPosition(_B);
  const cur = _B.sub(_A).normalize(), want = target.clone().sub(_A).normalize();
  if (!isFinite(cur.x + want.x)) return;
  _Q.setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(_WQ); _WQ.premultiply(_Q);
  bone.parent.getWorldQuaternion(_PQ); bone.quaternion.copy(_PQ.invert().multiply(_WQ));
  bone.updateMatrixWorld(true);
}
function ikArm(a, target) {                                       // two bones that reach for the target; the arm stretches a little when it has to (he is a cartoon)
  a.up.updateWorldMatrix(true, false); a.up.getWorldPosition(_P);
  const d = target.clone().sub(_P), dist = Math.max(1e-3, d.length()), reach = (a.L1 + a.L2) * GK, st = Math.min(1.55, Math.max(1, dist / (reach * .97)));
  a.lo.position.copy(a.restLo).multiplyScalar(st); a.fi.position.copy(a.restFi).multiplyScalar(st);
  const l1 = a.L1 * GK * st, l2 = a.L2 * GK * st, dd = Math.min(dist, l1 + l2 - 1e-3), dir = d.clone().divideScalar(dist);
  const x = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const pole = V(a.s * .5, -1, -.35), pr = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const E = _P.clone().add(dir.clone().multiplyScalar(x)).add(pr.multiplyScalar(h)), T = _P.clone().add(dir.clone().multiplyScalar(dd));
  aim(a.up, a.lo, E); aim(a.lo, a.fi, T);
}
function poseG(o, t, now) {
  const m = o.m, u = m.userData, joke = o.kind === "joke", part = u.part;
  let mood = o.mood, lol = false;
  if (joke) {
    if (now >= o.nextCheck) { o.nextCheck = now + 120; if (!o.lolAt) { const done = !o.card || o.card.classList.contains("aiJkDone"); if (done) o.lolAt = now - (o.card ? 5000 : 0); else if (o.endEl && o.endEl.isConnected && o.card.classList.contains("on") && +getComputedStyle(o.endEl).opacity >= .95) o.lolAt = now; } }
    lol = !!o.lolAt; mood = lol ? "lol" : "happy";
  }
  // the animation: he breathes; he takes a few steps when he arrives
  const dt = Math.min(.06, Math.max(0, (now - (o.gNow || now)) / 1000)); o.gNow = now;
  const demo = o.kind === "demo", dd = o.cv.dataset;
  if (demo) mood = dd.mood || "happy";
  const walking = !!u.walk && ((o.wx && t < .62 && !o.still) || (demo && dd.walk === "1"));
  if (u.walk) { const w = walking ? 1 : 0; o.gW = (o.gW || 0) + (w - (o.gW || 0)) * Math.min(1, dt * 12); u.walk.setEffectiveWeight(o.gW); u.idle.setEffectiveWeight(1 - o.gW); }
  u.mixer.update(o.gFirst ? dt : .0001); o.gFirst = true;
  m.position.y = lol ? Math.abs(Math.sin(t * 9)) * .12 : 0;
  m.rotation.y = joke ? (lol ? Math.sin(t * 7) * .1 : -.12) : .18 * Math.sin(t * .7) + .1;
  m.rotation.z = mood === "think" ? .06 : 0;
  const br = o.cls === "breathe" ? 1 + .025 * Math.sin(t * 2.6) : 1; u.holder.scale.set(GK * br, GK * br, GK * br);
  // the face
  const blink = !lol && mood !== "sleepy" && (t % 4.4) > 4.28;
  let face = mood === "lol" ? (((now - o.lolAt) / 1000) > 3.2 ? "laugh" : "laugh") : mood === "happy" ? "happy" : (FACES[mood] ? mood : "happy");
  if (blink) face = "blink";
  if (o.gFace !== face) { o.gFace = face; const on = FACES[face]; FACE_ALL.forEach(n => { if (part[n]) part[n].visible = on.includes(n); }); }
  // the eyes drift around (towards the screen when he is telling a joke)
  let lx = joke ? 0 : Math.sin(t * .8) * .55 + Math.sin(t * 2.1) * .12, ly = joke ? 0 : Math.sin(t * .53) * .22;
  if (demo && dd.lx !== undefined && dd.lx !== "") { lx = +dd.lx || 0; ly = +dd.ly || 0; }
  if (mood === "think") { lx = .7; ly = .75; }
  if (o.gLook === undefined) o.gLook = [0, 0];
  o.gLook[0] += (lx - o.gLook[0]) * Math.min(1, dt * 6); o.gLook[1] += (ly - o.gLook[1]) * Math.min(1, dt * 6);
  const wv = V(o.gLook[0] * .15 * GK, o.gLook[1] * .15 * GK, 0).applyMatrix3(u.rmap);
  EYES.forEach(n => { if (part[n] && u.base[n]) part[n].position.copy(u.base[n]).add(wv); });
  // the hands
  let L, Rt;
  if (demo) {
    const gs = GEST[dd.gest] || GEST.none, w = dd.gest === "wave" ? Math.sin(t * 9) : 0, c = dd.gest === "cheer" ? Math.sin(t * 7) * .15 : 0, br = Math.sin(t * 2.2) * .04;
    const tg = [V(gs[0][0] + (dd.gest === "cheer" ? 0 : 0), gs[0][1] + c + br, gs[0][2]), V(gs[1][0] + w * .2, gs[1][1] + w * .22 + c + br, gs[1][2])];
    if (!o.gT) o.gT = tg.map(v => v.clone());
    const k = Math.min(1, dt * 11); o.gT[0].lerp(tg[0], k); o.gT[1].lerp(tg[1], k); L = o.gT[0]; Rt = o.gT[1];
  } else if (joke) {
    if (lol) { L = V(-.8, 1.4 + Math.sin(t * 9) * .05, 1.0); Rt = V(.8, 1.4 + Math.sin(t * 9 + 1) * .05, 1.0); }
    else { L = V(-1.9, 1.5 + Math.sin(t * 2.2) * .15, .4); Rt = V(1.7 + Math.sin(t * 2.6) * .2, 2.1 + Math.sin(t * 2.6) * .25, .5); }
  } else {
    const [dx, dy] = handOff(o.hc, t);
    L = V((o.hx + dx) / S, -(o.hy + dy) / S, .55); Rt = V(22 / S, 14 / S + Math.sin(t * 2.4) * .05, .45);
  }
  m.updateMatrixWorld(true);
  if (u.arms) { ikArm(u.arms[0], L); ikArm(u.arms[1], Rt); }
}


/* ---- the face: a white screen with eyes and a mouth, drawn once per mood on a canvas */
function faceTex(mood, blink) {
  const key = mood + (blink ? "b" : ""); if (faceCache.has(key)) return faceCache.get(key);
  const c = document.createElement("canvas"); c.width = 640; c.height = 520; const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.beginPath(); if (g.roundRect) g.roundRect(8, 8, 624, 504, 150); else g.rect(8, 8, 624, 504); g.fill();
  const ink = "#26304f"; g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = "round"; g.lineWidth = 26;
  const eye = (x, y, w, h) => { g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); };
  const gleam = (x, y) => { g.fillStyle = "#fff"; eye(x, y, 11, 14); g.fillStyle = ink; };
  const lids = (y) => { g.lineWidth = 22; g.beginPath(); g.moveTo(170, y); g.quadraticCurveTo(215, y + 30, 260, y); g.stroke(); g.beginPath(); g.moveTo(380, y); g.quadraticCurveTo(425, y + 30, 470, y); g.stroke(); };
  const cheeks = (a) => { g.fillStyle = "rgba(255,179,193," + a + ")"; g.beginPath(); g.ellipse(120, 340, 40, 24, 0, 0, 7); g.ellipse(520, 340, 40, 24, 0, 0, 7); g.fill(); g.fillStyle = ink; };
  if (mood === "happy" || mood === "smile") {
    if (blink) lids(240); else { eye(215, 235, 38, 52); eye(425, 235, 38, 52); gleam(228, 215); gleam(438, 215); }
    g.lineWidth = 26; g.beginPath(); g.arc(320, 305, mood === "smile" ? 62 : 78, .18 * Math.PI, .82 * Math.PI); g.stroke(); cheeks(.7);
  } else if (mood === "think") {
    eye(215, 215, 36, 48); eye(425, 215, 36, 48); gleam(232, 190); gleam(442, 190);
    g.lineWidth = 24; g.beginPath(); g.moveTo(270, 345); g.quadraticCurveTo(330, 325, 385, 350); g.stroke();
    g.lineWidth = 16; g.beginPath(); g.moveTo(170, 150); g.quadraticCurveTo(215, 118, 262, 140); g.stroke(); cheeks(.6);
  } else if (mood === "wow") {
    eye(215, 220, 44, 58); eye(425, 220, 44, 58); gleam(230, 198); gleam(440, 198);
    g.beginPath(); g.ellipse(320, 348, 34, 44, 0, 0, 7); g.fill(); cheeks(.7);
  } else if (mood === "sleepy") {
    g.lineWidth = 22; g.beginPath(); g.moveTo(170, 235); g.quadraticCurveTo(215, 262, 260, 235); g.stroke(); g.beginPath(); g.moveTo(380, 235); g.quadraticCurveTo(425, 262, 470, 235); g.stroke();
    g.beginPath(); g.ellipse(320, 345, 22, 16, 0, 0, 7); g.fill(); cheeks(.5);
  } else {                                                                            // laugh, lol: eyes squeezed shut, a wide open mouth
    g.lineWidth = 24; g.beginPath(); g.arc(210, 255, 52, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); g.beginPath(); g.arc(430, 255, 52, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke();
    g.beginPath(); g.moveTo(205, 320); g.quadraticCurveTo(320, 330, 435, 320); g.quadraticCurveTo(425, 450, 320, 455); g.quadraticCurveTo(215, 450, 205, 320); g.fill();
    g.fillStyle = "#ff7a8a"; g.beginPath(); g.ellipse(320, 425, 62, 30, 0, 0, 7); g.fill(); g.fillStyle = "#fff"; g.fillRect(228, 322, 184, 22);
    if (mood === "lol") { g.fillStyle = "#7cc4ff"; g.beginPath(); g.ellipse(118, 330, 15, 28, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(522, 330, 15, 28, 0, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; faceCache.set(key, t); return t;
}

/* ---- the hand motions of the flat scenes (their CSS keyframes, in svg units): [phase 0..1, dx, dy] */
const KF = {
  reach: { T: 2.4, d: .55, k: [[0, 0, 0], [.2, 0, 0], [.38, -13, -9], [.68, 2, -10], [.85, 0, 0], [1, 0, 0]] },
  knock: { T: 3, d: .55, k: [[0, 0, 0], [.06, -7, -3], [.12, 1, -3], [.18, -7, -3], [.24, 1, -3], [.3, -7, -3], [.36, 1, -3], [.4, 0, 0], [.7, -6, 4], [.86, -6, 4], [1, 0, 0]] },
  hold: { T: 2.6, d: .5, k: [[0, 0, 0], [.22, -7, -2], [.45, -1, 2], [.68, -8, 6], [.86, -2, 7], [1, 0, 0]] },
  point: { T: 1.5, d: .6, k: [[0, 0, 0], [.5, -8, -4], [1, 0, 0]] },
  scratch: { T: .84, d: 0, k: [[0, -4, 0], [.5, 4, 1], [1, -4, 0]] },
  dip: { T: 1, d: 0, k: [[0, 0, -6], [.5, -3, 5], [1, 0, -6]] },
  toss: { T: .6, d: 0, k: [[0, 0, 0], [.5, -8, -8], [1, 0, 0]] },
};
function handOff(cls, t) {
  const f = KF[cls]; if (!f || t < f.d) return [0, 0];
  const ph = ((t - f.d) / f.T) % 1, k = f.k;
  for (let i = 1; i < k.length; i++) if (ph <= k[i][0]) {
    const a = k[i - 1], b = k[i], u = (ph - a[0]) / Math.max(1e-6, b[0] - a[0]), e = u * u * (3 - 2 * u);
    return [a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
  }
  return [0, 0];
}

/* ---- the model */
function color(css, fallback) { try { const c = new THREE.Color(); c.set(css || fallback); return c; } catch (e) { return new THREE.Color(fallback); } }
function build(accent, spark) {
  const A = color(accent, "#7c93ff"), W = new THREE.Color(0xffffff), K = new THREE.Color(0x000000);
  const cHead = A.clone().lerp(W, .22), cBody = A.clone().lerp(W, .08), cHand = A.clone().lerp(W, .72), cLeg = A.clone().lerp(K, .12);
  const mHead = new THREE.MeshPhysicalMaterial({ color: cHead, roughness: .32, clearcoat: 1, clearcoatRoughness: .18 });
  const mBody = new THREE.MeshPhysicalMaterial({ color: cBody, roughness: .4, clearcoat: .7, clearcoatRoughness: .3 });
  const mHand = new THREE.MeshPhysicalMaterial({ color: cHand, roughness: .35, clearcoat: .8 });
  const mLeg = new THREE.MeshPhysicalMaterial({ color: cLeg, roughness: .4, clearcoat: .5 });
  const mFace = new THREE.MeshBasicMaterial({ map: faceTex("happy"), transparent: true });
  const root = new THREE.Group(), upper = new THREE.Group(); upper.position.set(0, .9, 0); root.add(upper);
  const sph = (r, m) => new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), m);
  const cyl = (r, m) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 18, 1, true), m);
  // legs (in the root: the feet stay on the ground when he leans)
  const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .42, 0, 0); const l = cyl(.24, mLeg); l.scale.y = .5; l.position.set(0, .4, 0); const f = sph(.3, mLeg); f.scale.set(1, .6, 1.35); f.position.set(.04 * s, .17, .18); g.add(l, f); root.add(g); return g; });
  // body and head are in "upper" (positions are relative to the hips at y .9)
  const body = sph(.78, mBody); body.scale.set(1, 1.02, .88); body.position.set(0, .55, 0); upper.add(body);
  const head = new THREE.Group(); head.position.set(0, 2.1, .02);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(2.45, 1.95, 1.7, 8, .62), mHead));
  const tail = new THREE.Mesh(new THREE.ConeGeometry(.28, .5, 24), mHead); tail.position.set(-.8, -1.1, .15); tail.rotation.z = .75; tail.scale.set(.8, .8, .6); head.add(tail);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.66), mFace); scr.position.z = .86; head.add(scr);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .3, 24), mBody); ear.rotation.z = Math.PI / 2; ear.position.set(s * 1.28, 0, 0); head.add(ear); }
  if (spark) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(.2), new THREE.MeshPhysicalMaterial({ color: 0xffd966, roughness: .2, emissive: 0xffc933, emissiveIntensity: .5 })); st.position.set(.95, 1.0, .5); st.scale.set(.7, 1.2, .5); head.add(st); }
  upper.add(head);
  // arms: upper arm, forearm, joints, hand (moved every frame by the pose)
  const arms = [-1, 1].map(s => ({ s, up: cyl(.235, mBody), fo: cyl(.225, mBody), sh: sph(.235, mBody), el: sph(.235, mBody), hd: sph(.31, mHand) }));
  arms.forEach(a => upper.add(a.up, a.fo, a.sh, a.el, a.hd));
  root.userData = { upper, head, scr, mFace, legs, arms, body, mats: [mHead, mBody, mHand, mLeg, mFace] };
  return root;
}
const SH = [V(-.74, 1.72 - .9, 0), V(.74, 1.72 - .9, 0)];         // shoulders in "upper" space (hips at 0)
function setTube(m, a, b) { const d = b.clone().sub(a), len = d.length(); m.position.copy(a).add(b).multiplyScalar(.5); m.scale.set(1, Math.max(.001, len), 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }
const LEN = 1.2;                                                  // upper arm and forearm
function arm(a, side, target, upper, lean) {
  const s = SH[side], Tg = target.clone();
  upper.updateMatrixWorld(true); const loc = upper.worldToLocal(Tg.clone());
  let d = loc.clone().sub(s), dist = d.length();
  if (dist > LEN * 2 - .05) { d.setLength(LEN * 2 - .05); dist = d.length(); }
  const h = loc.copy(s).add(d), u = d.clone().normalize();
  const pole = V(side ? .6 : -.6, -1, .7), pr = pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
  const hgt = Math.sqrt(Math.max(0, LEN * LEN - (dist / 2) ** 2)), mid = s.clone().add(h).multiplyScalar(.5), e = mid.add(pr.multiplyScalar(hgt));
  a.sh.position.copy(s); a.el.position.copy(e); a.hd.position.copy(h); setTube(a.up, s, e); setTube(a.fo, e, h);
}

/* ---- an instance = one little canvas */
const smooth = (v, a, b) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
export function attach(cv) {
  if (!init() || cv._u3) return false;
  const d = cv.dataset, o = {
    cv, ctx: cv.getContext("2d"), t0: performance.now(), kind: d.kind || "scene", mood: d.mood || "happy", hx: +d.hx || -22, hy: isNaN(+d.hy) ? -14 : +d.hy, hc: d.hc || "",
    tap: d.tap === "1", still: d.still === "1", cls: d.cls || "bob", wx: +d.wx || 0, w: +d.w || 80, h: +d.h || 80, g: +d.g || 4, vis: true, card: null, lolAt: 0, endEl: null, nextCheck: 0,
  };
  const st = getComputedStyle(document.querySelector(".aiP") || document.documentElement);
  o.m = (G ? buildG : build)(st.getPropertyValue("--accent").trim(), d.spark !== "0"); o.m.visible = false; scene.add(o.m);
  if (o.kind === "joke") { o.card = cv.closest(".aiJk"); o.endEl = o.card && o.card.querySelector(".aiJkP, .aiJkMsg.last"); o.mood = "happy"; }
  cv._u3 = o; insts.add(o);
  if (typeof IntersectionObserver === "function") { o.io = new IntersectionObserver(es => { o.vis = es[es.length - 1].isIntersecting; }, { threshold: 0 }); o.io.observe(cv); }
  size(o); if (typeof ResizeObserver === "function") { o.ro = new ResizeObserver(() => size(o)); o.ro.observe(cv); }
  if (!raf) raf = requestAnimationFrame(tick);
  return true;
}
function size(o) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(8, Math.round(o.cv.clientWidth * dpr)), h = Math.max(8, Math.round(o.cv.clientHeight * dpr));
  if (o.cv.width !== w || o.cv.height !== h) { o.cv.width = w; o.cv.height = h; o.dirty = true; }
}
function dispose(o) {
  insts.delete(o); if (o.io) o.io.disconnect(); if (o.ro) o.ro.disconnect(); if (o.m && o.m.userData.mixer) o.m.userData.mixer.stopAllAction(); if (o.m) { scene.remove(o.m); o.m.userData.mats.forEach(m => { if (m !== o.m.userData.mFace) m.dispose(); else m.dispose(); }); }
}
function pose(o, t, now) {
  if (o.m.userData.g) return poseG(o, t, now);
  const m = o.m, u = m.userData, upper = u.upper, joke = o.kind === "joke";
  let mood = o.mood, lol = false;
  if (joke) {
    if (now >= o.nextCheck) { o.nextCheck = now + 120; if (!o.lolAt) { const done = !o.card || o.card.classList.contains("aiJkDone"); if (done) o.lolAt = now - (o.card ? 5000 : 0); else if (o.endEl && o.endEl.isConnected && o.card.classList.contains("on") && +getComputedStyle(o.endEl).opacity >= .95) o.lolAt = now; } }
    lol = !!o.lolAt; mood = lol ? "lol" : "happy";
  }
  const blink = !lol && mood !== "sleepy" && (t % 4.4) > 4.28;
  const want = faceTex(mood === "lol" && ((now - o.lolAt) / 1000) > 3.2 ? "laugh" : mood, blink);
  if (u.mFace.map !== want) { u.mFace.map = want; u.mFace.needsUpdate = true; }
  // body: bobs, or breathes when asleep; shakes when laughing
  const bobT = Math.max(0, t - .6), bob = o.cls === "breathe" ? 0 : (.5 - .5 * Math.cos(bobT * 2 * Math.PI / 1.6)) * (2 / S);
  m.position.y = bob + (lol ? Math.abs(Math.sin(t * 9)) * .12 : 0);
  const br = o.cls === "breathe" ? 1 + .025 * Math.sin(t * 2.6) : 1; upper.scale.set(br, br, br);
  m.rotation.y = joke ? (lol ? Math.sin(t * 7) * .1 : -.12) : .18 * Math.sin(t * .7) + .1;
  // legs: a few steps when he arrives, a tap when he waits
  const walking = o.wx && t < .62 && !o.still;
  u.legs.forEach((g, i) => { let y = 0; if (walking) y = Math.abs(Math.sin((t * 2 * Math.PI / .4) + (i ? Math.PI : 0))) * (3 / S); if (o.tap && i === 0) y = Math.abs(Math.sin(t * 2 * Math.PI / .7)) * (3 / S); g.position.y = y; });
  // head
  const hd = u.head; hd.rotation.set(0, 0, 0);
  if (lol) { hd.rotation.x = -.2 + Math.sin(t * 9) * .04; hd.rotation.z = Math.sin(t * 7) * .05; }
  else if (mood === "think") { hd.rotation.z = .1 + Math.sin(t * 1.2) * .03; hd.rotation.y = .12; }
  else if (mood === "sleepy") { hd.rotation.x = .12 + Math.sin(t * 2.6) * .03; }
  else if (joke) { hd.rotation.y = .1; hd.rotation.z = Math.sin(t * 1.4) * .04; }
  else { hd.rotation.y = Math.sin(t * 1.1) * .07; }
  // hands
  let L, Rt;
  if (joke) {
    if (lol) { L = V(-.8, 1.4 + Math.sin(t * 9) * .05, 1.0); Rt = V(.8, 1.4 + Math.sin(t * 9 + 1) * .05, 1.0); }          // holding his belly
    else { L = V(-1.9, 1.5 + Math.sin(t * 2.2) * .15, .4); Rt = V(1.7 + Math.sin(t * 2.6) * .2, 2.1 + Math.sin(t * 2.6) * .25, .5); }        // telling it with his hands
  } else {
    const [dx, dy] = handOff(o.hc, t);
    L = V((o.hx + dx) / S, -(o.hy + dy) / S, .55); Rt = V(22 / S, 14 / S + Math.sin(t * 2.4) * .05, .45);
  }
  // when the hand is further than an arm can go, the upper body leans toward it
  const sx = L.x - (-.74), sy = L.y - 1.72, reach = Math.hypot(sx, sy), ex = Math.max(0, reach - LEN * 2 + .1);
  const lean = Math.min(.42, ex * .22) * (L.x < 0 ? 1 : -1);
  upper.rotation.z = lean; upper.rotation.x = joke && lol ? .06 : 0;
  m.updateMatrixWorld(true);
  arm(u.arms[0], 0, L, upper, lean); arm(u.arms[1], 1, Rt, upper, lean);
}
function render(o) {
  const w = o.cv.width, h = o.cv.height; R.setSize(w, h, false);
  cam.left = -o.w / 2 / S; cam.right = o.w / 2 / S; cam.bottom = -o.g / S; cam.top = (o.h - o.g) / S; cam.updateProjectionMatrix();
  scene.children.forEach(c => { if (c.userData && c.userData.upper) c.visible = false; });
  o.m.visible = true; R.render(scene, cam); o.m.visible = false;
  o.ctx.clearRect(0, 0, w, h); o.ctx.drawImage(R.domElement, 0, 0, w, h);
}
function tick(ts) {
  raf = 0; if (!insts.size || lost) return;
  raf = requestAnimationFrame(tick);
  if (document.hidden || ts - last < 24) return;           // about 40 frames a second at most, nothing while the tab is hidden
  last = ts; const now = performance.now();
  for (const o of [...insts]) {
    if (!o.cv.isConnected) { dispose(o); continue; }
    if (!o.vis) continue;
    if (o.kind === "joke" && o.settled && !o.dirty) continue;
    const t = (now - o.t0) / 1000; pose(o, t, now); render(o); o.dirty = false;
    // a joke that finished laughing stays as a still picture (nothing keeps running)
    if (o.kind === "joke" && o.lolAt && now - o.lolAt > 4200) { o.settled = true; }
  }
}
