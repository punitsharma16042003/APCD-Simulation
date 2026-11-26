import React, { useMemo } from 'react';
import { ArrowRight, BookmarkPlus } from 'lucide-react';
import { DEVICE_LIST, DEVICE_REGISTRY, getDefaultParams } from '../../devices/registry';
import { runSimulation } from '../../simulation/simulationManager';
import { useProjectStore } from '../../state/projectStore';
import { PlotlyChart } from './PlotlyChart';

export const ComparisonView: React.FC = () => {
  const { deviceId, params, result, baseline, setBaselineFromCurrent, selectDevice } =
    useProjectStore();
  const def = DEVICE_REGISTRY[deviceId];
  const sameDeviceBaseline = baseline.deviceId === deviceId ? baseline : null;

  // Cross-APCD benchmark across same category
  const crossMatrix = useMemo(() => {
    return DEVICE_LIST.filter((d) => d.category === def.category).map((d) => {
      const p = d.id === deviceId ? params : getDefaultParams(d.id);
      const r = d.id === deviceId ? result : runSimulation(d.id, p);
      return { def: d, res: r, isCurrent: d.id === deviceId };
    });
  }, [def.category, deviceId, params, result]);

  const metricsRows = sameDeviceBaseline
    ? [
        {
          label: 'Collection / Removal Efficiency',
          unit: '%',
          base: sameDeviceBaseline.result.collectionEfficiency,
          mod: result.collectionEfficiency,
          higherBetter: true,
        },
        {
          label: 'Outlet Concentration',
          unit: result.outletUnit,
          base: sameDeviceBaseline.result.outletConcentration,
          mod: result.outletConcentration,
          higherBetter: false,
        },
        {
          label: 'Pressure Drop (ΔP)',
          unit: 'Pa',
          base: sameDeviceBaseline.result.pressureDropPa,
          mod: result.pressureDropPa,
          higherBetter: false,
        },
        {
          label: 'Power Consumption',
          unit: 'kW',
          base: sameDeviceBaseline.result.energyConsumptionKw,
          mod: result.energyConsumptionKw,
          higherBetter: false,
        },
        {
          label: 'Water Consumption',
          unit: 'm³/hr',
          base: sameDeviceBaseline.result.waterConsumptionM3Hr,
          mod: result.waterConsumptionM3Hr,
          higherBetter: false,
        },
        {
          label: 'Hourly Operating Cost',
          unit: '$/hr',
          base: sameDeviceBaseline.result.operatingCostUsdHr,
          mod: result.operatingCostUsdHr,
          higherBetter: false,
        },
        {
          label: 'Est. Capital Cost',
          unit: '$',
          base: sameDeviceBaseline.result.capitalCostEstimateUsd,
          mod: result.capitalCostEstimateUsd,
          higherBetter: false,
        },
      ]
    : [];

  return (
    <div className="flex-1 overflow-y-auto p-4 bg-[#17191E] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343B46] pb-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#E6EAF0]">
            Design Comparison — Baseline vs Modified & Cross-APCD Benchmark
          </h2>
          <p className="text-[11px] text-[#9BA5B3]">
            Evaluate tradeoffs between your captured baseline configuration and current modified design.
          </p>
        </div>
        <button
          onClick={() => setBaselineFromCurrent()}
          className="px-2.5 py-1 rounded-sm bg-[#22262D] border border-[#343B46] hover:border-[#4C9EFF] text-[11px] text-[#E6EAF0] flex items-center gap-1.5 cursor-pointer"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-[#26C6A0]" />
          Capture Current as New Baseline
        </button>
      </div>

      {/* Baseline vs Modified */}
      {sameDeviceBaseline && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
              {sameDeviceBaseline.name} vs Modified {def.shortName}
            </div>
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                  <th className="py-1.5">Metric</th>
                  <th className="py-1.5 text-right">Baseline</th>
                  <th className="py-1.5 text-right">Modified</th>
                  <th className="py-1.5 text-right">Delta</th>
                </tr>
              </thead>
              <tbody>
                {metricsRows.map((row) => {
                  const diff = row.mod - row.base;
                  const pct = row.base !== 0 ? (diff / row.base) * 100 : 0;
                  const improved = row.higherBetter ? diff > 0 : diff < 0;
                  const deltaClass =
                    Math.abs(diff) < 1e-4
                      ? 'text-[#9BA5B3]'
                      : improved
                        ? 'text-[#26C6A0]'
                        : 'text-[#E45D62]';

                  return (
                    <tr key={row.label} className="border-b border-[#343B46]/50">
                      <td className="py-1.5 text-[#E6EAF0]">
                        {row.label}{' '}
                        <span className="text-[10px] text-[#9BA5B3]">({row.unit})</span>
                      </td>
                      <td className="py-1.5 text-right font-mono-tech text-[#9BA5B3]">
                        {row.base.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-1.5 text-right font-mono-tech text-[#E6EAF0] font-semibold">
                        {row.mod.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </td>
                      <td className={`py-1.5 text-right font-mono-tech ${deltaClass}`}>
                        {diff > 0 ? '+' : ''}
                        {diff.toFixed(2)} ({pct > 0 ? '+' : ''}
                        {pct.toFixed(1)}%)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
              Normalized Comparison (Modified / Baseline %)
            </div>
            <PlotlyChart
              height={265}
              data={[
                {
                  x: ['Efficiency', 'Outlet Conc', 'Pressure Drop', 'Power (kW)', 'OPEX ($/hr)'],
                  y: [100, 100, 100, 100, 100],
                  type: 'bar',
                  name: 'Baseline (100%)',
                  marker: { color: '#343B46' },
                },
                {
                  x: ['Efficiency', 'Outlet Conc', 'Pressure Drop', 'Power (kW)', 'OPEX ($/hr)'],
                  y: [
                    (result.collectionEfficiency / Math.max(0.01, sameDeviceBaseline.result.collectionEfficiency)) * 100,
                    (result.outletConcentration / Math.max(0.01, sameDeviceBaseline.result.outletConcentration)) * 100,
                    (result.pressureDropPa / Math.max(0.01, sameDeviceBaseline.result.pressureDropPa)) * 100,
                    (result.energyConsumptionKw / Math.max(0.01, sameDeviceBaseline.result.energyConsumptionKw)) * 100,
                    (result.operatingCostUsdHr / Math.max(0.01, sameDeviceBaseline.result.operatingCostUsdHr)) * 100,
                  ],
                  type: 'bar',
                  name: 'Modified (%)',
                  marker: { color: '#4C9EFF' },
                },
              ]}
              layout={{
                barmode: 'group',
                yaxis: { title: { text: '% of Baseline' } },
                legend: { orientation: 'h', y: 1.14 },
              }}
            />
          </div>
        </div>
      )}

      {/* Changed Parameters Diff */}
      {sameDeviceBaseline && (
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
            Modified Parameter Diff
          </div>
          <div className="flex flex-wrap gap-2">
            {def.parameters
              .filter((p) => sameDeviceBaseline.params[p.key] !== params[p.key])
              .map((p) => (
                <div
                  key={p.key}
                  className="bg-[#17191E] border border-[#4C9EFF]/50 rounded-sm px-2.5 py-1.5 text-[11px] flex items-center gap-2"
                >
                  <span className="text-[#9BA5B3]">{p.label}:</span>
                  <span className="font-mono-tech text-[#9BA5B3]">
                    {sameDeviceBaseline.params[p.key]}
                  </span>
                  <ArrowRight className="w-3 h-3 text-[#4C9EFF]" />
                  <span className="font-mono-tech font-semibold text-[#4C9EFF]">
                    {params[p.key]} {p.unit}
                  </span>
                </div>
              ))}
            {def.parameters.every((p) => sameDeviceBaseline.params[p.key] === params[p.key]) && (
              <span className="text-[11px] text-[#9BA5B3]">
                No parameters differ from baseline yet. Modify parameters in the Design Studio to inspect deltas.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Cross-APCD Comparison Matrix */}
      <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
          Cross-Technology Benchmark ({def.category === 'particulate' ? 'Particulate Matter' : 'Gaseous'} Control Devices)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                <th className="py-1.5">Device</th>
                <th className="py-1.5">Target Pollutant</th>
                <th className="py-1.5 text-right">Efficiency</th>
                <th className="py-1.5 text-right">Outlet Conc</th>
                <th className="py-1.5 text-right">ΔP (Pa)</th>
                <th className="py-1.5 text-right">Power (kW)</th>
                <th className="py-1.5 text-right">OPEX ($/hr)</th>
                <th className="py-1.5 text-right">CAPEX ($)</th>
                <th className="py-1.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {crossMatrix.map(({ def: d, res, isCurrent }) => (
                <tr
                  key={d.id}
                  className={`border-b border-[#343B46]/50 ${
                    isCurrent ? 'bg-[#4C9EFF]/10' : 'hover:bg-[#17191E]/50'
                  }`}
                >
                  <td className="py-1.5 font-medium text-[#E6EAF0]">
                    {d.name} {isCurrent && <span className="text-[10px] text-[#4C9EFF]">(Active)</span>}
                  </td>
                  <td className="py-1.5 text-[#9BA5B3]">{d.pollutantTarget}</td>
                  <td className="py-1.5 text-right font-mono-tech text-[#26C6A0]">
                    {res.collectionEfficiency.toFixed(2)}%
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#E6EAF0]">
                    {res.outletConcentration} {res.outletUnit}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#4C9EFF]">
                    {res.pressureDropPa.toFixed(0)}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#E6EAF0]">
                    {res.energyConsumptionKw.toFixed(2)}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#E6A23C]">
                    ${res.operatingCostUsdHr.toFixed(2)}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#9BA5B3]">
                    ${res.capitalCostEstimateUsd.toLocaleString()}
                  </td>
                  <td className="py-1.5 text-right">
                    {!isCurrent && (
                      <button
                        onClick={() => selectDevice(d.id)}
                        className="px-2 py-0.5 rounded-sm bg-[#17191E] border border-[#343B46] hover:border-[#4C9EFF] text-[10px] text-[#4C9EFF] cursor-pointer"
                      >
                        Load 3D
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
