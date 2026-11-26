export type DeviceId =
  | 'cyclone'
  | 'baghouse'
  | 'esp'
  | 'venturi'
  | 'settling'
  | 'packed_bed'
  | 'carbon_adsorber'
  | 'fgd'
  | 'scr'
  | 'thermal_oxidizer';

export type ParameterGroup =
  | 'geometrical'
  | 'operating'
  | 'pollutant'
  | 'material'
  | 'constraints';

export type ParameterValues = Record<string, number | string>;

export interface ParameterOption {
  label: string;
  value: string;
  notes?: string;
}

export interface ParameterSpec {
  key: string;
  label: string;
  description: string;
  unit: string;
  group: ParameterGroup;
  type: 'number' | 'select';
  min?: number;
  max?: number;
  step?: number;
  defaultValue: number | string;
  options?: ParameterOption[];
  validityRange?: string;
  affectsGeometry?: boolean;
}

export interface SceneComponentSpec {
  id: string;
  name: string;
  role: string;
  defaultVisible: boolean;
  color: string;
}

export interface DevicePreset {
  id: string;
  name: string;
  description: string;
  values: ParameterValues;
}

export interface EquationDoc {
  name: string;
  formula: string;
  variables: string;
  description: string;
}

export interface TestCaseDoc {
  name: string;
  description: string;
  inputs: ParameterValues;
  expectedEfficiencyRange: [number, number];
  expectedPressureDropRange: [number, number];
}

export interface ParameterEffectDetail {
  parameterKey: string;
  parameterLabel: string;
  physicalEffect: string;
  performanceEffect: string;
  engineeringExplanation: string;
  designWarning: string | null;
  indicators: Array<{ label: string; value: string; unit: string }>;
}

export interface ValidationWarning {
  severity: 'warning' | 'error';
  code: string;
  message: string;
  parameterKey?: string;
}

export interface ComplianceCheck {
  standard: string;
  limit: number;
  unit: string;
  actual: number;
  status: 'PASS' | 'MARGINAL' | 'FAIL';
}

export interface CurvePoint {
  x: number;
  y: number;
  label?: string;
}

export interface SimulationResult {
  deviceId: DeviceId;
  timestamp: string;
  simulationLevel: string;
  collectionEfficiency: number; // %
  outletConcentration: number; // mg/Nm3 or ppm depending on device primary unit
  outletUnit: string;
  inletConcentration: number;
  removalRateKgHr: number; // kg/hr
  pressureDropPa: number; // Pa
  energyConsumptionKw: number; // kW (kWh/hr)
  waterConsumptionM3Hr: number; // m3/hr
  operatingCostUsdHr: number; // $/hr
  annualOperatingCostUsdYr: number; // $/yr
  capitalCostEstimateUsd: number; // $
  specificMetric: {
    label: string;
    value: number;
    unit: string;
    description: string;
  };
  secondaryMetric?: {
    label: string;
    value: number;
    unit: string;
  };
  intermediateValues: Record<
    string,
    { label: string; value: number | string; unit: string }
  >;
  performanceCurve: {
    title: string;
    xLabel: string;
    yLabel: string;
    xLog?: boolean;
    points: CurvePoint[];
  };
  warnings: ValidationWarning[];
  compliance: ComplianceCheck[];
  parameterEffects: Record<string, ParameterEffectDetail>;
}

export interface DeviceDefinition {
  id: DeviceId;
  name: string;
  shortName: string;
  category: 'particulate' | 'gaseous';
  pollutantTarget: string;
  tagline: string;
  description: string;
  operatingPrinciples: string;
  components: SceneComponentSpec[];
  parameters: ParameterSpec[];
  presets: DevicePreset[];
  equations: EquationDoc[];
  assumptions: string[];
  validityNotes: string[];
  references: string[];
  testCases: TestCaseDoc[];
  simulate: (params: ParameterValues) => SimulationResult;
}

export interface SensitivityPoint {
  inputValue: number;
  efficiency: number;
  pressureDropPa: number;
  energyKw: number;
  outletConc: number;
}

export interface SensitivitySeries {
  parameterKey: string;
  parameterLabel: string;
  unit: string;
  baselineValue: number;
  efficiencySwing: number;
  points: SensitivityPoint[];
}

export interface DesignSnapshot {
  id: string;
  name: string;
  deviceId: DeviceId;
  createdAt: string;
  params: ParameterValues;
  result: SimulationResult;
}

export type WorkspaceTab =
  | 'workbench'
  | 'analytics'
  | 'comparison'
  | 'optimization'
  | 'equations'
  | 'reports';
