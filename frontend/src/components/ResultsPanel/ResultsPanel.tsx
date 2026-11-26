import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Droplets, Gauge, Zap } from 'lucide-react';
import { useProjectStore } from '../../state/projectStore';

export const ResultsPanel: React.FC = () => {
  const { result, baseline } = useProjectStore();
  const sameDeviceBaseline = baseline.deviceId === result.deviceId ? baseline.result : null;

  const deltaEff = sameDeviceBaseline
    ? result.collectionEfficiency - sameDeviceBaseline.collectionEfficiency
    : 0;
  const deltaDp = sameDeviceBaseline
    ? result.pressureDropPa - sameDeviceBaseline.pressureDropPa
    : 0;

  const primaryCompliance = result.compliance[0];
  const compColor =
    primaryCompliance?.status === 'PASS'
      ? 'text-[#26C6A0] border-[#26C6A0]/50 bg-[#26C6A0]/12'
      : primaryCompliance?.status === 'MARGINAL'
        ? 'text-[#E6A23C] border-[#E6A23C]/50 bg-[#E6A23C]/12'
        : 'text-[#E45D62] border-[#E45D62]/50 bg-[#E45D62]/12';

  return (
    <section className="no-print bg-[#22262D] border-t border-[#343B46] px-3 py-2 shrink-0">
      {/* Warning Strip (if any) */}
      {result.warnings.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {result.warnings.map((w, idx) => (
            <div
              key={idx}
              className={`px-2 py-1 rounded-sm border text-[11px] flex items-center gap-1.5 ${
                w.severity === 'error'
                  ? 'bg-[#E45D62]/12 border-[#E45D62]/60 text-[#E45D62]'
                  : 'bg-[#E6A23C]/12 border-[#E6A23C]/60 text-[#E6A23C]'
              }`}
            >
              {w.severity === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {/* 1. Efficiency */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3]">Efficiency</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[15px] font-bold font-mono-tech text-[#26C6A0]">
              {result.collectionEfficiency.toFixed(2)}%
            </span>
            {sameDeviceBaseline && Math.abs(deltaEff) > 0.01 && (
              <span
                className={`text-[10px] font-mono-tech ${
                  deltaEff > 0 ? 'text-[#26C6A0]' : 'text-[#E45D62]'
                }`}
              >
                {deltaEff > 0 ? '+' : ''}
                {deltaEff.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        {/* 2. Outlet Concentration + Compliance */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[9px] uppercase tracking-wider text-[#9BA5B3]">Outlet Conc.</span>
            {primaryCompliance && (
              <span className={`text-[9px] px-1 rounded-xs border font-mono-tech ${compColor}`}>
                {primaryCompliance.status}
              </span>
            )}
          </div>
          <div className="text-[14px] font-semibold font-mono-tech text-[#E6EAF0]">
            {result.outletConcentration}{' '}
            <span className="text-[10px] text-[#9BA5B3] font-normal">{result.outletUnit}</span>
          </div>
        </div>

        {/* 3. Removal Rate */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3]">Removal Rate</div>
          <div className="text-[14px] font-semibold font-mono-tech text-[#E6EAF0]">
            {result.removalRateKgHr.toFixed(2)}{' '}
            <span className="text-[10px] text-[#9BA5B3] font-normal">kg/hr</span>
          </div>
        </div>

        {/* 4. Pressure Drop */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3] flex items-center gap-1">
            <Gauge className="w-3 h-3 text-[#4C9EFF]" />
            Pressure Drop
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[14px] font-semibold font-mono-tech text-[#4C9EFF]">
              {result.pressureDropPa.toFixed(0)} Pa
            </span>
            {sameDeviceBaseline && Math.abs(deltaDp) > 1 && (
              <span
                className={`text-[10px] font-mono-tech ${
                  deltaDp < 0 ? 'text-[#26C6A0]' : 'text-[#E6A23C]'
                }`}
              >
                {deltaDp > 0 ? '+' : ''}
                {deltaDp.toFixed(0)}
              </span>
            )}
          </div>
        </div>

        {/* 5. Energy Consumption */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3] flex items-center gap-1">
            <Zap className="w-3 h-3 text-[#E6A23C]" />
            Power
          </div>
          <div className="text-[14px] font-semibold font-mono-tech text-[#E6EAF0]">
            {result.energyConsumptionKw.toFixed(2)}{' '}
            <span className="text-[10px] text-[#9BA5B3] font-normal">kW</span>
          </div>
        </div>

        {/* 6. Water Consumption */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3] flex items-center gap-1">
            <Droplets className="w-3 h-3 text-[#38BDF8]" />
            Water Rate
          </div>
          <div className="text-[14px] font-semibold font-mono-tech text-[#E6EAF0]">
            {result.waterConsumptionM3Hr > 0
              ? `${result.waterConsumptionM3Hr.toFixed(2)} m³/hr`
              : '0 (Dry)'}
          </div>
        </div>

        {/* 7. Operating Cost */}
        <div className="bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3]">Operating Cost</div>
          <div className="text-[14px] font-semibold font-mono-tech text-[#E6EAF0]">
            ${result.operatingCostUsdHr.toFixed(2)}
            <span className="text-[10px] text-[#9BA5B3] font-normal">/hr</span>
          </div>
        </div>

        {/* 8. Device-Specific Key Metric */}
        <div className="bg-[#17191E] border border-[#4C9EFF]/40 rounded-sm px-2.5 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-[#4C9EFF] truncate flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            {result.specificMetric.label}
          </div>
          <div className="text-[14px] font-semibold font-mono-tech text-[#E6EAF0]">
            {result.specificMetric.value}{' '}
            <span className="text-[10px] text-[#9BA5B3] font-normal">
              {result.specificMetric.unit}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
