declare module 'plotly.js-dist-min' {
  import type { newPlot, purge, Plots } from 'plotly.js';
  const PlotlyDist: {
    newPlot: typeof newPlot;
    purge: typeof purge;
    Plots: typeof Plots;
  };
  export default PlotlyDist;
}
