import { Card } from "@/components/ui/card";
import { Zap, Sun, Compass, Activity, Gauge, Layers } from "lucide-react";

interface Props {
  bestTilt: number;
  bestAzimuth: number;
  energyPerPanel: number;     // Wh / hour
  totalPanels: number;
  totalEnergy: number;        // Wh / hour for whole farm
  efficiency: number;
  iterations: number;
  azimuth: number;
  elevation: number;
  cloudFactor: number;
}

export function MetricsPanel({
  bestTilt,
  bestAzimuth,
  energyPerPanel,
  totalPanels,
  totalEnergy,
  efficiency,
  iterations,
  azimuth,
  elevation,
  cloudFactor,
}: Props) {
  return (
    <Card className="glass-card p-5 space-y-4 h-full overflow-y-auto">
      <div className="flex items-center gap-2">
        <Activity className="h-4 w-4 text-accent" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
          Live Metrics
        </h2>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-border/50 bg-gradient-to-br from-primary/15 to-transparent p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Axis 1 · tilt β*
          </div>
          <div className="text-3xl font-display font-bold text-primary glow-text tabular-nums">
            {bestTilt.toFixed(1)}°
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            −45° east → +45° west
          </div>
        </div>
        <div className="rounded-xl border border-border/50 bg-gradient-to-br from-accent/15 to-transparent p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Axis 2 · azimuth γp*
          </div>
          <div className="text-3xl font-display font-bold text-accent glow-text tabular-nums">
            {bestAzimuth.toFixed(1)}°
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            −60° north → +60° south
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        <Stat icon={<Zap className="h-3.5 w-3.5" />} label="E / panel" value={`${energyPerPanel.toFixed(1)} Wh`} />
        <Stat icon={<Layers className="h-3.5 w-3.5" />} label="Farm E" value={`${(totalEnergy / 1000).toFixed(2)} kWh`} accent />
        <Stat icon={<Gauge className="h-3.5 w-3.5" />} label="Efficiency η" value={`${(efficiency * 100).toFixed(0)}%`} />
        <Stat icon={<Sun className="h-3.5 w-3.5" />} label="Cloud Cf" value={cloudFactor.toFixed(2)} />
        <Stat icon={<Compass className="h-3.5 w-3.5" />} label="Azimuth γs" value={`${azimuth.toFixed(0)}°`} />
        <Stat icon={<Sun className="h-3.5 w-3.5" />} label="Elevation α" value={`${elevation.toFixed(1)}°`} />
      </div>

      <div className="space-y-2 pt-2 border-t border-border/50">
        <Mini label="Panels" value={`${totalPanels}`} />
        <Mini label="Iterations" value={`${iterations}`} />
        <Mini label="Panel area A" value="1.90372 m²" />
        <Mini label="Ground reflect ρg" value="0.20" />
      </div>
    </Card>
  );
}

function Stat({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className={`rounded-lg border border-border/50 px-3 py-2 ${accent ? "bg-accent/10" : "bg-background/30"}`}>
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="text-sm font-mono mt-0.5 text-foreground">{value}</div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-foreground">{value}</span>
    </div>
  );
}
