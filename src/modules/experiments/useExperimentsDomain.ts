import { useCallback, useRef, useState } from 'react';
import { requestJsonWithToast, type ShowToastFn } from '../../shared/api/httpClient.ts';
import type {
  CognitiveScript,
  CognitiveScriptType,
  EnergyImpact,
  ExperimentPact,
  FieldNote,
  FieldNoteType,
  GrowthLoopDecision,
  KairosEnergyMode,
  PactCheckInStatus,
  PactFrequency,
  PactFrequencyRule,
  PactStatus,
  PlusMinusNextEntry,
  ResistanceCheckIn,
  ResistanceLens,
} from '../../shared/types/index.ts';

export interface PactDraftInput {
  action: string;
  durationLabel: string;
  targetDays: number;
  frequency: PactFrequency;
  frequencyRule?: PactFrequencyRule | '';
  frequencyCount?: number | null;
  kairosMode: KairosEnergyMode;
  hypothesis?: string;
  purposefulWhy?: string;
  categoryId?: string;
  status?: PactStatus;
  startDate?: string;
  endDate?: string;
  linkedScriptId?: string;
  growthDecision?: GrowthLoopDecision;
  reflectionSummary?: string;
  statement?: string;
}

export interface FieldNoteDraftInput {
  text: string;
  noteType?: FieldNoteType;
  energyImpact?: EnergyImpact;
  date?: string;
  time?: string;
  linkedPactId?: string;
}

export interface CognitiveScriptDraftInput {
  scriptType: CognitiveScriptType;
  oldBelief: string;
  curiosityReframe?: string;
  convertedPactId?: string;
  unlearned?: boolean;
}

export interface ResistanceDraftInput {
  lens: ResistanceLens;
  signal: string;
  adjustment?: string;
  date?: string;
  pactId?: string;
  taskId?: string;
}

export interface PlusMinusNextDraftInput {
  title?: string;
  date?: string;
  pactId?: string;
  plus: string[];
  minus: string[];
  next: string[];
  learnInPublicSummary?: string;
}

