/**
 * Least-squares fitting for rows like `y_1 ~ mx_1 + b` or `y_1 ~ ab^{x_1}`: finds the parameter values
 * that make the model closest to the data (Levenberg–Marquardt, started from several guesses).
 */

export type Fit = { params: number[]; r2: number; sse: number };

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-300) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/**
 * When the model is linear in its parameters (y ~ mx + b, y ~ ax² + bx + c, ...), solve the least-squares
 * problem exactly (no rounding noise like 1.990000001). Returns null for other models.
 */
function linearFit(predict: (params: number[]) => number[], ys: number[], n: number): number[] | null {
  const f0 = predict(new Array(n).fill(0));
  const cols = Array.from({ length: n }, (_, j) => {
    const e = new Array(n).fill(0);
    e[j] = 1;
    return predict(e).map((v, i) => v - f0[i]);
  });
  if (![f0, ...cols].every((c) => c.every(Number.isFinite))) return null;
  // check linearity at a few other points
  for (const probe of [new Array(n).fill(2.5), Array.from({ length: n }, (_, j) => -1.7 + j * 0.9)]) {
    const want = predict(probe);
    const got = f0.map((v, i) => v + cols.reduce((s, c, j) => s + c[i] * probe[j], 0));
    if (want.some((w, i) => !(Math.abs(w - got[i]) <= 1e-9 * (1 + Math.abs(w))))) return null;
  }
  const A = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => cols[a].reduce((s, v, i) => s + v * cols[b][i], 0)));
  const rhs = Array.from({ length: n }, (_, a) => cols[a].reduce((s, v, i) => s + v * (ys[i] - f0[i]), 0));
  return solve(A, rhs);
}

/** `predict(params)` gives the model's value for every data point, in order. */
export function fit(predict: (params: number[]) => number[], ys: number[], nParams: number, starts: number[][]): Fit | null {
  const exact = linearFit(predict, ys, nParams);
  if (exact) starts = [exact];
  const sseOf = (p: number[]) => {
    const pred = predict(p);
    let s = 0;
    for (let i = 0; i < ys.length; i++) {
      const d = pred[i] - ys[i];
      s += d * d;
    }
    return s;
  };
  let best: { p: number[]; sse: number } | null = null;
  for (const start of starts) {
    let p = [...start];
    let sse = sseOf(p);
    if (!Number.isFinite(sse)) continue;
    if (exact) {
      best = { p, sse };
      break;
    }
    let lambda = 1e-3;
    for (let it = 0; it < 300; it++) {
      const r = predict(p).map((v, i) => v - ys[i]);
      const J = ys.map(() => new Array<number>(nParams).fill(0));
      for (let j = 0; j < nParams; j++) {
        const h = 1e-7 * Math.max(1, Math.abs(p[j]));
        const q = [...p];
        q[j] += h;
        const pr = predict(q);
        for (let i = 0; i < ys.length; i++) J[i][j] = (pr[i] - ys[i] - r[i]) / h;
      }
      const JtJ = Array.from({ length: nParams }, (_, a) =>
        Array.from({ length: nParams }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)),
      );
      const Jtr = Array.from({ length: nParams }, (_, a) => J.reduce((s, row, i) => s + row[a] * r[i], 0));
      let improved = false;
      for (let tries = 0; tries < 12; tries++) {
        const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v + lambda * (v || 1) : v)));
        const step = solve(A, Jtr.map((v) => -v));
        if (!step) {
          lambda *= 10;
          continue;
        }
        const q = p.map((v, j) => v + step[j]);
        const s = sseOf(q);
        if (Number.isFinite(s) && s <= sse) {
          const done = sse - s <= 1e-15 * Math.max(1, sse);
          p = q;
          sse = s;
          lambda = Math.max(lambda / 10, 1e-12);
          improved = !done;
          break;
        }
        lambda *= 10;
      }
      if (!improved) break;
    }
    if (!best || sse < best.sse) best = { p, sse };
  }
  if (!best) return null;
  const mean = ys.reduce((s, y) => s + y, 0) / ys.length;
  const sst = ys.reduce((s, y) => s + (y - mean) ** 2, 0);
  return { params: best.p, sse: best.sse, r2: sst > 0 ? 1 - best.sse / sst : 1 };
}

/** Plain linear regression of y on x: slope and intercept. Used to start exponential fits. */
export function linear(xs: number[], ys: number[]): { m: number; b: number } | null {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  if (sxx === 0) return null;
  const m = sxy / sxx;
  return { m, b: my - m * mx };
}
