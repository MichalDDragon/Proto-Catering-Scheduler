import { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { seedDefaultOpportunityCategories } from '../lib/seedData';
import {
  boundString,
  boundStringArray,
  createSafeId,
  type OpportunityCategoryRecord,
} from '../types/operations';

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  categories: OpportunityCategoryRecord[];
  hasStoredCategories: boolean;
  currentUserUid: string;
}

export function CategoryManagerModal({
  open,
  onClose,
  categories,
  hasStoredCategories,
  currentUserUid,
}: CategoryManagerModalProps) {
  const [initializing, setInitializing] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryRoles, setNewCategoryRoles] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  const [newRoleByCat, setNewRoleByCat] = useState<Record<string, string>>({});
  const [editingRoleKey, setEditingRoleKey] = useState<string | null>(null);
  const [editingRoleValue, setEditingRoleValue] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Automatically persist default categories into Firestore the first time a manager opens the backend
  useEffect(() => {
    if (!open || hasStoredCategories || initializing) return;
    setInitializing(true);
    void seedDefaultOpportunityCategories(currentUserUid).finally(() => {
      setInitializing(false);
    });
  }, [open, hasStoredCategories, currentUserUid, initializing]);

  if (!open) return null;

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = boundString(newCategoryName, 80);
    if (!cleanName) return;

    setAddingCategory(true);
    const id = createSafeId('cat');
    const parsedRoles = boundStringArray(
      newCategoryRoles.split(/[\n,]+/),
      30,
      80
    );
    const nextOrder =
      categories.length > 0
        ? Math.min(1000, Math.max(...categories.map((c) => c.sortOrder)) + 1)
        : 0;

    try {
      await setDoc(doc(db, 'opportunityCategories', id), {
        name: cleanName,
        roles: parsedRoles,
        sortOrder: nextOrder,
        visibility: 'team',
        createdBy: currentUserUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewCategoryName('');
      setNewCategoryRoles('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `opportunityCategories/${id}`);
    } finally {
      setAddingCategory(false);
    }
  };

  const handleSaveCategoryName = async (cat: OpportunityCategoryRecord) => {
    const cleanName = boundString(editingCatName, 80);
    if (!cleanName) return;
    setBusyKey(`cat_${cat.id}`);
    try {
      await updateDoc(doc(db, 'opportunityCategories', cat.id), {
        name: cleanName,
        updatedAt: serverTimestamp(),
      });
      setEditingCatId(null);
      setEditingCatName('');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `opportunityCategories/${cat.id}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteCategory = async (cat: OpportunityCategoryRecord) => {
    setBusyKey(`del_${cat.id}`);
    try {
      await deleteDoc(doc(db, 'opportunityCategories', cat.id));
      setConfirmDeleteCatId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `opportunityCategories/${cat.id}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddRole = async (cat: OpportunityCategoryRecord) => {
    const raw = newRoleByCat[cat.id] || '';
    const cleanRole = boundString(raw, 80);
    if (!cleanRole || cat.roles.length >= 30) return;
    if (cat.roles.some((r) => r.toLowerCase() === cleanRole.toLowerCase())) {
      setNewRoleByCat((prev) => ({ ...prev, [cat.id]: '' }));
      return;
    }

    setBusyKey(`addrole_${cat.id}`);
    try {
      await updateDoc(doc(db, 'opportunityCategories', cat.id), {
        roles: boundStringArray([...cat.roles, cleanRole], 30, 80),
        updatedAt: serverTimestamp(),
      });
      setNewRoleByCat((prev) => ({ ...prev, [cat.id]: '' }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `opportunityCategories/${cat.id}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRoleEdit = async (cat: OpportunityCategoryRecord, roleIndex: number) => {
    const cleanRole = boundString(editingRoleValue, 80);
    if (!cleanRole) return;
    const nextRoles = cat.roles.map((r, idx) => (idx === roleIndex ? cleanRole : r));
    setBusyKey(`editrole_${cat.id}_${roleIndex}`);
    try {
      await updateDoc(doc(db, 'opportunityCategories', cat.id), {
        roles: boundStringArray(nextRoles, 30, 80),
        updatedAt: serverTimestamp(),
      });
      setEditingRoleKey(null);
      setEditingRoleValue('');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `opportunityCategories/${cat.id}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteRole = async (cat: OpportunityCategoryRecord, roleIndex: number) => {
    const nextRoles = cat.roles.filter((_, idx) => idx !== roleIndex);
    setBusyKey(`delrole_${cat.id}_${roleIndex}`);
    try {
      await updateDoc(doc(db, 'opportunityCategories', cat.id), {
        roles: boundStringArray(nextRoles, 30, 80),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `opportunityCategories/${cat.id}`);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Manage Work Opportunity Categories &amp; Roles
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes sync immediately to shift filters and the Post Opportunity form.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close category manager"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Add New Category Form */}
          <form
            onSubmit={(e) => void handleAddCategory(e)}
            className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
          >
            <p className="text-xs font-semibold text-slate-800">Add New Category</p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <input
                  required
                  maxLength={80}
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Category name (e.g., Bar Service)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="sm:col-span-5">
                <input
                  value={newCategoryRoles}
                  onChange={(e) => setNewCategoryRoles(e.target.value)}
                  placeholder="Initial roles, comma-separated (optional)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={addingCategory || initializing || !newCategoryName.trim()}
                  className="w-full h-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </form>

          {/* Existing Categories & Roles List */}
          {initializing ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Initializing default categories in database...
            </div>
          ) : categories.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No categories configured yet. Add your first category above.
            </div>
          ) : (
            <div className="space-y-4">
              {categories.map((cat) => {
                const isEditingCat = editingCatId === cat.id;
                const isConfirmingDelete = confirmDeleteCatId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className="border border-slate-200 rounded-xl bg-white overflow-hidden"
                  >
                    {/* Category Header */}
                    <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      {isEditingCat ? (
                        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                          <input
                            maxLength={80}
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 text-sm bg-white border border-teal-700 rounded-md focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `cat_${cat.id}` || !editingCatName.trim()}
                            onClick={() => void handleSaveCategoryName(cat)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <h3 className="font-display text-sm font-semibold text-slate-900">
                            {cat.name}
                          </h3>
                          <span className="font-mono-tabular text-xs text-slate-500">
                            {cat.roles.length} {cat.roles.length === 1 ? 'role' : 'roles'}
                          </span>
                        </div>
                      )}

                      {!isEditingCat && (
                        <div className="flex items-center gap-1.5">
                          {isConfirmingDelete ? (
                            <>
                              <span className="text-xs text-red-700 mr-1">Delete category?</span>
                              <button
                                type="button"
                                disabled={busyKey === `del_${cat.id}`}
                                onClick={() => void handleDeleteCategory(cat)}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(null)}
                                className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditingCatName(cat.name);
                                }}
                                aria-label={`Rename ${cat.name}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Rename
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(cat.id)}
                                aria-label={`Delete ${cat.name}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Roles List */}
                    <div className="p-4 space-y-2">
                      {cat.roles.length === 0 ? (
                        <p className="text-xs text-slate-400">No roles assigned to this category yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg">
                          {cat.roles.map((role, roleIdx) => {
                            const roleKey = `${cat.id}_${roleIdx}`;
                            const isEditingRole = editingRoleKey === roleKey;
                            return (
                              <div
                                key={roleKey}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                {isEditingRole ? (
                                  <div className="flex items-center gap-2 flex-1">
                                    <input
                                      maxLength={80}
                                      value={editingRoleValue}
                                      onChange={(e) => setEditingRoleValue(e.target.value)}
                                      className="flex-1 px-2 py-1 text-xs bg-white border border-teal-700 rounded focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={busyKey === `editrole_${roleKey}` || !editingRoleValue.trim()}
                                      onClick={() => void handleSaveRoleEdit(cat, roleIdx)}
                                      className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingRoleKey(null)}
                                      className="px-1.5 py-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <span className="text-slate-800 font-medium">{role}</span>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingRoleKey(roleKey);
                                          setEditingRoleValue(role);
                                        }}
                                        aria-label={`Edit role ${role}`}
                                        className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyKey === `delrole_${roleKey}`}
                                        onClick={() => void handleDeleteRole(cat, roleIdx)}
                                        aria-label={`Delete role ${role}`}
                                        className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Add Role Inline Input */}
                      <div className="flex items-center gap-2 pt-2">
                        <input
                          maxLength={80}
                          value={newRoleByCat[cat.id] || ''}
                          onChange={(e) =>
                            setNewRoleByCat((prev) => ({ ...prev, [cat.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddRole(cat);
                            }
                          }}
                          placeholder={`Add a role to ${cat.name}...`}
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                        />
                        <button
                          type="button"
                          disabled={
                            busyKey === `addrole_${cat.id}` ||
                            !(newRoleByCat[cat.id] || '').trim() ||
                            cat.roles.length >= 30
                          }
                          onClick={() => void handleAddRole(cat)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Role
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
