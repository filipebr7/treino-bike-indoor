// Cena 3D: estrada, relevo, vegetação, céu e ciclista.
import * as T from "./vendor/three.module.min.js";
import { Percurso } from "./percurso.js";

const TRECHO = 40, FRENTE = 12, ATRAS = 2, MEIA_PISTA = 3.6;
const COLUNAS = [-240, -150, -95, -60, -38, -24, -15, -9, -5.6, -3.9, 3.9, 5.6, 9, 15, 24, 38, 60, 95, 150, 240];
const LADO = 1.9; // o ciclista vai na faixa da direita

export const HORAS = {
  dia:       { nome: "Dia",       topo: "#2f86d0", hor: "#cfe8f2", sol: "#fff3d6", fs: 2.7, ceu: "#d4ecff", chao: "#7d8a55", fc: 1.5,  dir: [-.55, .75, .4],  noite: 0 },
  amanhecer: { nome: "Amanhecer", topo: "#6c93cf", hor: "#ffd9bd", sol: "#ffd0a0", fs: 2.5, ceu: "#cdd8ff", chao: "#8a7a68", fc: 1.35, dir: [.75, .34, -.45],  noite: 0 },
  tarde:     { nome: "Entardecer",topo: "#41518f", hor: "#ffa46b", sol: "#ffa25a", fs: 2.9, ceu: "#b9a6d8", chao: "#8a5f50", fc: 1.35, dir: [-.42, .2, -.85], noite: .12 },
  noite:     { nome: "Noite",     topo: "#070f2b", hor: "#24385f", sol: "#a9c4ff", fs: 1.0, ceu: "#5f7fc4", chao: "#1c2740", fc: 1.15, dir: [.4, .5, -.75],  noite: 1 },
};

// ---------- utilidades ----------
const cor = h => new T.Color(h);
const mistura = (cs, p) => { const r = new T.Color(0, 0, 0); cs.forEach((c, i) => { r.r += c.r * p[i]; r.g += c.g * p[i]; r.b += c.b * p[i]; }); return r; };
function sorteio(semente) { let a = semente | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
function ruido(x, y) {
  const i = Math.floor(x), j = Math.floor(y), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
// Junta peças simples em uma malha só, com cor por vértice.
function juntar(pecas) {
  const pos = [], nor = [], col = [];
  for (const [geo, c, mexe] of pecas) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (mexe) { const o = new T.Object3D(); mexe(o); o.updateMatrix(); g.applyMatrix4(o.matrix); }
    g.computeVertexNormals();
    const k = cor(c), n = g.attributes.position.count;
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < n; i++) col.push(k.r, k.g, k.b);
  }
  const r = new T.BufferGeometry();
  r.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  r.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  r.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  return r;
}
const cil = (a, b, h, n = 5) => new T.CylinderGeometry(a, b, h, n, 1);
const bola = (r, d = 1) => new T.IcosahedronGeometry(r, d);
const em = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => o => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); };

