import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import type { SheetsStore } from '../../shared/types/index.ts';
import { MOVEMENT_TYPE_LABELS, formatEur } from './sheetsEngine.ts';

interface ImportPreviewResponse {
  preview: {
    detectedFormat: string;
    startMonth?: string;
    locationsCount: number;
    goalsCount: number;
    totalMovements: number;
    newMovementsCount: number;
    duplicateMovementsCount: number;
    warnings: string[];
    sampleMovements: Array<{
      date: string;
      type: 'income' | 'expense' | 'transfer' | 'reserve';
      description: string;
      amountEur: number;
      locationName: string;
      toLocationName?: string;
      goalName: string;
      toGoalName?: string;
    }>;
  };
  parsed: unknown;
}

interface SheetsImportExportModalProps {
  open: boolean;
  initialTab?: 'import' | 'export';
  onClose: () => void;
  onImported: (nextStore: SheetsStore, summaryMessage: string) => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function SheetsImportExportModal({
  open,
  initialTab = 'import',
  onClose,
  onImported,
}: SheetsImportExportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<'import' | 'export'>(initialTab);
  const [dragging, setDragging] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileNameLabel, setFileNameLabel] = useState('');
  const [previewData, setPreviewData] = useState<ImportPreviewResponse | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  async function requestPreview(payload: {
    fileName?: string;
    mimeType?: string;
    base64Content?: string;
    textContent?: string;
  }) {
    setLoadingPreview(true);
    setError(null);
    setPreviewData(null);
    try {
      const res = await fetch('/api/sheets/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not inspect file');
      }
      setPreviewData(data as ImportPreviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read spreadsheet');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleFile(file: File) {
    setFileNameLabel(file.name);
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xlsx')) {
      const buf = await file.arrayBuffer();
      await requestPreview({
        fileName: file.name,
        mimeType: file.type,
        base64Content: arrayBufferToBase64(buf),
      });
    } else {
      const text = await file.text();
      await requestPreview({
        fileName: file.name,
        mimeType: file.type,
        textContent: text,
      });
    }
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  async function handlePreviewPaste() {
    if (!pasteText.trim()) return;
    setFileNameLabel('Pasted Google Sheets table');
    await requestPreview({
      fileName: 'pasted.tsv',
      textContent: pasteText,
    });
  }

  async function handleCommitImport() {
    if (!previewData) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch('/api/sheets/import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: importMode,
          parsed: previewData.parsed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Import failed');
      }
      const msg = `Imported ${data.addedMovements} movements (${data.skippedDuplicates} duplicates skipped), ${data.addedLocations} accounts & ${data.addedGoals} goals.`;
      onImported(data.store as SheetsStore, msg);
      setPreviewData(null);
      setPasteText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit import');
    } finally {
      setCommitting(false);
    }
  }

