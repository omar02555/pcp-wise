import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
import { ReportDialog } from "./ReportDialog";
import { generateEngineeringReport } from "@/lib/wolf/gemini";
import { useSharedTorque } from "@/lib/wolf/sharedState";
import { AssumptionsBox } from "./AssumptionsBox";

type GradeKey = "D" | "K" | "HS";

const GRADES: Record<GradeKey, { label: string; Sa: number }> = {
  D: { label: "Grade D", Sa: 85000 },
  K: { label: "Grade K (Corrosion Resistant)", Sa: 85000 },
  HS: { label: "High Strength", Sa: 115000 },
};

const DIAMETERS = ["0.75", "0.875", "1.0", "1.125"] as const;

interface AnalysisResult {
  diameter: number;
  grade: GradeKey;
  torque: number;
  tau: number;
  Sa: number;
  SF: number;
  utilization: number;
}

function statusFor(SF: number) {
  if (SF < 1.0)
    return {
      text: "Critical: High Rod Failure Risk — Immediate Engineering Review Required",
      tone: "critical" as const,
    };
  if (SF <= 1.25)
    return { text: "Marginal — Monitor Torque", tone: "marginal" as const };
  return { text: "Safe Operating Margin", tone: "safe" as const };
}

function StressGauge({ utilization, tau, SF }: { utilization: number; tau: number; SF: number }) {
  const overLimit = utilization > 1;
  const u = Math.max(0, Math.min(1, utilization));
  const cx = 150;
  const cy = 150;
  const r = 110;

  const polar = (a: number) => {
    const rad = (a * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arc = (startDeg: number, endDeg: number, color: string) => {
    const s = polar(startDeg);
    const e = polar(endDeg);
    return (
      <path
        d={`M ${s.x} ${s.y} A ${r} ${r} 0 0 1 ${e.x} ${e.y}`}
        stroke={color}
        strokeWidth={16}
        fill="none"
        strokeLinecap="butt"
      />
    );
  };

  const utilToAngle = (x: number) => 180 + x * 180;
  // needle pinned to 100% if over-limit, but visually emphasized
  const angle = utilToAngle(u) - 180; // convert to standard polar where 0 = right, semicircle goes 180→360
  const needleAngle = -90 + u * 180;
  const needleRad = (needleAngle * Math.PI) / 180;
  const nx = cx + (r - 6) * Math.cos(needleRad);
  const ny = cy + (r - 6) * Math.sin(needleRad);

  const utilPctText = overLimit
    ? `${(utilization * 100).toFixed(0)}% — Over Limit`
    : `${(u * 100).toFixed(1)}%`;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 300 180" className="w-full max-w-md">
        {arc(utilToAngle(0), utilToAngle(0.7), "var(--accent-teal)")}
        {arc(utilToAngle(0.7), utilToAngle(0.9), "var(--accent-orange)")}
        {arc(utilToAngle(0.9), utilToAngle(1), "var(--destructive)")}
        <text x={polar(180).x - 4} y={polar(180).y + 24} fontSize="10" fill="var(--muted-foreground)" fontFamily="monospace">0%</text>
        <text x={polar(270).x} y={polar(270).y - 8} fontSize="10" fill="var(--muted-foreground)" fontFamily="monospace" textAnchor="middle">50%</text>
        <text x={polar(360).x - 16} y={polar(360).y + 24} fontSize="10" fill="var(--muted-foreground)" fontFamily="monospace">100%</text>
        <line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke={overLimit ? "var(--destructive)" : "var(--foreground)"}
          strokeWidth={overLimit ? 4 : 3}
          strokeLinecap="round"
          className={overLimit ? "animate-pulse" : undefined}
        />
        <circle cx={cx} cy={cy} r={6} fill={overLimit ? "var(--destructive)" : "var(--foreground)"} />
      </svg>
      <div className="-mt-2 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Stress Utilization
        </p>
        <p
          className={
            "font-mono text-2xl font-semibold tabular-nums " +
            (overLimit ? "text-destructive" : "text-accent-teal")
          }
        >
          {utilPctText}
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
          tau = <span className="text-foreground">{Math.round(tau).toLocaleString()}</span> psi · SF ={" "}
          <span className="text-foreground">{SF.toFixed(2)}</span>
        </p>
      </div>
    </div>
  );
}

export function RodStringTab() {
  const sharedTorque = useSharedTorque();
  const [wellName, setWellName] = useState("Amal-1");
  const [diameter, setDiameter] = useState<string>("1.0");
  const [grade, setGrade] = useState<GradeKey>("D");
  const [torque, setTorque] = useState<string>(
    sharedTorque ? String(Math.round(sharedTorque)) : "3664",
  );
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMd, setReportMd] = useState("");
  const [loading, setLoading] = useState(false);

  // Auto-update torque field if a fresh sizing calc happens and user hasn't analyzed yet
  useEffect(() => {
    if (sharedTorque != null && !result) {
      setTorque(String(Math.round(sharedTorque)));
    }
  }, [sharedTorque, result]);

  const handleAnalyze = () => {
    const d = parseFloat(diameter);
    const T = parseFloat(torque);
    if (!d || d <= 0) {
      toast.error("Invalid rod diameter");
      return;
    }
    if (!T || T <= 0) {
      toast.error("Applied torque must be greater than 0");
      return;
    }
    const Sa = GRADES[grade].Sa;
    const tau = (16 * T * 12) / (Math.PI * Math.pow(d, 3));
    const SF = Sa / tau;
    setResult({
      diameter: d,
      grade,
      torque: T,
      tau,
      Sa,
      SF,
      utilization: tau / Sa,
    });
  };

  const status = useMemo(() => (result ? statusFor(result.SF) : null), [result]);

  const handleReport = async () => {
    if (!result) return;
    setLoading(true);
    try {
      const md = await generateEngineeringReport({
        kind: "rodstring",
        wellName: wellName.trim() || "Unspecified Well",
        currentDate: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        inputs: {
          rodDiameter_in: result.diameter,
          rodGrade: GRADES[result.grade].label,
          appliedTorque_lbft: Math.round(result.torque),
        },
        results: {
          torsionalStress_psi: Math.round(result.tau),
          allowableStress_psi: result.Sa,
          safetyFactor: Math.round(result.SF * 100) / 100,
          utilization_pct: Math.round(result.utilization * 1000) / 10,
          status: status?.text ?? "",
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
      <section className="lg:col-span-2">
        <div className="rounded-md border border-panel-border bg-card/50 p-6">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-teal" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-teal">
              String Specifications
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

            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Rod Diameter (in)
              </Label>
              <Select value={diameter} onValueChange={setDiameter}>
                <SelectTrigger className="mt-1.5 font-mono text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIAMETERS.map((d) => (
                    <SelectItem key={d} value={d} className="font-mono">
                      {d}"
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Rod Grade (API Spec 11B)
              </Label>
              <Select value={grade} onValueChange={(v) => setGrade(v as GradeKey)}>
                <SelectTrigger className="mt-1.5 font-mono text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(GRADES) as GradeKey[]).map((g) => (
                    <SelectItem key={g} value={g} className="font-mono">
                      {GRADES[g].label} — {GRADES[g].Sa.toLocaleString()} psi
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="torque" className="text-xs uppercase tracking-wider text-muted-foreground">
                Applied Torque (lb-ft)
                {sharedTorque != null && (
                  <span className="ml-2 rounded-sm border border-accent-teal/40 bg-accent-teal/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-accent-teal">
                    From Sizing
                  </span>
                )}
              </Label>
              <Input
                id="torque"
                type="number"
                step="any"
                value={torque}
                onChange={(e) => setTorque(e.target.value)}
                className="mt-1.5 font-mono text-base"
              />
            </div>

            <Button
              onClick={handleAnalyze}
              className="mt-2 h-11 w-full bg-accent-teal font-semibold uppercase tracking-[0.18em] text-primary-foreground hover:bg-accent-teal/90"
            >
              Analyze Rod Integrity
            </Button>
          </div>
        </div>

        <AssumptionsBox
          items={[
            "This module provides a torsion-only screening check.",
            "A complete rod-string design should include axial load, fatigue, bending, well deviation, coupling limits, manufacturer data, and field torque monitoring.",
            "Allowable stress values are nominal grade limits and do not include corrosion or fatigue derating.",
          ]}
          equations={[
            "T (lb-in) = T (lb-ft) × 12",
            "tau = 16 T / (π d³)",
            "Safety Factor SF = Sa / tau",
            "Utilization (%) = (tau / Sa) × 100",
          ]}
          references={[
            "API Spec 11B — Specification for sucker rods, pony rods, polished rods, couplings, sinker bars, stuffing boxes, pumping tees, and related rod-lift components.",
            "ISO 15136-1 / API Std 11D2 applies to PCP pump requirements and does not replace rod-string design verification.",
          ]}
        />
      </section>

      <section className="lg:col-span-3">
        <div className="rounded-md border border-panel-border bg-card/40 p-6 min-h-full">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
              <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-orange">
                Mechanical Integrity & Stress Analysis
              </h2>
            </div>
            {result && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                API Spec 11B
              </span>
            )}
          </div>

          {!result || !status ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <div className="mb-3 h-12 w-12 rounded-full border border-dashed border-panel-border" />
              <p className="text-sm text-muted-foreground">
                Configure the rod string and run the integrity analysis to view torsional stress metrics.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-md border border-panel-border bg-background/40 p-5">
                <StressGauge utilization={result.utilization} tau={result.tau} SF={result.SF} />
              </div>

              <div
                className={
                  "rounded-md border p-4 text-center font-mono text-sm font-semibold uppercase tracking-[0.18em] " +
                  (status.tone === "safe"
                    ? "border-accent-teal/60 bg-accent-teal/10 text-accent-teal"
                    : status.tone === "marginal"
                      ? "border-accent-orange/60 bg-accent-orange/10 text-accent-orange"
                      : "border-destructive/70 bg-destructive/15 text-destructive animate-pulse")
                }
              >
                {status.text}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <StatTile
                  label="Torsional Stress (tau)"
                  value={Math.round(result.tau).toLocaleString("en-US")}
                  unit="psi"
                />
                <StatTile
                  label="Torsional Yield (Sa)"
                  value={result.Sa.toLocaleString("en-US")}
                  unit="psi"
                  badge={GRADES[result.grade].label.split(" ")[0] + (result.grade === "HS" ? "S" : "")}
                />
                <StatTile
                  label="Safety Factor"
                  value={result.SF.toFixed(2)}
                  unit="SF"
                  highlight={status.tone !== "safe"}
                />
              </div>

              <Button
                onClick={handleReport}
                disabled={loading}
                className="h-12 w-full bg-gradient-to-r from-accent-orange to-accent-orange/70 font-semibold uppercase tracking-[0.18em] text-background hover:opacity-95"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing data and drafting report...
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
        title="Rod String Integrity Report"
        markdown={reportMd}
      />
    </div>
  );
}
