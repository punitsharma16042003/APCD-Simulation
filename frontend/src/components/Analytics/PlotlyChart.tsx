import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';
import type * as PlotlyTypes from 'plotly.js';

interface PlotlyChartProps {
  data: Partial<PlotlyTypes.PlotData>[];
  layout?: Partial<PlotlyTypes.Layout>;
  height?: number;
}

export const PlotlyChart: React.FC<PlotlyChartProps> = ({ data, layout, height = 300 }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mergedLayout: Partial<PlotlyTypes.Layout> = {
      paper_bgcolor: '#22262D',
      plot_bgcolor: '#1B2028',
      font: { color: '#E6EAF0', family: 'Inter, sans-serif', size: 11 },
      margin: { l: 55, r: 50, t: 38, b: 46 },
      height,
      xaxis: {
        gridcolor: '#343B46',
        zerolinecolor: '#343B46',
        tickfont: { color: '#9BA5B3', size: 10 },
        title: { font: { color: '#9BA5B3', size: 11 } },
        ...(layout?.xaxis ?? {}),
      },
      yaxis: {
        gridcolor: '#343B46',
        zerolinecolor: '#343B46',
        tickfont: { color: '#9BA5B3', size: 10 },
        title: { font: { color: '#9BA5B3', size: 11 } },
        ...(layout?.yaxis ?? {}),
      },
      ...(layout ?? {}),
    };

    // Re-apply axis styling safely if layout overrides xaxis/yaxis
    mergedLayout.xaxis = {
      gridcolor: '#343B46',
      zerolinecolor: '#343B46',
      tickfont: { color: '#9BA5B3', size: 10 },
      ...layout?.xaxis,
    };
    mergedLayout.yaxis = {
      gridcolor: '#343B46',
      zerolinecolor: '#343B46',
      tickfont: { color: '#9BA5B3', size: 10 },
      ...layout?.yaxis,
    };

    Plotly.newPlot(el, data as PlotlyTypes.Data[], mergedLayout, {
      responsive: true,
      displayModeBar: false,
    });

    const handleResize = () => {
      if (containerRef.current) {
        Plotly.Plots.resize(containerRef.current);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (el) Plotly.purge(el);
    };
  }, [data, layout, height]);

  return <div ref={containerRef} className="w-full" />;
};
