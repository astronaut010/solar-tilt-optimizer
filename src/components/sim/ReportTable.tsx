import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";

export interface ReportRow {
  hour: number;
  date: string;
  tilt: number;
  energy: number;     // Wh per panel
  efficiency: number;
  iterations: number;
  azimuth: number;
  fitness: number;
}

interface Props {
  rows: ReportRow[];
  totalPanels: number;
}

export function ReportTable({ rows, totalPanels }: Props) {
  const totalFarmDaily = rows.reduce((s, r) => s + r.energy * totalPanels, 0);
  return (
    <Card className="glass-card p-5">
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <div className="text-sm font-semibold text-foreground">Hourly Optimization Report</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            PSO-optimized tilt &amp; energy · per hour
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Daily farm yield</div>
          <div className="text-lg font-mono text-primary">{(totalFarmDaily / 1000).toFixed(2)} kWh</div>
        </div>
      </div>
      <ScrollArea className="h-[280px] rounded-lg border border-border/50">
        <Table>
          <TableHeader className="sticky top-0 bg-card/95 backdrop-blur">
            <TableRow>
              <TableHead className="text-xs">Time</TableHead>
              <TableHead className="text-xs">Date</TableHead>
              <TableHead className="text-xs text-right">Tilt β</TableHead>
              <TableHead className="text-xs text-right">Azimuth γs</TableHead>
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
