// NASA POWER API — real hourly solar data
// https://power.larc.nasa.gov/docs/services/api/temporal/hourly/
// CORS-enabled, no API key required.

import type { HourlyWeather } from "./solar";

const BASE = "https://power.larc.nasa.gov/api/temporal/hourly/point";

// PARAMETERS:
//  ALLSKY_SFC_SW_DWN  — GHI (Wh/m² per hour)
//  ALLSKY_SFC_SW_DNI  — DNI (Wh/m² per hour)
//  ALLSKY_SFC_SW_DIFF — DHI (Wh/m² per hour)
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

/** Construct and validate a date without applying the browser's local timezone. */
export function parseDateOnly(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("Date must use YYYY-MM-DD format");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error("Date is not a valid calendar day");
  }
  return date;
}

export function formatNasaDate(value: string): string {
  if (/^\d{8}$/.test(value)) return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  parseDateOnly(value);
  return value;
}

export function dateOnlyDayOfYear(value: string): number {
  const date = parseDateOnly(formatNasaDate(value));
  return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86_400_000) + 1;
}

export function dateOnlyFromDayOfYear(dayOfYear: number, year = new Date().getUTCFullYear()): string {
  return dayOfYearToDate(dayOfYear, year).toISOString().slice(0, 10);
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
  dateInput: string | number,
): Promise<NasaFetchResult> {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new Error("Latitude must be between −90° and 90°.");
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error("Longitude must be between −180° and 180°.");
  }
  const requested = typeof dateInput === "number"
    ? dayOfYearToDate(dateInput)
    : parseDateOnly(dateInput);
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - 4);
  const todayYear = new Date().getUTCFullYear();
  const requestedYear = requested.getUTCFullYear();
  let lastErr: unknown = null;
  for (let yearOffset = 0; yearOffset <= 3; yearOffset++) {
    const year = requestedYear - yearOffset;
    const day = Math.min(requested.getUTCDate(), daysInMonth(year, requested.getUTCMonth()));
    const candidate = new Date(Date.UTC(year, requested.getUTCMonth(), day));
    if (candidate > cutoff || year > todayYear) continue;
    try {
      return await fetchSingleDay(latitude, longitude, candidate);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("NASA POWER: no data available");
}

async function fetchSingleDay(
  latitude: number,
  longitude: number,
  date: Date,
): Promise<NasaFetchResult> {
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
    hours[h] = {
      H: G ?? 0,
      Hb,
      Hd: Hd ?? 0,
      Cf: 1,
      DNI,
      cloudAmountPct: cloudPct,
    };
  }
  if (validCount === 0) {
    throw new Error(
      `NASA POWER has no data for ${stamp} at ${latitude.toFixed(2)}, ${longitude.toFixed(2)} (likely future/unreleased date — POWER has ~3-day latency and limited future coverage). Falling back to modeled irradiance.`,
    );
  }
  return { date: formatNasaDate(stamp), latitude, longitude, hours, source: "NASA POWER" };
}

function daysInMonth(year: number, zeroBasedMonth: number): number {
  return new Date(Date.UTC(year, zeroBasedMonth + 1, 0)).getUTCDate();
}

function clean(v: unknown): number | null {
  if (typeof v !== "number") return null;
  if (v <= -999) return null; // POWER fill value
  return v;
}