// ---------- vegetação e objetos de beira de estrada ----------
function folhaPalmeira(ang, cai) {
  const g = new T.BufferGeometry(), v = [], n = 4, L = 2.7;
  const p = i => { const t = i / n; return [t * L, .55 * Math.sin(t * 2.2) - cai * t * t, .34 * Math.sin(Math.PI * Math.min(1, t * .85 + .12))]; };
  for (let i = 0; i < n; i++) {
    const [x, y, w] = p(i), [X, Y, W] = p(i + 1);
    for (const l of [1, -1]) v.push(x, y, 0, X, Y, 0, x, y - .12, l * w, X, Y, 0, X, Y - .12, l * W, x, y - .12, l * w);
  }
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  return [g, ang % 2 ? "#5c9a3c" : "#4a8433", em(0, 6.1, 0, 1, 1, 1, 0, ang * .785, 0)];
}
const OBJETOS = {
  araucaria: () => juntar([[cil(.13, .26, 9), "#6b4c38", em(0, 4.5, 0)],
    ...[0, 1, 2, 3, 4, 5, 6].map(i => [bola(.75, 0), i % 2 ? "#2f6b42" : "#27593a", em(Math.cos(i * .9) * 2, 8.7 + (i % 2) * .4, Math.sin(i * .9) * 2, 1.25, .6, 1.25)]),
    ...[0, 1, 2].map(i => [cil(.05, .08, 2.3, 4), "#6b4c38", em(Math.cos(i * 2.1), 8.4, Math.sin(i * 2.1), 1, 1, 1, 0, -i * 2.1, -1.15)]),
    [bola(1, 0), "#357a4a", em(0, 9.4, 0, 1.3, .6, 1.3)]]),
  mata: () => juntar([[cil(.14, .24, 3), "#5d4636", em(0, 1.5, 0)], [bola(1.7), "#3b7f3e", em(0, 4.2, 0, 1, .95, 1)], [bola(1.2), "#4c9447", em(1, 3.4, .5)], [bola(1.15), "#2f6d38", em(-.9, 3.5, -.5)]]),
  pinheiro: () => juntar([[cil(.12, .2, 2), "#5d4636", em(0, 1, 0)], [new T.ConeGeometry(1.6, 2.9, 7), "#275c3b", em(0, 2.8, 0)], [new T.ConeGeometry(1.25, 2.5, 7), "#2f6c44", em(0, 4.2, 0)], [new T.ConeGeometry(.8, 2, 7), "#3a7d4e", em(0, 5.6, 0)]]),
  ipe: () => juntar([[cil(.12, .2, 3), "#66503f", em(0, 1.5, 0)], [bola(1.5), "#f2c11d", em(0, 4, 0, 1.1, .8, 1.1)], [bola(1), "#ffd84a", em(.9, 3.7, .3)], [bola(.9), "#e0ab10", em(-.9, 3.6, -.2)]]),
  coqueiro: () => juntar([[cil(.13, .17, 2.2), "#9a7d5c", em(-.35, 1.05, 0, 1, 1, 1, 0, 0, -.2)], [cil(.11, .13, 2.2), "#a38664", em(-.06, 3.1, 0, 1, 1, 1, 0, 0, -.08)], [cil(.09, .11, 2.1), "#9a7d5c", em(0, 5.1, 0)],
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => folhaPalmeira(i, i % 2 ? 1.9 : 1.2)), [bola(.17, 0), "#7a5a2e", em(.2, 5.9, .1)], [bola(.17, 0), "#8b6a35", em(-.18, 5.9, .12)]]),
  torta: () => juntar([[cil(.12, .2, 1.7), "#4a3a2e", em(.1, .8, 0, 1, 1, 1, 0, 0, -.25)], [cil(.08, .12, 1.6), "#4a3a2e", em(-.05, 2.1, 0, 1, 1, 1, 0, 0, .55)], [cil(.06, .1, 1.4), "#4a3a2e", em(.75, 2, 0, 1, 1, 1, 0, 0, -.9)],
    [bola(1), "#7f8f3a", em(-.5, 3, 0, 1.25, .6, 1.1)], [bola(.85), "#6d7f35", em(1.3, 2.6, .1, 1.2, .55, 1)], [bola(.7), "#92a046", em(.3, 3.4, -.3, 1.2, .5, 1)]]),
  cupim: () => juntar([[new T.ConeGeometry(.55, 1.3, 6), "#a5502f", em(0, .6, 0)], [new T.ConeGeometry(.35, .8, 6), "#8f4427", em(.45, .35, .1)]]),
  arbusto: () => juntar([[bola(.55, 0), "#4f8a3c", em(0, .3, 0, 1.2, .8, 1)], [bola(.4, 0), "#639c46", em(.5, .25, .2)]]),
  capim: () => juntar([0, 1, 2, 3, 4].map(i => [new T.ConeGeometry(.07, .7, 3), i % 2 ? "#c9ab55" : "#b39545", em(Math.cos(i * 1.3) * .16, .33, Math.sin(i * 1.3) * .16, 1, 1, 1, Math.sin(i * 1.3) * .35, 0, -Math.cos(i * 1.3) * .35)])),
  pedra: () => juntar([[bola(.7, 0), "#8b8e8c", em(0, .25, 0, 1.2, .7, .9, .3, .5, 0)]]),
  poste: () => juntar([[cil(.09, .14, 8.2, 6), "#9c9d98", em(0, 4.1, 0)], [new T.BoxGeometry(1.9, .12, .12), "#6e5b4a", em(0, 7.7, 0)], ...[-.8, 0, .8].map(x => [cil(.05, .05, .25, 5), "#d9e0dd", em(x, 7.88, 0)])]),
  cerca: () => juntar([[cil(.06, .07, 1.3, 5), "#7a6350", em(0, .65, 0)], ...[.45, .8, 1.1].map(y => [new T.BoxGeometry(.02, .02, 4), "#a49c90", em(0, y, -2)])]),
  guarda: () => juntar([[new T.BoxGeometry(.06, .32, 4.05), "#c9ced1", em(0, .62, -2)], [new T.BoxGeometry(.09, .06, 4.05), "#9ba1a5", em(-.02, .62, -2)], [new T.BoxGeometry(.1, .75, .12), "#83898c", em(.08, .3, 0)]]),
  casa: () => juntar([[new T.BoxGeometry(6, 2.8, 5), "#f3ead8", em(0, 1.4, 0)], [cil(.01, 4.35, 1.8, 4), "#b9552f", em(0, 3.7, 0, 1.1, 1, .95, 0, Math.PI / 4, 0)], [new T.BoxGeometry(.1, 2, 1), "#2f6f8f", em(3, 1, 0)], [new T.BoxGeometry(.1, .9, .9), "#4d5d66", em(3, 1.6, -1.6)], [new T.BoxGeometry(.1, .9, .9), "#4d5d66", em(3, 1.6, 1.6)]]),
};
const SEM_SOMBRA = new Set(["capim", "cerca"]);

