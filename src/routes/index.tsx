import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Scene3D } from "@/components/sim/Scene3D";
import { ControlPanel, type SimParams } from "@/components/sim/ControlPanel";
import { MetricsPanel } from "@/components/sim/MetricsPanel";
import { Charts } from "@/components/sim/Charts";
import { ReportTable, type ReportRow } from "@/components/sim/ReportTable";
import { FactorsSection } from "@/components/sim/FactorsSection";
import { runPSO, DEFAULT_PSO } from "@/lib/pso";
import {
  fitness,
  declination,
  hourAngle,
  solarElevation,
  solarAzimuth,
  PANEL_EFFICIENCY,
  setRealHourlyWeather,
  getRealWeatherSource,
  getHourlyWeather,
} from "@/lib/solar";
import { fetchNasaPowerHourly } from "@/lib/nasa";
import { Sun, Github, Bird, Fish, Satellite, Loader2, X, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Toaster, toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Solar Panel Tilt Optimizer · PSO Simulator" },
      { name: "description", content: "Bio-inspired 3D solar panel tilt optimizer using Particle Swarm Optimization with the Liu & Jordan irradiance model." },
      { property: "og:title", content: "Solar Panel Tilt Optimizer" },
      { property: "og:description", content: "Interactive 3D simulator: PSO optimizes panel tilt hour-by-hour as the sun moves." },
    ],
  }),
  component: Index,
});

const INITIAL: SimParams = {
  rows: 5,
  iterations: 30,
  manualTilt: 25,
  manualAzimuth: 0,
  useManual: false,
  time: 12,
  playing: true,
  latitude: 13.08,
  longitude: 80.27,
  location: "Chennai, India",
  dayOfYear: 172, // ~June 21
  cloudiness: 0.15,
};

