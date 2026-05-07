import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Label as RLabel,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatTile } from "./StatTile";
import { AssumptionsBox } from "./AssumptionsBox";

const reservoirFields = [
  { key: "Pr", label: "Reservoir Pressure Pr (psi)", default: 3000 },
  { key: "Pwf_test", label: "Test Flowing BHP Pwf_test (psi)", default: 2000 },
  { key: "Q_test", label: "Test Production Q_test (bpd)", default: 400 },
] as const;

const pumpFields = [
  { key: "Disp", label: "Pump Displacement (bbl/day/rpm)", default: 2.5 },
  { key: "Nrpm", label: "Nominal Speed @ 60Hz (RPM)", default: 250 },
] as const;

type Key = "Pr" | "Pwf_test" | "Q_test" | "Disp" | "Nrpm";

interface IprBase {
  Pr: number;
  Qmax: number;
  curve: { q: number; pwf: number }[];
}

export function IprTab() {
  const allFields = [...reservoirFields, ...pumpFields];
  const [values, setValues] = useState<Record<Key, string>>(
    () => Object.fromEntries(allFields.map((f) => [f.key, String(f.default)])) as Record<Key, string>,
  );
  const [base, setBase] = useState<IprBase | null>(null);
  const [vfdHz, setVfdHz] = useState<number>(60);

  const handleGenerate = () => {
    const Pr = parseFloat(values.Pr) || 0;
    const Pwf_test = parseFloat(values.Pwf_test) || 0;
    const Q_test = parseFloat(values.Q_test) || 0;

    if (Pr <= 0) {
      toast.error("Reservoir Pressure must be greater than 0");
      return;
    }
    const denom = 1 - 0.2 * (Pwf_test / Pr) - 0.8 * Math.pow(Pwf_test / Pr, 2);
    if (denom <= 0) {
      toast.error("Invalid test data: cannot compute Q_max");
      return;
    }
    const Qmax = Q_test / denom;

    const curve: { q: number; pwf: number }[] = [];
    const step = Pr / 20;
    for (let Pwf = Pr; Pwf >= 0; Pwf -= step) {
      const Q = Qmax * (1 - 0.2 * (Pwf / Pr) - 0.8 * Math.pow(Pwf / Pr, 2));
      curve.push({ q: Math.round(Q), pwf: Math.round(Pwf) });
    }
    setBase({ Pr, Qmax, curve });
  };

  const dynamic = useMemo(() => {
    if (!base) return null;
    const Disp = parseFloat(values.Disp) || 0;
    const Nrpm = parseFloat(values.Nrpm) || 0;
    const dynamicRPM = Nrpm * (vfdHz / 60);
    const Q_pump = dynamicRPM * Disp * 0.8;

    let Pwf_op = 0;
    let pumpOff = false;
    if (Q_pump >= base.Qmax) {
      Pwf_op = 0;
      pumpOff = true;
    } else {
      const a = 0.8;
      const b = 0.2;
      const c = Q_pump / base.Qmax - 1;
      const disc = b * b - 4 * a * c;
      if (disc < 0) {
        Pwf_op = 0;
        pumpOff = true;
      } else {
        Pwf_op = ((-b + Math.sqrt(disc)) / (2 * a)) * base.Pr;
      }
    }
    return { dynamicRPM, Q_pump, Pwf_op, pumpOff };
  }, [base, values.Disp, values.Nrpm, vfdHz]);

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <section className="lg:col-span-2 space-y-6">
        <div className="rounded-md border border-panel-border bg-card/50 p-6">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-teal" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-teal">
              Reservoir Inputs
            </h2>
          </div>
          <div className="space-y-4">
            {reservoirFields.map((f) => (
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
          </div>
        </div>

        <div className="rounded-md border border-panel-border bg-card/50 p-6">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-orange">
              Pump Parameters
            </h2>
          </div>
          <div className="space-y-4">
            {pumpFields.map((f) => (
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
              onClick={handleGenerate}
              className="mt-2 h-11 w-full bg-accent-teal font-semibold uppercase tracking-[0.18em] text-primary-foreground hover:bg-accent-teal/90"
            >
              Generate IPR Curve
            </Button>
          </div>
        </div>

        <AssumptionsBox
          items={[
            "Vogel's equation is used as an approximation for two-phase oil-well IPR.",
            "Pump rate scales with RPM via displacement and a constant volumetric efficiency.",
            "Real PCP efficiency varies with viscosity, gas content, slip, ΔP, elastomer fit, and wear.",
            "Bubble-point pressure and full multiphase flow effects are not modeled.",
            "VFD simulation is academic — actual operation depends on motor, drive, and field constraints.",
          ]}
          equations={[
            "q / q_max = 1 − 0.2 (Pwf / Pr) − 0.8 (Pwf / Pr)²",
            "Q_pump = RPM × Displacement × η_vol",
            "RPM_dynamic = RPM_nominal × (f / 60)",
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
                Vogel IPR Model · Virtual VFD Simulator
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-sm border border-accent-orange/40 bg-accent-orange/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-accent-orange">
                Academic Simulation Only
              </span>
              {base && (
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  q/q_max = 1 − 0.2(Pwf/Pr) − 0.8(Pwf/Pr)²
                </span>
              )}
            </div>
          </div>

          {!base || !dynamic ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <div className="mb-3 h-12 w-12 rounded-full border border-dashed border-panel-border" />
              <p className="text-sm text-muted-foreground">
                Enter reservoir & pump parameters and generate the IPR curve to begin nodal analysis.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-md border border-panel-border bg-background/40 p-4">
                <ResponsiveContainer width="100%" height={360}>
                  <LineChart
                    data={base.curve}
                    margin={{ top: 10, right: 24, left: 16, bottom: 28 }}
                  >
                    <CartesianGrid stroke="var(--panel-border)" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="q"
                      type="number"
                      domain={[0, Math.ceil(Math.max(base.Qmax, dynamic.Q_pump) * 1.05)]}
                      tick={{ fontFamily: "var(--font-mono, monospace)", fontSize: 10, fill: "var(--muted-foreground)" }}
                      stroke="var(--panel-border)"
                    >
                      <RLabel
                        value="Production Rate Q (bpd)"
                        position="insideBottom"
                        offset={-12}
                        style={{ fontFamily: "var(--font-mono, monospace)", fontSize: 11, fill: "var(--muted-foreground)", letterSpacing: "0.12em", textTransform: "uppercase" }}
                      />
                    </XAxis>
                    <YAxis
                      dataKey="pwf"
                      type="number"
                      domain={[0, "dataMax"]}
                      tick={{ fontFamily: "var(--font-mono, monospace)", fontSize: 10, fill: "var(--muted-foreground)" }}
                      stroke="var(--panel-border)"
                    >
                      <RLabel
                        value="Pwf (psi)"
                        angle={-90}
                        position="insideLeft"
                        offset={0}
                        style={{ fontFamily: "var(--font-mono, monospace)", fontSize: 11, fill: "var(--muted-foreground)", letterSpacing: "0.12em", textTransform: "uppercase" }}
                      />
                    </YAxis>
                    <Tooltip
                      contentStyle={{
                        background: "var(--card)",
                        border: "1px solid var(--panel-border)",
                        borderRadius: 6,
                        fontFamily: "var(--font-mono, monospace)",
                        fontSize: 12,
                      }}
                      labelFormatter={(v) => `Q = ${v} bpd`}
                      formatter={(value) => [`${value} psi`, "Pwf"]}
                    />
                    <Line
                      type="monotone"
                      dataKey="pwf"
                      stroke="var(--accent-teal)"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <ReferenceLine
                      x={dynamic.Q_pump}
                      stroke="var(--accent-orange)"
                      strokeDasharray="4 4"
                      label={{
                        position: "top",
                        value: "Pump Curve",
                        fill: "var(--accent-orange)",
                        fontSize: 12,
                      }}
                    />
                    <ReferenceDot
                      x={dynamic.Q_pump}
                      y={dynamic.Pwf_op}
                      r={6}
                      fill="var(--accent-orange)"
                      stroke="var(--accent-orange)"
                      strokeWidth={2}
                      ifOverflow="extendDomain"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {dynamic.pumpOff && (
                <div className="rounded-md border border-destructive/60 bg-destructive/10 p-3 text-center">
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-destructive">
                    ⚠ Warning: Pump-Off Condition (Q_pump &gt; Q_max). Reduce VFD Frequency!
                  </p>
                </div>
              )}

              <div className="rounded-md border border-panel-border bg-background/40 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <Label className="font-mono text-xs uppercase tracking-[0.18em] text-accent-teal">
                    VFD Frequency Controller (Hz)
                  </Label>
                  <span className="font-mono text-lg font-semibold tabular-nums text-accent-orange">
                    {vfdHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={90}
                  step={1}
                  value={vfdHz}
                  onChange={(e) => setVfdHz(parseInt(e.target.value, 10))}
                  className="vfd-slider w-full"
                />
                <div className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  <span>30 Hz</span>
                  <span>60 Hz (Nominal)</span>
                  <span>90 Hz</span>
                </div>
                <div className="mt-3 flex justify-between font-mono text-[11px] text-muted-foreground">
                  <span>
                    Dynamic RPM:{" "}
                    <span className="text-accent-teal">{dynamic.dynamicRPM.toFixed(1)}</span>
                  </span>
                  <span>Volumetric Eff: 80%</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <StatTile
                  label="Absolute Open Flow (AOF)"
                  value={Math.round(base.Qmax).toLocaleString("en-US")}
                  unit="bpd"
                />
                <StatTile
                  label="Dynamic Pump Rate (Q_pump)"
                  value={Math.round(dynamic.Q_pump).toLocaleString("en-US")}
                  unit="bpd"
                  badge="VFD"
                />
                <StatTile
                  label="Operating Pwf"
                  value={dynamic.Pwf_op.toFixed(2)}
                  unit="psi"
                  badge="Node"
                  highlight
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <style>{`
        .vfd-slider {
          -webkit-appearance: none;
          appearance: none;
          height: 6px;
          border-radius: 9999px;
          background: linear-gradient(to right, var(--accent-teal), var(--accent-teal) ${((vfdHz - 30) / 60) * 100}%, var(--muted) ${((vfdHz - 30) / 60) * 100}%, var(--muted) 100%);
          outline: none;
        }
        .vfd-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          border-radius: 9999px;
          background: var(--accent-orange);
          border: 2px solid var(--background);
          box-shadow: 0 0 12px var(--accent-orange);
          cursor: pointer;
        }
        .vfd-slider::-moz-range-thumb {
          width: 20px;
          height: 20px;
          border-radius: 9999px;
          background: var(--accent-orange);
          border: 2px solid var(--background);
          box-shadow: 0 0 12px var(--accent-orange);
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}
