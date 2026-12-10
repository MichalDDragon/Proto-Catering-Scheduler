import { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, Pencil, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  boundString,
  boundStringArray,
  createSafeId,
  STANDARD_CATEGORIES,
  type CateringStandard,
  type StandardCategory,
} from '../types/operations';

interface StandardsViewProps {
  standards: CateringStandard[];
  acknowledgedStandardIds: Set<string>;
  currentUserUid: string;
  currentUserName: string;
  isManager: boolean;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
}

interface StandardFormState {
  title: string;
  category: StandardCategory;
  threshold: string;
  summary: string;
  requirementsText: string;
  mandatory: boolean;
  revision: string;
}

const EMPTY_FORM: StandardFormState = {
  title: '',
  category: 'Food Safety & HACCP',
  threshold: '',
  summary: '',
  requirementsText: '',
  mandatory: true,
  revision: 'Rev 1.0',
};

export function StandardsView({
  standards,
  acknowledgedStandardIds,
  currentUserUid,
  currentUserName,
  isManager,
  createModalOpen,
  onCloseCreateModal,
}: StandardsViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | StandardCategory>('all');
  const [editingStandard, setEditingStandard] = useState<CateringStandard | null>(null);
  const [form, setForm] = useState<StandardFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (createModalOpen) {
      setEditingStandard(null);
      setForm(EMPTY_FORM);
    }
  }, [createModalOpen]);

  const filtered = standards.filter(
    (s) => selectedCategory === 'all' || s.category === selectedCategory
  );

  const openEditModal = (std: CateringStandard) => {
    setEditingStandard(std);
    setForm({
      title: std.title,
      category: std.category,
      threshold: std.threshold,
      summary: std.summary,
      requirementsText: std.requirements.join('\n'),
      mandatory: std.mandatory,
      revision: std.revision,
    });
  };

  const closeModal = () => {
    setEditingStandard(null);
    onCloseCreateModal();
  };

  const handleSaveStandard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const reqs = boundStringArray(form.requirementsText.split('\n'), 15, 220);

    try {
      if (editingStandard) {
        await updateDoc(doc(db, 'standards', editingStandard.id), {
          title: boundString(form.title, 140),
          category: form.category,
          threshold: boundString(form.threshold, 160),
          summary: boundString(form.summary, 600),
          requirements: reqs,
          mandatory: form.mandatory,
          revision: boundString(form.revision, 32),
          updatedBy: currentUserUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = createSafeId('std');
        await setDoc(doc(db, 'standards', id), {
          title: boundString(form.title, 140),
          category: form.category,
          threshold: boundString(form.threshold, 160),
          summary: boundString(form.summary, 600),
          requirements: reqs,
          mandatory: form.mandatory,
          revision: boundString(form.revision, 32),
          visibility: 'team',
          updatedBy: currentUserUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(
        error,
        editingStandard ? OperationType.UPDATE : OperationType.CREATE,
        'standards'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAcknowledge = async (std: CateringStandard) => {
    setBusyId(std.id);
    const ackRef = doc(db, 'standards', std.id, 'acknowledgments', currentUserUid);
    try {
      await setDoc(ackRef, {
        standardId: std.id,
        userId: currentUserUid,
        employeeName: boundString(currentUserName, 120),
        revision: boundString(std.revision, 32),
        acknowledgedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `standards/${std.id}/acknowledgments/${currentUserUid}`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (std: CateringStandard) => {
    setBusyId(std.id);
    try {
      await deleteDoc(doc(db, 'standards', std.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `standards/${std.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const isModalVisible = createModalOpen || editingStandard !== null;

  return (
    <div className="space-y-6">
      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All Standards
        </button>
        {STANDARD_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              selectedCategory === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Standards List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No standards in this category</p>
          <p className="text-xs text-slate-500 mt-1">
            Publish food safety, uniform, plating, or allergen standards for your catering crew.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((std) => {
            const isAcked = acknowledgedStandardIds.has(std.id);
            return (
              <article
                key={std.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {std.category} · {std.revision}
                        {std.mandatory ? ' · Mandatory' : ' · Recommended'}
                      </p>
                      <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
                        {std.title}
                      </h3>
                    </div>
                    {isManager && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(std)}
                          aria-label="Edit standard"
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === std.id}
                          onClick={() => void handleDelete(std)}
                          aria-label="Delete standard"
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Measurable Threshold */}
                  <div className="mt-4 py-2.5 px-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-[11px] font-medium text-slate-500 block">
                      Compliance Threshold
                    </span>
                    <span className="font-mono-tabular text-xs font-medium text-slate-900 mt-0.5 block">
                      {std.threshold}
                    </span>
                  </div>

                  <p className="mt-4 text-sm text-slate-600 leading-relaxed">{std.summary}</p>

                  {std.requirements.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                      {std.requirements.map((req, idx) => (
                        <li key={idx} className="text-xs text-slate-700 flex items-start gap-2.5">
                          <span className="font-mono-tabular text-slate-400 shrink-0">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <span className="leading-relaxed">{req}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Acknowledgment Footer */}
                <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                  {isAcked ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Acknowledged ({std.revision})</span>
                    </div>
                  ) : (
                    <span className="text-xs text-amber-700 font-medium">
                      Pending your sign-off
                    </span>
                  )}

                  {!isAcked && (
                    <button
                      type="button"
                      disabled={busyId === std.id}
                      onClick={() => void handleAcknowledge(std)}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {busyId === std.id ? 'Recording...' : 'Acknowledge Standard'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Standard Modal */}
      {isModalVisible && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingStandard ? 'Edit Catering Standard' : 'Add Catering Standard'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveStandard(e)} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Hot & Cold Holding Temperature Control"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as StandardCategory })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    {STANDARD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Revision</label>
                  <input
                    required
                    maxLength={32}
                    value={form.revision}
                    onChange={(e) => setForm({ ...form, revision: e.target.value })}
                    placeholder="Rev 1.0"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Measurable Threshold
                </label>
                <input
                  required
                  maxLength={160}
                  value={form.threshold}
                  onChange={(e) => setForm({ ...form, threshold: e.target.value })}
                  placeholder="e.g., Hot >= 140°F · Cold <= 41°F"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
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
                  Requirements (one per line, max 15)
                </label>
                <textarea
                  rows={5}
                  value={form.requirementsText}
                  onChange={(e) => setForm({ ...form, requirementsText: e.target.value })}
                  placeholder="Sanitize probe thermometer before every reading&#10;Log temperatures at kitchen departure and venue arrival"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.mandatory}
                  onChange={(e) => setForm({ ...form, mandatory: e.target.checked })}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Mandatory crew acknowledgment required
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
                  {saving ? 'Saving...' : editingStandard ? 'Save Changes' : 'Publish Standard'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
