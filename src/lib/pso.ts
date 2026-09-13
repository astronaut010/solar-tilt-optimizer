// Particle Swarm Optimizer — dual-axis: tilt β ∈ [-45°, +45°] (east↔west)
// and azimuth γp ∈ [-60°, +60°] (north↔south).
// Bio-inspired: emergent swarm intelligence (cf. bird flocking / fish schooling).
import { fitness } from "./solar";

export interface PSOConfig {
  numParticles: number;   // N (100 = 10 rows × 10 panels)
  iterations: number;     // 1..100
  w: number;              // inertia
  c1: number;             // cognitive
  c2: number;             // social
  tiltMin: number;
  tiltMax: number;
  azMin: number;
  azMax: number;
}

export const DEFAULT_PSO: PSOConfig = {
  numParticles: 100,
  iterations: 30,
  w: 0.7298,
  c1: 2.05,
  c2: 2.05,
  tiltMin: -45,
  tiltMax: 45,
  azMin: -60,
  azMax: 60,
};

export interface PSOResult {
  bestTilt: number;
  bestAzimuth: number;
  bestEnergy: number;
  history: number[];                                  // best fitness per iteration
  finalPositions: { tilt: number; azimuth: number }[]; // each particle's final (β, γp)
}

/** Maximize hourly energy E(β, γp) for the given time/latitude/day. */
export function runPSO(
  cfg: PSOConfig,
  t: number,
  phi: number,
  n: number,
  cloudiness = 0.15,
): PSOResult {
  const { numParticles, iterations, w, c1, c2, tiltMin, tiltMax, azMin, azMax } = cfg;
  const rangeB = tiltMax - tiltMin;
  const rangeG = azMax - azMin;
  const vMaxB = rangeB * 0.5;
  const vMaxG = rangeG * 0.5;

  const xB = new Array<number>(numParticles);
  const xG = new Array<number>(numParticles);
  const vB = new Array<number>(numParticles);
  const vG = new Array<number>(numParticles);
  const pB = new Array<number>(numParticles);
  const pG = new Array<number>(numParticles);
  const pVal = new Array<number>(numParticles);

  const evaluate = (beta: number, gamma: number) =>
    fitness(beta, t, phi, n, cloudiness, gamma).E;

  let gB = 0;
  let gG = 0;
  let gVal = -Infinity;

  for (let i = 0; i < numParticles; i++) {
    xB[i] = tiltMin + Math.random() * rangeB;
    xG[i] = azMin + Math.random() * rangeG;
    vB[i] = (Math.random() - 0.5) * rangeB * 0.2;
    vG[i] = (Math.random() - 0.5) * rangeG * 0.2;
    const fv = evaluate(xB[i], xG[i]);
    pB[i] = xB[i];
    pG[i] = xG[i];
    pVal[i] = fv;
    if (fv > gVal) {
      gVal = fv;
      gB = xB[i];
      gG = xG[i];
    }
  }

  const clamp = (v: number, lo: number, hi: number) => (v > hi ? hi : v < lo ? lo : v);

  const history: number[] = [];
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < numParticles; i++) {
      vB[i] = clamp(
        w * vB[i] + c1 * Math.random() * (pB[i] - xB[i]) + c2 * Math.random() * (gB - xB[i]),
        -vMaxB,
        vMaxB,
      );
      vG[i] = clamp(
        w * vG[i] + c1 * Math.random() * (pG[i] - xG[i]) + c2 * Math.random() * (gG - xG[i]),
        -vMaxG,
        vMaxG,
      );
      xB[i] = clamp(xB[i] + vB[i], tiltMin, tiltMax);
      xG[i] = clamp(xG[i] + vG[i], azMin, azMax);
      const fv = evaluate(xB[i], xG[i]);
      if (fv > pVal[i]) {
        pVal[i] = fv;
        pB[i] = xB[i];
        pG[i] = xG[i];
        if (fv > gVal) {
          gVal = fv;
          gB = xB[i];
          gG = xG[i];
        }
      }
    }
    history.push(gVal);
  }

  return {
    bestTilt: gB,
    bestAzimuth: gG,
    bestEnergy: gVal,
    history,
    finalPositions: xB.map((b, i) => ({ tilt: b, azimuth: xG[i] })),
  };
}
