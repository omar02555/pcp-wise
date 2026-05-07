import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  recommendMetallurgy,
  type MetallurgyResult,
  type Recommendation,
  type SourAssessment,
} from "@/lib/wolf/metallurgy";
import { generateEngineeringReport } from "@/lib/wolf/gemini";
import { setSharedStatorMaterial } from "@/lib/wolf/sharedState";
import { ReportDialog } from "./ReportDialog";
import { AssumptionsBox } from "./AssumptionsBox";

const fields = [
  { key: "temperature", label: "Bottom Hole Temperature (°F)", default: "180" },
  { key: "h2s", label: "H₂S Concentration (%)", default: "1.5" },
  { key: "co2", label: "CO₂ Concentration (%)", default: "3" },
  { key: "sandCut", label: "Sand Cut (%)", default: "1" },
  { key: "apiGravity", label: "API Gravity", default: "28" },
  { key: "salinity", label: "Salinity / Chlorides (ppm)", default: "25000" },
  { key: "gor", label: "Gas-Oil Ratio · GOR (scf/bbl)", default: "300" },
  {
    key: "h2sPartialPressure",
    label: "H₂S Partial Pressure (psi) — optional",
    default: "",
  },
  {
    key: "systemPressure",
    label: "Total System Pressure (psi) — optional",
    default: "",
  },
] as const;

type Key = (typeof fields)[number]["key"];

