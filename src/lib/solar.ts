// Solar physics — Liu & Jordan isotropic sky model + helpers
// All angles in degrees on the public API; converted to radians internally.

export const PANEL_AREA = 1.90372; // m² (per PDF)
export const PANEL_EFFICIENCY = 0.24; // η
export const GROUND_REFLECTANCE = 0.2; // ρg

const d2r = (d: number) => (d * Math.PI) / 180;
const r2d = (r: number) => (r * 180) / Math.PI;

/** Day of year from a JS Date (1..365/366) */
export function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / 86_400_000);
}

/** Solar declination δ (°) — Cooper formula */
export function declination(n: number): number {
  return 23.45 * Math.sin(d2r((360 * (284 + n)) / 365));
}

/** Hour angle ω (°), t in solar hours (0..24) */
export function hourAngle(t: number): number {
  return 15 * (t - 12);
}

/** Solar elevation α (°) */
export function solarElevation(phi: number, delta: number, H: number): number {
  const sinA =
    Math.sin(d2r(phi)) * Math.sin(d2r(delta)) +
    Math.cos(d2r(phi)) * Math.cos(d2r(delta)) * Math.cos(d2r(H));
  return r2d(Math.asin(Math.max(-1, Math.min(1, sinA))));
}

/** Solar zenith θz (°) */
export function solarZenith(alpha: number): number {
  return 90 - alpha;
}

/** Solar azimuth γs (°), 0°=N, 90°=E, 180°=S, 270°=W (approximate) */
export function solarAzimuth(phi: number, delta: number, H: number, alpha: number): number {
  const cosA = Math.cos(d2r(alpha));
  if (Math.abs(cosA) < 1e-6) return 180;
  const arg =
    (Math.sin(d2r(delta)) * Math.cos(d2r(phi)) -
      Math.cos(d2r(delta)) * Math.sin(d2r(phi)) * Math.cos(d2r(H))) /
    cosA;
  let gamma = r2d(Math.acos(Math.max(-1, Math.min(1, arg))));
  // PDF formula returns azimuth measured from north; flip sign by hour angle for west.
  if (H > 0) gamma = 360 - gamma;
  return gamma;
}

/** cos(θ) on a south-facing tilted panel (Northern hemisphere simplification) */
export function cosIncidence(phi: number, delta: number, beta: number, omega: number): number {
  return (
    Math.sin(d2r(delta)) * Math.sin(d2r(phi - beta)) +
    Math.cos(d2r(delta)) * Math.cos(d2r(omega)) * Math.cos(d2r(phi - beta))
  );
}

/**
 * Dual-axis cos(θ): general tilted-surface incidence.
 * beta = tilt (°), gammaP = surface azimuth from south (° , west positive, −60..+60).
 */
export function cosIncidenceDual(
  phi: number,
  delta: number,
  beta: number,
  gammaP: number,
  omega: number,
): number {
  const p = d2r(phi), d = d2r(delta), b = d2r(Math.abs(beta)), g = d2r(gammaP), w = d2r(omega);
  // tilt sign convention: negative β tilts toward east — fold into surface azimuth
  const gs = beta < 0 ? g - Math.PI : g;
  return (
    Math.sin(d) * Math.sin(p) * Math.cos(b) -
    Math.sin(d) * Math.cos(p) * Math.sin(b) * Math.cos(gs) +
    Math.cos(d) * Math.cos(p) * Math.cos(b) * Math.cos(w) +
    Math.cos(d) * Math.sin(p) * Math.sin(b) * Math.cos(gs) * Math.cos(w) +
    Math.cos(d) * Math.sin(b) * Math.sin(gs) * Math.sin(w)
  );
}

/** Beam tilt factor Rb = cosθ / cosθz */
export function beamTiltFactor(cosTheta: number, cosThetaZ: number): number {
  if (cosThetaZ < 0.05) return 0; // sun below horizon — guard
  return Math.max(0, cosTheta) / cosThetaZ;
}

/** Total radiation on a tilted panel — Liu & Jordan isotropic sky model (W/m²) */
export function totalRadiation(
  Hb: number,
  Hd: number,
  H: number,
  Rb: number,
  beta: number,
): number {
  const b = d2r(beta);
  return (
    Hb * Rb +
    Hd * ((1 + Math.cos(b)) / 2) +
    H * GROUND_REFLECTANCE * ((1 - Math.cos(b)) / 2)
  );
}