  function handleDownload(format: 'xlsx' | 'csv' | 'json') {
    const link = document.createElement('a');
    link.href = `/api/sheets/export?format=${format}`;
    link.download = `tempo-finance-sheet.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-io-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2
              id="sheets-io-modal-title"
              className="font-display text-base font-semibold text-slate-50"
            >
              Google Sheets Import &amp; Export
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Supports Google Sheets downloads (.xlsx, .csv) and structured template .json files in Portuguese or English.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="shrink-0 px-5 pt-3 border-b border-white/[0.06] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
              tab === 'import'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Import Sheet
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
              tab === 'export'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Export Workbook
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'import' ? (
            <>
              <div className="p-3.5 rounded-lg bg-[#090D16] border border-white/[0.08] text-xs text-slate-300 space-y-1">
                <p className="font-medium text-slate-100">How to bring your Google Sheet:</p>
                <p className="text-slate-400">
                  In Google Sheets, click <span className="text-slate-200">File → Download → Microsoft Excel (.xlsx)</span> to import configuration, accounts, goals, and all movements together—or download <span className="text-slate-200">.csv</span> / paste copied rows below.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv,.tsv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json"
                onChange={handleFileInput}
                className="hidden"
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                className={`p-6 rounded-xl border border-dashed text-center transition-colors ${
                  dragging
                    ? 'border-blue-400 bg-blue-500/10'
                    : 'border-white/[0.18] bg-[#0B101B] hover:bg-white/[0.03]'
                }`}
              >
                <Upload size={22} className="mx-auto text-blue-400 mb-2" />
                <p className="text-xs font-medium text-slate-100">
                  {loadingPreview
                    ? 'Reading spreadsheet...'
                    : 'Drop your .xlsx, .csv, or .json file here, or click to browse'}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Automatically recognizes both Portuguese (Gestão do meu dinheiro) and English headers
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="sheets-paste-tsv" className="text-xs font-medium text-slate-300">
                  Or paste copied Movements rows directly from Google Sheets
                </label>
                <textarea
                  id="sheets-paste-tsv"
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste header + rows copied from Google Sheets (Ctrl+C / Ctrl+V)..."
                  className="w-full p-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                {pasteText.trim() && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={loadingPreview}
                      onClick={() => void handlePreviewPaste()}
                      className="px-3 py-1.5 rounded-lg bg-[#161F30] hover:bg-[#1D2940] border border-white/[0.08] text-xs font-medium text-slate-200"
                    >
                      Inspect Pasted Rows
                    </button>
                  </div>
                )}
              </div>

              {previewData && (
                <div className="p-4 rounded-xl bg-[#090D16] border border-white/[0.1] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                      <CheckCircle2 size={15} className="text-emerald-400" />
                      <span>Preview: {fileNameLabel}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono-tabular">
                      <span>{previewData.preview.detectedFormat}</span>
                      {previewData.preview.startMonth && (
                        <>
                          <span>·</span>
                          <span>Start {previewData.preview.startMonth}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#111827] border border-white/[0.06]">
                      <p className="text-[11px] text-slate-400">Accounts</p>
                      <p className="font-mono-tabular text-sm font-semibold text-slate-100">
                        {previewData.preview.locationsCount}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#111827] border border-white/[0.06]">
                      <p className="text-[11px] text-slate-400">Goals</p>
                      <p className="font-mono-tabular text-sm font-semibold text-slate-100">
                        {previewData.preview.goalsCount}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#111827] border border-white/[0.06]">
                      <p className="text-[11px] text-slate-400">New Movements</p>
                      <p className="font-mono-tabular text-sm font-semibold text-emerald-400">
                        {previewData.preview.newMovementsCount}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#111827] border border-white/[0.06]">
                      <p className="text-[11px] text-slate-400">Duplicates Skipped</p>
                      <p className="font-mono-tabular text-sm font-semibold text-slate-300">
                        {previewData.preview.duplicateMovementsCount}
                      </p>
                    </div>
                  </div>

                  {previewData.preview.sampleMovements.length > 0 && (
                    <div className="rounded-lg border border-white/[0.06] overflow-x-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[#111827] text-slate-400 border-b border-white/[0.06]">
                          <tr>
                            <th className="px-2.5 py-1.5 font-medium">Date</th>
                            <th className="px-2.5 py-1.5 font-medium">Type</th>
                            <th className="px-2.5 py-1.5 font-medium">Description</th>
                            <th className="px-2.5 py-1.5 font-medium text-right">Amount</th>
                            <th className="px-2.5 py-1.5 font-medium">Account / Goal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.04]">
                          {previewData.preview.sampleMovements.map((m, idx) => (
                            <tr key={idx} className="text-slate-200">
                              <td className="px-2.5 py-1.5 font-mono-tabular">{m.date}</td>
                              <td className="px-2.5 py-1.5">{MOVEMENT_TYPE_LABELS[m.type]}</td>
                              <td className="px-2.5 py-1.5 truncate max-w-[160px]">{m.description || '—'}</td>
                              <td className="px-2.5 py-1.5 font-mono-tabular text-right">
                                {formatEur(m.amountEur)}
                              </td>
                              <td className="px-2.5 py-1.5 truncate max-w-[160px]">
                                {m.type === 'transfer'
                                  ? `${m.locationName} → ${m.toLocationName || '?'}`
                                  : m.type === 'reserve'
                                    ? `${m.goalName} → ${m.toGoalName || '?'}`
                                    : `${m.locationName || '?'} · ${m.goalName}`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {previewData.preview.warnings.length > 0 && (
                    <div className="text-[11px] text-amber-300 space-y-0.5">
                      {previewData.preview.warnings.slice(0, 5).map((w, i) => (
                        <p key={i}>• {w}</p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-2 text-xs">
                      <label htmlFor="sheets-import-mode" className="text-slate-300">
                        Import mode:
                      </label>
                      <select
                        id="sheets-import-mode"
                        value={importMode}
                        onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                        className="h-8 px-2.5 rounded-lg bg-[#111827] border border-white/[0.1] text-xs text-slate-100"
                      >
                        <option value="merge">Merge (keep existing + add new)</option>
                        <option value="replace">Replace current sheet data</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={committing}
                      onClick={() => void handleCommitImport()}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors"
                    >
                      {committing ? 'Importing...' : 'Apply Import'}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Download your complete live finance workbook at any time to open in Google Sheets, Microsoft Excel, or archive locally.
              </p>

              <button
                type="button"
                onClick={() => handleDownload('xlsx')}
                className="w-full p-4 rounded-xl bg-[#0B101B] hover:bg-[#141C2B] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet size={18} className="text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Google Sheets / Excel Workbook (.xlsx)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Includes Movements, Monthly Summary, Goals, Configuration &amp; Recurring Rules tabs
                    </p>
                  </div>
                </div>
                <Download size={15} className="text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleDownload('csv')}
                className="w-full p-4 rounded-xl bg-[#0B101B] hover:bg-[#141C2B] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Download size={18} className="text-blue-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Movements Ledger (.csv)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      UTF-8 comma-separated ledger ready for any spreadsheet tool
                    </p>
                  </div>
                </div>
                <Download size={15} className="text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleDownload('json')}
                className="w-full p-4 rounded-xl bg-[#0B101B] hover:bg-[#141C2B] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Download size={18} className="text-violet-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Structured Finance Template (.json)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Full portable JSON snapshot compatible with the Gestao_Dinheiro schema
                    </p>
                  </div>
                </div>
                <Download size={15} className="text-slate-400 shrink-0" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
