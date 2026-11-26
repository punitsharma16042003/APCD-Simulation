import React, { useMemo, useState } from 'react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { runSensitivityAnalysis } from '../../simulation/simulationManager';
import { useProjectStore } from '../../state/projectStore';
import { PlotlyChart } from './PlotlyChart';

export const AnalyticsView: React.FC = () => {
  const { deviceId, params, result } = useProjectStore();
  const def = DEVICE_REGISTRY[deviceId];

  const sensitivitySeries = useMemo(
    () => runSensitivityAnalysis(deviceId, params, 15),
    [deviceId, params]
  );

  const [selectedSweepKey, setSelectedSweepKey] = useState<string>('');
  const activeSweep =
    sensitivitySeries.find((s) => s.parameterKey === selectedSweepKey) ?? sensitivitySeries[0];

  return (
    <div className="flex-1 overflow-y-auto p-4 bg-[#17191E] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#343B46] pb-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#E6EAF0]">
            Performance Analytics & Sensitivity Laboratory — {def.name}
          </h2>
          <p className="text-[11px] text-[#9BA5B3]">
            Live grade efficiency curve, multi-parameter sensitivity sweep, compliance verification & intermediate physics.
          </p>
        </div>
        <div className="text-[11px] font-mono-tech text-[#4C9EFF] bg-[#22262D] border border-[#343B46] px-2.5 py-1 rounded-sm">
          Active Eff: {result.collectionEfficiency.toFixed(2)}% | ΔP: {result.pressureDropPa.toFixed(0)} Pa
        </div>
      </div>

      {/* Top Row: Primary Device Performance Curve + Sensitivity Tornado */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
            {result.performanceCurve.title}
          </div>
          <PlotlyChart
            height={280}
            data={[
              {
                x: result.performanceCurve.points.map((p) => p.x),
                y: result.performanceCurve.points.map((p) => p.y),
                type: 'scatter',
                mode: 'lines+markers',
                name: 'Efficiency (%)',
                line: { color: '#26C6A0', width: 2.5 },
                marker: { color: '#4C9EFF', size: 6 },
              },
            ]}
            layout={{
              xaxis: {
                title: { text: result.performanceCurve.xLabel },
                type: result.performanceCurve.xLog ? 'log' : 'linear',
              },
              yaxis: {
                title: { text: result.performanceCurve.yLabel },
                range: [0, 102],
              },
            }}
          />
        </div>

        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
            Parameter Sensitivity Ranking (Efficiency Swing across Valid Range)
          </div>
          <PlotlyChart
            height={280}
            data={[
              {
                y: sensitivitySeries.slice(0, 8).map((s) => s.parameterLabel).reverse(),
                x: sensitivitySeries.slice(0, 8).map((s) => s.efficiencySwing).reverse(),
                type: 'bar',
                orientation: 'h',
                marker: {
                  color: sensitivitySeries
                    .slice(0, 8)
                    .map((_, idx) => (idx === 0 ? '#4C9EFF' : '#26C6A0'))
                    .reverse(),
                },
              },
            ]}
            layout={{
              margin: { l: 175, r: 24, t: 20, b: 42 },
              xaxis: { title: { text: 'Efficiency Swing (percentage points)' } },
              yaxis: { automargin: true },
            }}
          />
        </div>
      </div>

      {/* Middle Row: Interactive Parameter Sweep (Efficiency + Pressure Drop Tradeoff) */}
      {activeSweep && (
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0]">
                Single-Parameter Tradeoff Sweep (Efficiency vs Pressure Drop)
              </div>
              <div className="text-[11px] text-[#9BA5B3]">
                Sweeping <span className="text-[#4C9EFF] font-medium">{activeSweep.parameterLabel}</span> while holding other parameters at current design point.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#9BA5B3]">Inspect Parameter:</span>
              <select
                value={activeSweep.parameterKey}
                onChange={(e) => setSelectedSweepKey(e.target.value)}
                className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1 text-[11px] text-[#E6EAF0] outline-none"
              >
                {sensitivitySeries.map((s) => (
                  <option key={s.parameterKey} value={s.parameterKey}>
                    {s.parameterLabel} (Swing: {s.efficiencySwing.toFixed(1)}%)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <PlotlyChart
            height={290}
            data={[
              {
                x: activeSweep.points.map((p) => p.inputValue),
                y: activeSweep.points.map((p) => p.efficiency),
                type: 'scatter',
                mode: 'lines+markers',
                name: 'Efficiency (%)',
                line: { color: '#26C6A0', width: 2.5 },
                marker: { size: 5 },
              },
              {
                x: activeSweep.points.map((p) => p.inputValue),
                y: activeSweep.points.map((p) => p.pressureDropPa),
                type: 'scatter',
                mode: 'lines+markers',
                name: 'Pressure Drop (Pa)',
                yaxis: 'y2',
                line: { color: '#E6A23C', width: 2, dash: 'dot' },
                marker: { size: 5 },
              },
              {
                x: [activeSweep.baselineValue, activeSweep.baselineValue],
                y: [0, 100],
                type: 'scatter',
                mode: 'lines',
                name: 'Current Value',
                line: { color: '#4C9EFF', width: 1.5, dash: 'dash' },
              },
            ]}
            layout={{
              xaxis: {
                title: { text: `${activeSweep.parameterLabel} (${activeSweep.unit})` },
              },
              yaxis: {
                title: { text: 'Collection Efficiency (%)' },
                range: [0, 103],
              },
              yaxis2: {
                title: { text: 'Pressure Drop (Pa)', font: { color: '#E6A23C' } },
                tickfont: { color: '#E6A23C', size: 10 },
                overlaying: 'y',
                side: 'right',
                showgrid: false,
              },
              legend: { orientation: 'h', y: 1.13 },
            }}
          />
        </div>
      )}

      {/* Bottom Row: Compliance Matrix + Intermediate Calculated Physics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
            Environmental Compliance Evaluation
          </div>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                <th className="py-1.5">Standard / Target</th>
                <th className="py-1.5 text-right">Limit</th>
                <th className="py-1.5 text-right">Simulated</th>
                <th className="py-1.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {result.compliance.map((c, idx) => (
                <tr key={idx} className="border-b border-[#343B46]/50">
                  <td className="py-1.5 text-[#E6EAF0]">{c.standard}</td>
                  <td className="py-1.5 text-right font-mono-tech text-[#9BA5B3]">
                    {c.limit.toFixed(1)} {c.unit}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#E6EAF0]">
                    {c.actual.toFixed(1)} {c.unit}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech font-semibold">
                    <span
                      className={
                        c.status === 'PASS'
                          ? 'text-[#26C6A0]'
                          : c.status === 'MARGINAL'
                            ? 'text-[#E6A23C]'
                            : 'text-[#E45D62]'
                      }
                    >
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
            Intermediate Engineering Quantities & Costing
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {Object.entries(result.intermediateValues).map(([k, item]) => (
              <div
                key={k}
                className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 flex items-center justify-between gap-2"
              >
                <span className="text-[#9BA5B3] truncate">{item.label}</span>
                <span className="font-mono-tech font-semibold text-[#E6EAF0] shrink-0">
                  {item.value} <span className="text-[10px] text-[#9BA5B3]">{item.unit}</span>
                </span>
              </div>
            ))}
            <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[#9BA5B3]">Est. Capital Cost</span>
              <span className="font-mono-tech font-semibold text-[#4C9EFF]">
                ${result.capitalCostEstimateUsd.toLocaleString()}
              </span>
            </div>
            <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[#9BA5B3]">Annual OPEX (8,000h)</span>
              <span className="font-mono-tech font-semibold text-[#E6A23C]">
                ${result.annualOperatingCostUsdYr.toLocaleString()}/yr
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
