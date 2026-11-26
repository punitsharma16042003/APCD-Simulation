import { describe, expect, it } from 'vitest';
import { DEVICE_LIST, getDefaultParams } from '../devices/registry';
import { optimizeDeviceDesign, runSensitivityAnalysis, runSimulation } from './simulationManager';

describe('APCD LAB Simulation Engines (All 10 Devices)', () => {
  it('verifies all 10 devices run default simulation and pass documented test cases', () => {
    expect(DEVICE_LIST.length).toBe(10);

    for (const dev of DEVICE_LIST) {
      const defaults = getDefaultParams(dev.id);
      const res = runSimulation(dev.id, defaults);

      expect(res.collectionEfficiency).toBeGreaterThan(0);
      expect(res.collectionEfficiency).toBeLessThanOrEqual(100);
      expect(res.pressureDropPa).toBeGreaterThan(0);
      expect(res.energyConsumptionKw).toBeGreaterThan(0);
      expect(Object.keys(res.parameterEffects).length).toBeGreaterThan(0);

      for (const tc of dev.testCases) {
        const tcRes = runSimulation(dev.id, tc.inputs);
        expect(tcRes.collectionEfficiency).toBeGreaterThanOrEqual(tc.expectedEfficiencyRange[0]);
        expect(tcRes.collectionEfficiency).toBeLessThanOrEqual(tc.expectedEfficiencyRange[1]);
        expect(tcRes.pressureDropPa).toBeGreaterThanOrEqual(tc.expectedPressureDropRange[0]);
        expect(tcRes.pressureDropPa).toBeLessThanOrEqual(tc.expectedPressureDropRange[1]);
      }
    }
  });

  it('computes cyclone physics trends accurately (smaller diameter / higher flow)', () => {
    const base = getDefaultParams('cyclone');
    const rBase = runSimulation('cyclone', base);
    const rWide = runSimulation('cyclone', { ...base, body_diameter: 1.0 });
    expect(rWide.specificMetric.value).toBeGreaterThan(rBase.specificMetric.value);

    const rFast = runSimulation('cyclone', { ...base, gas_flow_rate: 3.0 });
    expect(rFast.pressureDropPa).toBeGreaterThan(rBase.pressureDropPa);
  });

  it('computes ESP Deutsch-Anderson efficiency monotonicity with plate area', () => {
    const base = getDefaultParams('esp');
    const r10 = runSimulation('esp', { ...base, num_plates: 10 });
    const r18 = runSimulation('esp', { ...base, num_plates: 18 });
    expect(r18.collectionEfficiency).toBeGreaterThan(r10.collectionEfficiency);
  });

  it('runs sensitivity analysis and constraint-driven optimization on cyclone', () => {
    const base = getDefaultParams('cyclone');
    const sens = runSensitivityAnalysis('cyclone', base, 7);
    expect(sens.length).toBeGreaterThan(4);
    expect(sens[0].efficiencySwing).toBeGreaterThan(0);

    const opt = optimizeDeviceDesign('cyclone', base, {
      minEfficiencyPct: 85,
      maxPressureDropPa: 1800,
      maxOutletConc: 500,
      objective: 'min_cost',
    });
    expect(opt.iterations).toBeGreaterThan(20);
    expect(opt.optimizedResult.collectionEfficiency).toBeGreaterThanOrEqual(85);
  });
});