// Cores do chão por paisagem [serra, litoral, cerrado]
const PERTO = ["#6da24a", "#8fae5a", "#c19a4e"].map(cor), LONGE = ["#3d7a3f", "#6b9a52", "#a88a48"].map(cor);
const BEIRA = ["#8b8f62", "#d8c493", "#b5623a"].map(cor), AREIA = cor("#f0dcae"), PEDRA = cor("#8c8674");
const MONTES = [["#3f7564", "#7fa9a8"], ["#8d6a52", "#c09c80"]].map(a => a.map(cor));

function texturaPista() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 512;
  const x = c.getContext("2d"), r = sorteio(7);
  x.fillStyle = "#5b5f63"; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 9000; i++) { const g = 70 + r() * 55 | 0; x.fillStyle = `rgba(${g},${g + 3},${g + 6},.35)`; x.fillRect(r() * 256, r() * 512, 2, 2); }
  x.fillStyle = "rgba(35,38,42,.09)"; for (const p of [52, 96, 160, 204]) x.fillRect(p - 11, 0, 22, 512);
  x.fillStyle = "#eef0ec"; x.fillRect(12, 0, 6, 512); x.fillRect(238, 0, 6, 512);
  x.fillStyle = "#f6bd1b"; x.fillRect(125, 0, 6, 210);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; return t;
}
function texturaMar() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d"), r = sorteio(3); x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { x.fillStyle = i % 3 ? "rgba(150,195,210,.5)" : "rgba(90,150,175,.45)"; const w = 20 + r() * 60; x.beginPath(); x.ellipse(r() * 256, r() * 256, w / 2, 1.5 + r() * 2, 0, 0, 7); x.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(75, 75); t.colorSpace = T.SRGBColorSpace; return t;
}
// Meia-volta de montanhas no horizonte; lado -1 = esquerda, 1 = direita.
function serraDistante(lado, raio, altura, mesa, semente) {
  const v = [], n = 90, de = -.35, ate = Math.PI;
  const alt = a => {
    const u = a * 7 + semente, r = ruido(u, 1) * .6 + ruido(u * 2.7, 5) * .28 + ruido(u * 7, 9) * .12;
    const borda = Math.min(1, Math.max(0, (a - de) / .7));
    return altura * borda * (mesa ? .25 + .75 * Math.min(1, Math.max(0, (r - .42) * 7)) * (.8 + .2 * ruido(u * .7, 3)) : .3 + r);
  };
  const p = (a, y) => [lado * Math.sin(a) * raio, y, -Math.cos(a) * raio];
  for (let i = 0; i < n; i++) {
    const a = de + (ate - de) * i / n, b = de + (ate - de) * (i + 1) / n;
    v.push(...p(a, -60), ...p(b, -60), ...p(b, alt(b)), ...p(a, -60), ...p(b, alt(b)), ...p(a, alt(a)));
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false })); m.frustumCulled = false; return m;
}

