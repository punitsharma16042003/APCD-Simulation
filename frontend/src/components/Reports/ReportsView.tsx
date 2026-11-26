import React from 'react';
import { Download, FileJson, Printer } from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { useProjectStore } from '../../state/projectStore';

export const ReportsView: React.FC = () => {
  const { deviceId, params, result, baseline } = useProjectStore();
  const def = DEVICE_REGISTRY[deviceId];
  const sameBaseline = baseline.deviceId === deviceId ? baseline : null;

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadJson = () => {
    const payload = {
      application: 'APCD LAB — Industrial Air Pollution Simulation Studio',
      generatedAt: new Date().toISOString(),
      device: {
        id: def.id,
        name: def.name,
        category: def.category,
        pollutantTarget: def.pollutantTarget,
      },
      inputs: params,
      results: result,
      baselineComparison: sameBaseline
        ? {
            baselineName: sameBaseline.name,
            baselineParams: sameBaseline.params,
            baselineResults: sameBaseline.result,
          }
        : null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apcd-lab-${deviceId}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const rows = [
      ['Section', 'Parameter / Metric', 'Value', 'Unit'],
      ['Device', 'Equipment Type', def.name, '-'],
      ...def.parameters.map((p) => ['Input', p.label, String(params[p.key] ?? p.defaultValue), p.unit]),
      ['Result', 'Collection / Removal Efficiency', String(result.collectionEfficiency), '%'],
      ['Result', 'Outlet Concentration', String(result.outletConcentration), result.outletUnit],
      ['Result', 'Pollutant Removal Rate', String(result.removalRateKgHr), 'kg/hr'],
      ['Result', 'Pressure Drop', String(result.pressureDropPa), 'Pa'],
      ['Result', 'Energy Consumption', String(result.energyConsumptionKw), 'kW'],
      ['Result', 'Water Consumption', String(result.waterConsumptionM3Hr), 'm3/hr'],
      ['Result', 'Operating Cost', String(result.operatingCostUsdHr), '$/hr'],
      ['Result', result.specificMetric.label, String(result.specificMetric.value), result.specificMetric.unit],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apcd-lab-${deviceId}-calculations.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 bg-[#17191E] space-y-4">
      {/* Action Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#343B46] pb-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#E6EAF0]">
            Engineering Calculation Sheet & Export Report
          </h2>
          <p className="text-[11px] text-[#9BA5B3]">
            Export full design specifications, simulation outputs, baseline deltas, performance curve data & methodology.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrintPdf}
            className="px-3 py-1.5 rounded-sm bg-[#4C9EFF] hover:bg-[#62AAFF] text-[#17191E] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Export PDF / Print
          </button>
          <button
            onClick={handleDownloadCsv}
            className="px-3 py-1.5 rounded-sm bg-[#22262D] border border-[#343B46] hover:border-[#26C6A0] text-[#E6EAF0] text-[11px] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#26C6A0]" />
            Export CSV
          </button>
          <button
            onClick={handleDownloadJson}
            className="px-3 py-1.5 rounded-sm bg-[#22262D] border border-[#343B46] hover:border-[#4C9EFF] text-[#E6EAF0] text-[11px] flex items-center gap-1.5 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-[#4C9EFF]" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Printable Engineering Report Sheet */}
      <div className="print-only-container max-w-5xl mx-auto bg-[#22262D] border border-[#343B46] rounded-sm p-6 space-y-5 text-[12px]">
        <div className="border-b border-[#343B46] pb-3 flex items-start justify-between">
          <div>
            <div className="text-[10px] font-mono-tech uppercase tracking-widest text-[#4C9EFF]">
              APCD LAB · Engineering Simulation Report
            </div>
            <h1 className="text-lg font-bold text-[#E6EAF0] mt-0.5">{def.name}</h1>
            <p className="text-[11px] text-[#9BA5B3] mt-0.5">{def.description}</p>
          </div>
          <div className="text-right text-[10px] font-mono-tech text-[#9BA5B3]">
            <div>Generated: {new Date(result.timestamp).toLocaleString()}</div>
            <div>Category: {def.category.toUpperCase()}</div>
            <div>{result.simulationLevel}</div>
          </div>
        </div>

        {/* Summary KPI Grid */}
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4C9EFF] mb-2">
            1. Executive Simulation Results
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              ['Collection Efficiency', `${result.collectionEfficiency.toFixed(2)} %`],
              ['Outlet Concentration', `${result.outletConcentration} ${result.outletUnit}`],
              ['Pollutant Removal Rate', `${result.removalRateKgHr.toFixed(2)} kg/hr`],
              ['Pressure Drop (ΔP)', `${result.pressureDropPa.toFixed(1)} Pa`],
              ['Power Consumption', `${result.energyConsumptionKw.toFixed(2)} kW`],
              ['Water Consumption', `${result.waterConsumptionM3Hr.toFixed(2)} m³/hr`],
              ['Hourly OPEX', `$${result.operatingCostUsdHr.toFixed(2)} /hr`],
              [result.specificMetric.label, `${result.specificMetric.value} ${result.specificMetric.unit}`],
            ].map(([k, v]) => (
              <div key={k} className="bg-[#17191E] border border-[#343B46] rounded-sm p-2">
                <div className="text-[10px] text-[#9BA5B3] uppercase">{k}</div>
                <div className="text-[13px] font-bold font-mono-tech text-[#E6EAF0]">{v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Input Parameters & Intermediate Results */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4C9EFF] mb-2">
              2. Design & Operating Input Parameters
            </h3>
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                  <th className="py-1">Parameter</th>
                  <th className="py-1 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {def.parameters.map((p) => (
                  <tr key={p.key} className="border-b border-[#343B46]/40">
                    <td className="py-1 text-[#E6EAF0]">{p.label}</td>
                    <td className="py-1 text-right font-mono-tech text-[#E6EAF0]">
                      {params[p.key] ?? p.defaultValue} {p.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4C9EFF] mb-2">
              3. Intermediate Quantities & Compliance
            </h3>
            <table className="w-full text-[11px] border-collapse mb-3">
              <tbody>
                {Object.entries(result.intermediateValues).map(([k, v]) => (
                  <tr key={k} className="border-b border-[#343B46]/40">
                    <td className="py-1 text-[#9BA5B3]">{v.label}</td>
                    <td className="py-1 text-right font-mono-tech text-[#E6EAF0]">
                      {v.value} {v.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                  <th className="py-1">Standard</th>
                  <th className="py-1 text-right">Limit</th>
                  <th className="py-1 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {result.compliance.map((c, idx) => (
                  <tr key={idx} className="border-b border-[#343B46]/40">
                    <td className="py-1 text-[#E6EAF0]">{c.standard}</td>
                    <td className="py-1 text-right font-mono-tech text-[#9BA5B3]">
                      {c.limit} {c.unit}
                    </td>
                    <td className="py-1 text-right font-mono-tech font-bold">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Baseline Comparison */}
        {sameBaseline && (
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4C9EFF] mb-2">
              4. Baseline vs Modified Comparison ({sameBaseline.name})
            </h3>
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                  <th className="py-1">Metric</th>
                  <th className="py-1 text-right">Baseline</th>
                  <th className="py-1 text-right">Current Design</th>
                  <th className="py-1 text-right">Delta</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Efficiency (%)', sameBaseline.result.collectionEfficiency, result.collectionEfficiency],
                  [`Outlet (${result.outletUnit})`, sameBaseline.result.outletConcentration, result.outletConcentration],
                  ['Pressure Drop (Pa)', sameBaseline.result.pressureDropPa, result.pressureDropPa],
                  ['Power (kW)', sameBaseline.result.energyConsumptionKw, result.energyConsumptionKw],
                  ['Operating Cost ($/hr)', sameBaseline.result.operatingCostUsdHr, result.operatingCostUsdHr],
                ].map(([lbl, b, m]) => {
                  const diff = Number(m) - Number(b);
                  return (
                    <tr key={String(lbl)} className="border-b border-[#343B46]/40">
                      <td className="py-1 text-[#E6EAF0]">{lbl}</td>
                      <td className="py-1 text-right font-mono-tech text-[#9BA5B3]">
                        {Number(b).toFixed(2)}
                      </td>
                      <td className="py-1 text-right font-mono-tech text-[#E6EAF0]">
                        {Number(m).toFixed(2)}
                      </td>
                      <td className="py-1 text-right font-mono-tech">
                        {diff >= 0 ? '+' : ''}
                        {diff.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Methodology & Assumptions */}
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4C9EFF] mb-2">
            5. Engineering Equations & Assumptions
          </h3>
          <div className="space-y-1.5 text-[11px] text-[#9BA5B3]">
            {def.equations.map((eq, i) => (
              <div key={i}>
                <span className="text-[#E6EAF0] font-medium">{eq.name}:</span>{' '}
                <span className="font-mono-tech text-[#26C6A0]">{eq.formula}</span>
              </div>
            ))}
            <div className="pt-1">
              <span className="text-[#E6EAF0] font-medium">Assumptions:</span>{' '}
              {def.assumptions.join(' · ')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
