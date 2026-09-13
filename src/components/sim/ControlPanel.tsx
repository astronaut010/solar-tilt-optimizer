import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Play, Pause, Sparkles, RotateCcw } from "lucide-react";

export interface SimParams {
  rows: number;
  iterations: number;
  manualTilt: number;
  manualAzimuth: number;
  useManual: boolean;
  time: number;
  playing: boolean;
  latitude: number;
  longitude: number;
  location: string;
  dayOfYear: number;
  cloudiness: number;
}

interface Props {
  params: SimParams;
  setParams: (p: Partial<SimParams>) => void;
  onRunPSO: () => void;
  onReset: () => void;
  running: boolean;
}

export function ControlPanel({ params, setParams, onRunPSO, onReset, running }: Props) {
  const numParticles = params.rows * 10;
  return (
    <Card className="glass-card p-5 space-y-5 h-full overflow-y-auto">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
          Control Deck
        </h2>
      </div>

      {/* === ON-SCREEN: SWARM / PSO === */}
      <Section title="Swarm Optimizer" subtitle="Bio-inspired · PSO">
        <Row label="Rows of panels" value={`${params.rows} × 10 = ${numParticles} panels`}>
          <Slider
            value={[params.rows]}
            min={1}
            max={10}
            step={1}
            onValueChange={([v]) => setParams({ rows: v })}
          />
        </Row>
        <Row label="Iterations" value={`${params.iterations}`}>
          <Slider
            value={[params.iterations]}
            min={1}
            max={100}
            step={1}
            onValueChange={([v]) => setParams({ iterations: v })}
          />
        </Row>
        <div className="grid grid-cols-3 gap-2 text-[10px] font-mono text-muted-foreground pt-1">
          <Chip k="w" v="0.7298" />
          <Chip k="c₁,c₂" v="2.05" />
          <Chip k="r₁,r₂" v="rand" />
        </div>
        <Button
          onClick={onRunPSO}
          disabled={running}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
        >
          {running ? "Optimizing…" : "Run PSO — optimize tilt"}
        </Button>
      </Section>

      <Separator />

      {/* === DUAL-AXIS TRACKER === */}
      <Section title="Dual-Axis Tracker" subtitle="Tilt β (−45…+45°) · Azimuth γp (−60…+60°)">
        <div className="flex items-center justify-between text-xs">
          <Label className="text-muted-foreground">Manual override</Label>
          <Switch
            checked={params.useManual}
            onCheckedChange={(v) => setParams({ useManual: v })}
          />
        </div>
        <Row label="Tilt β · east ↔ west" value={`${params.manualTilt.toFixed(1)}°`}>
          <Slider
            value={[params.manualTilt]}
            min={-45}
            max={45}
            step={0.5}
            disabled={!params.useManual}
            onValueChange={([v]) => setParams({ manualTilt: v })}
          />
        </Row>
        <Row label="Azimuth γp · north ↔ south" value={`${params.manualAzimuth.toFixed(1)}°`}>
          <Slider
            value={[params.manualAzimuth]}
            min={-60}
            max={60}
            step={0.5}
            disabled={!params.useManual}
            onValueChange={([v]) => setParams({ manualAzimuth: v })}
          />
        </Row>
      </Section>

      <Separator />

      {/* === TIME === */}
      <Section title="Sun · Time" subtitle="Morning → Evening">
        <Row label="Solar hour" value={`${formatHour(params.time)}`}>
          <Slider
            value={[params.time]}
            min={5}
            max={19}
            step={0.1}
            onValueChange={([v]) => setParams({ time: v })}
          />
        </Row>
        <Row label="Day of year (n)" value={`${params.dayOfYear}`}>
          <Slider
            value={[params.dayOfYear]}
            min={1}
            max={365}
            step={1}
            onValueChange={([v]) => setParams({ dayOfYear: v })}
          />
        </Row>
        <Row label="Cloudiness" value={`${Math.round(params.cloudiness * 100)}%`}>
          <Slider
            value={[params.cloudiness]}
            min={0}
            max={0.9}
            step={0.01}
            onValueChange={([v]) => setParams({ cloudiness: v })}
          />
        </Row>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => setParams({ playing: !params.playing })}
          >
            {params.playing ? <Pause className="h-3 w-3 mr-1" /> : <Play className="h-3 w-3 mr-1" />}
            {params.playing ? "Pause" : "Auto-cycle"}
          </Button>
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="h-3 w-3" />
          </Button>
        </div>
      </Section>

      <Separator />

      {/* === LOCATION === */}
      <Section title="Environment" subtitle="Latitude / Longitude">
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Location label</Label>
          <Input
            value={params.location}
            onChange={(e) => setParams({ location: e.target.value })}
            className="h-8 text-sm bg-background/40"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Lat φ</Label>
            <Input
              type="number"
              step="0.01"
              value={params.latitude}
              onChange={(e) => setParams({ latitude: parseFloat(e.target.value) || 0 })}
              className="h-8 text-sm bg-background/40 font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Lon λ</Label>
            <Input
              type="number"
              step="0.01"
              value={params.longitude}
              onChange={(e) => setParams({ longitude: parseFloat(e.target.value) || 0 })}
              className="h-8 text-sm bg-background/40 font-mono"
            />
          </div>
        </div>
      </Section>
    </Card>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div>
        <div className="text-sm font-semibold text-foreground">{title}</div>
        {subtitle && <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <Label className="text-xs text-muted-foreground">{label}</Label>
        <span className="text-xs font-mono text-primary">{value}</span>
      </div>
      {children}
    </div>
  );
}

function Chip({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-md border border-border bg-background/40 px-2 py-1 text-center">
      <div className="text-[9px] text-muted-foreground">{k}</div>
      <div className="text-[10px] text-foreground">{v}</div>
    </div>
  );
}

function formatHour(t: number) {
  const h = Math.floor(t);
  const m = Math.round((t - h) * 60);
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${m.toString().padStart(2, "0")} ${ampm}`;
}
