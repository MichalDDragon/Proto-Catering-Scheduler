import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Check, CheckSquare, Pencil, Play, Square, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  boundString,
  boundStringArray,
  createSafeId,
  PROCEDURE_PHASES,
  type Procedure,
  type ProcedurePhase,
  type ProcedureRun,
} from '../types/operations';

interface ProceduresViewProps {
  procedures: Procedure[];
  currentUserUid: string;
  currentUserName: string;
  isManager: boolean;
  isAdmin: boolean;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
}

interface ProcedureFormState {
  title: string;
  phase: ProcedurePhase;
  estimatedMinutes: string;
  summary: string;
  stepsText: string;
  urgent: boolean;
}

const EMPTY_FORM: ProcedureFormState = {
  title: '',
  phase: 'Load-In & Staging',
  estimatedMinutes: '30',
  summary: '',
  stepsText: '',
  urgent: false,
};

export function ProceduresView({
  procedures,
  currentUserUid,
  currentUserName,
  isManager,
  isAdmin,
  createModalOpen,
  onCloseCreateModal,
}: ProceduresViewProps) {
  const [selectedPhase, setSelectedPhase] = useState<'all' | ProcedurePhase>('all');
  const [selectedProcId, setSelectedProcId] = useState<string | null>(null);
  const [runs, setRuns] = useState<ProcedureRun[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [newRunEventName, setNewRunEventName] = useState('');
  const [editingProc, setEditingProc] = useState<Procedure | null>(null);
  const [form, setForm] = useState<ProcedureFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);

  const filtered = procedures.filter(
    (p) => selectedPhase === 'all' || p.phase === selectedPhase
  );

  const selectedProc =
    filtered.find((p) => p.id === selectedProcId) ?? filtered[0] ?? null;

  useEffect(() => {
    if (createModalOpen) {
      setEditingProc(null);
      setForm(EMPTY_FORM);
    }
  }, [createModalOpen]);

  useEffect(() => {
    if (!selectedProc) {
      setRuns([]);
      setActiveRunId(null);
      return;
    }
    const runsPath = `procedures/${selectedProc.id}/runs`;
    const runsRef = collection(db, runsPath);
    const runsQuery = isAdmin
      ? query(runsRef)
      : query(runsRef, where('operatorId', '==', currentUserUid));

    const unsubscribe = onSnapshot(
      runsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProcedureRun, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setRuns(list);
        setActiveRunId((prev) =>
          prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, runsPath)
    );
    return unsubscribe;
  }, [selectedProc?.id, currentUserUid, isAdmin]);

  const activeRun = runs.find((r) => r.id === activeRunId) ?? null;

  const openEditModal = (proc: Procedure) => {
    setEditingProc(proc);
    setForm({
      title: proc.title,
      phase: proc.phase,
      estimatedMinutes: String(proc.estimatedMinutes),
      summary: proc.summary,
      stepsText: proc.steps.join('\n'),
      urgent: Boolean(proc.urgent),
    });
  };

  const closeModal = () => {
    setEditingProc(null);
    onCloseCreateModal();
  };

  const handleSaveProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const steps = boundStringArray(form.stepsText.split('\n'), 20, 220);
    const mins = Math.max(1, Math.min(600, Number(form.estimatedMinutes) || 15));

    try {
      if (editingProc) {
        await updateDoc(doc(db, 'procedures', editingProc.id), {
          title: boundString(form.title, 140),
          phase: form.phase,
          estimatedMinutes: mins,
          summary: boundString(form.summary, 600),
          steps: steps.length > 0 ? steps : ['Verify setup readiness'],
          urgent: form.urgent,
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = createSafeId('proc');
        await setDoc(doc(db, 'procedures', id), {
          title: boundString(form.title, 140),
          phase: form.phase,
          estimatedMinutes: mins,
          summary: boundString(form.summary, 600),
          steps: steps.length > 0 ? steps : ['Verify setup readiness'],
          urgent: form.urgent,
          visibility: 'team',
          createdBy: currentUserUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSelectedProcId(id);
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(
        error,
        editingProc ? OperationType.UPDATE : OperationType.CREATE,
        'procedures'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProcedure = async (proc: Procedure) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'procedures', proc.id));
      if (selectedProcId === proc.id) setSelectedProcId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `procedures/${proc.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleStartRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProc || !newRunEventName.trim()) return;
    setBusy(true);
    const runId = createSafeId('run');
    const path = `procedures/${selectedProc.id}/runs/${runId}`;
    try {
      await setDoc(doc(db, 'procedures', selectedProc.id, 'runs', runId), {
        procedureId: selectedProc.id,
        eventName: boundString(newRunEventName, 140),
        operatorId: currentUserUid,
        operatorName: boundString(currentUserName, 120),
        completedStepIndices: [],
        totalSteps: Math.max(1, selectedProc.steps.length),
        status: 'in_progress',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewRunEventName('');
      setActiveRunId(runId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStep = async (stepIndex: number) => {
    if (!selectedProc || !activeRun || activeRun.status === 'completed') return;
    const exists = activeRun.completedStepIndices.includes(stepIndex);
    const nextIndices = exists
      ? activeRun.completedStepIndices.filter((i) => i !== stepIndex)
      : [...activeRun.completedStepIndices, stepIndex].sort((a, b) => a - b);

    const path = `procedures/${selectedProc.id}/runs/${activeRun.id}`;
    try {
      await updateDoc(doc(db, 'procedures', selectedProc.id, 'runs', activeRun.id), {
        completedStepIndices: nextIndices,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleCompleteRun = async () => {
    if (!selectedProc || !activeRun) return;
    setBusy(true);
    const allIndices = selectedProc.steps.map((_, idx) => idx);
    const path = `procedures/${selectedProc.id}/runs/${activeRun.id}`;
    try {
      await updateDoc(doc(db, 'procedures', selectedProc.id, 'runs', activeRun.id), {
        completedStepIndices: allIndices,
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setBusy(false);
    }
  };

  const isModalVisible = createModalOpen || editingProc !== null;

  return (
    <div className="space-y-6">
      {/* Phase Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setSelectedPhase('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            selectedPhase === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All Phases
        </button>
        {PROCEDURE_PHASES.map((phase) => (
          <button
            key={phase}
            type="button"
            onClick={() => setSelectedPhase(phase)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              selectedPhase === phase
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {phase}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No procedures in this phase</p>
          <p className="text-xs text-slate-500 mt-1">
            Add step-by-step SOP checklists for kitchen prep, load-in, transport, and breakdown.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Master List */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
            {filtered.map((proc) => {
              const isSelected = selectedProc?.id === proc.id;
              return (
                <button
                  key={proc.id}
                  type="button"
                  onClick={() => setSelectedProcId(proc.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs text-slate-500">
                    {proc.phase} · <span className="font-mono-tabular">{proc.estimatedMinutes} min</span>
                    {proc.urgent && (
                      <span className="text-amber-700 font-medium"> · Urgent update</span>
                    )}
                  </p>
                  <p className="font-display text-sm font-semibold text-slate-900 mt-0.5">
                    {proc.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
                    {proc.steps.length} steps
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Detail & Live Checklist Runner */}
          {selectedProc && (
            <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <p className="text-xs text-slate-500">
                    {selectedProc.phase} · Estimated{' '}
                    <span className="font-mono-tabular">{selectedProc.estimatedMinutes} min</span>
                    {selectedProc.urgent && (
                      <span className="text-amber-700 font-medium"> · Urgent update</span>
                    )}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-slate-900 mt-1">
                    {selectedProc.title}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {selectedProc.summary}
                  </p>
                </div>
                {isManager && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedProc)}
                      aria-label="Edit procedure"
                      className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteProcedure(selectedProc)}
                      aria-label="Delete procedure"
                      className="p-2 text-slate-400 hover:text-red-700 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Start a Live Event Checklist Run */}
              <form
                onSubmit={(e) => void handleStartRun(e)}
                className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <input
                  type="text"
                  maxLength={140}
                  value={newRunEventName}
                  onChange={(e) => setNewRunEventName(e.target.value)}
                  placeholder="Enter event name to start a live checklist run..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <button
                  type="submit"
                  disabled={busy || !newRunEventName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Checklist Run
                </button>
              </form>

              {/* Run Selector Tabs */}
              {runs.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                  <span className="text-xs font-medium text-slate-500 mr-1">Active Runs:</span>
                  {runs.slice(0, 6).map((run) => (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => setActiveRunId(run.id)}
                      className={`px-3 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        activeRun?.id === run.id
                          ? 'bg-teal-50 border-teal-700 text-teal-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {run.eventName} ·{' '}
                      <span className="font-mono-tabular">
                        {run.completedStepIndices.length}/{run.totalSteps}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Checklist Steps */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>
                    {activeRun
                      ? `Executing for ${activeRun.eventName} (${activeRun.operatorName})`
                      : 'Standard Ordered Steps (start a run above to check off items)'}
                  </span>
                  {activeRun && (
                    <span
                      className={`font-mono-tabular font-medium ${
                        activeRun.status === 'completed' ? 'text-emerald-700' : 'text-teal-700'
                      }`}
                    >
                      {activeRun.status === 'completed'
                        ? 'Completed'
                        : `${activeRun.completedStepIndices.length}/${selectedProc.steps.length} complete`}
                    </span>
                  )}
                </div>

                {selectedProc.steps.map((step, index) => {
                  const checked = activeRun?.completedStepIndices.includes(index) ?? false;
                  const interactive = Boolean(activeRun && activeRun.status !== 'completed');
                  return (
                    <button
                      key={index}
                      type="button"
                      disabled={!interactive}
                      onClick={() => void handleToggleStep(index)}
                      className={`w-full text-left flex items-start gap-3 p-3.5 rounded-lg border transition-colors ${
                        checked
                          ? 'bg-emerald-50/40 border-emerald-200 text-slate-500'
                          : 'bg-white border-slate-200 text-slate-800'
                      } ${interactive ? 'hover:border-teal-600 cursor-pointer' : 'cursor-default'}`}
                    >
                      <span className="mt-0.5 shrink-0 text-teal-700">
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300" />
                        )}
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-400 mt-0.5 shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className={`text-sm leading-relaxed ${checked ? 'line-through' : ''}`}>
                        {step}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeRun && activeRun.status !== 'completed' && (
                <div className="flex items-center justify-end pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCompleteRun()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark Procedure Completed
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Procedure Modal */}
      {isModalVisible && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingProc ? 'Edit Procedure' : 'New Standard Operating Procedure'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveProcedure(e)} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Procedure Title</label>
                <input
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Operations Phase</label>
                  <select
                    value={form.phase}
                    onChange={(e) => setForm({ ...form, phase: e.target.value as ProcedurePhase })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    {PROCEDURE_PHASES.map((phase) => (
                      <option key={phase} value={phase}>
                        {phase}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estimated Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    required
                    value={form.estimatedMinutes}
                    onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Summary</label>
                <textarea
                  required
                  rows={2}
                  maxLength={600}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ordered Checklist Steps (one per line, max 20)
                </label>
                <textarea
                  required
                  rows={6}
                  value={form.stepsText}
                  onChange={(e) => setForm({ ...form, stepsText: e.target.value })}
                  placeholder="Confirm loading dock access&#10;Unload sanitation kit first&#10;Verify food temperatures upon arrival"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.urgent}
                  onChange={(e) => setForm({ ...form, urgent: e.target.checked })}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Flag as urgent procedure update (notifies crew in top bar)
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProc ? 'Save Changes' : 'Publish Procedure'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
