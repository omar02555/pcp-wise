import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, AlertTriangle, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatTile } from "./StatTile";
import { AssumptionsBox } from "./AssumptionsBox";
import { ReportDialog } from "./ReportDialog";
import { generateEngineeringReport } from "@/lib/wolf/gemini";
import { useSharedStatorMaterial } from "@/lib/wolf/sharedState";

type ElastomerKey = "NBR" | "HNBR" | "FKM" | "UNKNOWN";

const ELASTOMER_MULT: Record<ElastomerKey, number> = {
  NBR: 1.25,
  HNBR: 0.85,
  FKM: 0.65,
  UNKNOWN: 1.0,
};

const ELASTOMER_LABEL: Record<ElastomerKey, string> = {
  NBR: "NBR",
  HNBR: "HNBR",
  FKM: "FKM (Viton)",
  UNKNOWN: "Unknown / Generic",
};

interface SwellInputs {
  temperature: string;
  gor: string;
  h2s: string;
  co2: string;
  apiGravity: string;
  salinity: string;
  totalSystemPressure: string;
  h2sPartialPressure: string;
}

const optNum = (v: string): number | null => {
  const t = v.trim();
  if (t === "") return null;
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
};

interface SwellComputation {
  ok: boolean;
  missing: string[];
  displaySwellIndex: number;
  rawSwellIndex: number;
  multiplier: number;
  contributions: {
    thermal: number;
    gas: number;
    acidGas: number;
    oilSolvency: number;
    salinity: number;
  };
  primaryDrivers: string[];
  fitCategory: string;
  severity: "Low" | "Moderate" | "Critical";
  message: string;
  clearanceStatus: string;
}

