import React from 'react';
import {
  LayoutDashboard,
  FolderKanban,
  PlusCircle,
  Building2,
  Warehouse,
  Play,
  X,
  ChevronRight,
  Info,
} from 'lucide-react';
import { RobotCard } from './RobotCard';

export function Sidebar({
  facilities,
  activeFacilityId,
  onSelectFacility,
  robots,
  selectedRobotIds,
  onToggleRobot,
  onRunMatchCheck,
  workspaceView,
  onSelectWorkspaceView,
  evaluationByRobot = null,
  mobileOpen = false,
  onCloseMobile,
}) {
  const facilityList = Object.values(facilities);

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'new-assessment', label: 'New Assessment', icon: PlusCircle },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      {/* Mobile close header */}
      <div className="flex lg:hidden items-center justify-between px-4 py-3 border-b border-[#E2E8F0]">
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
          Navigation
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
        {/* WORKSPACE */}
        <section>
          <h2 className="px-2 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#94A3B8] mb-2">
            Workspace
          </h2>
          <div className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = workspaceView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectWorkspaceView(item.id);
                    onCloseMobile?.();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`w-4 h-4 ${isActive ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`}
                      strokeWidth={2}
                    />
                    {item.label}
                  </span>
                  {isActive && <ChevronRight className="w-3.5 h-3.5 text-[#2563EB]" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* CURRENT PROJECT */}
        <section className="pt-4 border-t border-[#E2E8F0]">
          <h2 className="px-2 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#94A3B8] mb-2">
            Current Project
          </h2>
          <div className="space-y-1.5">
            {facilityList.map((fac) => {
              const isActive = fac.id === activeFacilityId;
              const FacIcon = fac.id.includes('warehouse') ? Warehouse : Building2;
              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => {
                    onSelectFacility(fac.id);
                    onCloseMobile?.();
                  }}
                  className={`w-full flex items-start gap-2.5 px-2.5 py-2.5 rounded-xl border text-left transition-all ${
                    isActive
                      ? 'bg-[#F8FAFC] border-[#CBD5E1] shadow-xs'
                      : 'bg-white border-transparent hover:bg-[#F8FAFC] hover:border-[#E2E8F0]'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isActive ? 'bg-[#0F172A] text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    <FacIcon className="w-3.5 h-3.5" strokeWidth={2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[12.5px] font-semibold leading-tight truncate ${
                        isActive ? 'text-[#0F172A]' : 'text-[#475569]'
                      }`}
                    >
                      {fac.name}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate mt-0.5">{fac.subtitle}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-mono-tech text-[10px] text-[#94A3B8]">
                        {fac.features.length} features
                      </span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#2563EB]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                          Active
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ROBOT PROFILES */}
        <section className="pt-4 border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between px-2 mb-2.5">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#94A3B8]">
              Robot Profiles
            </h2>
            <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
              {selectedRobotIds.length}/{robots.length}
            </span>
          </div>

          <div className="space-y-2">
            {robots.map((robot) => (
              <RobotCard
                key={robot.id}
                robot={robot}
                selected={selectedRobotIds.includes(robot.id)}
                onToggle={onToggleRobot}
                compact
                matchSummary={
                  selectedRobotIds.includes(robot.id) ? evaluationByRobot?.[robot.id] : null
                }
              />
            ))}
          </div>
        </section>
      </div>

      {/* Prominent Bottom Action */}
      <div className="p-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC]/70 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onRunMatchCheck();
            onCloseMobile?.();
          }}
          disabled={selectedRobotIds.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#CBD5E1] disabled:cursor-not-allowed transition-colors shadow-sm"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Run Match Check</span>
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-[#64748B]">
          <Info className="w-3 h-3 text-[#94A3B8] shrink-0" />
          <span>SQLite API connected · Demo rules</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent 260px sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 h-full overflow-hidden no-print">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[1px] animate-fade-in"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full z-50 shadow-floating animate-fade-in">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