// ---------- ciclista ----------
class Ciclista {
  constructor() {
    this.g = new T.Group(); this.corpo = new T.Group(); this.g.add(this.corpo);
    const mat = c => new T.MeshLambertMaterial({ color: c });
    const M = { quadro: mat("#e23b2e"), preto: mat("#1d2023"), camisa: mat("#ffc629"), calca: mat("#20262c"), pele: mat("#b87d58"), branco: mat("#f4f4ef"), metal: mat("#b9bfc4") };
    const V = (x, y, z) => new T.Vector3(x, y, z);
    this.tubo = (r1, r2, m, pai = this.g, n = 7) => { const o = new T.Mesh(new T.CylinderGeometry(r2, r1, 1, n), m); o.castShadow = true; pai.add(o); return o; };
    this.entre = (o, a, b) => { const d = b.clone().sub(a), l = d.length(); o.position.copy(a).addScaledVector(d, .5); o.scale.y = l; o.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)); };
    const liga = (a, b, r, m, pai, r2 = r) => { const o = this.tubo(r, r2, m, pai); this.entre(o, a, b); return o; };
    const pe = V(0, .29, 0), selim = V(0, .9, .2), caixa = V(0, .86, -.4), tras = V(0, .34, .42), frente = V(0, .34, -.58);
    liga(pe, selim, .022, M.quadro); liga(selim, caixa, .022, M.quadro); liga(pe, caixa, .028, M.quadro);
    for (const x of [-.05, .05]) { liga(V(x, .34, .42), V(0, .29, 0), .013, M.quadro); liga(V(x, .34, .42), selim, .012, M.quadro); liga(V(x, .34, -.58), V(x * .6, .82, -.41), .016, M.branco); }
    liga(selim, V(0, .97, .22), .016, M.metal); liga(caixa, V(0, 1, -.42), .018, M.metal);
    const s = new T.Mesh(new T.BoxGeometry(.13, .05, .27), M.preto); s.position.set(0, .985, .2); this.g.add(s);
    liga(V(-.21, 1, -.45), V(.21, 1, -.45), .016, M.preto);
    for (const x of [-.21, .21]) { liga(V(x, 1, -.45), V(x, .98, -.56), .018, M.preto); liga(V(x, .98, -.56), V(x, .86, -.52), .018, M.preto); }
    this.rodas = [tras, frente].map(p => {
      const r = new T.Group(); r.position.copy(p);
      const pneu = new T.Mesh(new T.TorusGeometry(.32, .021, 6, 28), M.preto); pneu.rotation.y = Math.PI / 2; pneu.castShadow = true; r.add(pneu);
      const aro = new T.Mesh(new T.TorusGeometry(.292, .012, 4, 24), M.metal); aro.rotation.y = Math.PI / 2; r.add(aro);
      for (let i = 0; i < 7; i++) { const a = i * Math.PI / 7, o = this.tubo(.004, .004, M.metal, r, 3); o.castShadow = false; this.entre(o, V(0, Math.cos(a) * .29, Math.sin(a) * .29), V(0, -Math.cos(a) * .29, -Math.sin(a) * .29)); }
      this.g.add(r); return r;
    });
    const coroa = new T.Mesh(new T.TorusGeometry(.09, .012, 4, 18), M.metal); coroa.rotation.y = Math.PI / 2; coroa.position.set(.05, .29, 0); this.g.add(coroa);
    // tronco, braços e cabeça
    const quadril = V(0, 1.0, .17), ombro = V(0, 1.4, -.17), c = this.corpo;
    const tronco = liga(quadril, ombro, .135, M.camisa, c, .165); tronco.scale.z = .75;
    const b = (r, p, m, e = [1, 1, 1]) => { const o = new T.Mesh(new T.SphereGeometry(r, 12, 9), m); o.position.copy(p); o.scale.set(...e); o.castShadow = true; c.add(o); };
    b(.15, quadril, M.calca, [1.05, .85, 1]); b(.165, ombro, M.camisa, [1.12, .8, .85]);
    for (const x of [-1, 1]) {
      const o = V(x * .175, 1.4, -.18), k = V(x * .235, 1.18, -.27), m = V(x * .21, 1.02, -.5);
      liga(o, k, .052, M.camisa, c, .044); liga(k, m, .038, M.pele, c, .03); b(.042, m, M.preto);
    }
    liga(ombro, V(0, 1.53, -.24), .05, M.pele, c); b(.098, V(0, 1.6, -.27), M.pele, [.9, 1.1, 1]);
    b(.125, V(0, 1.66, -.255), M.branco, [.92, .82, 1.25]); b(.05, V(0, 1.69, -.12), M.quadro, [1.6, .5, 1]);
    this.pernas = [-1, 1].map(l => ({ l, coxa: this.tubo(.082, .058, M.calca), canela: this.tubo(.054, .034, M.pele), tenis: new T.Mesh(new T.BoxGeometry(.075, .06, .22), M.branco), braco: this.tubo(.014, .014, M.metal) }));
    this.pernas.forEach(p => { p.tenis.castShadow = true; this.g.add(p.tenis); });
    this.ang = .6; this.pedalar(0, 0);
  }
  pedalar(rpm, metros) {
    const V = (x, y, z) => new T.Vector3(x, y, z);
    for (const r of this.rodas) r.rotation.x = (r.rotation.x - metros / .34) % (Math.PI * 2);
    this.ang = (this.ang + rpm) % (Math.PI * 2);
    for (const p of this.pernas) {
      const a = this.ang + (p.l > 0 ? Math.PI : 0), x = p.l * .1;
      const pe = V(x, .29 + Math.cos(a) * .17, -Math.sin(a) * .17), q = V(p.l * .085, .97, .15), t = V(x, pe.y + .07, pe.z + .03);
      const d = t.clone().sub(q), D = Math.min(d.length(), .899), L = .45, h = Math.sqrt(L * L - D * D / 4);
      const perp = V(0, d.z, -d.y).normalize(); if (perp.z > 0) perp.negate();
      const j = q.clone().addScaledVector(d, .5).addScaledVector(perp, h);
      this.entre(p.coxa, q, j); this.entre(p.canela, j, t); this.entre(p.braco, V(x * .6, .29, 0), V(x * .75, pe.y, pe.z));
      p.tenis.position.set(x, pe.y + .035, pe.z - .02); p.tenis.rotation.x = -.12 + .2 * Math.sin(a);
    }
  }
}

