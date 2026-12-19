import React from 'react';
import {
  Camera,
  ScanSearch,
  CheckSquare,
  GitCompareArrows,
  FileBarChart2,
  Download,
  RotateCcw,
  Menu,
  CheckCircle2,
  Loader2,
  ChevronRight,
  SlidersHorizontal,
  Moon,
  Sun,
  Route,
} from 'lucide-react';

export const WORKFLOW_STEPS = [
  { id: 'capture', label: 'Capture', stepNum: 1, icon: Camera, desc: 'Upload or pick facility' },
  { id: 'analyze', label: 'Analyze', stepNum: 2, icon: ScanSearch, desc: 'Simulated AI extraction' },
  { id: 'verify', label: 'Verify', stepNum: 3, icon: CheckSquare, desc: 'Human confirm specs' },
  { id: 'match', label: 'Match', stepNum: 4, icon: GitCompareArrows, desc: 'Deterministic check' },
  { id: 'simulate', label: 'Simulate', stepNum: 5, icon: Route, desc: 'Connected route playback' },
  { id: 'report', label: 'Report', stepNum: 6, icon: FileBarChart2, desc: 'Readiness & retrofits' },
];

export function Header({
  activeStage,
  onSelectStage,
  projectName,
  projectSubtitle,
  saveStatus,
  onExportReport,
  onReset,
  onToggleMobileMenu,
  onToggleMobileInspector,
  showInspectorToggle = false,
  workspaceView = 'workflow',
  theme = 'light',
  onToggleTheme,
  onShowLanding,
}) {
  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2 shrink-0 z-30">
      {/* Left: Brand Identity */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onShowLanding ? onShowLanding() : onSelectStage('capture')}
          className="flex items-center gap-2.5 text-left group min-w-0"
          title="Robot Deployment Readiness — Home"
          aria-label="Return to landing page"
        >
          {/* Original geometric spatial-robotics logo mark */}
          <div className="w-9 h-9 rounded-xl bg-[#0F172A] flex items-center justify-center shrink-0 shadow-xs relative overflow-hidden">
            <svg viewBox="0 0 36 36" className="w-6 h-6" aria-hidden="true">
              {/* Architectural corner ticks */}
              <path d="M5 12V5h7M24 5h7v7M31 24v7h-7M12 31H5v-7" fill="none" stroke="#60A5FA" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              {/* Spatial clearance grid / robot node */}
              <rect x="11" y="11" width="14" height="14" rx="3.5" fill="#2563EB" fillOpacity="0.22" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="18" cy="18" r="2.8" fill="#10B981" />
              <path d="M18 11v2.5M18 22.5V25M11 18h2.5M22.5 18H25" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
          <div className="hidden sm:flex flex-col min-w-0">
            <span className="text-[13px] font-semibold tracking-[-0.015em] text-[#0F172A] leading-tight truncate max-w-[205px] xl:max-w-[280px]">
              Robot Deployment Readiness
            </span>
            <span className="text-[10.5px] font-medium text-[#64748B] leading-tight truncate">
              Spatial Compatibility · Phase 2
            </span>
          </div>
        </button>

        {/* Active project breadcrumb on wide screens */}
        <div className="hidden 2xl:flex items-center gap-2 ml-2 pl-3 border-l border-[#E2E8F0]">
          <div className="flex flex-col">
            <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
              Active Facility
            </span>
            <span className="text-[12px] font-semibold text-[#0F172A] leading-tight">
              {projectName}
              {projectSubtitle ? (
                <span className="text-[#64748B] font-normal"> · {projectSubtitle}</span>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      {/* Center: 5-Step Workflow Navigation */}
      <nav
        className="hidden md:flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-1 gap-0.5"
        aria-label="Assessment workflow stages"
      >
        {WORKFLOW_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isActive = workspaceView === 'workflow' && activeStage === step.id;
          const activeIdx = WORKFLOW_STEPS.findIndex((s) => s.id === activeStage);
          const isCompleted = workspaceView === 'workflow' && idx < activeIdx;

          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                onClick={() => onSelectStage(step.id)}
                title={`${step.stepNum}. ${step.label} — ${step.desc}`}
                className={`flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-[#2563EB] shadow-xs border border-[#E2E8F0]'
                    : isCompleted
                      ? 'text-[#0F172A] hover:bg-white/70 border border-transparent'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-white/60 border border-transparent'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] font-mono-tech font-semibold flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-[#2563EB] text-white'
                      : isCompleted
                        ? 'bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]'
                        : 'bg-[#E2E8F0]/80 text-[#64748B]'
                  }`}
                >
                  {step.stepNum}
                </span>
                <Icon className="w-3.5 h-3.5 hidden xl:inline shrink-0" strokeWidth={2} />
                <span>{step.label}</span>
              </button>
              {idx < WORKFLOW_STEPS.length - 1 && (
                <ChevronRight className="w-3 h-3 text-[#CBD5E1] shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </nav>

      {/* Right: Save Status + Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Save Status Indicator */}
        <div
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${
            saveStatus === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
          }`}
          title={
            saveStatus === 'error'
              ? 'Last change could not be saved to the backend database'
              : 'Connected to FastAPI + SQLite persistent backend'
          }
        >
          {saveStatus === 'saving' ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-[#2563EB]" />
              <span>Saving…</span>
            </>
          ) : saveStatus === 'error' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
              <span className="hidden xl:inline">Save failed</span>
              <span className="xl:hidden">Error</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
              <span className="hidden xl:inline">DB Synced</span>
              <span className="xl:hidden">Synced</span>
            </>
          )}
        </div>

        {showInspectorToggle && (
          <button
            type="button"
            onClick={onToggleMobileInspector}
            className="xl:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors"
            title="Toggle feature inspector"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
            <span className="hidden sm:inline">Inspector</span>
          </button>
        )}

        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#2563EB] transition-all duration-200"
            title={theme === 'dark' ? 'Switch to Light CAD theme' : 'Switch to Blueprint Dark theme'}
            aria-label={theme === 'dark' ? 'Switch to Light CAD theme' : 'Switch to Blueprint Dark theme'}
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[#F59E0B]" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        )}

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#0F172A] hover:border-[#CBD5E1] transition-colors"
          title="Reset workspace to initial demonstration state"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={onExportReport}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors shadow-xs"
          title="Export assessment readiness report as JSON"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export Report</span>
        </button>
      </div>
    </header>
  );
}

/**
 * Compact mobile step strip displayed below header on < md screens.
 */
export function MobileWorkflowStrip({ activeStage, onSelectStage, workspaceView }) {
  return (
    <div className="md:hidden bg-white border-b border-[#E2E8F0] px-2 py-1.5 overflow-x-auto no-print shrink-0">
      <div className="flex items-center gap-1 min-w-max">
        {WORKFLOW_STEPS.map((step) => {
          const isActive = workspaceView === 'workflow' && activeStage === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStage(step.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                  : 'text-[#64748B] hover:bg-[#F1F5F9] border border-transparent'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-mono-tech font-semibold flex items-center justify-center ${
                  isActive ? 'bg-[#2563EB] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                }`}
              >
                {step.stepNum}
              </span>
              {step.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