function Index() {
  const [params, setParamsRaw] = useState<SimParams>(INITIAL);
  const setParams = useCallback(
    (p: Partial<SimParams>) => setParamsRaw((prev) => ({ ...prev, ...p })),
    []
  );

  const [bestTilt, setBestTilt] = useState<number>(20);
  const [bestAz, setBestAz] = useState<number>(0);
  const [perRowTilt, setPerRowTilt] = useState<number[]>(() => Array(10).fill(20));
  const [perRowAz, setPerRowAz] = useState<number[]>(() => Array(10).fill(0));
  const [running, setRunning] = useState(false);
  const [hourly, setHourly] = useState<ReportRow[]>([]);
  const [nasaInfo, setNasaInfo] = useState<{ date: string; loading: boolean } | null>(null);

  const loadNasa = useCallback(async () => {
    setNasaInfo({ date: "", loading: true });
    try {
      const r = await fetchNasaPowerHourly(params.latitude, params.longitude, params.dayOfYear);
      setRealHourlyWeather(r.hours, r.source);
      setNasaInfo({ date: r.date, loading: false });
      toast.success("NASA POWER data loaded", {
        description: `Hourly GHI/DNI/DHI for ${r.date} @ ${params.latitude.toFixed(2)}, ${params.longitude.toFixed(2)}`,
      });
    } catch (e: unknown) {
      setRealHourlyWeather(null, null);
      setNasaInfo(null);
      const msg = e instanceof Error ? e.message : String(e);
      toast.error("NASA POWER fetch failed", { description: msg });
    }
  }, [params.latitude, params.longitude, params.dayOfYear]);

  const clearNasa = useCallback(() => {
    setRealHourlyWeather(null, null);
    setNasaInfo(null);
    toast.message("Switched back to modeled (Liu & Jordan) data");
  }, []);

  /* === Auto-cycle the solar hour === */
  const rafRef = useRef<number | null>(null);
  useEffect(() => {
    if (!params.playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setParamsRaw((p) => {
        let t = p.time + dt * 0.6; // ~25s for full day
        if (t > 19) t = 5;
        return { ...p, time: t };
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [params.playing]);

  /* === Auto-fetch NASA + recompute whenever location/day change === */
  const autoRunRef = useRef<number | null>(null);
  useEffect(() => {
    if (autoRunRef.current) window.clearTimeout(autoRunRef.current);
    autoRunRef.current = window.setTimeout(async () => {
      try {
        const r = await fetchNasaPowerHourly(params.latitude, params.longitude, params.dayOfYear);
        setRealHourlyWeather(r.hours, r.source);
        setNasaInfo({ date: r.date, loading: false });
        const yr = r.date.slice(0, 4);
        const isFallback = Number(yr) < new Date().getUTCFullYear();
        toast.success(isFallback ? `NASA POWER · ${yr} historical data` : "NASA POWER refreshed", {
          description: `${r.date} @ ${params.latitude.toFixed(3)}, ${params.longitude.toFixed(3)}${isFallback ? " (live data not yet released, using same DOY from previous year)" : ""}`,
        });
      } catch (e) {
        setRealHourlyWeather(null, null);
        setNasaInfo(null);
        const msg = e instanceof Error ? e.message : String(e);
        toast.error("NASA fetch failed — using modeled data", { description: msg });
      } finally {
        runFullDay();
      }
    }, 600);
    return () => {
      if (autoRunRef.current) window.clearTimeout(autoRunRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.latitude, params.longitude, params.dayOfYear, params.cloudiness, params.rows, params.iterations]);

  /* === Live derived solar state === */
  const live = useMemo(() => {
    const d = declination(params.dayOfYear);
    const w = hourAngle(params.time);
    const a = solarElevation(params.latitude, d, w);
    const g = solarAzimuth(params.latitude, d, w, a);
    const f = fitness(
      params.useManual ? params.manualTilt : bestTilt,
      params.time,
      params.latitude,
      params.dayOfYear,
      params.cloudiness,
      params.useManual ? params.manualAzimuth : bestAz
    );
    return { delta: d, omega: w, alpha: a, gamma: g, f };
  }, [params, bestTilt, bestAz]);

  /* === Continuous "soft tracking" — fast micro-PSO every second to smoothly chase optimum === */
  useEffect(() => {
    if (params.useManual) return;
    const id = setInterval(() => {
      const res = runPSO(
        { ...DEFAULT_PSO, numParticles: params.rows * 10, iterations: 6 },
        params.time,
        params.latitude,
        params.dayOfYear,
        params.cloudiness
      );
      setBestTilt(res.bestTilt);
      setBestAz(res.bestAzimuth);
      // Stagger per-row angles with a tiny offset to feel "flock-like" (cohesion + jitter)
      setPerRowTilt((prev) => {
        const next = [...prev];
        for (let i = 0; i < 10; i++) {
          const jitter = Math.sin(i * 0.7 + params.time) * 1.2;
          next[i] = res.bestTilt + jitter;
        }
        return next;
      });
      setPerRowAz((prev) => {
        const next = [...prev];
        for (let i = 0; i < 10; i++) {
          const jitter = Math.cos(i * 0.55 + params.time) * 1.0;
          next[i] = res.bestAzimuth + jitter;
        }
        return next;
      });
    }, 700);
    return () => clearInterval(id);
  }, [params.useManual, params.rows, params.latitude, params.dayOfYear, params.cloudiness, params.time]);

  /* === Sweep: E vs tilt at current hour === */
  const sweep = useMemo(() => {
    const out: { tilt: number; energy: number }[] = [];
    const az = params.useManual ? params.manualAzimuth : bestAz;
    for (let b = -45; b <= 45; b += 2) {
      const e = fitness(b, params.time, params.latitude, params.dayOfYear, params.cloudiness, az).E;
      out.push({ tilt: b, energy: e });
    }
    return out;
  }, [params.time, params.latitude, params.dayOfYear, params.cloudiness, params.useManual, params.manualAzimuth, bestAz]);

  /* === Full-day report runner === */
  const runFullDay = useCallback(() => {
    setRunning(true);
    setTimeout(() => {
      const rows: ReportRow[] = [];
      const dateStr = dayNumToDate(params.dayOfYear).toISOString().slice(0, 10);
      const N = params.rows * 10;
      for (let h = 6; h <= 18; h++) {
        const res = runPSO(
          { ...DEFAULT_PSO, numParticles: N, iterations: params.iterations },
          h,
          params.latitude,
          params.dayOfYear,
          params.cloudiness
        );
        const delta = declination(params.dayOfYear);
        const omega = hourAngle(h);
        const el = solarElevation(params.latitude, delta, omega);
        const az = solarAzimuth(params.latitude, delta, omega, el);
        const w = getHourlyWeather(h, params.latitude, params.dayOfYear, params.cloudiness);
        rows.push({
          hour: h,
          date: dateStr,
          tilt: res.bestTilt,
          panelAzimuth: res.bestAzimuth,
          energy: res.bestEnergy,
          efficiency: PANEL_EFFICIENCY,
          iterations: params.iterations,
          azimuth: az,
          fitness: res.bestEnergy,
          elevation: el,
          ghi: w.H,
          dni: w.Hb,
          dhi: w.Hd,
          cloudFactor: w.Cf,
          dataSource: getRealWeatherSource() ?? "Modeled (Liu & Jordan)",
        });
      }
      setHourly(rows);
      setRunning(false);
      toast.success("PSO complete — 13 hourly optima found", {
        description: `${N} particles · ${params.iterations} iterations × 13 hours`,
      });
    }, 30);
  }, [params.rows, params.iterations, params.latitude, params.dayOfYear, params.cloudiness]);

  // Initial run handled by auto-fetch effect above

  const reset = () => { setSelected(null); setOverrides({}); setParamsRaw(INITIAL); };

  const tiltUsed = params.useManual ? params.manualTilt : bestTilt;
  const azUsed = params.useManual ? params.manualAzimuth : bestAz;
  const totalPanels = params.rows * 10;

  /* === Monthly optimal tilt (noon, 15th of each month) === */
  const monthly = useMemo(() => {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const day15s = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
    const N = params.rows * 10;
    return monthNames.map((m, i) => {
      const res = runPSO(
        { ...DEFAULT_PSO, numParticles: N, iterations: params.iterations },
        12,
        params.latitude,
        day15s[i],
        params.cloudiness
      );
      return { month: m, tilt: res.bestTilt, dayOfYear: day15s[i] };
    });
  }, [params.rows, params.iterations, params.latitude, params.cloudiness]);

  /* === Selected panel state === */
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);

  /* === Per-panel manual overrides, keyed "row-col" === */
  const [overrides, setOverrides] = useState<Record<string, { tilt: number; azimuth: number }>>({});
  const selKey = selected ? `${selected.row}-${selected.col}` : null;
  const selOverride = selKey ? overrides[selKey] : undefined;

  const setOverride = useCallback((key: string, patch: Partial<{ tilt: number; azimuth: number }>, base: { tilt: number; azimuth: number }) => {
    setOverrides((prev) => ({ ...prev, [key]: { ...base, ...prev[key], ...patch } }));
  }, []);
  const clearOverride = useCallback((key: string) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  /* === Angles actually rendered in the 3D scene === */
  const sceneTilts = useMemo(
    () => (params.useManual ? Array(10).fill(params.manualTilt) : perRowTilt),
    [params.useManual, params.manualTilt, perRowTilt]
  );
  const sceneAz = useMemo(
    () => (params.useManual ? Array(10).fill(params.manualAzimuth) : perRowAz),
    [params.useManual, params.manualAzimuth, perRowAz]
  );

  const selectedInfo = useMemo(() => {
    if (!selected) return null;
    const rowTilt = sceneTilts[selected.row] ?? tiltUsed;
    const rowAz = sceneAz[selected.row] ?? azUsed;
    const panelTilt = selOverride ? selOverride.tilt : rowTilt;
    const panelAz = selOverride ? selOverride.azimuth : rowAz;
    const f = fitness(panelTilt, params.time, params.latitude, params.dayOfYear, params.cloudiness, panelAz);
    const auto = fitness(rowTilt, params.time, params.latitude, params.dayOfYear, params.cloudiness, rowAz);
    return { tilt: panelTilt, azimuth: panelAz, f, base: { tilt: rowTilt, azimuth: rowAz }, autoEnergy: auto.E };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selOverride, sceneTilts, sceneAz, params, tiltUsed, azUsed]);

  return (
    <div className="min-h-screen p-4 lg:p-6">
      <Toaster richColors theme="dark" position="bottom-right" />

      {/* === Header === */}
      <header className="mb-5 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-primary to-[oklch(0.78_0.2_55)] flex items-center justify-center shadow-[var(--shadow-glow)]">
            <Sun className="h-6 w-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold tracking-tight">
              Solar Tilt Optimizer
            </h1>
            <p className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
              <Bird className="h-3 w-3" /> Bird flocking
              <span className="opacity-30">·</span>
              <Fish className="h-3 w-3" /> Fish schooling
              <span className="opacity-30">·</span>
              Particle Swarm Optimization · Liu &amp; Jordan model
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <div className="px-3 py-1.5 rounded-full glass-card font-mono">
            📍 {params.location} · φ {params.latitude.toFixed(2)}°
          </div>
          <div className="px-3 py-1.5 rounded-full glass-card font-mono">
            δ {live.delta.toFixed(2)}° · ω {live.omega.toFixed(1)}°
          </div>
          {nasaInfo && !nasaInfo.loading && (
            <div className="px-3 py-1.5 rounded-full bg-primary/15 border border-primary/40 font-mono text-primary">
              🛰 NASA POWER · {nasaInfo.date}
            </div>
          )}
          {nasaInfo ? (
            <Button size="sm" variant="ghost" onClick={clearNasa} disabled={nasaInfo.loading} className="h-8">
              {nasaInfo.loading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Satellite className="h-3 w-3 mr-1" />}
              {nasaInfo.loading ? "Fetching…" : "Use modeled data"}
            </Button>
          ) : (
            <Button size="sm" onClick={loadNasa} className="h-8 bg-primary/90 hover:bg-primary">
              <Satellite className="h-3 w-3 mr-1" />
              Fetch NASA POWER data
            </Button>
          )}
        </div>
      </header>

      {/* === Main grid === */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <ControlPanel
            params={params}
            setParams={setParams}
            onRunPSO={runFullDay}
            onReset={reset}
            running={running}
          />
        </div>

        <div className="lg:col-span-9">
          <div className="glass-card rounded-2xl overflow-hidden h-[560px] relative">
            <Scene3D
              rows={params.rows}
              tilts={sceneTilts}
              azimuths={sceneAz}
              overrides={overrides}
              time={params.time}
              latitude={params.latitude}
              dayOfYear={params.dayOfYear}
              bestTilt={tiltUsed}
              bestAzimuth={azUsed}
              selected={selected}
              onSelect={setSelected}
            />
            <div className="absolute top-3 left-3 flex flex-col gap-1 pointer-events-none">
              <div className="px-2.5 py-1 rounded-md bg-background/60 backdrop-blur border border-border text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                3D viewport · click a panel · drag to orbit
              </div>
            </div>
            <div className="absolute bottom-3 right-3 pointer-events-none">
              <div className="px-3 py-1.5 rounded-md bg-background/70 backdrop-blur border border-border text-xs font-mono">
                <span className="text-muted-foreground">β</span>{" "}
                <span className="text-primary">{tiltUsed.toFixed(1)}°</span>
                <span className="text-muted-foreground"> · γp</span>{" "}
                <span className="text-accent">{azUsed.toFixed(1)}°</span>
              </div>
            </div>
            {selected && selectedInfo && (
              <div className="absolute top-3 right-3 pointer-events-auto w-72 max-h-[520px] overflow-y-auto rounded-xl bg-background/85 backdrop-blur-md border border-primary/40 shadow-[var(--shadow-glow)] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-primary uppercase tracking-wider text-[10px]">
                    Panel R{selected.row + 1} · C{selected.col + 1}
                  </div>
                  <button
                    onClick={() => setSelected(null)}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label="Close"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                {/* Per-panel manual control */}
                <div className="rounded-lg border border-border/60 bg-background/40 p-2.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Manual override
                    </span>
                    <Switch
                      checked={!!selOverride}
                      onCheckedChange={(v) => {
                        if (!selKey) return;
                        if (v) setOverride(selKey, {}, selectedInfo.base);
                        else clearOverride(selKey);
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10px] text-muted-foreground">Tilt β · east ↔ west</span>
                      <span className="font-mono text-primary">{selectedInfo.tilt.toFixed(1)}°</span>
                    </div>
                    <Slider
                      value={[selectedInfo.tilt]}
                      min={-45}
                      max={45}
                      step={0.5}
                      disabled={!selOverride}
                      onValueChange={([v]) => selKey && setOverride(selKey, { tilt: v }, selectedInfo.base)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10px] text-muted-foreground">Azimuth γp · N ↔ S</span>
                      <span className="font-mono text-accent">{selectedInfo.azimuth.toFixed(1)}°</span>
                    </div>
                    <Slider
                      value={[selectedInfo.azimuth]}
                      min={-60}
                      max={60}
                      step={0.5}
                      disabled={!selOverride}
                      onValueChange={([v]) => selKey && setOverride(selKey, { azimuth: v }, selectedInfo.base)}
                    />
                  </div>
                  {selOverride && (
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10px] text-muted-foreground">
                        vs auto: {(selectedInfo.f.E - selectedInfo.autoEnergy >= 0 ? "+" : "")}
                        {(selectedInfo.f.E - selectedInfo.autoEnergy).toFixed(1)} Wh
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => selKey && clearOverride(selKey)}
                      >
                        <RotateCcw className="h-3 w-3 mr-1" /> Auto
                      </Button>
                    </div>
                  )}
                </div>

                <PanelStat label="Energy / hr" value={`${selectedInfo.f.E.toFixed(1)} Wh`} accent />
                
                <PanelStat label="Irradiance Ht" value={`${selectedInfo.f.Ht.toFixed(0)} W/m²`} />
                <PanelStat label="Beam factor Rb" value={selectedInfo.f.Rb.toFixed(2)} />
                <PanelStat label="cos θ" value={selectedInfo.f.cosTheta.toFixed(2)} />
                <PanelStat label="Cloud Cf" value={selectedInfo.f.weather.Cf.toFixed(2)} />
                <PanelStat label="GHI" value={`${selectedInfo.f.weather.H.toFixed(0)} W/m²`} />
                <PanelStat label="DHI" value={`${selectedInfo.f.weather.Hd.toFixed(0)} W/m²`} />
                <PanelStat label="Hb (beam)" value={`${selectedInfo.f.weather.Hb.toFixed(0)} W/m²`} />
                <div className="pt-1 text-[10px] text-muted-foreground border-t border-border/40">
                  Source: {getRealWeatherSource() ?? "Modeled (Liu & Jordan)"}
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* === Live metrics section === */}
      <section className="mt-4">
        <MetricsPanel
          bestTilt={tiltUsed}
          bestAzimuth={azUsed}
          energyPerPanel={live.f.E}
          totalPanels={totalPanels}
          totalEnergy={live.f.E * totalPanels}
          efficiency={PANEL_EFFICIENCY}
          iterations={params.iterations}
          azimuth={live.gamma}
          elevation={live.alpha}
          cloudFactor={live.f.weather.Cf}
        />
      </section>


      {/* === Charts === */}
      <div className="mt-4">
        <Charts sweep={sweep} hourly={hourly} monthly={monthly} />
      </div>

      {/* === Report Table === */}
      <div className="mt-4">
        <ReportTable
          rows={hourly}
          totalPanels={totalPanels}
          latitude={params.latitude}
          longitude={params.longitude}
          location={params.location}
        />
      </div>

      {/* === Factors === */}
      <div className="mt-4">
        <FactorsSection />
      </div>

      <footer className="mt-6 text-center text-[11px] text-muted-foreground">
        Simulator foundation · PSO (w=0.7298, c₁=c₂=2.05) · Liu &amp; Jordan isotropic sky model ·
        ρg=0.20 · A=1.90372 m² · η=24%
      </footer>
    </div>
  );
}

function dayNumToDate(n: number) {
  const d = new Date(new Date().getFullYear(), 0, 1);
  d.setDate(n);
  return d;
}

function PanelStat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={`font-mono ${accent ? "text-primary text-sm" : "text-foreground"}`}>{value}</span>
    </div>
  );
}