export function MetallurgyTab() {
  const [wellName, setWellName] = useState<string>("Amal-1");
  const [values, setValues] = useState<Record<Key, string>>(
    () => Object.fromEntries(fields.map((f) => [f.key, String(f.default)])) as Record<Key, string>,
  );
  const [result, setResult] = useState<MetallurgyResult | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMd, setReportMd] = useState("");
  const [loading, setLoading] = useState(false);

  const optNum = (v: string): number | null => {
    const t = v.trim();
    if (t === "") return null;
    const n = parseFloat(t);
    return Number.isFinite(n) ? n : null;
  };

  const parsedInputs = () => ({
    temperature: parseFloat(values.temperature) || 0,
    h2s: parseFloat(values.h2s) || 0,
    co2: parseFloat(values.co2) || 0,
    sandCut: parseFloat(values.sandCut) || 0,
    apiGravity: parseFloat(values.apiGravity) || 0,
    salinity: parseFloat(values.salinity) || 0,
    gor: parseFloat(values.gor) || 0,
    h2sPartialPressure: optNum(values.h2sPartialPressure),
    systemPressure: optNum(values.systemPressure),
  });

  const handleGenerate = () => {
    const r = recommendMetallurgy(parsedInputs());
    setResult(r);
    setSharedStatorMaterial(r.stator.material);
  };

  const handleReport = async () => {
    if (!result) return;
    setLoading(true);
    try {
      const inputs = parsedInputs();
      const reportInputs: Record<string, unknown> = { ...inputs };
      if (reportInputs.h2sPartialPressure == null) reportInputs.h2sPartialPressure = "not provided";
      if (reportInputs.systemPressure == null) reportInputs.systemPressure = "not provided";

      const md = await generateEngineeringReport({
        wellName: wellName.trim() || "Unspecified Well",
        currentDate: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        inputs: reportInputs,
        results: {
          sourAssessment: result.sour.message,
          h2sPartialPressure_psi:
            result.sour.partialPressure != null
              ? `${result.sour.partialPressure.toFixed(2)}${result.sour.derived ? " (derived)" : ""}`
              : "not provided — sour-service severity unconfirmed",
          stator: `${result.stator.material} | ${result.stator.causality} | Ref: ${result.stator.reference}`,
          rotor: result.rotor.map((r) => `${r.material} | ${r.causality} | Ref: ${r.reference}`),
        },
      });
      setReportMd(md);
      setReportOpen(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to generate report";
      console.error("Report generation error:", msg);
      toast.error(msg);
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
              Well Conditions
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
            {fields.map((f) => {
              const optional =
                f.key === "h2sPartialPressure" || f.key === "systemPressure";
              return (
                <div key={f.key}>
                  <Label htmlFor={f.key} className="text-xs uppercase tracking-wider text-muted-foreground">
                    {f.label}
                  </Label>
                  <Input
                    id={f.key}
                    type="number"
                    inputMode="decimal"
                    step="any"
                    placeholder={optional ? "leave blank if unknown" : undefined}
                    value={values[f.key]}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    className="mt-1.5 font-mono text-base"
                  />
                </div>
              );
            })}
            <Button
              onClick={handleGenerate}
              className="mt-2 h-11 w-full bg-accent-teal font-semibold uppercase tracking-[0.18em] text-primary-foreground hover:bg-accent-teal/90"
            >
              Run Material Screening
            </Button>
          </div>
        </div>

        <AssumptionsBox
          items={[
            "Material screening is rule-based and intended as a preliminary recommendation only.",
            "Elastomer recommendations require validation against vendor compatibility charts and lab testing.",
            "Sour-service severity should ideally be assessed using H2S partial pressure, not just H2S percentage.",
            "Metallic component selection in sour service must be screened per NACE MR0175 / ISO 15156.",
          ]}
          references={[
            "ISO 15136-1 / API Std 11D2 — PCP system requirements",
            "NACE MR0175 / ISO 15156 — metallic materials in H2S sour service",
          ]}
        />
      </section>

      {/* Results */}
      <section className="lg:col-span-3">
        <div className="rounded-md border border-panel-border bg-card/40 p-6 min-h-full">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-orange" />
              <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent-orange">
                Material Compatibility &amp; Metallurgy Screening
              </h2>
            </div>
            {result && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Screening Complete
              </span>
            )}
          </div>

          {!result ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <div className="mb-3 h-12 w-12 rounded-full border border-dashed border-panel-border" />
              <p className="text-sm text-muted-foreground">
                Enter well conditions and run the screening to view stator and rotor recommendations.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <SourBanner sour={result.sour} />
              <RecommendationCard title="Stator Material" items={[result.stator]} />
              <RecommendationCard title="Rotor Coating" items={result.rotor} />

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
        title="Material Compatibility & Metallurgy Screening Report"
        markdown={reportMd}
      />
    </div>
  );
}

function RecommendationCard({ title, items }: { title: string; items: Recommendation[] }) {
  return (
    <div className="rounded-md border border-panel-border bg-background/60 p-5">
      <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
        {title}
      </p>
      <div className="space-y-5">
        {items.map((it, idx) => (
          <div key={idx} className="border-l-2 border-accent-teal pl-4">
            <p className="font-mono text-2xl font-semibold leading-tight text-accent-teal drop-shadow-[0_0_8px_rgba(94,234,212,0.25)]">
              {it.material}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{it.causality}</p>
            <div className="mt-3">
              <Badge
                variant="outline"
                className="rounded-full border-accent-teal/40 bg-accent-teal/5 px-3 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-accent-teal/90"
              >
                Ref · {it.reference}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SourBanner({ sour }: { sour: SourAssessment }) {
  const tone =
    sour.severity === "unknown"
      ? "border-accent-orange/60 bg-accent-orange/10 text-accent-orange"
      : sour.severity === "severe"
        ? "border-destructive/70 bg-destructive/10 text-destructive"
        : sour.severity === "moderate"
          ? "border-accent-orange/60 bg-accent-orange/10 text-accent-orange"
          : "border-accent-teal/60 bg-accent-teal/10 text-accent-teal";
  const label =
    sour.severity === "unknown"
      ? "Sour-Service Severity · Unconfirmed"
      : `Sour-Service Severity · ${sour.severity.toUpperCase()}`;
  return (
    <div className={`rounded-md border p-4 ${tone}`}>
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] opacity-80">{label}</p>
      <p className="mt-1.5 text-sm leading-relaxed">{sour.message}</p>
    </div>
  );
}
