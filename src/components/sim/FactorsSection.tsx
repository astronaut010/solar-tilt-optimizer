import { Card } from "@/components/ui/card";
import { Sun, Cloud, Thermometer, Wind, Wrench } from "lucide-react";

const FACTORS = [
  {
    icon: Sun,
    title: "Sun Movement",
    desc: "Solar declination δ and hour angle ω change continuously; tilt must track to keep the angle of incidence θ small.",
  },
  {
    icon: Cloud,
    title: "Cloud Shading",
    desc: "Cloud factor Cf attenuates direct beam H_b more than diffuse H_d. The optimizer re-runs every hour as Cf shifts.",
  },
  {
    icon: Thermometer,
    title: "Heat / Thermal",
    desc: "Cell temperature above 25 °C reduces η by ≈ 0.4%/°C. Hot afternoons cost more than morning peaks of equal irradiance.",
  },
  {
    icon: Wind,
    title: "Dust & Soiling",
    desc: "Particulate buildup can drop output 10–25% over weeks. Tilt selection also affects self-cleaning by rain runoff.",
  },
  {
    icon: Wrench,
    title: "Maintenance",
    desc: "Wiring, motor actuators, and panel sensors must be inspected — the optimizer trusts sensor input for fitness feedback.",
  },
];

export function FactorsSection() {
  return (
    <Card className="glass-card p-5">
      <div className="mb-4">
        <div className="text-sm font-semibold text-foreground">Factors Affecting Output</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Real-world considerations the optimizer must adapt to
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-5 sm:grid-cols-2">
        {FACTORS.map((f) => (
          <div
            key={f.title}
            className="rounded-lg border border-border/50 bg-background/30 p-3 hover:border-primary/30 transition-colors"
          >
            <f.icon className="h-4 w-4 text-primary mb-2" />
            <div className="text-xs font-semibold text-foreground">{f.title}</div>
            <div className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{f.desc}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}
