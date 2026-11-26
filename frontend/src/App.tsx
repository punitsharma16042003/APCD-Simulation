import { useEffect } from 'react';
import { Topbar } from './components/Topbar/Topbar';
import { DeviceSidebar } from './components/Sidebar/DeviceSidebar';
import { Viewport3D } from './components/Viewport/Viewport3D';
import { ParameterPanel } from './components/ParameterPanel/ParameterPanel';
import { ResultsPanel } from './components/ResultsPanel/ResultsPanel';
import { AnalyticsView } from './components/Analytics/AnalyticsView';
import { ComparisonView } from './components/Analytics/ComparisonView';
import { OptimizationView } from './components/Analytics/OptimizationView';
import { EquationsReferenceView } from './components/Equations/EquationsReferenceView';
import { ReportsView } from './components/Reports/ReportsView';
import { ProjectModal } from './components/Reports/ProjectModal';
import { useProjectStore } from './state/projectStore';

export function App() {
  const { activeTab, checkBackendHealth } = useProjectStore();

  useEffect(() => {
    checkBackendHealth();
  }, [checkBackendHealth]);

  const showParameterPanel = activeTab === 'workbench' || activeTab === 'analytics';

  return (
    <div className="h-screen w-screen flex flex-col bg-[#17191E] text-[#E6EAF0] overflow-hidden">
      <Topbar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <DeviceSidebar />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {activeTab === 'workbench' && <Viewport3D />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'comparison' && <ComparisonView />}
          {activeTab === 'optimization' && <OptimizationView />}
          {activeTab === 'equations' && <EquationsReferenceView />}
          {activeTab === 'reports' && <ReportsView />}
        </main>

        {showParameterPanel && <ParameterPanel />}
      </div>

      <ResultsPanel />
      <ProjectModal />
    </div>
  );
}

export default App;
