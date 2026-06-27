// Particle Swarm Optimizer — single-dimension tilt angle β ∈ [-45°, +45°]
// Bio-inspired: emergent swarm intelligence (cf. bird flocking / fish schooling).
// Off-screen constants per PDF spec.
import { fitness } from "./solar";

export interface PSOConfig {
  numParticles: number;   // N (100 = 10 rows × 10 panels)
  iterations: number;     // 1..100
  w: number;              // inertia
  c1: number;             // cognitive
  c2: number;             // social
  tiltMin: number;
  tiltMax: number;
}

export const DEFAULT_PSO: PSOConfig = {
  numParticles: 100,
  iterations: 30,
  w: 0.7298,
  c1: 2.05,
  c2: 2.05,
  tiltMin: -45,
  tiltMax: 45,
};

export interface PSOResult {
  bestTilt: number;
  bestEnergy: number;
  history: number[];          // best fitness per iteration
  finalPositions: number[];   // each particle's final β
}

/** Maximize hourly energy E(β) for the given time/latitude/day. */
export function runPSO(
  cfg: PSOConfig,
  t: number,
  phi: number,
  n: number,
  cloudiness = 0.15,
): PSOResult {
  const { numParticles, iterations, w, c1, c2, tiltMin, tiltMax } = cfg;
  const range = tiltMax - tiltMin;
  const vMax = range * 0.5;

  const x = new Array(numParticles);
  const v = new Array(numParticles);
  const pBest = new Array(numParticles);
  const pBestVal = new Array(numParticles);

  let gBest = 0;
  let gBestVal = -Infinity;

  for (let i = 0; i < numParticles; i++) {
    x[i] = tiltMin + Math.random() * range;
    v[i] = (Math.random() - 0.5) * range * 0.2;
    const fv = fitness(x[i], t, phi, n, cloudiness).E;
    pBest[i] = x[i];
    pBestVal[i] = fv;
    if (fv > gBestVal) {
      gBestVal = fv;
      gBest = x[i];
    }
  }

  const history: number[] = [];
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < numParticles; i++) {
      const r1 = Math.random();
      const r2 = Math.random();
      v[i] =
        w * v[i] +
        c1 * r1 * (pBest[i] - x[i]) +
        c2 * r2 * (gBest - x[i]);
      if (v[i] > vMax) v[i] = vMax;
      else if (v[i] < -vMax) v[i] = -vMax;
      x[i] += v[i];
      if (x[i] > tiltMax) x[i] = tiltMax;
      else if (x[i] < tiltMin) x[i] = tiltMin;
      const fv = fitness(x[i], t, phi, n, cloudiness).E;
      if (fv > pBestVal[i]) {
        pBestVal[i] = fv;
        pBest[i] = x[i];
        if (fv > gBestVal) {
          gBestVal = fv;
          gBest = x[i];
        }
      }
    }
    history.push(gBestVal);
  }

  return { bestTilt: gBest, bestEnergy: gBestVal, history, finalPositions: x };
}
