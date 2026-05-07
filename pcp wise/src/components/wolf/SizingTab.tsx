import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatTile } from "./StatTile";
import { calculateSizing, type SizingResult } from "@/lib/wolf/sizing";
import { generateEngineeringReport } from "@/lib/wolf/gemini";
import { ReportDialog } from "./ReportDialog";
import { setSharedTorque } from "@/lib/wolf/sharedState";
import { AssumptionsBox } from "./AssumptionsBox";

const fields = [
  { key: "targetProduction", label: "Target Production (bpd)", default: 500 },
  { key: "pumpDepth", label: "Pump Depth (ft)", default: 4500 },
  { key: "fluidGradient", label: "Fluid Gradient (psi/ft)", default: 0.433 },
  { key: "wellheadPressure", label: "Wellhead Pressure (psi)", default: 150 },
  { key: "pumpDisplacement", label: "Pump Displacement (bbl/day/rpm)", default: 2.5 },
  { key: "volumetricEfficiency", label: "Volumetric Efficiency (%)", default: 80 },
  { key: "frictionLosses", label: "Friction / System Losses (psi)", default: 100 },
  { key: "pressurePerStage", label: "Pressure Capacity per Stage (psi/stage)", default: 75 },
] as const;

type Key = (typeof fields)[number]["key"];

const fmt = (n: number, d = 2) =>
  n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

const r2 = (n: number) => Math.round(n * 100) / 100;

