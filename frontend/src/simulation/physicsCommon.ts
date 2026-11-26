import { ComplianceCheck } from '../types/apcd';

/**
 * Gas properties for air / flue gas at atmospheric pressure (101.325 kPa)
 * using Sutherland's law for dynamic viscosity and ideal gas law for density.
 */
export function getAirProperties(tempC: number) {
  const T = Math.max(150, tempC + 273.15); // Kelvin
  const T0 = 273.15;
  const P = 101325; // Pa
  const R_air = 287.058; // J/(kg·K)

  // Gas density (kg/m3)
  const density = P / (R_air * T);

  // Sutherland's formula for air dynamic viscosity (Pa·s)
  const mu0 = 1.716e-5;
  const C_suth = 110.4;
  const viscosity = mu0 * Math.pow(T / T0, 1.5) * ((T0 + C_suth) / (T + C_suth));

  // Mean free path (m) for Cunningham slip correction
  const meanFreePath = 6.6e-8 * (T / 293.15);

  return {
    tempK: T,
    density,
    viscosity,
    meanFreePath,
    normalFactor: 273.15 / T, // Nm3 / actual m3
  };
}

/**
 * Cunningham slip correction factor for fine particles in air.
 */
export function cunninghamSlip(particleDiameterM: number, meanFreePathM: number): number {
  const kn = (2 * meanFreePathM) / Math.max(1e-9, particleDiameterM);
  return 1 + kn * (1.257 + 0.4 * Math.exp(-1.1 / Math.max(1e-6, kn)));
}

/**
 * Fan power calculation (kW) from actual volumetric flow (m3/s) and pressure drop (Pa).
 * Includes motor/fan combined efficiency (default 0.65).
 */
export function calculateFanPowerKw(
  flowM3s: number,
  pressureDropPa: number,
  fanEfficiency = 0.65
): number {
  return (Math.max(0, flowM3s) * Math.max(0, pressureDropPa)) / (1000 * Math.max(0.2, fanEfficiency));
}

/**
 * Hydraulic pumping power (kW) for liquid scrubbing loops.
 */
export function calculatePumpPowerKw(
  waterFlowM3Hr: number,
  headBar = 2.5,
  pumpEfficiency = 0.68
): number {
  const flowM3s = Math.max(0, waterFlowM3Hr) / 3600;
  const deltaPa = headBar * 1e5;
  return (flowM3s * deltaPa) / (1000 * Math.max(0.2, pumpEfficiency));
}

/**
 * Operating cost ($/hr) from electricity, water, consumables, and maintenance.
 */
export function calculateOperatingCost(opts: {
  energyKw: number;
  waterM3Hr?: number;
  consumableCostUsdHr?: number;
  electricityRateUsdKwh?: number;
  waterRateUsdM3?: number;
  operatingHoursPerYear?: number;
}) {
  const elecRate = opts.electricityRateUsdKwh ?? 0.11;
  const waterRate = opts.waterRateUsdM3 ?? 1.25;
  const hoursYr = opts.operatingHoursPerYear ?? 8000;

  const powerCost = opts.energyKw * elecRate;
  const waterCost = (opts.waterM3Hr ?? 0) * waterRate;
  const consumableCost = opts.consumableCostUsdHr ?? 0;
  const hourly = powerCost + waterCost + consumableCost;

  return {
    hourly,
    annual: hourly * hoursYr,
  };
}

/**
 * Evaluate emission compliance against common regulatory standards.
 */
export function evaluateParticulateCompliance(
  outletMgNm3: number,
  targetLimitMgNm3 = 30
): ComplianceCheck[] {
  const check = (standard: string, limit: number): ComplianceCheck => ({
    standard,
    limit,
    unit: 'mg/Nm³',
    actual: outletMgNm3,
    status:
      outletMgNm3 <= limit * 0.85
        ? 'PASS'
        : outletMgNm3 <= limit
          ? 'MARGINAL'
          : 'FAIL',
  });

  return [
    check('Project Design Target', targetLimitMgNm3),
    check('CPCB India (Industrial Stack)', 50),
    check('EU IED BAT-AEL (Strict)', 10),
    check('US EPA MACT Typical', 23),
  ];
}

export function evaluateGasCompliance(
  outletValue: number,
  unit: string,
  designTarget: number,
  standards: Array<{ name: string; limit: number }>
): ComplianceCheck[] {
  const list: ComplianceCheck[] = [
    {
      standard: 'Project Design Target',
      limit: designTarget,
      unit,
      actual: outletValue,
      status:
        outletValue <= designTarget * 0.85
          ? 'PASS'
          : outletValue <= designTarget
            ? 'MARGINAL'
            : 'FAIL',
    },
  ];
  for (const s of standards) {
    list.push({
      standard: s.name,
      limit: s.limit,
      unit,
      actual: outletValue,
      status:
        outletValue <= s.limit * 0.85
          ? 'PASS'
          : outletValue <= s.limit
            ? 'MARGINAL'
            : 'FAIL',
    });
  }
  return list;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function num(params: Record<string, number | string>, key: string, fallback: number): number {
  const v = params[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const parsed = parseFloat(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function str(params: Record<string, number | string>, key: string, fallback: string): string {
  const v = params[key];
  return typeof v === 'string' ? v : fallback;
}