export function useExperimentsDomain(showToast: ShowToastFn) {
  const [pacts, setPacts] = useState<ExperimentPact[]>([]);
  const [fieldNotes, setFieldNotes] = useState<FieldNote[]>([]);
  const [cognitiveScripts, setCognitiveScripts] = useState<CognitiveScript[]>([]);
  const [resistanceLogs, setResistanceLogs] = useState<ResistanceCheckIn[]>([]);
  const [plusMinusNext, setPlusMinusNext] = useState<PlusMinusNextEntry[]>([]);
  const [experimentsExportPath, setExperimentsExportPath] = useState('');
  const [experimentsLoaded, setExperimentsLoaded] = useState(false);
  const [experimentsLoading, setExperimentsLoading] = useState(false);
  const experimentsLoadedRef = useRef(false);
  const experimentsInflightRef = useRef<Promise<void> | null>(null);

  const markExperimentsLoaded = useCallback((loaded: boolean) => {
    experimentsLoadedRef.current = loaded;
    setExperimentsLoaded(loaded);
  }, []);

  const ensureExperimentsLoaded = useCallback(
    async (options?: { force?: boolean }): Promise<void> => {
      if (!options?.force && experimentsLoadedRef.current) return;
      if (experimentsInflightRef.current) {
        return experimentsInflightRef.current;
      }
      setExperimentsLoading(true);
      const promise = (async () => {
        try {
          const data = await requestJsonWithToast<{
            pacts?: ExperimentPact[];
            fieldNotes?: FieldNote[];
            cognitiveScripts?: CognitiveScript[];
            resistanceLogs?: ResistanceCheckIn[];
            plusMinusNext?: PlusMinusNextEntry[];
            experimentsExportPath?: string;
          }>(
            '/api/experiments',
            undefined,
            'Could not load experiments data',
            showToast
          );
          if (Array.isArray(data.pacts)) setPacts(data.pacts);
          if (Array.isArray(data.fieldNotes)) setFieldNotes(data.fieldNotes);
          if (Array.isArray(data.cognitiveScripts)) {
            setCognitiveScripts(data.cognitiveScripts);
          }
          if (Array.isArray(data.resistanceLogs)) {
            setResistanceLogs(data.resistanceLogs);
          }
          if (Array.isArray(data.plusMinusNext)) {
            setPlusMinusNext(data.plusMinusNext);
          }
          if (typeof data.experimentsExportPath === 'string') {
            setExperimentsExportPath(data.experimentsExportPath);
          }
          markExperimentsLoaded(true);
        } finally {
          experimentsInflightRef.current = null;
          setExperimentsLoading(false);
        }
      })();
      experimentsInflightRef.current = promise;
      return promise;
    },
    [markExperimentsLoaded, showToast]
  );

  const createPact = useCallback(
    async (input: PactDraftInput): Promise<ExperimentPact> => {
      const data = await requestJsonWithToast<{
        pact: ExperimentPact;
        pacts?: ExperimentPact[];
      }>(
        '/api/experiments/pacts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not create pact',
        showToast
      );
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      const created = data.pact;
      showToast(`Started pact: "${created.statement}"`);
      return created;
    },
    [showToast]
  );

  const updatePact = useCallback(
    async (id: string, patch: Partial<PactDraftInput>): Promise<ExperimentPact> => {
      const data = await requestJsonWithToast<{
        pact: ExperimentPact;
        pacts?: ExperimentPact[];
      }>(
        `/api/experiments/pacts/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        },
        'Could not update pact',
        showToast
      );
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      return data.pact;
    },
    [showToast]
  );

  const checkInPact = useCallback(
    async (
      id: string,
      payload: {
        date?: string;
        status?: PactCheckInStatus;
        note?: string;
        energy?: EnergyImpact;
        remove?: boolean;
      }
    ): Promise<ExperimentPact> => {
      const data = await requestJsonWithToast<{
        pact: ExperimentPact;
        pacts?: ExperimentPact[];
      }>(
        `/api/experiments/pacts/${encodeURIComponent(id)}/checkin`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        'Could not log check-in',
        showToast
      );
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      if (!payload.remove) {
        showToast(
          payload.status === 'skipped-data'
            ? 'Logged neutral observation — zero judgment'
            : 'Logged check-in (+1 data point)'
        );
      }
      return data.pact;
    },
    [showToast]
  );

  const deletePact = useCallback(
    async (id: string): Promise<void> => {
      const data = await requestJsonWithToast<{ pacts?: ExperimentPact[] }>(
        `/api/experiments/pacts/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete pact',
        showToast
      );
      if (Array.isArray(data.pacts)) setPacts(data.pacts);
      showToast('Pact archived');
    },
    [showToast]
  );

  const createFieldNote = useCallback(
    async (input: FieldNoteDraftInput): Promise<FieldNote> => {
      const data = await requestJsonWithToast<{
        fieldNote: FieldNote;
        fieldNotes?: FieldNote[];
      }>(
        '/api/experiments/field-notes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not save field note',
        showToast
      );
      if (Array.isArray(data.fieldNotes)) setFieldNotes(data.fieldNotes);
      showToast('Captured field note');
      return data.fieldNote;
    },
    [showToast]
  );

  const deleteFieldNote = useCallback(
    async (id: string): Promise<void> => {
      const data = await requestJsonWithToast<{ fieldNotes?: FieldNote[] }>(
        `/api/experiments/field-notes/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete field note',
        showToast
      );
      if (Array.isArray(data.fieldNotes)) setFieldNotes(data.fieldNotes);
    },
    [showToast]
  );

  const createCognitiveScript = useCallback(
    async (input: CognitiveScriptDraftInput): Promise<CognitiveScript> => {
      const data = await requestJsonWithToast<{
        script: CognitiveScript;
        cognitiveScripts?: CognitiveScript[];
      }>(
        '/api/experiments/scripts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not save script',
        showToast
      );
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
      showToast('Saved script examination');
      return data.script;
    },
    [showToast]
  );

  const updateCognitiveScript = useCallback(
    async (
      id: string,
      patch: Partial<CognitiveScriptDraftInput>
    ): Promise<CognitiveScript> => {
      const data = await requestJsonWithToast<{
        script: CognitiveScript;
        cognitiveScripts?: CognitiveScript[];
      }>(
        `/api/experiments/scripts/${encodeURIComponent(id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        },
        'Could not update script',
        showToast
      );
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
      return data.script;
    },
    [showToast]
  );

  const deleteCognitiveScript = useCallback(
    async (id: string): Promise<void> => {
      const data = await requestJsonWithToast<{
        cognitiveScripts?: CognitiveScript[];
      }>(
        `/api/experiments/scripts/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete script',
        showToast
      );
      if (Array.isArray(data.cognitiveScripts)) {
        setCognitiveScripts(data.cognitiveScripts);
      }
    },
    [showToast]
  );

  const createResistanceLog = useCallback(
    async (input: ResistanceDraftInput): Promise<ResistanceCheckIn> => {
      const data = await requestJsonWithToast<{
        resistanceLog: ResistanceCheckIn;
        resistanceLogs?: ResistanceCheckIn[];
      }>(
        '/api/experiments/resistance',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not log resistance check-in',
        showToast
      );
      if (Array.isArray(data.resistanceLogs)) {
        setResistanceLogs(data.resistanceLogs);
      }
      showToast('Logged Triple-Check adjustment');
      return data.resistanceLog;
    },
    [showToast]
  );

  const createPlusMinusNext = useCallback(
    async (input: PlusMinusNextDraftInput): Promise<PlusMinusNextEntry> => {
      const data = await requestJsonWithToast<{
        review: PlusMinusNextEntry;
        plusMinusNext?: PlusMinusNextEntry[];
      }>(
        '/api/experiments/reviews',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not save Plus-Minus-Next review',
        showToast
      );
      if (Array.isArray(data.plusMinusNext)) {
        setPlusMinusNext(data.plusMinusNext);
      }
      showToast('Saved Plus-Minus-Next reflection');
      return data.review;
    },
    [showToast]
  );

  const deletePlusMinusNext = useCallback(
    async (id: string): Promise<void> => {
      const data = await requestJsonWithToast<{
        plusMinusNext?: PlusMinusNextEntry[];
      }>(
        `/api/experiments/reviews/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Could not delete review',
        showToast
      );
      if (Array.isArray(data.plusMinusNext)) {
        setPlusMinusNext(data.plusMinusNext);
      }
    },
    [showToast]
  );

  const exportExperimentMarkdown = useCallback(
    async (payload: {
      folderPath: string;
      fileName: string;
      markdown: string;
    }): Promise<{ filePath: string; folderPath: string }> => {
      const data = await requestJsonWithToast<{
        filePath: string;
        folderPath: string;
      }>(
        '/api/experiments/export-markdown',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        'Could not write Markdown note',
        showToast
      );
      if (typeof data.folderPath === 'string') {
        setExperimentsExportPath(data.folderPath);
      }
      showToast(`Exported Markdown to ${data.filePath}`);
      return { filePath: data.filePath, folderPath: data.folderPath };
    },
    [showToast]
  );

  return {
    pacts,
    setPacts,
    fieldNotes,
    setFieldNotes,
    cognitiveScripts,
    setCognitiveScripts,
    resistanceLogs,
    setResistanceLogs,
    plusMinusNext,
    setPlusMinusNext,
    experimentsExportPath,
    setExperimentsExportPath,
    experimentsLoaded,
    experimentsLoading,
    markExperimentsLoaded,
    ensureExperimentsLoaded,
    createPact,
    updatePact,
    checkInPact,
    deletePact,
    createFieldNote,
    deleteFieldNote,
    createCognitiveScript,
    updateCognitiveScript,
    deleteCognitiveScript,
    createResistanceLog,
    createPlusMinusNext,
    deletePlusMinusNext,
    exportExperimentMarkdown,
  };
}