export function SizingTab() {
  const [wellName, setWellName] = useState<string>("Amal-1");
  const [values, setValues] = useState<Record<Key, string>>(
    () => Object.fromEntries(fields.map((f) => [f.key, String(f.default)])) as Record<Key, string>,
  );
  const [result, setResult] = useState<SizingResult | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMd, setReportMd] = useState("");
  const [loading, setLoading] = useState(false);

  const parsedInputs = () => ({
    targetProduction: parseFloat(values.targetProduction) || 0,
    pumpDepth: parseFloat(values.pumpDepth) || 0,
    fluidGradient: parseFloat(values.fluidGradient) || 0,
    wellheadPressure: parseFloat(values.wellheadPressure) || 0,
    pumpDisplacement: parseFloat(values.pumpDisplacement) || 0,
    volumetricEfficiency: parseFloat(values.volumetricEfficiency) || 80,
    frictionLosses: parseFloat(values.frictionLosses) || 0,
    pressurePerStage: parseFloat(values.pressurePerStage) || 75,
  });

  const handleCalc = () => {
    const r = calculateSizing(parsedInputs());
    setResult(r);
    setSharedTorque(r.torque);
  };

  const handleReport = async () => {
    if (!result) return;
    setLoading(true);
    try {
      const md = await generateEngineeringReport({
        kind: "sizing",
        wellName: wellName.trim() || "Unspecified Well",
        currentDate: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        inputs: parsedInputs(),
        results: {
          totalPressure_psi: r2(result.totalPressure),
          pressurePerStage_psi: r2(result.pressurePerStage),
          stages: result.stages,
          rpm: r2(result.rpm),
          torque_lbft: r2(result.torque),
          shaftHP_torqueSpeed: r2(result.shaftHP),
          hydraulicHP_theoretical: r2(result.hydraulicHP),
          apparentEfficiency_pct: r2(result.apparentEfficiency),
          recommendedMotorHP_with25pctSF: result.recommendedHP,
        },
      });
      setReportMd(md);
      setReportOpen(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <section className="lg:col-span-2 space-y-6">
        <div className="rounded-md border border-panel-border bg-card/50 p-6">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-teal" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-teal">
              Operating Parameters
            </h2>
          </div>
          <div className="space-y-4">
            <div>
              <Label htmlFor="wellName" className="text-xs uppercase tracking-wider text-muted-foreground">
                Well Name / ID
              </Label>
              <Input
                id="wellName"
                type="text"
                placeholder="e.g., Amal-1"
                value={wellName}
                onChange={(e) => setWellName(e.target.value)}
                className="mt-1.5 font-mono text-base"
              />
            </div>
            {fields.map((f) => (
              <div key={f.key}>
                <Label htmlFor={f.key} className="text-xs uppercase tracking-wider text-muted-foreground">
                  {f.label}
                </Label>
                <Input
                  id={f.key}
                  type="number"
                  step="any"
                  value={values[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  className="mt-1.5 font-mono text-base"
                />
              </div>
            ))}
            <Button
              onClick={handleCalc}
              className="mt-2 h-11 w-full bg-accent-teal font-semibold uppercase tracking-[0.18em] text-primary-foreground hover:bg-accent-teal/90"
            >
              Calculate Sizing
            </Button>
          </div>
        </div>

        <AssumptionsBox
          items={[
            "Volumetric efficiency is assumed constant across the operating envelope.",
            "Friction / system losses are simplified as a single lumped pressure drop.",
            "Shaft HP is derived from the torque-speed relation; it is not the motor's electrical rating.",
            "Hydraulic HP is theoretical fluid power and excludes pump and drivetrain losses.",
            "Final motor selection requires drivehead, gearbox, service factor, and manufacturer confirmation.",
          ]}
          equations={[
            "Total Pressure = Depth × Gradient + WHP + Friction",
            "Number of Stages = ceil(Total Pressure / Pressure Capacity per Stage)",
            "Required RPM = Target Q / (Displacement × η_vol)",
            "Hydraulic Torque ≈ (Displacement × ΔP) / 1.5  — estimated; verify against manufacturer pump curves",
            "Shaft HP = Torque × RPM / 5252",
            "Hydraulic HP = Q (gpm) × ΔP (psi) / 1714",
            "Apparent Power Efficiency = (Hydraulic HP / Shaft HP) × 100",
            "Recommended Motor HP = Shaft HP × 1.25 → next standard size",
          ]}
          references={["ISO 15136-1 / API Std 11D2 — PCP system requirements"]}
        />
      </section>

      <section className="lg:col-span-3">
        <div className="rounded-md border border-panel-border bg-card/40 p-6 min-h-full">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
              <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-orange">
                Sizing Output Dashboard
              </h2>
            </div>
            {result && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Calculation Complete
              </span>
            )}
          </div>

          {!result ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <div className="mb-3 h-12 w-12 rounded-full border border-dashed border-panel-border" />
              <p className="text-sm text-muted-foreground">
                Enter operating parameters and run the optimizer to view sizing metrics.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <StatTile label="Total Pressure" value={fmt(result.totalPressure, 1)} unit="psi" />
                <StatTile
                  label="Number of Stages"
                  value={result.stages}
                  unit="stages"
                  badge={`${fmt(result.pressurePerStage, 0)} psi/stg`}
                />
                <StatTile label="Required RPM" value={fmt(result.rpm, 1)} unit="rpm" />
                <StatTile
                  label="Hydraulic Torque"
                  value={fmt(result.torque, 0)}
                  unit="lb-ft"
                  badge="Estimated"
                />
                <StatTile label="Shaft HP (Torque-Speed)" value={fmt(result.shaftHP, 2)} unit="hp" />
                <StatTile
                  label="Hydraulic HP (Theoretical)"
                  value={fmt(result.hydraulicHP, 2)}
                  unit="hp"
                  badge="Q·ΔP/1714"
                />
                <StatTile
                  label="Apparent Power Efficiency"
                  value={fmt(result.apparentEfficiency, 1)}
                  unit="%"
                  badge="HHP / SHP"
                  highlight={result.apparentEfficiency < 40}
                />
                <StatTile
                  label="Recommended Motor"
                  value={`${result.recommendedHP} hp`}
                  unit="standard"
                  badge="25% SF"
                  highlight
                />
              </div>

              <p className="rounded-md border border-panel-border bg-background/50 px-3 py-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
                Hydraulic torque is an estimated value and must be verified using manufacturer pump
                curves.
              </p>

              {result.apparentEfficiency < 40 && (
                <div className="rounded-md border border-accent-orange/60 bg-accent-orange/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-accent-orange">
                  Low apparent efficiency ({fmt(result.apparentEfficiency, 1)}%) — verify torque
                  model, fluid viscosity, pump geometry, and manufacturer curve.
                </div>
              )}
              <Button
                onClick={handleReport}
                disabled={loading}
                className="h-12 w-full bg-gradient-to-r from-accent-orange to-accent-orange/70 font-semibold uppercase tracking-[0.18em] text-background hover:opacity-95"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Drafting formal engineering report...
                  </span>
                ) : (
                  "Generate Formal Engineering Report"
                )}
              </Button>
            </div>
          )}
        </div>
      </section>
      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        title="Sizing Advisory Report"
        markdown={reportMd}
      />
    </div>
  );
}
