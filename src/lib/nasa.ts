// NASA POWER API — real hourly solar data
// https://power.larc.nasa.gov/docs/services/api/temporal/hourly/
// CORS-enabled, no API key required.

import type { HourlyWeather } from "./solar";

const BASE = "https://power.larc.nasa.gov/api/temporal/hourly/point";

// PARAMETERS:
//  ALLSKY_SFC_SW_DWN  — GHI (W/m²)
//  ALLSKY_SFC_SW_DNI  — Direct Normal Irradiance (W/m²)
//  ALLSKY_SFC_SW_DIFF — Diffuse Horizontal Irradiance (W/m²)
//  CLOUD_AMT          — Cloud amount (%)
const PARAMS = ["ALLSKY_SFC_SW_DWN", "ALLSKY_SFC_SW_DNI", "ALLSKY_SFC_SW_DIFF", "CLOUD_AMT"];

function ymd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

export function dayOfYearToDate(n: number, year = new Date().getUTCFullYear()): Date {
  const d = new Date(Date.UTC(year, 0, 1));
  d.setUTCDate(n);
  return d;
}

export interface NasaHourMap {
  // key: hour (0..23), value: HourlyWeather
  [hour: number]: HourlyWeather;
}

export interface NasaFetchResult {
  date: string;          // YYYYMMDD
  latitude: number;
  longitude: number;
  hours: NasaHourMap;
  source: "NASA POWER";
}

/**
 * Fetch hourly solar data for a single day from NASA POWER.
 * Falls back ~2 days behind real-time (POWER latency).
 */
export async function fetchNasaPowerHourly(
  latitude: number,
  longitude: number,
  dayOfYear: number,
): Promise<NasaFetchResult> {
  // POWER hourly has ~3-day latency — use a date safely in the past.
  const today = new Date();
  const requested = dayOfYearToDate(dayOfYear, today.getUTCFullYear());
  const cutoff = new Date(today);
  cutoff.setUTCDate(cutoff.getUTCDate() - 4);
  const date = requested > cutoff ? new Date(cutoff) : requested;
  const stamp = ymd(date);

  const url =
    `${BASE}?parameters=${PARAMS.join(",")}` +
    `&community=RE&longitude=${longitude}&latitude=${latitude}` +
    `&start=${stamp}&end=${stamp}&format=JSON&time-standard=LST`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`NASA POWER ${res.status}: ${await res.text()}`);
  const json = await res.json();

  const p = json?.properties?.parameter;
  if (!p) throw new Error("NASA POWER: malformed response");

  const ghi = p.ALLSKY_SFC_SW_DWN  ?? {};
  const dni = p.ALLSKY_SFC_SW_DNI  ?? {};
  const dhi = p.ALLSKY_SFC_SW_DIFF ?? {};
  const cld = p.CLOUD_AMT          ?? {};

  const hours: NasaHourMap = {};
  let validCount = 0;
  for (let h = 0; h < 24; h++) {
    const key = `${stamp}${String(h).padStart(2, "0")}`;
    const G = clean(ghi[key]);
    const DNI = clean(dni[key]);
    const Hd = clean(dhi[key]);
    const cloudPct = clean(cld[key]);
    if (G != null || Hd != null) validCount++;
    // Beam horizontal Hb = GHI - Hd (clip to 0)
    const Hb = Math.max(0, (G ?? 0) - (Hd ?? 0));
    const Cf = cloudPct != null ? Math.max(0.2, 1 - cloudPct / 100) : 0.85;
    hours[h] = {
      H: G ?? 0,
      Hb,
      Hd: Hd ?? 0,
      Cf,
      // @ts-expect-error — annotate DNI for callers that want it
      DNI: DNI ?? 0,
    };
  }
  if (validCount === 0) {
    throw new Error(
      `NASA POWER has no data for ${stamp} at ${latitude.toFixed(2)}, ${longitude.toFixed(2)} (likely future/unreleased date — POWER has ~3-day latency and limited future coverage). Falling back to modeled irradiance.`,
    );
  }
  return { date: stamp, latitude, longitude, hours, source: "NASA POWER" };
}

function clean(v: unknown): number | null {
  if (typeof v !== "number") return null;
  if (v <= -999) return null; // POWER fill value
  return v;
}
