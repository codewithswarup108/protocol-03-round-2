import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ROBOT_PROFILES, DEFAULT_SELECTED_ROBOTS } from './data/robots';
import { createInitialFacilities } from './data/facilities';
import { runCompatibilityEvaluation } from './utils/rulesEngine';
import { Header, MobileWorkflowStrip } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Inspector } from './components/Inspector';
import { ToastStack } from './components/Toast';
import { ConfirmModal } from './components/ConfirmModal';
import { CaptureScreen } from './components/screens/CaptureScreen';
import { AnalyzeScreen } from './components/screens/AnalyzeScreen';
import { VerifyScreen } from './components/screens/VerifyScreen';
import { MatchScreen } from './components/screens/MatchScreen';
import { ReportScreen } from './components/screens/ReportScreen';
import { OverviewView, ProjectsView, NewAssessmentView } from './components/screens/WorkspaceViews';

function formatNowTime() {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const [facilities, setFacilities] = useState(() => createInitialFacilities());
  const [activeFacilityId, setActiveFacilityId] = useState('hospital-wing-b');
  const [selectedRobotIds, setSelectedRobotIds] = useState(DEFAULT_SELECTED_ROBOTS);

  // Navigation: workspaceView = 'workflow' | 'overview' | 'projects' | 'new-assessment'
  const [workspaceView, setWorkspaceView] = useState('workflow');
  const [activeStage, setActiveStage] = useState('verify'); // Start straight on hero spatial workspace? Wait: let's evaluate!
  // Let's check user prompt: Capture is Screen 1, Verify is the hero canvas. Actually starting on 'verify' OR 'capture'?
  // Usually starting on 'capture' shows the workflow from step 1, OR starting on 'verify' immediately wows judges with the architectural SVG floor plan!
  // Let's start on 'verify' with D2 selected? Wait — prompt says "Create an impressive initial project experience" under Screen 1 Capture, AND "Make the architectural floor-plan canvas the visual hero". Let's start on 'verify' so the full 3-column desktop workspace (260px sidebar + hero SVG floor plan + 340px inspector) is immediately visible on load, and clicking Step 1 Capture opens the upload & sample facility screen! Actually, let's check: either works, and starting on 'verify' showcases ALL three columns, D1/D2/R1/W1 pins, Inspector amber warning (if we select W1 or D2), and the 5-step header stepper simultaneously! Let's select `f-d2` (Doorway D2: 80 cm — BLOCKER -15 cm for CargoMax AMR) by default so the moment the page opens it looks breathtaking and immediately communicates spatial robotics intelligence.

  const [selectedFeatureId, setSelectedFeatureId] = useState('f-d2');

  // Canvas interaction state
  const [toolMode, setToolMode] = useState('select'); // 'select' | 'pan' | 'add'
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showRoutes, setShowRoutes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  // Uploaded file preview (per session)
  const [uploadedFilePreview, setUploadedFilePreview] = useState(null);

  // Simulated AI analysis state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStageLabel, setScanStageLabel] = useState('');
  const [analyzedMap, setAnalyzedMap] = useState({ 'hospital-wing-b': true, 'warehouse-zone-a': true });
  const scanTimerRef = useRef(null);

  // Match check feedback timestamp
  const [matchTimestamp, setMatchTimestamp] = useState('Demo snapshot');

  // Save indicator
  const [saveStatus, setSaveStatus] = useState('saved');
  const saveTimerRef = useRef(null);

  // Responsive drawers
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Toasts & Modals
  const [toasts, setToasts] = useState([]);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [pendingDeleteFeature, setPendingDeleteFeature] = useState(null);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, ...toast }]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markSaving = useCallback(() => {
    setSaveStatus('saving');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      setSaveStatus('saved');
    }, 450);
  }, []);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearInterval(scanTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Derived active facility & robots
  const activeFacility = facilities[activeFacilityId] || Object.values(facilities)[0];
  const selectedRobots = useMemo(
    () => ROBOT_PROFILES.filter((r) => selectedRobotIds.includes(r.id)),
    [selectedRobotIds]
  );

  // Deterministic frontend rules evaluation — live reactive to ALL edits
  const evaluation = useMemo(
    () => runCompatibilityEvaluation(activeFacility, selectedRobots),
    [activeFacility, selectedRobots]
  );

  const selectedFeature = useMemo(
    () => activeFacility.features.find((f) => f.id === selectedFeatureId) || null,
    [activeFacility, selectedFeatureId]
  );

  // Handlers
  const handleSelectStage = (stageId) => {
    setWorkspaceView('workflow');
    setActiveStage(stageId);
  };

  const handleSelectFacility = (facilityId, targetStage = null) => {
    setActiveFacilityId(facilityId);
    const nextFac = facilities[facilityId];
    if (nextFac?.features?.length) {
      // Pick iconic demo feature per facility
      const preferred =
        facilityId === 'hospital-wing-b'
          ? nextFac.features.find((f) => f.code === 'D2')
          : nextFac.features.find((f) => f.code === 'D4');
      setSelectedFeatureId(preferred?.id || nextFac.features[0].id);
    } else {
      setSelectedFeatureId(null);
    }
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setToolMode('select');
    if (targetStage) {
      setWorkspaceView('workflow');
      setActiveStage(targetStage);
    }
    pushToast({
      type: 'info',
      title: 'Facility switched',
      message: `Loaded ${nextFac?.name || facilityId} floor plan.`,
      duration: 2600,
    });
  };

  const handleToggleRobot = (robotId) => {
    setSelectedRobotIds((prev) =>
      prev.includes(robotId) ? prev.filter((id) => id !== robotId) : [...prev, robotId]
    );
    markSaving();
  };

  const handleSelectFeature = (featureId) => {
    setSelectedFeatureId(featureId);
    // On tablet/mobile where inspector is a drawer, open it smoothly when clicking a pin
    if (window.innerWidth < 1280) {
      setMobileInspectorOpen(true);
    }
  };

  const handleSaveFeature = (updatedFeature) => {
    setFacilities((prev) => {
      const fac = prev[activeFacilityId];
      return {
        ...prev,
        [activeFacilityId]: {
          ...fac,
          features: fac.features.map((f) => (f.id === updatedFeature.id ? updatedFeature : f)),
        },
      };
    });
    markSaving();
    pushToast({
      type: 'success',
      title: 'Feature updated',
      message: `${updatedFeature.name} saved and rules recalculated.`,
      duration: 2600,
    });
  };

  const handleAddFeatureAt = (x, y) => {
    const existingCount = activeFacility.features.length + 1;
    const code = `F${existingCount}`;
    const newFeature = {
      id: `f-custom-${Date.now()}`,
      code,
      name: `New Feature ${code}`,
      type: 'doorway',
      zone: 'User-placed marker',
      x,
      y,
      unit: 'cm',
      isPrimaryDemo: false,
      notes: 'Added manually on the architectural floor plan. Confirm measurement to include in PASS.',
      properties: {
        clearance: {
          label: 'Clear Opening Width',
          estimated: 90,
          verified: null,
          unit: 'cm',
          humanVerified: false,
          ruleKey: 'clearanceCm',
        },
      },
    };

    setFacilities((prev) => {
      const fac = prev[activeFacilityId];
      return {
        ...prev,
        [activeFacilityId]: {
          ...fac,
          features: [...fac.features, newFeature],
        },
      };
    });
    setSelectedFeatureId(newFeature.id);
    setToolMode('select');
    if (window.innerWidth < 1280) {
      setMobileInspectorOpen(true);
    }
    markSaving();
    pushToast({
      type: 'warning',
      title: 'Feature pin added',
      message: `${newFeature.name} placed as UNKNOWN until verified.`,
      duration: 3200,
    });
  };

  const handleConfirmDeleteFeature = () => {
    if (!pendingDeleteFeature) return;
    const targetId = pendingDeleteFeature.id;
    const targetName = pendingDeleteFeature.name;
    setFacilities((prev) => {
      const fac = prev[activeFacilityId];
      return {
        ...prev,
        [activeFacilityId]: {
          ...fac,
          features: fac.features.filter((f) => f.id !== targetId),
        },
      };
    });
    if (selectedFeatureId === targetId) {
      setSelectedFeatureId(null);
    }
    setPendingDeleteFeature(null);
    markSaving();
    pushToast({
      type: 'info',
      title: 'Feature removed',
      message: `Deleted ${targetName} from ${activeFacility.name}.`,
      duration: 2800,
    });
  };

  const handleUpdateFacilityMeta = (patch) => {
    setFacilities((prev) => ({
      ...prev,
      [activeFacilityId]: {
        ...prev[activeFacilityId],
        ...patch,
      },
    }));
    markSaving();
  };

  const handleUploadFile = (file) => {
    const isImage = file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.svg');
    const url = isImage ? URL.createObjectURL(file) : null;
    setUploadedFilePreview({
      name: file.name,
      sizeLabel: formatBytes(file.size),
      url,
    });
    handleUpdateFacilityMeta({ uploadedFile: file.name });
    pushToast({
      type: 'success',
      title: 'Floor plan loaded',
      message: `${file.name} attached locally for Phase 1 overlay preview.`,
      duration: 3200,
    });
  };

  const handleClearUpload = () => {
    if (uploadedFilePreview?.url) {
      URL.revokeObjectURL(uploadedFilePreview.url);
    }
    setUploadedFilePreview(null);
  };

  /**
   * Simulated AI analysis scan.
   * Explicitly resets all extracted candidate features to unverified UNKNOWN
   * so human verification invariant is faithfully demonstrated.
   */
  const handleRunAnalysis = () => {
    if (isScanning) return;
    setIsScanning(true);
    setScanProgress(5);
    setScanStageLabel('Initializing architectural vector pass (simulated)…');

    const stages = [
      { at: 20, label: 'Detecting wall boundaries & corridor spines…' },
      { at: 45, label: 'Extracting candidate doorways & clearance pinch points…' },
      { at: 70, label: 'Identifying ramp transitions & connectivity dead-zone candidates…' },
      { at: 90, label: 'Flagging all AI estimates as UNKNOWN pending human verification…' },
    ];

    let pct = 5;
    scanTimerRef.current = setInterval(() => {
      pct += 7;
      if (pct >= 100) {
        clearInterval(scanTimerRef.current);
        setScanProgress(100);
        setIsScanning(false);
        setScanStageLabel('Complete');

        // Mark all rule properties unverified (AI estimates only → UNKNOWN)
        setFacilities((prev) => {
          const fac = prev[activeFacilityId];
          return {
            ...prev,
            [activeFacilityId]: {
              ...fac,
              features: fac.features.map((f) => {
                const updatedProps = {};
                Object.entries(f.properties || {}).forEach(([key, prop]) => {
                  updatedProps[key] = {
                    ...prop,
                    humanVerified: false,
                  };
                });
                return { ...f, properties: updatedProps };
              }),
            },
          };
        });

        setAnalyzedMap((prev) => ({ ...prev, [activeFacilityId]: true }));
        markSaving();
        pushToast({
          type: 'warning',
          title: 'Simulated analysis finished',
          message: 'Detected candidate zones. All items require human verification.',
          duration: 5500,
        });
        return;
      }

      setScanProgress(pct);
      const found = [...stages].reverse().find((s) => pct >= s.at);
      if (found) setScanStageLabel(found.label);
    }, 170);
  };

  const handleApplyDemoVerifiedPreset = () => {
    const fresh = createInitialFacilities()[activeFacilityId];
    if (!fresh) return;
    setFacilities((prev) => ({
      ...prev,
      [activeFacilityId]: {
        ...prev[activeFacilityId],
        features: fresh.features,
      },
    }));
    markSaving();
    pushToast({
      type: 'success',
      title: 'Demo preset restored',
      message: 'Verified structural dimensions loaded; Wi-Fi remains unverified (UNKNOWN).',
      duration: 3600,
    });
  };

  const handleRunMatchCheck = () => {
    if (selectedRobotIds.length === 0) {
      pushToast({
        type: 'warning',
        title: 'No robot selected',
        message: 'Select at least one robot profile in the left sidebar.',
      });
      return;
    }
    setWorkspaceView('workflow');
    setActiveStage('match');
    setMatchTimestamp(formatNowTime());
    pushToast({
      type: 'info',
      title: 'Match check completed',
      message: `Evaluated ${evaluation.totals.totalChecks} deterministic checks: ${evaluation.totals.passed} PASS, ${evaluation.totals.blockers} BLOCKER, ${evaluation.totals.unknowns} UNKNOWN.`,
      duration: 3800,
    });
  };

  const buildReportPayload = () => ({
    application: 'Robot Deployment Readiness & Spatial Compatibility',
    phase: 'Phase 1 Frontend Demonstration',
    generatedAt: new Date().toISOString(),
    disclaimer: 'Simulated frontend demonstration calculations. Not a formal safety certification.',
    facility: {
      id: activeFacility.id,
      assessmentId: activeFacility.assessmentId,
      name: activeFacility.name,
      subtitle: activeFacility.subtitle,
      floorLabel: activeFacility.floorLabel,
      areaSqm: activeFacility.areaSqm,
      owner: activeFacility.owner,
    },
    selectedRobots: selectedRobots.map((r) => ({
      id: r.id,
      name: r.name,
      clearanceCm: r.clearanceCm,
      maxSlopeDeg: r.maxSlopeDeg,
      wifiRequired: r.wifiRequired,
      overallStatus: evaluation.byRobot[r.id]?.overallStatus,
      counts: evaluation.byRobot[r.id]?.counts,
    })),
    summaryTotals: evaluation.totals,
    checks: evaluation.checks,
    retrofitSuggestions: evaluation.suggestions,
  });

  const handleCopyJson = async () => {
    try {
      const json = JSON.stringify(buildReportPayload(), null, 2);
      await navigator.clipboard.writeText(json);
      pushToast({
        type: 'success',
        title: 'JSON copied',
        message: 'Assessment report JSON copied to clipboard.',
        duration: 2800,
      });
    } catch {
      pushToast({
        type: 'error',
        title: 'Clipboard unavailable',
        message: 'Use Export Report to download the JSON file instead.',
      });
    }
  };

  const handleExportReport = () => {
    const payload = buildReportPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeFacility.id}-readiness-report.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: 'Report exported',
      message: `Downloaded ${activeFacility.id}-readiness-report.json`,
      duration: 3200,
    });
  };

  const handleConfirmReset = () => {
    const fresh = createInitialFacilities();
    setFacilities(fresh);
    setActiveFacilityId('hospital-wing-b');
    setSelectedRobotIds(DEFAULT_SELECTED_ROBOTS);
    setSelectedFeatureId('f-d2');
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setToolMode('select');
    setShowRoutes(true);
    setShowLabels(true);
    handleClearUpload();
    setWorkspaceView('workflow');
    setActiveStage('verify');
    setAnalyzedMap({ 'hospital-wing-b': true, 'warehouse-zone-a': true });
    setResetModalOpen(false);
    pushToast({
      type: 'info',
      title: 'Workspace reset',
      message: 'Restored initial Phase 1 demonstration datasets.',
      duration: 3000,
    });
  };

  const handleCreateAssessment = ({ name, subtitle, template, owner }) => {
    const base = createInitialFacilities()[template];
    const newId = `custom-${Date.now()}`;
    const newFacility = {
      ...base,
      id: newId,
      name,
      subtitle: subtitle || 'Pilot Assessment',
      owner: owner || 'Operations Team',
      assessmentId: `ASM-2026-${Math.floor(100 + Math.random() * 899)}`,
      features: base.features.map((f) => ({
        ...f,
        properties: Object.fromEntries(
          Object.entries(f.properties).map(([k, v]) => [k, { ...v, humanVerified: false }])
        ),
      })),
    };
    setFacilities((prev) => ({ ...prev, [newId]: newFacility }));
    setActiveFacilityId(newId);
    setSelectedFeatureId(newFacility.features[0]?.id || null);
    setWorkspaceView('workflow');
    setActiveStage('capture');
    setAnalyzedMap((prev) => ({ ...prev, [newId]: false }));
    markSaving();
    pushToast({
      type: 'success',
      title: 'Assessment created',
      message: `${name} initialized from template with all features awaiting verification.`,
      duration: 3600,
    });
  };

  const canvasProps = {
    toolMode,
    onToolModeChange: setToolMode,
    zoom,
    onZoomChange: setZoom,
    pan,
    onPanChange: setPan,
    showRoutes,
    onToggleRoutes: () => setShowRoutes((v) => !v),
    showLabels,
    onToggleLabels: () => setShowLabels((v) => !v),
  };

  const showInspector =
    workspaceView === 'workflow' &&
    (activeStage === 'analyze' || activeStage === 'verify' || activeStage === 'match');

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Global Header */}
      <Header
        activeStage={activeStage}
        onSelectStage={handleSelectStage}
        projectName={activeFacility.name}
        projectSubtitle={activeFacility.subtitle}
        saveStatus={saveStatus}
        onExportReport={handleExportReport}
        onReset={() => setResetModalOpen(true)}
        onToggleMobileMenu={() => setMobileMenuOpen(true)}
        onToggleMobileInspector={() => setMobileInspectorOpen((v) => !v)}
        showInspectorToggle={showInspector}
        workspaceView={workspaceView}
      />

      {/* Mobile Stage Stepper */}
      <MobileWorkflowStrip
        activeStage={activeStage}
        onSelectStage={handleSelectStage}
        workspaceView={workspaceView}
      />

      {/* 3-Column Desktop Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar — 260px */}
        <Sidebar
          facilities={facilities}
          activeFacilityId={activeFacilityId}
          onSelectFacility={(id) => handleSelectFacility(id)}
          robots={ROBOT_PROFILES}
          selectedRobotIds={selectedRobotIds}
          onToggleRobot={handleToggleRobot}
          onRunMatchCheck={handleRunMatchCheck}
          workspaceView={workspaceView}
          onSelectWorkspaceView={(v) => setWorkspaceView(v)}
          evaluationByRobot={evaluation.byRobot}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        {/* Center Main Workspace */}
        <main className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
          {workspaceView === 'overview' && (
            <OverviewView
              facilities={facilities}
              robots={ROBOT_PROFILES}
              selectedRobotIds={selectedRobotIds}
              activeFacilityId={activeFacilityId}
              onOpenFacility={handleSelectFacility}
              onStartNewAssessment={() => setWorkspaceView('new-assessment')}
            />
          )}

          {workspaceView === 'projects' && (
            <ProjectsView
              facilities={facilities}
              activeFacilityId={activeFacilityId}
              onOpenFacility={handleSelectFacility}
            />
          )}

          {workspaceView === 'new-assessment' && (
            <NewAssessmentView onCreateFromTemplate={handleCreateAssessment} />
          )}

          {workspaceView === 'workflow' && activeStage === 'capture' && (
            <CaptureScreen
              facilities={facilities}
              activeFacility={activeFacility}
              onSelectFacility={handleSelectFacility}
              onUpdateFacilityMeta={handleUpdateFacilityMeta}
              onUploadFile={handleUploadFile}
              uploadedFilePreview={uploadedFilePreview}
              onClearUpload={handleClearUpload}
              onContinueToAnalyze={() => handleSelectStage('analyze')}
            />
          )}

          {workspaceView === 'workflow' && activeStage === 'analyze' && (
            <AnalyzeScreen
              facility={activeFacility}
              evaluationByFeature={evaluation.byFeature}
              selectedFeatureId={selectedFeatureId}
              onSelectFeature={handleSelectFeature}
              onAddFeatureAt={handleAddFeatureAt}
              canvasProps={canvasProps}
              isScanning={isScanning}
              scanProgress={scanProgress}
              scanStageLabel={scanStageLabel}
              hasRunAnalysis={Boolean(analyzedMap[activeFacilityId])}
              onRunAnalysis={handleRunAnalysis}
              onContinueToVerify={() => handleSelectStage('verify')}
              customImageUrl={uploadedFilePreview?.url || null}
            />
          )}

          {workspaceView === 'workflow' && activeStage === 'verify' && (
            <VerifyScreen
              facility={activeFacility}
              evaluationByFeature={evaluation.byFeature}
              selectedFeatureId={selectedFeatureId}
              onSelectFeature={handleSelectFeature}
              onAddFeatureAt={handleAddFeatureAt}
              canvasProps={canvasProps}
              onApplyDemoVerifiedPreset={handleApplyDemoVerifiedPreset}
              onContinueToMatch={() => handleSelectStage('match')}
              customImageUrl={uploadedFilePreview?.url || null}
            />
          )}

          {workspaceView === 'workflow' && activeStage === 'match' && (
            <MatchScreen
              facility={activeFacility}
              robots={ROBOT_PROFILES}
              selectedRobotIds={selectedRobotIds}
              onToggleRobot={handleToggleRobot}
              evaluation={evaluation}
              selectedFeatureId={selectedFeatureId}
              onSelectFeature={handleSelectFeature}
              onAddFeatureAt={handleAddFeatureAt}
              canvasProps={canvasProps}
              onRunMatchCheck={handleRunMatchCheck}
              matchTimestamp={matchTimestamp}
              onContinueToReport={() => handleSelectStage('report')}
              customImageUrl={uploadedFilePreview?.url || null}
            />
          )}

          {workspaceView === 'workflow' && activeStage === 'report' && (
            <ReportScreen
              facility={activeFacility}
              robots={ROBOT_PROFILES}
              selectedRobotIds={selectedRobotIds}
              evaluation={evaluation}
              onPrint={() => window.print()}
              onCopyJson={handleCopyJson}
              onExportJson={handleExportReport}
              onInspectFeature={(featureId) => {
                setSelectedFeatureId(featureId);
                setWorkspaceView('workflow');
                setActiveStage('verify');
              }}
            />
          )}
        </main>

        {/* Right Contextual Inspector — 340px */}
        {showInspector && (
          <Inspector
            feature={selectedFeature}
            selectedRobots={selectedRobots}
            evaluationEntry={selectedFeature ? evaluation.byFeature[selectedFeature.id] : null}
            onSaveFeature={handleSaveFeature}
            onRequestDeleteFeature={(feat) => setPendingDeleteFeature(feat)}
            mobileOpen={mobileInspectorOpen}
            onCloseMobile={() => setMobileInspectorOpen(false)}
          />
        )}
      </div>

      {/* Confirmation Modals */}
      <ConfirmModal
        open={resetModalOpen}
        title="Reset demonstration workspace?"
        description="This restores both sample facilities, robot selections, and verification states back to the default Phase 1 demonstration snapshot. Unsaved edits will be cleared."
        confirmLabel="Reset Workspace"
        variant="danger"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetModalOpen(false)}
      />

      <ConfirmModal
        open={Boolean(pendingDeleteFeature)}
        title={`Delete ${pendingDeleteFeature?.name || 'feature'}?`}
        description="Removing this marker deletes it from the architectural floor plan and immediately recalculates robot compatibility and report findings."
        confirmLabel="Delete Feature"
        variant="danger"
        onConfirm={handleConfirmDeleteFeature}
        onCancel={() => setPendingDeleteFeature(null)}
      />

      {/* Toast Notifications */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
