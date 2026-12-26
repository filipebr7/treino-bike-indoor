// Matemática da estrada: curvas, inclinação e mistura de paisagens.
// Não depende de gráficos. "s" é a distância percorrida, em metros.
export const PERCURSOS = {
  volta: "Volta completa",
  serra: "Serra",
  litoral: "Litoral",
  cerrado: "Cerrado",
};
export const PAISAGENS = ["Serra", "Litoral", "Cerrado"];
const TRECHO = 2500;     // metros de cada paisagem na volta completa
const TRANSICAO = 350;
const PASSO = 2;         // metros entre amostras da estrada
const RAMPA = [0.065, 0.016, 0.03]; // inclinação máxima por paisagem
const suave = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class Percurso {
  constructor(tipo = "volta") {
    this.tipo = PERCURSOS[tipo] ? tipo : "volta";
    this.xs = [0]; this.ys = [0]; this.zs = [0];
  }
  // Peso de cada paisagem no ponto s: [serra, litoral, cerrado], soma 1.
  pesos(s) {
    const fixo = ["serra", "litoral", "cerrado"].indexOf(this.tipo);
    if (fixo >= 0) return [0, 1, 2].map(i => +(i === fixo));
    s = Math.max(0, s);
    const i = Math.floor(s / TRECHO), dentro = s - i * TRECHO;
    const t = suave((dentro - (TRECHO - TRANSICAO)) / TRANSICAO), p = [0, 0, 0];
    p[i % 3] = 1 - t; p[(i + 1) % 3] += t;
    return p;
  }
  paisagem(s) { const p = this.pesos(s); return PAISAGENS[p.indexOf(Math.max(...p))]; }
  // O rumo fica sempre perto de zero, então a estrada nunca cruza ela mesma.
  rumo(s) { return 0.5 * Math.sin(s / 230) + 0.22 * Math.sin(s / 105 + 0.6); }
  inclinacao(s) {
    const p = this.pesos(s), amp = p[0] * RAMPA[0] + p[1] * RAMPA[1] + p[2] * RAMPA[2];
    return amp * Math.min(1, Math.max(0, s) / 150) * (0.7 * Math.sin(s / 330) + 0.3 * Math.sin(s / 97 + 1));
  }
  estender(n) {
    for (let i = this.xs.length; i <= n; i++) {
      const s = (i - 0.5) * PASSO, h = this.rumo(s);
      this.xs.push(this.xs[i - 1] + Math.sin(h) * PASSO);
      this.zs.push(this.zs[i - 1] - Math.cos(h) * PASSO);
      this.ys.push(this.ys[i - 1] + this.inclinacao(s) * PASSO);
    }
  }
  ponto(s) {
    const h = this.rumo(s);
    if (s < 0) { const g = this.rumo(0); return { x: Math.sin(g) * s, y: 0, z: -Math.cos(g) * s, h: g }; }
    const k = s / PASSO, i = Math.floor(k), f = k - i;
    this.estender(i + 1);
    const m = a => a[i] + (a[i + 1] - a[i]) * f;
    return { x: m(this.xs), y: m(this.ys), z: m(this.zs), h };
  }
}
