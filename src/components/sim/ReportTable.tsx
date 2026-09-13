import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { toast } from "sonner";

export interface ReportRow {
  hour: number;
  date: string;
  tilt: number;
  panelAzimuth: number; // optimal panel azimuth γp (deg)
  energy: number;     // Wh per panel
  efficiency: number;
  iterations: number;
  azimuth: number;
  fitness: number;
  elevation: number;
  ghi: number;        // GHI W/m² (NASA POWER ALLSKY_SFC_SW_DWN or modeled)
  dni: number;        // Direct beam horizontal W/m²
  dhi: number;        // Diffuse horizontal W/m²
  cloudFactor: number;
  dataSource: string; // "NASA POWER" | "Modeled (Liu & Jordan)"
}

interface Props {
  rows: ReportRow[];
  totalPanels: number;
  latitude: number;
  longitude: number;
  location: string;
}

export function ReportTable({ rows, totalPanels, latitude, longitude, location }: Props) {
  const totalFarmDaily = rows.reduce((s, r) => s + r.energy * totalPanels, 0);

  const exportCsv = () => {
    if (!rows.length) {
      toast.error("No data to export — run PSO first.");
      return;
    }
    const headers = [
      "hour", "date", "location", "latitude", "longitude", "data_source",
      "GHI_Wm2", "DNI_Hb_Wm2", "DHI_Wm2", "cloud_factor",
      "optimal_tilt_deg", "optimal_panel_azimuth_deg", "solar_azimuth_deg", "solar_elevation_deg",
      "energy_per_panel_Wh", "farm_energy_Wh", "pso_fitness",
      "efficiency", "pso_iterations", "total_panels",
    ];
    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push([
        r.hour, r.date, q(location), latitude, longitude, q(r.dataSource),
        f(r.ghi), f(r.dni), f(r.dhi), f(r.cloudFactor, 3),
        f(r.tilt, 2), f(r.panelAzimuth, 2), f(r.azimuth, 1), f(r.elevation, 2),
        f(r.energy, 2), f(r.energy * totalPanels, 2), f(r.fitness, 4),
        f(r.efficiency, 3), r.iterations, totalPanels,
      ].join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solar-pso-${rows[0]?.date ?? "report"}-lat${latitude.toFixed(2)}-lon${longitude.toFixed(2)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("CSV exported", { description: `${rows.length} hourly rows · NASA inputs + PSO outputs` });
  };

  return (
    <Card className="glass-card p-5">
      <div className="flex items-baseline justify-between mb-3 gap-3 flex-wrap">
        <div>
          <div className="text-sm font-semibold text-foreground">Hourly Optimization Report</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            PSO-optimized tilt &amp; energy · per hour
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button size="sm" variant="outline" onClick={exportCsv} className="h-8">
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export CSV
          </Button>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Daily farm yield</div>
            <div className="text-lg font-mono text-primary">{(totalFarmDaily / 1000).toFixed(2)} kWh</div>
          </div>
        </div>
      </div>
      <ScrollArea className="h-[280px] rounded-lg border border-border/50">
        <Table>
          <TableHeader className="sticky top-0 bg-card/95 backdrop-blur">
            <TableRow>
              <TableHead className="text-xs">Time</TableHead>
              <TableHead className="text-xs">Date</TableHead>
              <TableHead className="text-xs text-right">Tilt β</TableHead>
              <TableHead className="text-xs text-right">Azimuth γp</TableHead>
              <TableHead className="text-xs text-right">Solar γs</TableHead>
              <TableHead className="text-xs text-right">E / panel</TableHead>
              <TableHead className="text-xs text-right">Farm E</TableHead>
              <TableHead className="text-xs text-right">η</TableHead>
              <TableHead className="text-xs text-right">Iter</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.hour} className="font-mono text-xs">
                <TableCell>{`${r.hour.toString().padStart(2, "0")}:00`}</TableCell>
                <TableCell className="text-muted-foreground">{r.date}</TableCell>
                <TableCell className="text-right text-primary">{r.tilt.toFixed(1)}°</TableCell>
                <TableCell className="text-right text-accent">{r.panelAzimuth.toFixed(1)}°</TableCell>
                <TableCell className="text-right">{r.azimuth.toFixed(0)}°</TableCell>
                <TableCell className="text-right">{r.energy.toFixed(1)} Wh</TableCell>
                <TableCell className="text-right text-accent">
                  {((r.energy * totalPanels) / 1000).toFixed(2)} kWh
                </TableCell>
                <TableCell className="text-right">{(r.efficiency * 100).toFixed(0)}%</TableCell>
                <TableCell className="text-right text-muted-foreground">{r.iterations}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </Card>
  );
}

function f(n: number, digits = 2) {
  if (!Number.isFinite(n)) return "";
  return n.toFixed(digits);
}
function q(s: string) {
  return `"${(s ?? "").replace(/"/g, '""')}"`;
}