function compute(inputs: SwellInputs, elastomer: ElastomerKey): SwellComputation {
  const T = optNum(inputs.temperature);
  const G = optNum(inputs.gor);
  const missing: string[] = [];
  if (T == null) missing.push("Temperature");
  if (G == null) missing.push("GOR");

  const h2s = optNum(inputs.h2s) ?? 0;
  const co2 = optNum(inputs.co2) ?? 0;
  const api = optNum(inputs.apiGravity);
  const sal = optNum(inputs.salinity) ?? 0;

  const thermal = T != null ? Math.max(0, (T - 100) * 0.015) : 0;
  const gas = G != null ? G * 0.004 : 0;
  const acidGas = h2s * 0.8 + co2 * 0.25;
  const oilSolvency = api == null ? 0 : api >= 35 ? 1.5 : api >= 30 ? 0.8 : 0.3;
  const salinityAdj = sal >= 50000 ? 0.5 : sal >= 20000 ? 0.25 : 0;

  const rawSwellIndex = thermal + gas + acidGas + oilSolvency + salinityAdj;
  const multiplier = ELASTOMER_MULT[elastomer];
  const swell = rawSwellIndex * multiplier;
  const displaySwellIndex = Math.min(Math.max(swell, 0), 15);

  const drivers: { label: string; v: number }[] = [
    { label: "Temperature", v: thermal },
    { label: "GOR", v: gas },
    { label: "H₂S/CO₂", v: acidGas },
    { label: "Oil Solvency (API)", v: oilSolvency },
    { label: "Salinity", v: salinityAdj },
  ];
  const primaryDrivers = drivers
    .filter((d) => d.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((d) => d.label);

  let fitCategory = "Standard Fit";
  let severity: "Low" | "Moderate" | "Critical" = "Low";
  let message =
    "The system screens this condition as low swelling risk. Standard fit may be acceptable subject to vendor confirmation.";
  let clearanceStatus = "Normal Clearance";

  if (displaySwellIndex >= 4 && displaySwellIndex <= 8) {
    fitCategory = "Reduced Interference / Controlled Fit";
    severity = "Moderate";
    message =
      "The system screens this condition as moderate swelling risk. Engineering review and vendor fit-table verification are recommended before final fit selection.";
    clearanceStatus = "Reduced Clearance";
  } else if (displaySwellIndex > 8) {
    fitCategory = "Special High-Temperature / High-Swell Fit Required";
    severity = "Critical";
    message =
      "The system screens this condition as critical swelling risk. Immediate engineering and vendor review is required before operation, installation, or procurement.";
    clearanceStatus = "Critical Tight Fit";
  }

  return {
    ok: missing.length === 0,
    missing,
    displaySwellIndex,
    rawSwellIndex,
    multiplier,
    contributions: { thermal, gas, acidGas, oilSolvency, salinity: salinityAdj },
    primaryDrivers,
    fitCategory,
    severity,
    message,
    clearanceStatus,
  };
}

const fmt = (n: number, d = 2) => n.toFixed(d);

function detectElastomerFromMaterial(mat: string | null): ElastomerKey | null {
  if (!mat) return null;
  const u = mat.toUpperCase();
  if (u.includes("HNBR")) return "HNBR";
  if (u.includes("FKM") || u.includes("VITON")) return "FKM";
  if (u.includes("NBR")) return "NBR";
  return null;
}

export function SwellTab() {
  const [wellName, setWellName] = useState("Amal-1");
  const [elastomer, setElastomer] = useState<ElastomerKey>("UNKNOWN");
  const [autoSelected, setAutoSelected] = useState(false);
  const userOverrodeRef = useRef(false);
  const sharedStator = useSharedStatorMaterial();

  useEffect(() => {
    if (userOverrodeRef.current) return;
    const detected = detectElastomerFromMaterial(sharedStator);
    if (detected) {
      setElastomer(detected);
      setAutoSelected(true);
    }
  }, [sharedStator]);

  const onElastomerChange = (v: string) => {
    userOverrodeRef.current = true;
    setAutoSelected(false);
    setElastomer(v as ElastomerKey);
  };

  const [inputs, setInputs] = useState<SwellInputs>({
    temperature: "180",
    gor: "300",
    h2s: "1.5",
    co2: "3",
    apiGravity: "28",
    salinity: "25000",
    totalSystemPressure: "",
    h2sPartialPressure: "",
  });

  const [reportOpen, setReportOpen] = useState(false);
  const [reportMd, setReportMd] = useState("");
  const [reportRows, setReportRows] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const c = useMemo(() => compute(inputs, elastomer), [inputs, elastomer]);

  const set = (k: keyof SwellInputs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setInputs((s) => ({ ...s, [k]: e.target.value }));

  const fmtField = (v: string, unit: string): string => {
    const n = optNum(v);
    return n == null ? "Unavailable" : `${n} ${unit}`;
  };

  const buildInputRows = (): { label: string; value: string }[] => [
    { label: "Bottom Hole Temperature", value: fmtField(inputs.temperature, "°F") },
    { label: "Gas-Oil Ratio (GOR)", value: fmtField(inputs.gor, "scf/bbl") },
    { label: "H₂S Concentration", value: fmtField(inputs.h2s, "%") },
    { label: "CO₂ Concentration", value: fmtField(inputs.co2, "%") },
    { label: "API Gravity", value: fmtField(inputs.apiGravity, "°API") },
    { label: "Salinity / Chlorides", value: fmtField(inputs.salinity, "ppm") },
    { label: "Total System Pressure", value: fmtField(inputs.totalSystemPressure, "psi") },
    { label: "H₂S Partial Pressure", value: fmtField(inputs.h2sPartialPressure, "psi") },
    { label: "Stator Elastomer Compound", value: ELASTOMER_LABEL[elastomer] },
  ];

  const handleReport = async () => {
    if (!c.ok) {
      toast.error("Provide Temperature and GOR before generating a report.");
      return;
    }
    setLoading(true);
    try {
      const reportInputs: Record<string, unknown> = {
        temperature: optNum(inputs.temperature),
        gor: optNum(inputs.gor),
        h2s: optNum(inputs.h2s) ?? "not provided",
        co2: optNum(inputs.co2) ?? "not provided",
        apiGravity: optNum(inputs.apiGravity) ?? "not provided",
        salinity: optNum(inputs.salinity) ?? "not provided",
        totalSystemPressure: optNum(inputs.totalSystemPressure) ?? "not provided",
        h2sPartialPressure: optNum(inputs.h2sPartialPressure) ?? "not provided",
        elastomer: ELASTOMER_LABEL[elastomer],
      };
      const md = await generateEngineeringReport({
        kind: "swell",
        wellName: wellName.trim() || "Unspecified Well",
        currentDate: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        inputs: reportInputs,
        results: {
          estimatedSwellScreeningIndex_pct: Number(c.displaySwellIndex.toFixed(2)),
          fitCategory: c.fitCategory,
          severity: c.severity,
          clearanceStatus: c.clearanceStatus,
          primaryDrivers: c.primaryDrivers,
          elastomerMultiplier: c.multiplier,
          screeningInterpretation: c.message,
        },
      });
      setReportRows(buildInputRows());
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
      {/* Form */}
      <section className="lg:col-span-2 space-y-6">
        <div className="rounded-md border border-panel-border bg-card/50 p-6">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-teal" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-teal">
              Well & Fluid Conditions
            </h2>
          </div>
          <div className="space-y-4">
            <div>
              <Label htmlFor="swell-well" className="text-xs uppercase tracking-wider text-muted-foreground">
                Well Name / ID
              </Label>
              <Input
                id="swell-well"
                value={wellName}
                onChange={(e) => setWellName(e.target.value)}
                placeholder="e.g., Amal-1"
                className="mt-1.5 font-mono text-base"
              />
            </div>

            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Stator Elastomer (from Metallurgy or override)
              </Label>
              <Select value={elastomer} onValueChange={onElastomerChange}>
                <SelectTrigger className="mt-1.5 font-mono text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ELASTOMER_LABEL) as ElastomerKey[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {ELASTOMER_LABEL[k]} · ×{ELASTOMER_MULT[k].toFixed(2)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {autoSelected && (
                <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-accent-teal">
                  Auto-selected from Metallurgy module
                </p>
              )}
            </div>

            {[
              { k: "temperature", l: "Bottom Hole Temperature (°F) *" },
              { k: "gor", l: "Gas-Oil Ratio · GOR (scf/bbl) *" },
              { k: "h2s", l: "H₂S Concentration (%)" },
              { k: "co2", l: "CO₂ Concentration (%)" },
              { k: "apiGravity", l: "API Gravity (°API)" },
              { k: "salinity", l: "Salinity / Chlorides (ppm)" },
              { k: "totalSystemPressure", l: "Total System Pressure (psi) — optional" },
              { k: "h2sPartialPressure", l: "H₂S Partial Pressure (psi) — optional" },
            ].map((f) => (
              <div key={f.k}>
                <Label htmlFor={`sw-${f.k}`} className="text-xs uppercase tracking-wider text-muted-foreground">
                  {f.l}
                </Label>
                <Input
                  id={`sw-${f.k}`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  placeholder="leave blank if unknown"
                  value={inputs[f.k as keyof SwellInputs]}
                  onChange={set(f.k as keyof SwellInputs)}
                  className="mt-1.5 font-mono text-base"
                />
              </div>
            ))}
          </div>
        </div>

        <AssumptionsBox
          title="Assumptions & Equations"
          equations={[
            "Estimated Swell Screening Index = (Thermal + Gas + AcidGas + OilSolvency + Salinity) × Elastomer Multiplier",
            "Thermal Risk = max(0, (T_bh − 100) × 0.015)",
            "Gas Risk = GOR × 0.004",
            "Acid Gas Risk = H₂S% × 0.8 + CO₂% × 0.25",
            "Oil Solvency: API ≥ 35 → 1.5 · API ≥ 30 → 0.8 · else 0.3",
            "Salinity: ≥ 50,000 ppm → 0.5 · ≥ 20,000 ppm → 0.25 · else 0",
            "Elastomer Multipliers — NBR 1.25 · HNBR 0.85 · FKM 0.65 · Unknown 1.00",
          ]}
          items={[
            "This module is a rule-based academic screening tool, not a validated lab equation.",
            "Result is NOT an exact laboratory swell measurement.",
            "Real swelling depends on elastomer recipe, aromatics, gas exposure, H2S/CO2, T, P, and exposure time.",
            "Rotor radius is assumed constant; swelling is visualized as inward stator elastomer expansion reducing clearance.",
            "Final fit determination must be provided by the pump manufacturer using fit tables and fluid compatibility testing.",
            "Disclaimer: Actual elastomer swell is highly compound-specific. Final rotor/stator fit MUST be validated by the pump manufacturer using fluid immersion tests, elastomer compatibility charts, and field data.",
          ]}
          references={[
            "ISO 15136-1 / API Std 11D2 — PCP system requirements",
            "Vendor-specific elastomer compatibility charts required for final selection",
            "NACE MR0175 / ISO 15156 applies only to metallic screening in H2S service — does not select elastomers",
          ]}
        />
      </section>

      {/* Results */}
      <section className="lg:col-span-3 space-y-5">
        <div className="rounded-md border border-panel-border bg-card/40 p-6">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
              <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-orange">
                Stator Swell &amp; Fit Screening
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Reactive Screening
            </span>
          </div>

          {!c.ok ? (
            <div className="rounded-md border border-accent-orange/60 bg-accent-orange/10 p-5 text-accent-orange">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.2em]">Missing required inputs</p>
                  <p className="mt-1 text-sm">
                    Temperature and GOR data are required for swell prediction. Missing:{" "}
                    <span className="font-semibold">{c.missing.join(", ")}</span>
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <StatTile
                  label="Swell Screening Index"
                  value={fmt(c.displaySwellIndex, 2)}
                  unit="%"
                  highlight={c.severity !== "Low"}
                  badge={c.severity === "Critical" ? "Critical" : undefined}
                />
                <StatTile label="Recommended Fit" value={c.fitCategory.split(" ")[0]} unit={c.fitCategory.replace(/^\S+\s*/, "")} />
                <StatTile
                  label="Fit Severity"
                  value={c.severity}
                  highlight={c.severity === "Critical"}
                />
                <StatTile
                  label="Clearance Status"
                  value={c.clearanceStatus}
                  highlight={c.severity === "Critical"}
                />
                <StatTile label="Elastomer Multiplier" value={`×${c.multiplier.toFixed(2)}`} unit={ELASTOMER_LABEL[elastomer]} />
                <StatTile
                  label="Primary Drivers"
                  value={c.primaryDrivers.length > 0 ? c.primaryDrivers.join(" + ") : "—"}
                />
              </div>

              <FitDiagram swellIndex={c.displaySwellIndex} />

              <div className="rounded-md border border-panel-border bg-background/60 p-4 text-sm leading-relaxed text-muted-foreground">
                {c.message}
              </div>

              {c.severity === "Critical" && (
                <div className="rounded-md border border-destructive/70 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                  Critical: High risk of excessive interference, stator tearing, pump binding, and torque
                  increase. Immediate engineering and vendor review required.
                </div>
              )}
              {c.severity === "Moderate" && (
                <div className="rounded-md border border-accent-orange/60 bg-accent-orange/10 p-4 text-sm font-medium text-accent-orange">
                  Moderate swell risk: verify rotor/stator fit using manufacturer fit tables and fluid
                  compatibility data.
                </div>
              )}
              {(optNum(inputs.h2sPartialPressure) == null ||
                optNum(inputs.totalSystemPressure) == null) && (
                <div className="rounded-md border border-panel-border bg-background/60 p-3 font-mono text-[11px] text-muted-foreground">
                  Pressure data unavailable. Sour-service severity cannot be fully evaluated.
                </div>
              )}
              {elastomer === "UNKNOWN" && (
                <div className="rounded-md border border-panel-border bg-background/60 p-3 font-mono text-[11px] text-muted-foreground">
                  Elastomer compound is unknown. Swell prediction is based on generic screening behavior.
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
                    Drafting swell &amp; fit advisory...
                  </span>
                ) : (
                  "Generate Swell & Fit Advisory Report"
                )}
              </Button>
            </div>
          )}
        </div>
      </section>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        title="Stator Swell & Fit Advisory Report"
        markdown={reportMd}
        prepend={
          reportRows.length > 0 ? (
            <div>
              <h2 className="mt-2 font-mono text-sm uppercase tracking-wider text-accent-orange">
                Input Data Summary
              </h2>
              <ReportTable rows={reportRows} />
            </div>
          ) : null
        }
      />
    </div>
  );
}

function FitDiagram({ swellIndex }: { swellIndex: number }) {
  const rotorRadius = 42;
  const initialInner = 70;
  const shrink = swellIndex * 2.2;
  const inner = Math.max(rotorRadius + 4, initialInner - shrink);
  const critical = swellIndex > 8;
  const moderate = swellIndex >= 4 && swellIndex <= 8;

  const gapColor = critical ? "#ef4444" : moderate ? "#f97316" : "#5eead4";
  const rotorStroke = critical ? "#ef4444" : "#0284c7";

  const cx = 110;
  const cy = 110;

  return (
    <div className="rounded-md border border-panel-border bg-background/60 p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          Rotor / Stator Cross-Section · Inward Swelling Visualization
        </p>
        {critical && (
          <span className="rounded-sm border border-destructive/60 bg-destructive/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-destructive">
            Tight Fit Risk
          </span>
        )}
      </div>
      <div className="flex flex-col items-center gap-4 md:flex-row">
        <svg viewBox="0 0 220 220" className="h-56 w-56 shrink-0">
          {/* Outer housing */}
          <circle cx={cx} cy={cy} r={100} fill="#1e293b" />
          {/* Elastomer ring */}
          <circle cx={cx} cy={cy} r={95} fill="#bae6fd" />
          {/* Inner stator opening (annular gap fill) */}
          <circle cx={cx} cy={cy} r={inner} fill={gapColor} fillOpacity={0.18} stroke={gapColor} strokeWidth={1.5} strokeDasharray="3 3" />
          {/* Rotor */}
          <circle cx={cx} cy={cy} r={rotorRadius} fill="#0284c7" stroke={rotorStroke} strokeWidth={2} />
          {/* Inward swelling arrow */}
          <g stroke={critical ? "#ef4444" : "#0f766e"} strokeWidth="1.5" fill="none">
            <line x1={cx} y1={cy - 95} x2={cx} y2={cy - inner - 2} />
            <polygon
              points={`${cx - 3},${cy - inner - 6} ${cx + 3},${cy - inner - 6} ${cx},${cy - inner - 1}`}
              fill={critical ? "#ef4444" : "#0f766e"}
              stroke="none"
            />
          </g>
          {/* Labels */}
          <text x={cx} y={cy + 4} textAnchor="middle" fontSize="9" fill="#f8fafc" fontFamily="monospace">
            ROTOR
          </text>
        </svg>
        <div className="flex-1 space-y-2 font-mono text-[11px]">
          <LegendRow color="#1e293b" label="Stator Housing (fixed)" />
          <LegendRow color="#bae6fd" label="Elastomer Layer" />
          <LegendRow color={gapColor} label={`Clearance Reduction: ${(initialInner - inner).toFixed(1)} px`} />
          <LegendRow color="#0284c7" label="Rotor (fixed radius)" />
          <div className="mt-2 flex items-center gap-1.5 text-muted-foreground">
            <ArrowDown className="h-3 w-3" />
            Swelling Direction: Inward (Stator → Rotor)
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            Visualization only — not actual mechanical clearance.
          </p>
        </div>
      </div>
    </div>
  );
}

function LegendRow({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="inline-block h-3 w-3 rounded-sm border border-panel-border" style={{ background: color }} />
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}

function ReportTable({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <table className="my-3 w-full border-collapse text-xs">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-b border-panel-border">
            <td className="py-2 pr-4 font-mono text-[11px] uppercase tracking-wider text-foreground">
              {row.label}
            </td>
            <td className="py-2 font-mono text-[11px] text-muted-foreground">{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
