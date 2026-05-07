export interface SizingInputs {
  targetProduction: number; // bpd
  pumpDepth: number; // ft
  fluidGradient: number; // psi/ft
  wellheadPressure: number; // psi
  pumpDisplacement: number; // bbl/day/rpm
  volumetricEfficiency: number; // %
  frictionLosses: number; // psi
  pressurePerStage: number; // psi/stage
}

export interface SizingResult {
  totalPressure: number; // psi
  stages: number;
  pressurePerStage: number; // psi/stage
  rpm: number;
  torque: number; // lb-ft
  shaftHP: number; // hp (torque-speed)
  hydraulicHP: number; // hp (theoretical)
  apparentEfficiency: number; // % (Hydraulic HP / Shaft HP × 100)
  recommendedHP: number; // standard motor rating
}

// Standard NEMA / IEC motor sizes (hp) for round-up
const STANDARD_MOTOR_HP = [
  5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450,
  500,
];

export function nextStandardMotorHP(hp: number): number {
  for (const s of STANDARD_MOTOR_HP) if (s >= hp) return s;
  return Math.ceil(hp / 50) * 50;
}

export function calculateSizing(i: SizingInputs): SizingResult {
  const eff = (i.volumetricEfficiency || 80) / 100;
  const friction = i.frictionLosses ?? 100;
  const pressurePerStage = i.pressurePerStage && i.pressurePerStage > 0 ? i.pressurePerStage : 75;

  const totalPressure = i.pumpDepth * i.fluidGradient + i.wellheadPressure + friction;
  const stages = Math.ceil(totalPressure / pressurePerStage);
  const rpm = i.targetProduction / (i.pumpDisplacement * eff);
  const torque = (i.pumpDisplacement * totalPressure) / 1.5;
  const shaftHP = (torque * rpm) / 5252;
  const Q_gpm = (i.targetProduction * 42) / (24 * 60);
  const hydraulicHP = (Q_gpm * totalPressure) / 1714;
  const apparentEfficiency = shaftHP > 0 ? (hydraulicHP / shaftHP) * 100 : 0;
  const recommendedHP = nextStandardMotorHP(shaftHP * 1.25);
  return {
    totalPressure,
    stages,
    pressurePerStage,
    rpm,
    torque,
    shaftHP,
    hydraulicHP,
    apparentEfficiency,
    recommendedHP,
  };
}
