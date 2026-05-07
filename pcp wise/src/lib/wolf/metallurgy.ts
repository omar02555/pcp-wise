export interface MetallurgyInputs {
  temperature: number;
  h2s: number;
  co2: number;
  sandCut: number;
  apiGravity: number;
  salinity: number;
  gor: number;
  h2sPartialPressure?: number | null; // psi (optional, blank = unavailable)
  systemPressure?: number | null; // psi (optional, blank = unavailable)
}

export interface Recommendation {
  material: string;
  causality: string;
  reference: string;
}

export type SourSeverity = "unknown" | "mild" | "moderate" | "severe";

export interface SourAssessment {
  partialPressure: number | null; // psi (provided or derived)
  derived: boolean; // true if calculated from concentration × system pressure
  severity: SourSeverity;
  message: string;
}

export interface MetallurgyResult {
  stator: Recommendation;
  rotor: Recommendation[];
  sour: SourAssessment;
}

const PCP_REF = "ISO 15136-1 / API Std 11D2";
const SOUR_REF = "NACE MR0175 / ISO 15156";

export function assessSourService(i: MetallurgyInputs): SourAssessment {
  let partial: number | null = null;
  let derived = false;

  if (typeof i.h2sPartialPressure === "number" && i.h2sPartialPressure > 0) {
    partial = i.h2sPartialPressure;
  } else if (
    typeof i.systemPressure === "number" &&
    i.systemPressure > 0 &&
    typeof i.h2s === "number" &&
    i.h2s > 0
  ) {
    partial = (i.h2s / 100) * i.systemPressure;
    derived = true;
  }

  if (partial == null) {
    return {
      partialPressure: null,
      derived: false,
      severity: "unknown",
      message:
        "H2S partial pressure was not provided. Sour-service severity for metallic components cannot be confirmed. Further pressure data is required.",
    };
  }

  // NACE MR0175 / ISO 15156 sour-service threshold: 0.05 psi (≈0.0003 MPa).
  let severity: SourSeverity = "mild";
  if (partial >= 1.5) severity = "severe";
  else if (partial >= 0.05) severity = "moderate";
  else severity = "mild";

  const calc = derived
    ? `derived from H2S concentration × total system pressure = ${partial.toFixed(2)} psi`
    : `${partial.toFixed(2)} psi (provided)`;

  return {
    partialPressure: partial,
    derived,
    severity,
    message:
      severity === "mild"
        ? `H2S partial pressure ${calc}. Below the NACE MR0175 / ISO 15156 sour-service threshold of 0.05 psi; metallic sour-service screening may not be required, but further verification is recommended.`
        : severity === "moderate"
          ? `H2S partial pressure ${calc}. Above the NACE MR0175 / ISO 15156 sour-service threshold; metallic component selection must be screened per ${SOUR_REF}.`
          : `H2S partial pressure ${calc}. Severe sour-service environment; strict compliance with ${SOUR_REF} is required for all metallic wetted components.`,
  };
}

export function recommendMetallurgy(i: MetallurgyInputs): MetallurgyResult {
  const sour = assessSourService(i);

  // Stator — rule-based screening; last matching rule wins.
  let stator: Recommendation = {
    material: "HNBR (Hydrogenated Nitrile)",
    causality:
      "Recommended as a default fallback for non-standard conditions due to its broad thermal and chemical resistance. Final elastomer compatibility must be verified using vendor compatibility charts or laboratory testing.",
    reference: PCP_REF,
  };

  if (i.temperature < 160 && i.h2s < 2 && i.gor < 500) {
    stator = {
      material: "NBR (Nitrile Rubber)",
      causality:
        "Screened as suitable for low-temperature, low-sour, low-GOR conditions. NBR is a cost-effective baseline elastomer when swelling and thermal degradation risks are low. Final elastomer selection requires vendor compatibility charts or laboratory testing.",
      reference: PCP_REF,
    };
  }
  if ((i.temperature >= 160 && i.temperature <= 275) || i.h2s >= 2 || i.gor >= 500) {
    stator = {
      material: "HNBR (Hydrogenated Nitrile)",
      causality:
        "HNBR is recommended as a suitable stator elastomer for elevated temperature, gas exposure, and sour-service screening conditions. Final elastomer selection requires vendor compatibility charts or laboratory testing.",
      reference: PCP_REF,
    };
  }
  if (i.apiGravity > 35 && i.h2s < 1) {
    stator = {
      material: "FKM (Fluoroelastomer)",
      causality:
        "Screened as suitable for light-oil service (high API gravity, high aromatic content) where standard NBR/HNBR may swell. Limited to low-H2S environments; final elastomer selection requires vendor compatibility charts or laboratory testing.",
      reference: PCP_REF,
    };
  }

  // Rotor — stack matches.
  const rotor: Recommendation[] = [];

  if (i.sandCut < 2 && i.co2 < 5 && i.salinity < 50000) {
    rotor.push({
      material: "Hard Chrome Plating",
      causality:
        "Hard Chrome Plating is acceptable as a baseline option for low sand production. However, because H2S, CO2, and chlorides are present, corrosion severity should be verified before final selection. Upgraded coatings may be required if corrosion risk increases.",
      reference: PCP_REF,
    });
  }
  if (i.sandCut >= 2) {
    rotor.push({
      material: "Tungsten Carbide (Thermal Spray)",
      causality:
        "Severe abrasion screened — Tungsten Carbide thermal spray is recommended to mitigate rapid mechanical wear of the rotor surface.",
      reference: PCP_REF,
    });
  }
  if (i.co2 >= 5 || i.salinity >= 50000) {
    rotor.push({
      material: "Corrosion Resistant Alloy (e.g., 316 SS or Boronized Coating)",
      causality:
        "High CO2 or chloride content creates an environment prone to pitting and galvanic corrosion. A CRA or boronized coating is recommended; metallic selection in H2S-containing environments must additionally be screened per NACE MR0175 / ISO 15156.",
      reference: `${PCP_REF} · metallic sour-service screening per ${SOUR_REF}`,
    });
  }
  if (rotor.length === 0) {
    rotor.push({
      material: "Hard Chrome Plating",
      causality:
        "Baseline rotor coating recommended; corrosion severity should be verified against vendor data before final selection.",
      reference: PCP_REF,
    });
  }

  return { stator, rotor, sour };
}
