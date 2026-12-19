import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, ServerOff } from 'lucide-react';
import { runCompatibilityEvaluation } from './utils/rulesEngine';
import { checkApiHealth } from './services/api';
import {
  fetchAllProjectsWithZones,
  getProject,
  createProject,
  updateProject,
  deleteProject,
} from './services/projectService';
import { createZone, updateZone, deleteZone } from './services/zoneService';
import {
  analyzeFloorPlan,
  clearCalibration,
  deleteFloorPlan,
  saveCalibration,
  uploadFloorPlan,
  validateClientUploadFile,
} from './services/floorPlanService';
import { fetchRobots } from './services/robotService';
import {
  adaptBackendEvaluation,
  getLatestBackendReport,
  runBackendEvaluation,
} from './services/assessmentService';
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
import { ConnectedSimulationScreen } from './components/screens/ConnectedSimulationScreen';
import { OverviewView, ProjectsView, NewAssessmentView } from './components/screens/WorkspaceViews';
import { LandingPage } from './components/landing/LandingPage';
import { RobotNavigator } from './components/RobotNavigator';
import './screenTransition.css';

function formatNowTime() {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const [landing,setLanding]=useState(true);
  const [exiting,setExiting]=useState(false);
  const [revealing,setRevealing]=useState(false);
  const timer=useRef(null);
  const transitioning=useRef(false);
  const landingRef=useRef(null);
  const workspaceRef=useRef(null);

  const switchScreen=useCallback((nextLanding)=>{
    if (transitioning.current) return;
    transitioning.current=true;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setExiting(true);
    timer.current=window.setTimeout(()=>{
      setLanding(nextLanding);
      setExiting(false);
      setRevealing(true);
      transitioning.current=false;
      timer.current=null;
      window.scrollTo(0,0);
    },reduced ? 0 : 380);
  },[]);

  useEffect(()=>{
    if (!revealing) return;
    const target=landing ? landingRef.current : workspaceRef.current;
    target?.focus({preventScroll:true});
  },[landing,revealing]);

  useEffect(()=>()=>{ if (timer.current!==null) window.clearTimeout(timer.current); },[]);

  return <div className="screen-switch">
    <div ref={workspaceRef} tabIndex={-1} hidden={landing}
      className={`screen-layer h-full ${!landing && exiting ? 'screen-exiting' : !landing && revealing ? 'screen-revealing' : ''}`}>
      <WorkspaceApp onShowLanding={()=>switchScreen(true)}/>
    </div>
    {landing && <div ref={landingRef} tabIndex={-1}
      className={`screen-layer ${exiting ? 'screen-exiting' : revealing ? 'screen-revealing' : ''}`}>
      <LandingPage onEnter={()=>switchScreen(false)}/>
    </div>}
  </div>;
}
function WorkspaceApp({ onShowLanding }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [apiHealth, setApiHealth] = useState(null);

  const [facilities, setFacilities] = useState({});
  const [robots, setRobots] = useState([]);
  const [activeFacilityId, setActiveFacilityId] = useState(null);
  const [selectedRobotIds, setSelectedRobotIds] = useState([]);

  const [workspaceView, setWorkspaceView] = useState('overview');
  const [activeStage, setActiveStage] = useState('verify');
  const [simulationRobotId, setSimulationRobotId] = useState(null);
  const [selectedFeatureId, setSelectedFeatureId] = useState(null);

  // Canvas interaction state
  const [toolMode, setToolMode] = useState('select');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showRoutes, setShowRoutes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  // Real persistent upload state
  const [uploadState, setUploadState] = useState({
    status: 'idle',
    progress: 0,
    error: null,
    lastFile: null,
  });

  // AI analysis state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStageLabel, setScanStageLabel] = useState('');
  const [analyzedMap, setAnalyzedMap] = useState({});
  const scanTimerRef = useRef(null);

  const [matchTimestamp, setMatchTimestamp] = useState('Not yet evaluated');
  const [backendEvalRaw, setBackendEvalRaw] = useState(null);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [theme, setTheme] = useState(() => localStorage.getItem('rdr-theme') || 'light');
  const metaSaveTimerRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('theme-dark');
    } else {
      root.classList.remove('theme-dark');
    }
    localStorage.setItem('rdr-theme', theme);
  }, [theme]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [toasts, setToasts] = useState([]);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [pendingDeleteFeature, setPendingDeleteFeature] = useState(null);
  const [pendingDeleteProject, setPendingDeleteProject] = useState(null);
  const [pendingDeleteFloorPlan, setPendingDeleteFloorPlan] = useState(false);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, ...toast }]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pickPreferredFeatureId = (facility) => {
    if (!facility?.features?.length) return null;
    const preferred =
      facility.id === 'hospital-wing-b'
        ? facility.features.find((f) => f.code === 'D2')
        : facility.id === 'warehouse-zone-a'
          ? facility.features.find((f) => f.code === 'D4')
          : null;
    return preferred?.id || facility.features[0].id;
  };

  const refreshActiveProject = useCallback(async (projectId) => {
    const fresh = await getProject(projectId);
    setFacilities((prev) => ({ ...prev, [projectId]: fresh }));
    return fresh;
  }, []);

  const loadWorkspaceData = useCallback(async ({ preserveSelection = false } = {}) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [health, robotList, projectMap] = await Promise.all([
        checkApiHealth(),
        fetchRobots(),
        fetchAllProjectsWithZones(),
      ]);

      setApiHealth(health);
      setRobots(robotList);
      setFacilities(projectMap);

      setSelectedRobotIds((prev) => {
        if (preserveSelection && prev.length > 0) {
          const valid = prev.filter((id) => robotList.some((r) => r.id === id));
          return valid.length > 0 ? valid : robotList.map((r) => r.id);
        }
        return robotList.map((r) => r.id);
      });

      const ids = Object.keys(projectMap);
      const nextActiveId =
        preserveSelection && activeFacilityId && projectMap[activeFacilityId]
          ? activeFacilityId
          : projectMap['hospital-wing-b']
            ? 'hospital-wing-b'
            : ids[0] || null;

      setActiveFacilityId(nextActiveId);

      const nextFac = nextActiveId ? projectMap[nextActiveId] : null;
      if (nextFac) {
        setSelectedFeatureId((prevFeat) => {
          if (preserveSelection && prevFeat && nextFac.features.some((f) => f.id === prevFeat)) {
            return prevFeat;
          }
          return pickPreferredFeatureId(nextFac);
        });
      } else {
        setSelectedFeatureId(null);
      }

      const initialAnalyzed = {};
      Object.values(projectMap).forEach((p) => {
        initialAnalyzed[p.id] = p.features.length > 0;
      });
      setAnalyzedMap(initialAnalyzed);
      setSaveStatus('saved');
    } catch (err) {
      setLoadError(err?.message || 'Could not connect to the backend API.');
      setSaveStatus('error');
    } finally {
      setLoading(false);
    }
  }, [activeFacilityId]);

  useEffect(() => {
    loadWorkspaceData({ preserveSelection: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearInterval(scanTimerRef.current);
      if (metaSaveTimerRef.current) clearTimeout(metaSaveTimerRef.current);
    };
  }, []);

  const activeFacility = activeFacilityId ? facilities[activeFacilityId] : Object.values(facilities)[0] || null;
  const selectedRobots = useMemo(
    () => robots.filter((r) => selectedRobotIds.includes(r.id)),
    [robots, selectedRobotIds]
  );

  const evaluation = useMemo(() => {
    if (backendEvalRaw && backendEvalRaw.project_id === activeFacility?.id) {
      return adaptBackendEvaluation(backendEvalRaw, activeFacility, robots);
    }
    return runCompatibilityEvaluation(activeFacility || { features: [], routes: [] }, selectedRobots);
  }, [backendEvalRaw, activeFacility, selectedRobots, robots]);

  const selectedFeature = useMemo(
    () => activeFacility?.features?.find((f) => f.id === selectedFeatureId) || null,
    [activeFacility, selectedFeatureId]
  );

  const handleSelectStage = (stageId) => {
    setWorkspaceView('workflow');
    setActiveStage(stageId);
  };

  const handleSelectFacility = async (facilityId, targetStage = null) => {
    setActiveFacilityId(facilityId);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setToolMode('select');
    setUploadState({ status: 'idle', progress: 0, error: null, lastFile: null });
    if (targetStage) {
      setWorkspaceView('workflow');
      setActiveStage(targetStage);
    }

    try {
      const fresh = await refreshActiveProject(facilityId);
      setSelectedFeatureId(pickPreferredFeatureId(fresh));
      try {
        const latestReport = await getLatestBackendReport(facilityId);
        setBackendEvalRaw(latestReport);
        setMatchTimestamp(new Date(latestReport.evaluated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      } catch {
        setBackendEvalRaw(null);
      }
      pushToast({
        type: 'info',
        title: 'Facility loaded',
        message: `Synced ${fresh.name} (${fresh.features.length} features) from database.`,
        duration: 2400,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Failed to load facility',
        message: err?.message || 'Unable to fetch project details from backend.',
        duration: 4000,
      });
    }
  };

  const handleToggleRobot = (robotId) => {
    setSelectedRobotIds((prev) =>
      prev.includes(robotId) ? prev.filter((id) => id !== robotId) : [...prev, robotId]
    );
  };

  const handleSelectFeature = (featureId) => {
    setSelectedFeatureId(featureId);
    if (window.innerWidth < 1280) {
      setMobileInspectorOpen(true);
    }
  };

  const handleSaveFeature = async (updatedFeature) => {
    setSaveStatus('saving');
    try {
      const saved = await updateZone(updatedFeature.id, updatedFeature);
      setFacilities((prev) => {
        const fac = prev[activeFacilityId];
        if (!fac) return prev;
        return {
          ...prev,
          [activeFacilityId]: {
            ...fac,
            features: fac.features.map((f) => (f.id === saved.id ? saved : f)),
          },
        };
      });
      setSaveStatus('saved');
      pushToast({
        type: 'success',
        title: 'Saved to database',
        message: `${saved.name} updated and persisted.`,
        duration: 2600,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Could not save feature',
        message: err?.message || 'Validation failed or backend unreachable.',
        duration: 4500,
      });
    }
  };

  const handleAddFeatureAt = async (placement) => {
    if (!activeFacility) return;
    const { x, y, normX, normY, type = 'doorway', name } = placement;
    const existingCount = activeFacility.features.length + 1;
    const prefixMap = {
      doorway: 'D',
      corridor: 'C',
      ramp: 'R',
      obstacle: 'OBS',
      wifi: 'W',
      entrance: 'E',
      intersection: 'INT',
      destination: 'DST',
    };
    const code = `${prefixMap[type] || 'F'}${existingCount}`;
    const isRamp = type === 'ramp';
    const isWifi = type === 'wifi';

    const draft = {
      code,
      name: name || `New ${type} ${code}`,
      type,
      zone: 'User-placed marker',
      x,
      y,
      normX,
      normY,
      unit: isRamp ? '°' : isWifi ? 'signal' : 'cm',
      notes: 'Manually placed on the spatial canvas. Human verification required.',
      properties: isRamp
        ? {
            slope: {
              label: 'Incline Grade Angle',
              estimated: null,
              verified: null,
              unit: '°',
              humanVerified: false,
              ruleKey: 'maxSlopeDeg',
            },
          }
        : isWifi
          ? {
              wifi: {
                label: 'Active Wi-Fi Coverage',
                estimated: 'unknown',
                verified: 'unknown',
                unit: 'state',
                humanVerified: false,
                ruleKey: 'wifiRequired',
              },
            }
          : {
              clearance: {
                label: 'Clear Opening Width',
                estimated: null,
                verified: null,
                unit: 'cm',
                humanVerified: false,
                ruleKey: 'clearanceCm',
              },
            },
    };

    setSaveStatus('saving');
    try {
      const created = await createZone(activeFacility.id, draft);
      setFacilities((prev) => {
        const fac = prev[activeFacility.id];
        if (!fac) return prev;
        return {
          ...prev,
          [activeFacility.id]: {
            ...fac,
            features: [...fac.features, created],
          },
        };
      });
      setSelectedFeatureId(created.id);
      setToolMode('select');
      if (window.innerWidth < 1280) {
        setMobileInspectorOpen(true);
      }
      setSaveStatus('saved');
      pushToast({
        type: 'warning',
        title: 'Feature saved as UNKNOWN',
        message: `${created.name} persisted with normalized coordinates (${normX.toFixed(2)}, ${normY.toFixed(2)}).`,
        duration: 3400,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Failed to create feature',
        message: err?.message || 'Could not save new spatial feature.',
        duration: 4500,
      });
    }
  };

  const handleSaveCalibration = async ({ point1, point2, distance, unit }) => {
    if (!activeFacility) return;
    setSaveStatus('saving');
    try {
      await saveCalibration(activeFacility.id, { point1, point2, distance, unit });
      const fresh = await refreshActiveProject(activeFacility.id);
      setSaveStatus('saved');
      pushToast({
        type: 'success',
        title: 'Scale calibration saved',
        message: `Reference ${distance} ${unit} stored (1 px ≈ ${fresh.calibration.cmPerPx} cm). Features remain unverified until confirmed.`,
        duration: 4200,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Calibration failed',
        message: err?.message || 'Could not save calibration reference.',
        duration: 4500,
      });
    }
  };

  const handleClearCalibration = async () => {
    if (!activeFacility) return;
    setSaveStatus('saving');
    try {
      await clearCalibration(activeFacility.id);
      await refreshActiveProject(activeFacility.id);
      setSaveStatus('saved');
      pushToast({
        type: 'info',
        title: 'Calibration cleared',
        message: 'Project is now marked UNCALIBRATED.',
        duration: 3000,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Failed to clear calibration',
        message: err?.message || 'Backend error clearing scale.',
      });
    }
  };

  const handleConfirmDeleteFeature = async () => {
    if (!pendingDeleteFeature || !activeFacility) return;
    const targetId = pendingDeleteFeature.id;
    const targetName = pendingDeleteFeature.name;
    setSaveStatus('saving');
    try {
      await deleteZone(targetId);
      setFacilities((prev) => {
        const fac = prev[activeFacility.id];
        if (!fac) return prev;
        return {
          ...prev,
          [activeFacility.id]: {
            ...fac,
            features: fac.features.filter((f) => f.id !== targetId),
          },
        };
      });
      if (selectedFeatureId === targetId) {
        setSelectedFeatureId(null);
      }
      setPendingDeleteFeature(null);
      setSaveStatus('saved');
      pushToast({
        type: 'info',
        title: 'Feature deleted',
        message: `Removed ${targetName} from database.`,
        duration: 2800,
      });
    } catch (err) {
      setSaveStatus('error');
      setPendingDeleteFeature(null);
      pushToast({
        type: 'error',
        title: 'Delete failed',
        message: err?.message || 'Could not delete feature from database.',
        duration: 4500,
      });
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!pendingDeleteProject) return;
    const targetId = pendingDeleteProject.id;
    const targetName = pendingDeleteProject.name;
    setSaveStatus('saving');
    try {
      await deleteProject(targetId);
      setFacilities((prev) => {
        const next = { ...prev };
        delete next[targetId];
        const remainingIds = Object.keys(next);
        if (activeFacilityId === targetId) {
          const fallbackId = remainingIds[0] || null;
          setActiveFacilityId(fallbackId);
          setSelectedFeatureId(fallbackId ? pickPreferredFeatureId(next[fallbackId]) : null);
        }
        return next;
      });
      setPendingDeleteProject(null);
      setSaveStatus('saved');
      pushToast({
        type: 'info',
        title: 'Project deleted',
        message: `Removed ${targetName}, stored images, and associated zones from database.`,
        duration: 3200,
      });
    } catch (err) {
      setSaveStatus('error');
      setPendingDeleteProject(null);
      pushToast({
        type: 'error',
        title: 'Delete failed',
        message: err?.message || 'Could not delete project from database.',
        duration: 4500,
      });
    }
  };

  const handleUpdateFacilityMeta = (patch) => {
    if (!activeFacility) return;
    const projectId = activeFacility.id;
    setFacilities((prev) => ({
      ...prev,
      [projectId]: {
        ...prev[projectId],
        ...patch,
      },
    }));

    setSaveStatus('saving');
    if (metaSaveTimerRef.current) clearTimeout(metaSaveTimerRef.current);
    metaSaveTimerRef.current = setTimeout(async () => {
      try {
        await updateProject(projectId, patch);
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        pushToast({
          type: 'error',
          title: 'Metadata save failed',
          message: err?.message || 'Could not persist project update.',
          duration: 4000,
        });
      }
    }, 550);
  };

  // Real multipart floor-plan upload to FastAPI backend
  const handleUploadFile = async (file) => {
    if (!activeFacility) return;
    const clientError = validateClientUploadFile(file);
    if (clientError) {
      setUploadState({ status: 'error', progress: 0, error: clientError, lastFile: null });
      pushToast({ type: 'error', title: 'Invalid floor-plan file', message: clientError, duration: 4500 });
      return;
    }

    setUploadState({ status: 'uploading', progress: 5, error: null, lastFile: file });
    setSaveStatus('saving');
    try {
      const meta = await uploadFloorPlan(activeFacility.id, file, (pct) => {
        setUploadState((prev) => ({ ...prev, status: 'uploading', progress: pct }));
      });
      await refreshActiveProject(activeFacility.id);
      setWorkspaceView('workflow');
      setActiveStage('simulate');
      setUploadState({ status: 'success', progress: 100, error: null, lastFile: null });
      setSaveStatus('saved');
      pushToast({
        type: 'success',
        title: 'Floor plan uploaded',
        message: `${meta.original_filename} (${meta.image_width}×${meta.image_height} px) persisted on backend.`,
        duration: 3800,
      });
    } catch (err) {
      const msg = err?.message || 'Upload failed.';
      setUploadState({ status: 'error', progress: 0, error: msg, lastFile: file });
      setSaveStatus('error');
      pushToast({ type: 'error', title: 'Upload failed', message: msg, duration: 5000 });
    }
  };

  const handleRetryUpload = () => {
    if (uploadState.lastFile) {
      handleUploadFile(uploadState.lastFile);
    }
  };

  const handleConfirmRemoveFloorPlan = async () => {
    if (!activeFacility) return;
    setPendingDeleteFloorPlan(false);
    setSaveStatus('saving');
    try {
      await deleteFloorPlan(activeFacility.id);
      await refreshActiveProject(activeFacility.id);
      setUploadState({ status: 'idle', progress: 0, error: null, lastFile: null });
      setSaveStatus('saved');
      pushToast({
        type: 'info',
        title: 'Floor plan removed',
        message: 'Uploaded image deleted from backend storage. Sample blueprint restored.',
        duration: 3200,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Remove failed',
        message: err?.message || 'Could not remove uploaded floor plan.',
      });
    }
  };

  /**
   * Real backend Gemini AI extraction endpoint with honest fallback handling.
   * All extracted features begin strictly as UNVERIFIED / UNKNOWN.
   */
  const handleRunAnalysis = async () => {
    if (isScanning || !activeFacility) return;
    setIsScanning(true);
    setScanProgress(12);
    setScanStageLabel('Sending floor plan to backend AI extraction service…');

    if (scanTimerRef.current) clearInterval(scanTimerRef.current);
    scanTimerRef.current = setInterval(() => {
      setScanProgress((prev) => (prev < 82 ? prev + 6 : prev));
    }, 280);

    try {
      const result = await analyzeFloorPlan(activeFacility.id);
      clearInterval(scanTimerRef.current);
      setScanProgress(100);
      setIsScanning(false);

      if (result.fallback) {
        setScanStageLabel(result.message);
        pushToast({
          type: 'warning',
          title: 'AI extraction fallback',
          message: result.message,
          duration: 6000,
        });
      } else {
        await refreshActiveProject(activeFacility.id);
        setAnalyzedMap((prev) => ({ ...prev, [activeFacility.id]: true }));
        setScanStageLabel(result.message);
        pushToast({
          type: 'warning',
          title: `Extracted ${result.extracted_count} candidate zone(s)`,
          message: 'All AI items are marked UNVERIFIED / UNKNOWN and require human verification.',
          duration: 5500,
        });
      }
    } catch (err) {
      clearInterval(scanTimerRef.current);
      setIsScanning(false);
      setScanProgress(0);
      setScanStageLabel('AI extraction unavailable — place markers manually.');
      pushToast({
        type: 'error',
        title: 'Analysis error',
        message: err?.message || 'Unable to run floor-plan analysis. Place features manually.',
        duration: 5000,
      });
    }
  };

  const handleApplyDemoVerifiedPreset = async () => {
    if (!activeFacility) return;
    setSaveStatus('saving');
    try {
      const updated = await Promise.all(
        activeFacility.features.map((f) => {
          if (f.type === 'wifi') {
            return updateZone(f.id, {
              ...f,
              properties: {
                ...f.properties,
                wifi: { ...f.properties.wifi, humanVerified: false, verified: 'unknown' },
              },
            });
          }
          if (f.type === 'ramp') {
            const val = f.properties.slope?.verified ?? f.properties.slope?.estimated;
            return updateZone(f.id, {
              ...f,
              properties: {
                ...f.properties,
                slope: { ...f.properties.slope, verified: val, humanVerified: val !== null && val !== undefined },
              },
            });
          }
          const val = f.properties.clearance?.verified ?? f.properties.clearance?.estimated;
          return updateZone(f.id, {
            ...f,
            properties: {
              ...f.properties,
              clearance: {
                ...f.properties.clearance,
                verified: val,
                humanVerified: val !== null && val !== undefined,
              },
            },
          });
        })
      );
      setFacilities((prev) => ({
        ...prev,
        [activeFacility.id]: {
          ...prev[activeFacility.id],
          features: updated,
        },
      }));
      setSaveStatus('saved');
      pushToast({
        type: 'success',
        title: 'Demo verification saved',
        message: 'Structural dimensions confirmed in SQLite; Wi-Fi remains UNKNOWN.',
        duration: 3600,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Preset save failed',
        message: err?.message || 'Unable to update zones in backend.',
      });
    }
  };

  const handleRunMatchCheck = async () => {
    if (!activeFacility || selectedRobotIds.length === 0) {
      pushToast({
        type: 'warning',
        title: 'No robot selected',
        message: 'Select at least one robot profile in the left sidebar.',
      });
      return;
    }

    setWorkspaceView('workflow');
    setActiveStage('match');
    setSaveStatus('saving');

    try {
      const result = await runBackendEvaluation(activeFacility.id, selectedRobotIds);
      setBackendEvalRaw(result);
      setMatchTimestamp(formatNowTime());
      setSaveStatus('saved');
      pushToast({
        type: result.totals.blockers > 0 ? 'warning' : 'success',
        title: `Backend Evaluation: ${result.overall_readiness.state}`,
        message: `${result.totals.passed} PASS · ${result.totals.blockers} BLOCKER · ${result.totals.unknowns} UNKNOWN · ${result.totals.na} N/A (saved to SQLite).`,
        duration: 4600,
      });
    } catch (err) {
      setSaveStatus('error');
      pushToast({
        type: 'error',
        title: 'Evaluation failed',
        message: err?.message || 'Could not execute backend decision engine.',
        duration: 4500,
      });
    }
  };

  const buildReportPayload = () => ({
    application: 'Robot Deployment Readiness & Spatial Compatibility',
    phase: 'Spatial Intelligence Core (Upload + Canvas + Calibration + AI + Verification)',
    generatedAt: new Date().toISOString(),
    facility: activeFacility
      ? {
          id: activeFacility.id,
          assessmentId: activeFacility.assessmentId,
          name: activeFacility.name,
          subtitle: activeFacility.subtitle,
          floorLabel: activeFacility.floorLabel,
          areaSqm: activeFacility.areaSqm,
          owner: activeFacility.owner,
          calibration: activeFacility.calibration,
        }
      : null,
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
      await navigator.clipboard.writeText(JSON.stringify(buildReportPayload(), null, 2));
      pushToast({ type: 'success', title: 'JSON copied', message: 'Assessment report JSON copied.', duration: 2800 });
    } catch {
      pushToast({ type: 'error', title: 'Clipboard unavailable', message: 'Use Export Report instead.' });
    }
  };

  const handleExportReport = () => {
    if (!activeFacility) return;
    const blob = new Blob([JSON.stringify(buildReportPayload(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeFacility.id}-readiness-report.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({ type: 'success', title: 'Report exported', message: `Downloaded ${activeFacility.id}-readiness-report.json`, duration: 3200 });
  };

  const handleConfirmReset = async () => {
    setResetModalOpen(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setToolMode('select');
    setShowRoutes(true);
    setShowLabels(true);
    await loadWorkspaceData({ preserveSelection: true });
    pushToast({ type: 'info', title: 'Synced from database', message: 'View re-hydrated from SQLite.', duration: 3000 });
  };

  const handleCreateAssessment = async ({ name, subtitle, template, owner }) => {
    setSaveStatus('saving');
    try {
      const created = await createProject({
        name,
        subtitle: subtitle || 'Pilot Assessment',
        facility_type: template === 'warehouse-zone-a' ? 'Industrial Distribution Center' : 'Commercial Facility',
        description: `Created from ${template} architectural template.`,
        floor_label: 'Primary Floor',
        area_sqm: template === 'warehouse-zone-a' ? 1120 : 640,
        owner: owner || 'Operations Team',
        blueprint_template: template,
      });

      setFacilities((prev) => ({ ...prev, [created.id]: created }));
      setActiveFacilityId(created.id);
      setSelectedFeatureId(null);
      setWorkspaceView('workflow');
      setActiveStage('capture');
      setAnalyzedMap((prev) => ({ ...prev, [created.id]: false }));
      setSaveStatus('saved');
      pushToast({ type: 'success', title: 'Project created', message: `${created.name} saved to SQLite.`, duration: 3600 });
    } catch (err) {
      setSaveStatus('error');
      pushToast({ type: 'error', title: 'Project creation failed', message: err?.message || 'Could not create project.', duration: 4500 });
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#F8FAFC] text-[#0F172A] p-6">
        <div className="w-12 h-12 rounded-2xl bg-[#0F172A] flex items-center justify-center mb-4 shadow-sm">
          <Loader2 className="w-6 h-6 text-[#60A5FA] animate-spin" />
        </div>
        <h1 className="text-[16px] font-semibold">Connecting to Backend Database…</h1>
        <p className="text-[13px] text-[#64748B] mt-1">
          Loading persistent projects, floor plans, calibration, and robot profiles.
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#F8FAFC] text-[#0F172A] p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-[#FECACA] shadow-panel p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center mx-auto">
            <ServerOff className="w-6 h-6 text-[#EF4444]" />
          </div>
          <div>
            <h1 className="text-[17px] font-semibold text-[#0F172A]">Backend API Unavailable</h1>
            <p className="text-[13px] text-[#64748B] mt-1.5 leading-relaxed">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => loadWorkspaceData({ preserveSelection: false })}
            className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold transition-colors shadow-xs"
          >
            <RefreshCw className="w-4 h-4" />
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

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
    onSaveCalibration: handleSaveCalibration,
    onClearCalibration: handleClearCalibration,
  };

  const showInspector =
    Boolean(activeFacility) &&
    workspaceView === 'workflow' &&
    (activeStage === 'analyze' || activeStage === 'verify' || activeStage === 'match');

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      <Header
        onShowLanding={onShowLanding}
        activeStage={activeStage}
        onSelectStage={handleSelectStage}
        projectName={activeFacility?.name || 'No Project Selected'}
        projectSubtitle={activeFacility?.subtitle || (apiHealth?.database_connected ? 'DB Ready' : '')}
        saveStatus={saveStatus}
        onExportReport={handleExportReport}
        onReset={() => setResetModalOpen(true)}
        onToggleMobileMenu={() => setMobileMenuOpen(true)}
        onToggleMobileInspector={() => setMobileInspectorOpen((v) => !v)}
        showInspectorToggle={showInspector}
        workspaceView={workspaceView}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <MobileWorkflowStrip
        activeStage={activeStage}
        onSelectStage={handleSelectStage}
        workspaceView={workspaceView}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          facilities={facilities}
          activeFacilityId={activeFacilityId}
          onSelectFacility={(id) => handleSelectFacility(id)}
          robots={robots}
          selectedRobotIds={selectedRobotIds}
          onToggleRobot={handleToggleRobot}
          onRunMatchCheck={handleRunMatchCheck}
          workspaceView={workspaceView}
          onSelectWorkspaceView={(v) => setWorkspaceView(v)}
          evaluationByRobot={evaluation.byRobot}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main
          key={`${workspaceView}-${activeStage}-${activeFacilityId || 'none'}`}
          className="flex-1 min-w-0 h-full overflow-hidden flex flex-col animate-stage-enter"
        >
          {workspaceView === 'overview' && (
            <OverviewView
              facilities={facilities}
              robots={robots}
              selectedRobotIds={selectedRobotIds}
              activeFacilityId={activeFacilityId}
              onOpenFacility={handleSelectFacility}
              onStartNewAssessment={() => setWorkspaceView('new-assessment')}
              onLaunchSimulation={(robotId) => {
                setSimulationRobotId(robotId);
                handleSelectFacility('hospital-wing-b', 'simulate');
              }}
            />
          )}


          {workspaceView === 'projects' && (
            <ProjectsView
              facilities={facilities}
              activeFacilityId={activeFacilityId}
              onOpenFacility={handleSelectFacility}
              onDeleteFacility={(fac) => setPendingDeleteProject(fac)}
            />
          )}

          {workspaceView === 'new-assessment' && (
            <NewAssessmentView onCreateFromTemplate={handleCreateAssessment} />
          )}

          {workspaceView === 'workflow' && activeFacility && activeStage === 'capture' && (
            <CaptureScreen
              facilities={facilities}
              activeFacility={activeFacility}
              onSelectFacility={handleSelectFacility}
              onUpdateFacilityMeta={handleUpdateFacilityMeta}
              onUploadFile={handleUploadFile}
              onRequestRemoveFloorPlan={() => setPendingDeleteFloorPlan(true)}
              uploadState={uploadState}
              onRetryUpload={handleRetryUpload}
              onContinueToAnalyze={() => handleSelectStage('analyze')}
            />
          )}

          {workspaceView === 'workflow' && activeFacility && activeStage === 'analyze' && (
            <AnalyzeScreen
              facility={activeFacility}
              robots={robots}
              preferredRobotId={selectedRobotIds[0]}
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
            />
          )}

          {workspaceView === 'workflow' && activeFacility && activeStage === 'verify' && (
            <VerifyScreen
              facility={activeFacility}
              evaluationByFeature={evaluation.byFeature}
              selectedFeatureId={selectedFeatureId}
              onSelectFeature={handleSelectFeature}
              onAddFeatureAt={handleAddFeatureAt}
              canvasProps={canvasProps}
              onApplyDemoVerifiedPreset={handleApplyDemoVerifiedPreset}
              onContinueToMatch={() => handleSelectStage('match')}
            />
          )}

          {workspaceView === 'workflow' && activeFacility && activeStage === 'match' && (
            <MatchScreen
              facility={activeFacility}
              robots={robots}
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
              onOpenSimulation={() => handleSelectStage('simulate')}
            />
          )}

          {workspaceView === 'workflow' && activeFacility && activeStage === 'simulate' && (
            <ConnectedSimulationScreen
              facility={activeFacility}
              robots={robots}
              initialRobotId={simulationRobotId}
              onRobotSelect={setSimulationRobotId}
              onCalibrate={()=>handleSelectStage('analyze')}
              onBack={() => handleSelectStage('match')}
            />
          )}

          {workspaceView === 'workflow' && activeFacility && activeStage === 'report' && (
            <ReportScreen
              facility={activeFacility}
              robots={robots}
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

      <RobotNavigator robot={workspaceView === 'workflow' && activeStage === 'simulate' ? robots.find(r=>r.id===simulationRobotId) || selectedRobots[0] || robots[0] : selectedRobots[0] || robots[0]}
        phase={workspaceView === 'workflow' ? activeStage : workspaceView}/>

      <ConfirmModal
        open={resetModalOpen}
        title="Re-sync view from database?"
        description="This resets zoom, pan, and reloads all saved projects, floor plans, calibration, and robot profiles from SQLite."
        confirmLabel="Re-sync Workspace"
        variant="primary"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetModalOpen(false)}
      />

      <ConfirmModal
        open={pendingDeleteFloorPlan}
        title="Remove uploaded floor plan?"
        description="This permanently deletes the stored image from the server and restores the architectural sample template background."
        confirmLabel="Remove Floor Plan"
        variant="danger"
        onConfirm={handleConfirmRemoveFloorPlan}
        onCancel={() => setPendingDeleteFloorPlan(false)}
      />

      <ConfirmModal
        open={Boolean(pendingDeleteFeature)}
        title={`Delete ${pendingDeleteFeature?.name || 'feature'}?`}
        description="Removing this spatial feature permanently deletes it from SQLite and updates compatibility checks."
        confirmLabel="Delete Feature"
        variant="danger"
        onConfirm={handleConfirmDeleteFeature}
        onCancel={() => setPendingDeleteFeature(null)}
      />

      <ConfirmModal
        open={Boolean(pendingDeleteProject)}
        title={`Delete project "${pendingDeleteProject?.name || ''}"?`}
        description="This permanently deletes the project, all stored floor-plan images, spatial features, and assessment records from SQLite."
        confirmLabel="Delete Project"
        variant="danger"
        onConfirm={handleConfirmDeleteProject}
        onCancel={() => setPendingDeleteProject(null)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
