// Solar physics — Liu & Jordan isotropic sky model + helpers
// All angles in degrees on the public API; converted to radians internally.

export const PANEL_AREA = 1.90372; // m² (per PDF)
export const PANEL_EFFICIENCY = 0.24; // η
export const GROUND_REFLECTANCE = 0.2; // ρg

const d2r = (d: number) => (d * Math.PI) / 180;
const r2d = (r: number) => (r * 180) / Math.PI;

/** Day of year from a JS Date (1..365/366) */
export function dayOfYear(date: Date): number {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const current = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());
  return Math.floor((current - start) / 86_400_000) + 1;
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

/** Unit panel normal for a dual-axis tracker.
 *  beta  = tilt about the N–S axis (° , −45 east … +45 west)
 *  gammaP = azimuth tilt about the E–W axis (° , −60 north … +60 south)
 *  Frame: x = east, y = up, z = south. */
export function panelNormal(beta: number, gammaP: number): [number, number, number] {
  const b = d2r(beta), g = d2r(gammaP);
  return [-Math.cos(g) * Math.sin(b), Math.cos(g) * Math.cos(b), Math.sin(g)];
}

/** Unit sun vector from elevation α (°) and azimuth γs (° from north, E=90). */
export function sunVector(alpha: number, gammaS: number): [number, number, number] {
  const a = d2r(alpha), g = d2r(gammaS);
  return [Math.cos(a) * Math.sin(g), Math.sin(a), -Math.cos(a) * Math.cos(g)];
}

/** Dual-axis cos(θ): incidence on a panel with tilt β and azimuth γp. */
export function cosIncidenceDual(
  phi: number,
  delta: number,
  beta: number,
  gammaP: number,
  omega: number,
): number {
  const alpha = solarElevation(phi, delta, omega);
  const gammaS = solarAzimuth(phi, delta, omega, alpha);
  const n = panelNormal(beta, gammaP);
  const s = sunVector(alpha, gammaS);
  return n[0] * s[0] + n[1] * s[1] + n[2] * s[2];
}

/** Effective tilt from horizontal for a dual-axis orientation (for sky/ground view factors). */
export function effectiveTilt(beta: number, gammaP: number): number {
  const n = panelNormal(beta, gammaP);
  return r2d(Math.acos(Math.max(-1, Math.min(1, n[1]))));
}

/** Beam tilt factor Rb = cosθ / cosθz */
export function beamTiltFactor(cosTheta: number, cosThetaZ: number): number {
  if (cosThetaZ < 0.05) return 0; // sun below horizon — guard
  return Math.max(0, cosTheta) / cosThetaZ;
}

/** Total radiation on a tilted panel — Liu & Jordan isotropic sky model (W/m²) */
/** Hour-integrated irradiation on the panel (Wh/m² for a one-hour interval). */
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

/** One-hour panel energy (Wh) from one-hour irradiation (Wh/m²). */
export function panelEnergy(Ht: number, Cf: number): number {
  return Ht * PANEL_AREA * PANEL_EFFICIENCY * Cf;
}

/* ============================================================
 * Mock NASA / ISRO style hourly irradiance & cloud factor.
 * Real apps wire POWER LARC / ISRO MOSDAC APIs here.
 * ============================================================ */

export interface HourlyWeather {
  H: number;  // global horizontal irradiation (Wh/m² over this hour)
  Hb: number; // beam horizontal, derived as max(GHI - DHI, 0) (Wh/m²)
  Hd: number; // diffuse horizontal irradiation (Wh/m²)
  Cf: number; // separate additional scenario factor applied once (0..1)
  DNI: number | null; // direct normal irradiation from NASA, informational/export only
  cloudAmountPct: number | null; // NASA cloud amount, informational/export only
}

export type WeatherMode = "active" | "modeled";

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
  const scenarioFactor = 1 - Math.max(0, Math.min(0.9, cloudiness));
  // NASA GHI/DHI already include observed cloud effects. CLOUD_AMT is retained
  // as metadata only; this independently chosen scenario is applied once.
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
        Cf: scenarioFactor,
        DNI: interpolateOptional(a.DNI, b.DNI, f),
        cloudAmountPct: interpolateOptional(a.cloudAmountPct, b.cloudAmountPct, f),
      };
    }
  }
  return getModeledHourlyWeather(t, phi, n, cloudiness);
}

/** Clear-sky Liu–Jordan weather plus one explicitly separate scenario derate. */
export function getModeledHourlyWeather(
  t: number,
  phi: number,
  n: number,
  cloudiness = 0.15,
): HourlyWeather {
  const scenarioFactor = 1 - Math.max(0, Math.min(0.9, cloudiness));
  const delta = declination(n);
  const H_ang = hourAngle(t);
  const alpha = solarElevation(phi, delta, H_ang);
  if (alpha <= 0) return { H: 0, Hb: 0, Hd: 0, Cf: scenarioFactor, DNI: null, cloudAmountPct: null };
  // Approximate clear-sky horizontal irradiance via solar constant projection
  const I0 = 1361 * (1 + 0.033 * Math.cos(d2r((360 * n) / 365)));
  const airMassFactor = Math.pow(0.7, Math.pow(1 / Math.max(Math.sin(d2r(alpha)), 0.05), 0.678));
  const H = I0 * Math.sin(d2r(alpha)) * airMassFactor;
  // Diffuse fraction grows with overcast / low sun
  const kdBase = 0.18;
  const Hd = H * Math.min(0.9, kdBase + 0.2 * (1 - Math.sin(d2r(alpha))));
  const Hb = Math.max(0, H - Hd);
  return { H: Math.max(0, H), Hb, Hd, Cf: scenarioFactor, DNI: null, cloudAmountPct: null };
}

function interpolateOptional(a: number | null, b: number | null, fraction: number): number | null {
  if (a === null || b === null) return a ?? b;
  return a * (1 - fraction) + b * fraction;
}

/** Fitness: hourly energy for a dual-axis orientation (tilt β, azimuth γp) */
export function fitness(
  beta: number,
  t: number,
  phi: number,
  n: number,
  cloudiness = 0.15,
  gammaP = 0,
  weatherMode: WeatherMode = "active",
): {
  E: number;
  Ht: number;
  Rb: number;
  cosTheta: number;
  betaEff: number;
  weather: HourlyWeather;
} {
  const delta = declination(n);
  const omega = hourAngle(t);
  const alpha = solarElevation(phi, delta, omega);
  const thetaZ = solarZenith(alpha);
  const cosThetaZ = Math.cos(d2r(thetaZ));
  const cosTheta = cosIncidenceDual(phi, delta, beta, gammaP, omega);
  const Rb = beamTiltFactor(cosTheta, cosThetaZ);
  const w = weatherMode === "modeled"
    ? getModeledHourlyWeather(t, phi, n, cloudiness)
    : getHourlyWeather(t, phi, n, cloudiness);
  const betaEff = effectiveTilt(beta, gammaP);
  const Ht = totalRadiation(w.Hb, w.Hd, w.H, Rb, betaEff);
  const E = panelEnergy(Ht, w.Cf);
  return { E, Ht, Rb, cosTheta, betaEff, weather: w };
}

export const deg = (d: number) => d2r(d);
export const radToDeg = r2d;