// ---------- mundo ----------
export class Mundo {
  constructor(tela, op = {}) {
    this.tela = tela; this.cena = new T.Scene(); this.cam = new T.PerspectiveCamera(58, 1, .08, 1600);
    this.r = new T.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: "high-performance" });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFSoftShadowMap;
    this.pr = Math.min(devicePixelRatio || 1, 1.75); this.rodape = 0; this.lentos = 0; this.somaDt = 0; this.quadros = 0;
    this.cena.fog = new T.Fog("#fff", 90, 470);
    this.hemi = new T.HemisphereLight(); this.sol = new T.DirectionalLight();
    this.sol.castShadow = true; this.sol.shadow.mapSize.set(1536, 1536);
    Object.assign(this.sol.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 190 }); this.sol.shadow.normalBias = .06; this.sol.shadow.bias = -.0006;
    this.cena.add(this.hemi, this.sol, this.sol.target);
    this.farol = new T.SpotLight("#fff1cf", 0, 60, .42, .7, 1.1); this.cena.add(this.farol, this.farol.target);
    this.criarCeu();
    this.matChao = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const tp = texturaPista(); tp.anisotropy = this.r.capabilities.getMaxAnisotropy();
    this.matPista = new T.MeshLambertMaterial({ map: tp });
    this.texMar = texturaMar();
    this.mar = new T.Mesh(new T.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: this.texMar, color: "#2fa3bd" })); this.cena.add(this.mar);
    this.inst = {}; const matObj = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
    for (const k in OBJETOS) {
      const m = new T.InstancedMesh(OBJETOS[k](), matObj, k === "mata" ? 900 : 420); m.count = 0; m.frustumCulled = false; m.castShadow = !SEM_SOMBRA.has(k); m.receiveShadow = false;
      m.setColorAt(0, cor("#fff")); this.inst[k] = m; this.cena.add(m);
    }
    this.placas = [0, 1].map(() => this.criarPlaca());
    this.cic = new Ciclista(); this.cena.add(this.cic.g);
    this.trechos = new Map(); this.pos = 0; this.v = 0; this.rpm = 0;
    this.definir({ percurso: "volta", hora: "dia", camera: "atras", ...op });
    this.ajustarTamanho();
  }
  criarCeu() {
    this.uni = { topo: { value: cor("#000") }, hor: { value: cor("#000") }, sol: { value: cor("#000") }, dir: { value: new T.Vector3() }, noite: { value: 0 } };
    this.ceu = new T.Mesh(new T.SphereGeometry(1400, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: this.uni,
      vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 d;uniform vec3 topo,hor,sol,dir;uniform float noite;
        float h(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);}
        void main(){vec3 n=normalize(d);float y=max(n.y,0.),s=max(dot(n,normalize(dir)),0.);
        vec3 c=mix(hor,topo,pow(smoothstep(0.,.62,y),.62));
        c+=sol*(pow(s,9.)*.22*(1.-noite)+pow(s,90.)*.3*(1.-noite*.6));
        c=mix(c,sol*1.15+.12,smoothstep(.99925,.9995,s));
        vec3 g=floor(n*170.);float e=h(g);c+=step(.9972,e)*noite*smoothstep(.04,.3,y)*(.35+.65*h(g+3.))*step(length(fract(n*170.)-.5),.33);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` }));
    this.ceu.frustumCulled = false; this.ceu.renderOrder = -10; this.cena.add(this.ceu);
    this.montes = [];
    for (const lado of [-1, 1]) for (const mesa of [false, true]) for (const longe of [1, 0]) {
      const m = serraDistante(lado, longe ? 1250 : 900, (mesa ? 105 : 215) * (longe ? 1.25 : .72), mesa, 11 + lado * 5 + longe * 17 + mesa * 31);
      m.userData = { lado, mesa: +mesa, longe }; m.material.depthWrite = false; m.renderOrder = longe ? -9 : -8; this.montes.push(m); this.cena.add(m);
    }
    this.nuvens = new T.Group(); const r = sorteio(21);
    this.matNuvem = new T.MeshBasicMaterial({ fog: false, transparent: true, opacity: .85 });
    const g = juntar([[bola(1, 1), "#fff", em(0, 0, 0, 34, 9, 14)], [bola(1, 1), "#fff", em(24, -2, 3, 24, 6, 12)], [bola(1, 1), "#fff", em(-26, -2, 0, 26, 6, 12)], [bola(1, 1), "#fff", em(6, 6, 0, 18, 9, 10)]]);
    for (let i = 0; i < 13; i++) { const m = new T.Mesh(g, this.matNuvem), a = -1.9 + i * .31, d = 800 + r() * 250; m.position.set(Math.sin(a) * d, 190 + r() * 210, -Math.cos(a) * d); m.rotation.y = -a; const e = .8 + r() * 1.1; m.scale.set(e * 1.3, e * .8, e); this.nuvens.add(m); }
    this.nuvens.children.forEach(m => { m.renderOrder = -7; m.material.depthWrite = false; }); this.cena.add(this.nuvens);
  }
  criarPlaca() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 160;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const g = new T.Group(), p = new T.Mesh(new T.PlaneGeometry(.9, 1.12), new T.MeshLambertMaterial({ map: t })); p.position.y = 1.9;
    const costas = new T.Mesh(new T.PlaneGeometry(.9, 1.12), new T.MeshLambertMaterial({ color: "#a9afb0" })); costas.position.set(0, 1.9, -.01); costas.rotation.y = Math.PI;
    const h = new T.Mesh(cil(.04, .04, 2.4, 6), costas.material); h.position.set(0, 1.2, -.05); h.castShadow = p.castShadow = true;
    g.add(p, costas, h); g.visible = false; g.userData = { c, t, km: -1 }; this.cena.add(g); return g;
  }
  pintarPlaca(g, km) {
    if (g.userData.km === km) return; g.userData.km = km;
    const x = g.userData.c.getContext("2d"); x.fillStyle = "#0a6b45"; x.fillRect(0, 0, 128, 160);
    x.strokeStyle = "#fff"; x.lineWidth = 5; x.strokeRect(7, 7, 114, 146); x.fillStyle = "#fff"; x.textAlign = "center";
    x.font = "700 40px Overpass,sans-serif"; x.fillText("km", 64, 60); x.font = "800 64px Overpass,sans-serif"; x.fillText(km, 64, 126); g.userData.t.needsUpdate = true;
  }
  definir({ percurso, hora, camera }) {
    if (percurso && percurso !== this.perc?.tipo) { this.perc = new Percurso(percurso); this.reiniciar(); }
    if (camera) { this.camera = camera; this.pCam = null; }
    if (hora) { this.hora = HORAS[hora] ? hora : "dia"; this.aplicarHora(); }
  }
  aplicarHora() {
    const h = HORAS[this.hora], u = this.uni;
    u.topo.value.set(h.topo); u.hor.value.set(h.hor); u.sol.value.set(h.sol); u.dir.value.set(...h.dir).normalize(); u.noite.value = h.noite;
    this.cena.fog.color.set(h.hor); this.cena.background = cor(h.hor);
    this.hemi.color.set(h.ceu); this.hemi.groundColor.set(h.chao); this.hemi.intensity = h.fc;
    this.sol.color.set(h.sol); this.sol.intensity = h.fs; this.farol.intensity = h.noite > .5 ? 60 : 0;
    const f = cor("#fff"); this.matNuvem.color.copy(f.lerp(cor(h.hor), h.noite > .5 ? .92 : .35)); this.matNuvem.opacity = h.noite > .5 ? .35 : .85;
    for (const m of this.montes) { const { mesa, longe } = m.userData; m.material.color.copy(MONTES[mesa][longe]).multiply(cor(h.noite > .5 ? "#33456f" : "#ffffff")).lerp(cor(h.hor), longe ? .55 : .28); }
  }
  reiniciar() { this.pos = 0; this.v = 0; this.pCam = null; for (const t of this.trechos.values()) this.soltar(t); this.trechos.clear(); this.kAtual = null; this.nivelMar = null; }
  soltar(t) { this.cena.remove(t.chao, t.pista); t.chao.geometry.dispose(); t.pista.geometry.dispose(); }

  // Altura do terreno em relação à pista, no afastamento lateral u.
  relevo(s, u, p) {
    const a = Math.abs(u) - 5.2; if (a < 0) return -.12;
    const n = ruido(s / 46 + 50, u / 40 + 90), m = ruido(s / 17 + 9, u / 15 + 31) - .5, perto = Math.min(1, a / 18);
    const serra = u < 0 ? a * .3 + (n - .25) * 30 * Math.min(1, a / 70) + m * 2.5 * perto : -a * .24 + (n - .5) * 16 * Math.min(1, a / 60) + m * 2 * perto;
    const lit = u < 0 ? Math.max(0, a - 22) * .16 + n * 14 * Math.min(1, a / 90) + m * perto : Math.max(-9, -.24 * Math.max(0, a - 2)) + m * .5 * perto;
    const cer = (n - .4) * 9 * Math.min(1, a / 70) + m * 1.1 * perto;
    return -.15 + serra * p[0] + lit * p[1] + cer * p[2];
  }
  noLado(s, u, dy, saida) { const q = this.perc.ponto(s); saida[0] = q.x + Math.cos(q.h) * u; saida[1] = q.y + dy; saida[2] = q.z + Math.sin(q.h) * u; return q; }
  criarTrecho(k) {
    const s0 = k * TRECHO, N = 8, o = this.perc.ponto(s0), v = [], c = [], idx = [], q = [0, 0, 0], W = COLUNAS.length;
    for (let i = 0; i <= N; i++) {
      const s = s0 + i * TRECHO / N, p = this.perc.pesos(s);
      const perto = mistura(PERTO, p), longe = mistura(LONGE, p), beira = mistura(BEIRA, p);
      for (const u of COLUNAS) {
        const h = this.relevo(s, u, p), a = Math.abs(u); this.noLado(s, u, h, q); v.push(q[0] - o.x, q[1] - o.y, q[2] - o.z);
        const cc = a < 6 ? beira.clone() : perto.clone().lerp(longe, Math.min(1, a / 90));
        const t = ruido(s / 11, u / 9 + 70); cc.multiplyScalar(.86 + t * .28);
        if (u > 6) cc.lerp(AREIA, p[1] * Math.min(1, (u - 6) / 5));
        if (a > 30 && t > .72 && p[0] > .5) cc.lerp(PEDRA, .3);
        c.push(cc.r, cc.g, cc.b);
      }
      if (i < N) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setAttribute("color", new T.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
    const chao = new T.Mesh(g, this.matChao); chao.position.set(o.x, o.y, o.z); chao.receiveShadow = true;
    const pv = [], uv = [], pi = [], M = 16;
    for (let i = 0; i <= M; i++) {
      const s = s0 + i * TRECHO / M;
      for (const [u, t] of [[-MEIA_PISTA, 0], [MEIA_PISTA, 1]]) { this.noLado(s, u, 0, q); pv.push(q[0] - o.x, q[1] - o.y, q[2] - o.z); uv.push(t, s0 / 10 % 1 + (s - s0) / 10); }
      if (i < M) { const a = i * 2; pi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const pg = new T.BufferGeometry(); pg.setAttribute("position", new T.Float32BufferAttribute(pv, 3)); pg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); pg.setIndex(pi); pg.computeVertexNormals();
    const pista = new T.Mesh(pg, this.matPista); pista.position.copy(chao.position); pista.receiveShadow = true;
    this.cena.add(chao, pista);
    return { chao, pista, itens: this.semear(k, s0) };
  }
  semear(k, s0) {
    const r = sorteio(k * 7919 + 13), itens = [], q = [0, 0, 0], p = this.perc.pesos(s0 + 20);
    const por = (tipo, s, u, esc = 1, giro = r() * 6.28, dy = null, tom = .85 + r() * .3) => {
      const h = dy ?? this.relevo(s, u, this.perc.pesos(s)), e = this.noLado(s, u, h - .05, q); itens.push([tipo, q[0], q[1], q[2], esc, giro, tom, e.h]);
    };
    const muitos = (n, f) => { const q = Math.floor(n + r()); for (let i = 0; i < q; i++) f(s0 + r() * TRECHO); };
    const longe = (a, b) => a + Math.pow(r(), 1.5) * (b - a);
    muitos(46 * p[0], s => { const u = (r() < .6 ? -1 : 1) * longe(9, 130), x = r(); por(x < .62 ? "mata" : x < .8 ? "pinheiro" : x < .97 ? "araucaria" : "ipe", s, u, .8 + r() * .7); });
    muitos(5 * p[1], s => por("coqueiro", s, 7.5 + r() * 7, .85 + r() * .45));
    muitos(8 * p[1], s => por("coqueiro", s, -longe(9, 45), .85 + r() * .5));
    muitos(16 * p[1], s => por("mata", s, -longe(24, 140), .8 + r() * .7));
    muitos(17 * p[2], s => por("torta", s, (r() < .5 ? -1 : 1) * longe(9, 130), .9 + r() * .8));
    muitos(1.3 * p[2], s => por("ipe", s, (r() < .5 ? -1 : 1) * longe(12, 70), .8 + r() * .5));
    muitos(4 * p[2], s => por("cupim", s, (r() < .5 ? -1 : 1) * longe(8, 60), .6 + r() * .8));
    muitos(26 * p[2], s => por("capim", s, (r() < .5 ? -1 : 1) * longe(5.6, 22), .8 + r() * .9));
    muitos(9 * p[0] + 6 * p[1] + 4 * p[2], s => { const u = (r() < .6 ? -1 : 1) * longe(6.4, 30); if (u < 0 || p[1] < .5) por("arbusto", s, u, .7 + r() * .9); });
    muitos(2, s => por("pedra", s, (r() < .5 ? -1 : 1) * longe(6.5, 40), .5 + r() * 1.3));
    if (p[0] + p[1] > .5) por("poste", s0 + 5, -7.6, 1, 0, null, 1);
    if (p[0] > .5) for (let i = 0; i < 10; i++) por("guarda", s0 + i * 4, 4.7, 1, 0, -.1, 1);
    if (p[2] > .5) for (let i = 0; i < 10; i++) for (const u of [-10.5, 10.5]) por("cerca", s0 + i * 4, u, 1, 0, null, 1);
    if (r() < .16 && k > 1) { const u = -20 - r() * 9; por("casa", s0 + 20, u, 1, 0, null, 1); }
    return itens;
  }
  organizar() {
    const k0 = Math.floor(this.pos / TRECHO); if (k0 === this.kAtual) return; this.kAtual = k0;
    for (const [k, t] of this.trechos) if (k < k0 - ATRAS || k > k0 + FRENTE) { this.soltar(t); this.trechos.delete(k); }
    for (let k = k0 - ATRAS; k <= k0 + FRENTE; k++) if (!this.trechos.has(k)) this.trechos.set(k, this.criarTrecho(k));
    const o = this.perc.ponto(this.pos), d = new T.Object3D(), c = new T.Color(), n = {};
    for (const t of this.trechos.values()) for (const [tipo, x, y, z, e, giro, tom, h] of t.itens) {
      const m = this.inst[tipo], i = n[tipo] ?? 0; if (i >= m.instanceMatrix.count) continue;
      d.position.set(x - o.x, y - o.y, z - o.z); d.rotation.set(0, giro - h, 0); d.scale.setScalar(e); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.setScalar(tom)); n[tipo] = i + 1;
    }
    for (const tipo in this.inst) { const m = this.inst[tipo]; m.count = n[tipo] ?? 0; m.position.set(o.x, o.y, o.z); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    const km = Math.max(1, Math.ceil((this.pos - 20) / 1000));
    this.placas.forEach((g, i) => { const s = (km + i) * 1000, q = [0, 0, 0], e = this.noLado(s, 6.1, this.relevo(s, 6.1, this.perc.pesos(s)), q); g.visible = s < this.pos + FRENTE * TRECHO; if (g.visible) { g.position.set(...q); g.rotation.y = -e.h; this.pintarPlaca(g, km + i); } });
  }
  ajustarTamanho(rodape = this.rodape) {
    this.rodape = rodape; const w = this.tela.clientWidth || 1, h = this.tela.clientHeight || 1;
    this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 74 : 56;
    this.cam.setViewOffset(w, h, 0, rodape * .42, w, h); this.cam.updateProjectionMatrix();
  }
  // kmh e rpm vêm dos sensores. "alvo" é a distância oficial do treino, para a estrada bater com ela.
  passo(dt, { kmh = 0, rpm = 0, alvo = null }) {
    this.v += (kmh / 3.6 - this.v) * Math.min(1, dt / .7); if (this.v < .03 && !kmh) this.v = 0;
    this.rpm += (rpm - this.rpm) * Math.min(1, dt / .5);
    let av = this.v * dt; if (alvo != null) av += (alvo - this.pos) * Math.min(1, dt * .2);
    av = Math.max(0, av); this.pos += av; this.organizar();
    this.cic.pedalar(this.rpm / 60 * 2 * Math.PI * dt, av);
    this.tempo = (this.tempo || 0) + dt;
    this.posicionar(dt);
    // Se o aparelho não acompanha, reduz a resolução e depois as sombras.
    this.somaDt += dt; this.quadros++;
    if (this.quadros === 45) { const m = this.somaDt / 45; this.somaDt = this.quadros = 0; this.lentos = m > 1 / 27 ? this.lentos + 1 : 0;
      if (this.lentos >= 2) { this.lentos = 0; if (this.pr > .8) { this.pr = Math.max(.75, this.pr * .75); this.ajustarTamanho(); } else if (this.sol.castShadow) this.sol.castShadow = false; } }
  }
  posicionar(dt) {
    const P = this.perc, q = [0, 0, 0], e = this.noLado(this.pos, LADO, 0, q), g = this.cic.g, incl = Math.atan(P.inclinacao(this.pos));
    g.position.set(...q); g.rotation.set(incl, -e.h, 0, "YXZ");
    g.rotation.z = Math.max(-.12, Math.min(.12, -(P.rumo(this.pos + 4) - P.rumo(this.pos)) * this.v * .5));
    const primeira = this.camera === "olhos"; this.cic.corpo.visible = !primeira; this.cic.pernas.forEach(p => p.coxa.visible = p.canela.visible = !primeira);
    const c = [0, 0, 0], a = [0, 0, 0];
    if (primeira) { this.noLado(this.pos - .72, LADO, 1.5, c); this.noLado(this.pos + 9, LADO - .15, .35, a); }
    else { this.noLado(this.pos - 4.3, LADO - .75, 2.15, c); this.noLado(this.pos + 9, LADO - .5, 1.25, a); }
    const cam = this.cam; cam.position.set(...c); cam.lookAt(...a); this.pCam = c;
    const p = P.pesos(this.pos), x = c[0], z = c[2];
    this.ceu.position.copy(cam.position); this.nuvens.position.set(x, c[1] - 20, z); this.nuvens.rotation.y = Math.sin(this.tempo * .002) * .3;
    for (const m of this.montes) { const { lado, mesa } = m.userData, f = mesa ? p[2] : p[0] + (lado < 0 ? p[1] * .55 : 0); m.visible = f > .01; m.scale.y = f; m.position.set(x, c[1] - 14, z); }
    const nivel = e.y - 5.2; this.nivelMar = this.nivelMar == null ? nivel : this.nivelMar + (nivel - this.nivelMar) * Math.min(1, dt * .25);
    this.mar.visible = p[1] > .02 || P.pesos(this.pos + 480)[1] > .02;
    // Fora do litoral o plano desce para não aparecer nos vales.
    this.mar.position.set(x, this.nivelMar - (1 - p[1]) * 70, z); this.texMar.offset.set(x / 40 % 1, (-z / 40 + this.tempo * .012) % 1);
    const d = this.uni.dir.value; this.sol.target.position.set(q[0] + Math.sin(e.h) * 22, q[1], q[2] - Math.cos(e.h) * 22);
    this.sol.position.copy(this.sol.target.position).addScaledVector(d, 90);
    if (this.farol.intensity) { this.farol.position.set(q[0], q[1] + 1.05, q[2]).add(new T.Vector3(Math.sin(e.h) * .7, 0, -Math.cos(e.h) * .7)); this.farol.target.position.set(q[0] + Math.sin(e.h) * 14, q[1], q[2] - Math.cos(e.h) * 14); }
  }
  desenhar() { this.r.render(this.cena, this.cam); }
}
