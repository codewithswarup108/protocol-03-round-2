import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  FileImage,
  ArrowRight,
  Building2,
  Warehouse,
  CheckCircle2,
  Ruler,
  Layers,
  Info,
  X,
} from 'lucide-react';
import { FacilityThumbnail } from '../FacilityThumbnail';

const SUPPORTED_FORMATS = ['PNG', 'JPG / JPEG', 'SVG', 'PDF (rasterized)', 'DXF / CAD'];

export function CaptureScreen({
  facilities,
  activeFacility,
  onSelectFacility,
  onUpdateFacilityMeta,
  onUploadFile,
  uploadedFilePreview,
  onClearUpload,
  onContinueToAnalyze,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (!file) return;
    onUploadFile(file);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F8FAFC]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Stage Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-semibold text-[#2563EB] mb-2">
              <span className="font-mono-tech">STAGE 01</span>
              <span>·</span>
              <span>CAPTURE</span>
            </div>
            <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[#0F172A] leading-tight">
              Assess Buildings. Match Robots. Enable Deployment.
            </h1>
            <p className="mt-1 text-[13.5px] text-[#64748B] max-w-2xl">
              Upload a facility floor plan or choose a sample blueprint to begin spatial compatibility assessment.
            </p>
          </div>

          <button
            type="button"
            onClick={onContinueToAnalyze}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold shadow-sm transition-colors shrink-0"
          >
            <span>Continue to Analyze</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Upload Dropzone */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`relative rounded-2xl border-2 border-dashed transition-all duration-150 bg-white p-6 sm:p-8 ${
            isDragging
              ? 'border-[#2563EB] bg-[#EFF6FF]/60 shadow-[0_0_0_4px_rgba(37,99,235,0.08)]'
              : 'border-[#CBD5E1] hover:border-[#94A3B8]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.svg,.pdf,.dxf"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />

          {uploadedFilePreview ? (
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="w-full sm:w-44 h-28 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-center overflow-hidden shrink-0">
                {uploadedFilePreview.url ? (
                  <img
                    src={uploadedFilePreview.url}
                    alt={uploadedFilePreview.name}
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <FileImage className="w-9 h-9 text-[#2563EB]" />
                )}
              </div>
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-full mb-1.5">
                  <CheckCircle2 className="w-3 h-3" />
                  Ready for analysis overlay
                </div>
                <p className="text-[14px] font-semibold text-[#0F172A] truncate">
                  {uploadedFilePreview.name}
                </p>
                <p className="font-mono-tech text-[11.5px] text-[#64748B] mt-0.5">
                  {uploadedFilePreview.sizeLabel} · Loaded locally in browser session
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9]"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={onClearUpload}
                  className="p-1.5 rounded-lg text-[#64748B] hover:text-[#EF4444] hover:bg-[#FEF2F2] border border-[#E2E8F0]"
                  aria-label="Remove uploaded file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center mb-3">
                <UploadCloud className="w-6 h-6 text-[#2563EB]" strokeWidth={1.8} />
              </div>
              <h2 className="text-[15px] font-semibold text-[#0F172A]">
                Drag and drop a floor plan or room scan
              </h2>
              <p className="mt-1 text-[12.5px] text-[#64748B] max-w-md">
                Your file stays local in this Phase 1 frontend demo. Uploaded images overlay onto the interactive CAD canvas.
              </p>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#2563EB] hover:text-[#2563EB] text-[13px] font-semibold text-[#0F172A] transition-colors shadow-xs"
              >
                <FileImage className="w-4 h-4" />
                Browse Files
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {SUPPORTED_FORMATS.map((fmt) => (
                  <span
                    key={fmt}
                    className="font-mono-tech text-[10.5px] px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0]"
                  >
                    {fmt}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Sample Facilities Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#475569]">
              Sample Facilities
            </h2>
            <span className="text-[11.5px] text-[#64748B]">
              Select a pre-built architectural blueprint
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.values(facilities).map((fac) => {
              const isActive = fac.id === activeFacility.id;
              const Icon = fac.id.includes('warehouse') ? Warehouse : Building2;
              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => onSelectFacility(fac.id)}
                  className={`group text-left rounded-2xl border bg-white overflow-hidden transition-all duration-150 ${
                    isActive
                      ? 'border-[#2563EB] shadow-[0_0_0_2px_rgba(37,99,235,0.16)]'
                      : 'border-[#E2E8F0] hover:border-[#CBD5E1] shadow-card'
                  }`}
                >
                  {/* Thumbnail preview */}
                  <div className="relative h-44 border-b border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden p-2">
                    <FacilityThumbnail facility={fac} className="rounded-lg border border-[#E2E8F0]/80" />
                    <div className="absolute top-3.5 right-3.5">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold shadow-sm">
                          <CheckCircle2 className="w-3 h-3" />
                          Selected
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-white/95 border border-[#E2E8F0] text-[#475569] text-[11px] font-medium">
                          Select
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card metadata */}
                  <div className="p-4">
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive ? 'bg-[#0F172A] text-white' : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.9} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14.5px] font-semibold text-[#0F172A] leading-tight">
                          {fac.name} — {fac.subtitle}
                        </h3>
                        <p className="text-[12px] text-[#64748B] mt-0.5">{fac.facilityType}</p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-[12px] text-[#475569] leading-relaxed line-clamp-2">
                      {fac.description}
                    </p>

                    <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                      <span className="inline-flex items-center gap-1 font-mono-tech">
                        <Ruler className="w-3.5 h-3.5 text-[#94A3B8]" />
                        {fac.areaSqm} m²
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tech">
                        <Layers className="w-3.5 h-3.5 text-[#94A3B8]" />
                        {fac.features.length} spatial nodes
                      </span>
                      <span className="ml-auto font-mono-tech text-[10.5px] text-[#94A3B8]">
                        {fac.assessmentId}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Project Information Form */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[#0F172A]">Project Information</h2>
              <p className="text-[12px] text-[#64748B]">
                Contextual metadata attached to the readiness assessment and exported report.
              </p>
            </div>
            <span className="font-mono-tech text-[11px] font-medium px-2 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
              {activeFacility.assessmentId}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Project Name
              </label>
              <input
                type="text"
                value={activeFacility.name}
                onChange={(e) => onUpdateFacilityMeta({ name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] bg-white hover:border-[#CBD5E1]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Deployment Scope
              </label>
              <input
                type="text"
                value={activeFacility.subtitle}
                onChange={(e) => onUpdateFacilityMeta({ subtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] bg-white hover:border-[#CBD5E1]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Floor / Zone Label
              </label>
              <input
                type="text"
                value={activeFacility.floorLabel}
                onChange={(e) => onUpdateFacilityMeta({ floorLabel: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] bg-white hover:border-[#CBD5E1]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#475569] mb-1">
                Assessment Owner
              </label>
              <input
                type="text"
                value={activeFacility.owner}
                onChange={(e) => onUpdateFacilityMeta({ owner: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#0F172A] bg-white hover:border-[#CBD5E1]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-2 text-[11.5px] text-[#64748B]">
              <Info className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              <span>
                Phase 1 UI/UX demonstration — no backend upload, database, or live AI vision calls occur.
              </span>
            </div>

            <button
              type="button"
              onClick={onContinueToAnalyze}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-[12.5px] font-semibold transition-colors shrink-0"
            >
              <span>Proceed to Stage 2: Analyze</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