/** Energy per hour for one panel (Wh) — Wh = (W/m²) * area * η * cloud factor * 1h */
export function panelEnergy(Ht: number, Cf: number): number {
  return Ht * PANEL_AREA * PANEL_EFFICIENCY * Cf;
}

/* ============================================================
 * Mock NASA / ISRO style hourly irradiance & cloud factor.
 * Real apps wire POWER LARC / ISRO MOSDAC APIs here.
 * ============================================================ */

export interface HourlyWeather {
  H: number;  // global horizontal (W/m²)
  Hb: number; // direct beam horizontal
  Hd: number; // diffuse horizontal
  Cf: number; // cloud factor (0..1)
}

/* ---- Optional real-data override (e.g. NASA POWER) ---------- */
let _realHourly: Record<number, HourlyWeather> | null = null;
let _realSource: string | null = null;

export function setRealHourlyWeather(
  hours: Record<number, HourlyWeather> | null,
  source: string | null = null,
) {
  _realHourly = hours;
  _realSource = source;
}
export function getRealWeatherSource(): string | null {
  return _realSource;
}

/** Synthetic but physically-reasonable hourly weather, latitude/day aware */
export function getHourlyWeather(
  t: number,
  phi: number,
  n: number,
  cloudiness = 0.15,
): HourlyWeather {
  // Real data takes priority when loaded — linear interp between integer hours.
  if (_realHourly) {
    const lo = Math.max(0, Math.min(23, Math.floor(t)));
    const hi = Math.max(0, Math.min(23, Math.ceil(t)));
    const a = _realHourly[lo];
    const b = _realHourly[hi] ?? a;
    if (a && b) {
      const f = t - lo;
      return {
        H:  a.H  * (1 - f) + b.H  * f,
        Hb: a.Hb * (1 - f) + b.Hb * f,
        Hd: a.Hd * (1 - f) + b.Hd * f,
        Cf: a.Cf * (1 - f) + b.Cf * f,
      };
    }
  }
  const delta = declination(n);
  const H_ang = hourAngle(t);
  const alpha = solarElevation(phi, delta, H_ang);
  if (alpha <= 0) return { H: 0, Hb: 0, Hd: 0, Cf: 1 - cloudiness };
  // Approximate clear-sky horizontal irradiance via solar constant projection
  const I0 = 1361 * (1 + 0.033 * Math.cos(d2r((360 * n) / 365)));
  const airMassFactor = Math.pow(0.7, Math.pow(1 / Math.max(Math.sin(d2r(alpha)), 0.05), 0.678));
  const H = I0 * Math.sin(d2r(alpha)) * airMassFactor;
  // Diffuse fraction grows with overcast / low sun
  const kdBase = 0.18 + 0.55 * cloudiness;
  const Hd = H * Math.min(0.9, kdBase + 0.2 * (1 - Math.sin(d2r(alpha))));
  const Hb = Math.max(0, H - Hd);
  // Cloud factor: deterministic per-hour pseudo noise around 1 - cloudiness
  const noise = 0.08 * Math.sin(t * 1.7 + n * 0.13) * (1 - cloudiness);
  const Cf = Math.max(0.25, Math.min(1, 1 - cloudiness + noise));
  return { H: Math.max(0, H), Hb, Hd, Cf };
}

/** Fitness: hourly energy at a given tilt β */
export function fitness(
  beta: number,
  t: number,
  phi: number,
  n: number,
  cloudiness = 0.15,
): { E: number; Ht: number; Rb: number; cosTheta: number; weather: HourlyWeather } {
  const delta = declination(n);
  const omega = hourAngle(t);
  const alpha = solarElevation(phi, delta, omega);
  const thetaZ = solarZenith(alpha);
  const cosThetaZ = Math.cos(d2r(thetaZ));
  const cosTheta = cosIncidence(phi, delta, beta, omega);
  const Rb = beamTiltFactor(cosTheta, cosThetaZ);
  const w = getHourlyWeather(t, phi, n, cloudiness);
  const Ht = totalRadiation(w.Hb, w.Hd, w.H, Rb, beta);
  const E = panelEnergy(Ht, w.Cf);
  return { E, Ht, Rb, cosTheta, weather: w };
}

export const deg = (d: number) => d2r(d);
export const radToDeg = r2d;
