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
  writeBatch,
} from 'firebase/firestore';
import { Check, Pencil, Plus, Search, SlidersHorizontal, Trash2, Users, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CategoryManagerModal } from './CategoryManagerModal';
import {
  boundString,
  boundStringArray,
  createSafeId,
  formatOpportunityLocationSummary,
  getOpportunityLocations,
  type CustomFieldValue,
  type OpportunityCategory,
  type OpportunityCategoryRecord,
  type OpportunityFieldDef,
  type OpportunityFieldType,
  type OpportunityStatus,
  type ShiftClaim,
  type WorkOpportunity,
} from '../types/operations';

interface OpportunitiesViewProps {
  opportunities: WorkOpportunity[];
  categories: OpportunityCategoryRecord[];
  hasStoredCategories: boolean;
  fieldDefs: OpportunityFieldDef[];
  currentUserUid: string;
  currentUserName: string;
  isManager: boolean;
  isAdmin: boolean;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
}

const STATUS_FILTERS: Array<{ id: 'all' | OpportunityStatus; label: string }> = [
  { id: 'all', label: 'All Shifts' },
  { id: 'open', label: 'Open' },
  { id: 'filled', label: 'Filled' },
  { id: 'completed', label: 'Completed' },
];

const STATUS_DISPLAY: Record<OpportunityStatus, { label: string; color: string }> = {
  open: { label: 'Open', color: 'text-teal-700 font-medium' },
  filled: { label: 'Filled', color: 'text-emerald-700 font-medium' },
  completed: { label: 'Completed', color: 'text-slate-500' },
  cancelled: { label: 'Cancelled', color: 'text-red-700' },
};

interface OpportunityFormState {
  title: string;
  category: OpportunityCategory;
  eventName: string;
  locations: string[];
  eventDate: string;
  startTime: string;
  endTime: string;
  roleNeeded: string;
  hourlyRate: string;
  slotsTotal: string;
  dressCode: string;
  notes: string;
  status: OpportunityStatus;
}

const EMPTY_FORM: OpportunityFormState = {
  title: '',
  category: 'Catering Event',
  eventName: '',
  locations: [''],
  eventDate: new Date().toISOString().slice(0, 10),
  startTime: '15:00',
  endTime: '22:00',
  roleNeeded: 'Banquet Server',
  hourlyRate: '28',
  slotsTotal: '4',
  dressCode: 'White bistro shirt, black trousers, non-slip shoes',
  notes: '',
  status: 'open',
};

export function OpportunitiesView({
  opportunities,
  categories,
  hasStoredCategories,
  fieldDefs,
  currentUserUid,
  currentUserName,
  isManager,
  isAdmin,
  createModalOpen,
  onCloseCreateModal,
}: OpportunitiesViewProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | OpportunityStatus>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | OpportunityCategory>('all');
  const [filterRole, setFilterRole] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [customRoleMode, setCustomRoleMode] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [selectedOpp, setSelectedOpp] = useState<WorkOpportunity | null>(null);
  const [claims, setClaims] = useState<ShiftClaim[]>([]);
  const [editingOpp, setEditingOpp] = useState<WorkOpportunity | null>(null);
  const [form, setForm] = useState<OpportunityFormState>(EMPTY_FORM);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [addingFieldOpen, setAddingFieldOpen] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<OpportunityFieldType>('text');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [savingFieldDef, setSavingFieldDef] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const getRolesForCategory = (categoryName: string): string[] => {
    const match = categories.find((c) => c.name === categoryName);
    return match ? match.roles : [];
  };

  useEffect(() => {
    if (createModalOpen) {
      const firstCat = categories[0];
      setEditingOpp(null);
      setForm({
        ...EMPTY_FORM,
        category: firstCat?.name ?? 'Catering Event',
        roleNeeded: firstCat?.roles[0] ?? 'Banquet Server',
      });
      setCustomValues({});
      setAddingFieldOpen(false);
      setCustomRoleMode(!(firstCat && firstCat.roles.length > 0));
    }
  }, [createModalOpen, categories]);

  useEffect(() => {
    if (!selectedOpp) {
      setClaims([]);
      return;
    }
    const claimsPath = `opportunities/${selectedOpp.id}/claims`;
    const claimsRef = collection(db, claimsPath);
    const claimsQuery = isAdmin
      ? query(claimsRef)
      : query(claimsRef, where('userId', '==', currentUserUid));

    const unsubscribe = onSnapshot(
      claimsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ShiftClaim, 'id'>),
        }));
        setClaims(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, claimsPath)
    );
    return unsubscribe;
  }, [selectedOpp, currentUserUid, isAdmin]);

  const filtered = opportunities.filter((opp) => {
    const oppCategory = opp.category ?? 'Catering Event';
    if (filterStatus !== 'all' && opp.status !== filterStatus) return false;
    if (filterCategory !== 'all' && oppCategory !== filterCategory) return false;
    if (filterRole !== 'all' && opp.roleNeeded !== filterRole) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    const oppLocations = getOpportunityLocations(opp);
    return (
      opp.title.toLowerCase().includes(q) ||
      oppCategory.toLowerCase().includes(q) ||
      opp.eventName.toLowerCase().includes(q) ||
      oppLocations.some((loc) => loc.toLowerCase().includes(q)) ||
      opp.roleNeeded.toLowerCase().includes(q)
    );
  });

  const openEditModal = (opp: WorkOpportunity) => {
    const cat = opp.category ?? categories[0]?.name ?? 'Catering Event';
    const presetRoles = getRolesForCategory(cat);
    const existingLocations = getOpportunityLocations(opp);
    setEditingOpp(opp);
    setCustomRoleMode(!presetRoles.includes(opp.roleNeeded));
    const initialCustom: Record<string, string> = {};
    for (const cf of opp.customFields ?? []) {
      initialCustom[cf.label] = cf.value;
    }
    setCustomValues(initialCustom);
    setAddingFieldOpen(false);
    setForm({
      title: opp.title,
      category: cat,
      eventName: opp.eventName,
      locations: existingLocations.length > 0 ? existingLocations : [''],
      eventDate: opp.eventDate,
      startTime: opp.startTime,
      endTime: opp.endTime,
      roleNeeded: opp.roleNeeded,
      hourlyRate: String(opp.hourlyRate),
      slotsTotal: String(opp.slotsTotal),
      dressCode: opp.dressCode,
      notes: opp.notes,
      status: opp.status,
    });
  };

  const closeModal = () => {
    setEditingOpp(null);
    setAddingFieldOpen(false);
    onCloseCreateModal();
  };

  const handleAddFieldDef = async () => {
    const cleanLabel = boundString(newFieldLabel, 80);
    if (!cleanLabel || fieldDefs.length >= 20) return;
    setSavingFieldDef(true);
    const id = createSafeId('fld');
    const nextOrder =
      fieldDefs.length > 0
        ? Math.min(1000, Math.max(...fieldDefs.map((f) => f.sortOrder)) + 1)
        : 0;
    try {
      await setDoc(doc(db, 'opportunityFieldDefs', id), {
        label: cleanLabel,
        fieldType: newFieldType,
        placeholder: boundString(newFieldPlaceholder, 120),
        required: newFieldRequired,
        sortOrder: nextOrder,
        visibility: 'team',
        createdBy: currentUserUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewFieldLabel('');
      setNewFieldPlaceholder('');
      setNewFieldType('text');
      setNewFieldRequired(false);
      setAddingFieldOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `opportunityFieldDefs/${id}`);
    } finally {
      setSavingFieldDef(false);
    }
  };

  const handleDeleteFieldDef = async (field: OpportunityFieldDef) => {
    setBusyId(field.id);
    try {
      await deleteDoc(doc(db, 'opportunityFieldDefs', field.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `opportunityFieldDefs/${field.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedLocations = boundStringArray(form.locations, 15, 200);
    if (cleanedLocations.length === 0) return;

    setSaving(true);
    const total = Math.max(1, Math.min(200, Number(form.slotsTotal) || 1));
    const rate = Math.max(0, Math.min(500, Number(form.hourlyRate) || 0));
    const primaryVenue = cleanedLocations[0];

    // Build bounded customFields array preserving active defs + any legacy custom fields with values
    const seenLabels = new Set<string>();
    const serializedCustomFields: CustomFieldValue[] = [];
    for (const def of fieldDefs) {
      const val = boundString(customValues[def.label] ?? '', 400);
      seenLabels.add(def.label);
      if (val) {
        serializedCustomFields.push({
          label: boundString(def.label, 80),
          value: val,
        });
      }
    }
    for (const [label, rawVal] of Object.entries(customValues)) {
      if (seenLabels.has(label) || serializedCustomFields.length >= 20) continue;
      const val = boundString(rawVal, 400);
      if (val) {
        serializedCustomFields.push({
          label: boundString(label, 80),
          value: val,
        });
      }
    }

    try {
      if (editingOpp) {
        const filled = Math.min(editingOpp.slotsFilled, total);
        const updatedPayload = {
          title: boundString(form.title, 140),
          category: form.category,
          eventName: boundString(form.eventName, 140),
          venue: primaryVenue,
          locations: cleanedLocations,
          eventDate: boundString(form.eventDate, 32),
          startTime: boundString(form.startTime, 16),
          endTime: boundString(form.endTime, 16),
          roleNeeded: boundString(form.roleNeeded, 80),
          hourlyRate: rate,
          slotsTotal: total,
          slotsFilled: filled,
          dressCode: boundString(form.dressCode, 120),
          notes: boundString(form.notes, 1000),
          customFields: serializedCustomFields.slice(0, 20),
          status: form.status,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'opportunities', editingOpp.id), updatedPayload);
        if (selectedOpp?.id === editingOpp.id) {
          setSelectedOpp({
            ...editingOpp,
            title: updatedPayload.title,
            category: updatedPayload.category,
            eventName: updatedPayload.eventName,
            venue: updatedPayload.venue,
            locations: updatedPayload.locations,
            eventDate: updatedPayload.eventDate,
            startTime: updatedPayload.startTime,
            endTime: updatedPayload.endTime,
            roleNeeded: updatedPayload.roleNeeded,
            hourlyRate: updatedPayload.hourlyRate,
            slotsTotal: updatedPayload.slotsTotal,
            slotsFilled: updatedPayload.slotsFilled,
            dressCode: updatedPayload.dressCode,
            notes: updatedPayload.notes,
            customFields: updatedPayload.customFields,
            status: updatedPayload.status,
          });
        }
      } else {
        const id = createSafeId('opp');
        await setDoc(doc(db, 'opportunities', id), {
          title: boundString(form.title, 140),
          category: form.category,
          eventName: boundString(form.eventName, 140),
          venue: primaryVenue,
          locations: cleanedLocations,
          eventDate: boundString(form.eventDate, 32),
          startTime: boundString(form.startTime, 16),
          endTime: boundString(form.endTime, 16),
          roleNeeded: boundString(form.roleNeeded, 80),
          hourlyRate: rate,
          slotsTotal: total,
          slotsFilled: 0,
          dressCode: boundString(form.dressCode, 120),
          notes: boundString(form.notes, 1000),
          customFields: serializedCustomFields.slice(0, 20),
          status: 'open',
          visibility: 'team',
          createdBy: currentUserUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(error, editingOpp ? OperationType.UPDATE : OperationType.CREATE, 'opportunities');
    } finally {
      setSaving(false);
    }
  };

  const handleClaimShift = async (opp: WorkOpportunity) => {
    if (opp.status !== 'open' || opp.slotsFilled >= opp.slotsTotal) return;
    setBusyId(opp.id);
    const batch = writeBatch(db);
    const claimRef = doc(db, 'opportunities', opp.id, 'claims', currentUserUid);
    const oppRef = doc(db, 'opportunities', opp.id);
    const nextFilled = Math.min(opp.slotsTotal, opp.slotsFilled + 1);
    const nextStatus: OpportunityStatus = nextFilled >= opp.slotsTotal ? 'filled' : 'open';

    batch.set(claimRef, {
      opportunityId: opp.id,
      userId: currentUserUid,
      employeeName: boundString(currentUserName, 120),
      status: 'claimed',
      note: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(oppRef, {
      slotsFilled: nextFilled,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setSelectedOpp({ ...opp, slotsFilled: nextFilled, status: nextStatus });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `opportunities/${opp.id}/claims/${currentUserUid}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawClaim = async (opp: WorkOpportunity, claim: ShiftClaim) => {
    setBusyId(opp.id);
    const batch = writeBatch(db);
    const claimRef = doc(db, 'opportunities', opp.id, 'claims', claim.userId);
    const oppRef = doc(db, 'opportunities', opp.id);
    const nextFilled = Math.max(0, opp.slotsFilled - 1);

    batch.update(claimRef, {
      status: 'withdrawn',
      updatedAt: serverTimestamp(),
    });
    if (opp.status === 'open') {
      batch.update(oppRef, {
        slotsFilled: nextFilled,
        status: 'open',
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `opportunities/${opp.id}/claims/${claim.userId}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleManagerClaimDecision = async (
    opp: WorkOpportunity,
    claim: ShiftClaim,
    status: 'approved' | 'declined'
  ) => {
    setBusyId(claim.id);
    try {
      await updateDoc(doc(db, 'opportunities', opp.id, 'claims', claim.userId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `opportunities/${opp.id}/claims/${claim.userId}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOpportunity = async (opp: WorkOpportunity) => {
    setBusyId(opp.id);
    try {
      await deleteDoc(doc(db, 'opportunities', opp.id));
      if (selectedOpp?.id === opp.id) setSelectedOpp(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `opportunities/${opp.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const isModalVisible = createModalOpen || editingOpp !== null;
  const myClaim = claims.find((c) => c.userId === currentUserUid);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search event, location, category, or role..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterStatus === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setFilterCategory('all');
                setFilterRole('all');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filterCategory === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setFilterCategory(cat.name);
                  setFilterRole('all');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterCategory === cat.name
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by role"
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="all">
                {filterCategory === 'all' ? 'All Roles' : `All ${filterCategory} Roles`}
              </option>
              {filterCategory === 'all'
                ? categories.map((cat) => (
                    <optgroup key={cat.id} label={cat.name}>
                      {cat.roles.map((role) => (
                        <option key={`${cat.id}_${role}`} value={role}>
                          {role}
                        </option>
                      ))}
                    </optgroup>
                  ))
                : getRolesForCategory(filterCategory).map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
            </select>

            {isManager && (
              <button
                type="button"
                onClick={() => setCategoryManagerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                Manage Categories &amp; Roles
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className={`${selectedOpp ? 'xl:col-span-8' : 'xl:col-span-12'} bg-white border border-slate-200 rounded-xl overflow-hidden`}>
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No matching work opportunities</p>
              <p className="text-xs text-slate-500 mt-1">
                Adjust your filters or post a new catering shift opportunity.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Opportunity &amp; Location</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Date &amp; Call Time</th>
                    <th className="py-3 px-4 text-right">Rate</th>
                    <th className="py-3 px-4 text-right">Slots</th>
                    <th className="py-3 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((opp) => {
                    const isSelected = selectedOpp?.id === opp.id;
                    const statusMeta = STATUS_DISPLAY[opp.status];
                    const locationSummary = formatOpportunityLocationSummary(opp);
                    return (
                      <tr
                        key={opp.id}
                        onClick={() => setSelectedOpp(opp)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-slate-900">{opp.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {opp.category ?? 'Catering Event'} · {opp.eventName} · {locationSummary}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {opp.roleNeeded}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                          <div>{opp.eventDate}</div>
                          <div className="text-slate-500">
                            {opp.startTime}–{opp.endTime}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-medium text-slate-900 whitespace-nowrap">
                          ${opp.hourlyRate}/hr
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                          {opp.slotsFilled}/{opp.slotsTotal}
                        </td>
                        <td className={`py-3.5 px-5 text-right text-xs whitespace-nowrap ${statusMeta.color}`}>
                          {statusMeta.label}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedOpp && (
          <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedOpp.category ?? 'Catering Event'} · {selectedOpp.roleNeeded} · {selectedOpp.eventDate}
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 mt-0.5">
                  {selectedOpp.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOpp(null)}
                aria-label="Close shift details"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">Call Window</span>
                <span className="font-mono-tabular font-medium text-slate-900 mt-0.5 block">
                  {selectedOpp.startTime}–{selectedOpp.endTime}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Hourly Rate</span>
                <span className="font-mono-tabular font-medium text-slate-900 mt-0.5 block">
                  ${selectedOpp.hourlyRate}.00/hr
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Crew Coverage</span>
                <span className="font-mono-tabular font-medium text-slate-900 mt-0.5 block">
                  {selectedOpp.slotsFilled} of {selectedOpp.slotsTotal} filled
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Status</span>
                <span className={`mt-0.5 block ${STATUS_DISPLAY[selectedOpp.status].color}`}>
                  {STATUS_DISPLAY[selectedOpp.status].label}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                {(() => {
                  const locs = getOpportunityLocations(selectedOpp);
                  return (
                    <>
                      <span className="font-medium text-slate-700 block">
                        {locs.length > 1 ? `Work Locations (${locs.length})` : 'Work Location'}
                      </span>
                      {locs.length <= 1 ? (
                        <p className="text-slate-600 mt-0.5">{locs[0] ?? selectedOpp.venue}</p>
                      ) : (
                        <ol className="mt-1 space-y-1 text-slate-600 list-decimal list-inside">
                          {locs.map((loc, idx) => (
                            <li key={`${loc}_${idx}`} className="leading-snug">
                              {loc}
                            </li>
                          ))}
                        </ol>
                      )}
                    </>
                  );
                })()}
              </div>
              {selectedOpp.dressCode && (
                <div>
                  <span className="font-medium text-slate-700 block">Dress Code</span>
                  <p className="text-slate-600 mt-0.5">{selectedOpp.dressCode}</p>
                </div>
              )}
              {selectedOpp.notes && (
                <div>
                  <span className="font-medium text-slate-700 block">Service Notes</span>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{selectedOpp.notes}</p>
                </div>
              )}
              {selectedOpp.customFields && selectedOpp.customFields.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  {selectedOpp.customFields.map((cf, idx) => (
                    <div key={`${cf.label}_${idx}`}>
                      <span className="font-medium text-slate-700 block">{cf.label}</span>
                      <p className="text-slate-600 mt-0.5 leading-relaxed">{cf.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 space-y-2">
              {(!myClaim || myClaim.status === 'withdrawn') && selectedOpp.status === 'open' && (
                <button
                  type="button"
                  disabled={busyId === selectedOpp.id || selectedOpp.slotsFilled >= selectedOpp.slotsTotal}
                  onClick={() => void handleClaimShift(selectedOpp)}
                  className="w-full py-2 px-4 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {busyId === selectedOpp.id ? 'Claiming Shift...' : 'Claim This Shift'}
                </button>
              )}

              {myClaim && myClaim.status !== 'withdrawn' && (
                <div className="flex items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <div>
                    <span className="font-medium text-slate-900">Your Shift Status: </span>
                    <span className="capitalize text-teal-700 font-medium">{myClaim.status}</span>
                  </div>
                  {myClaim.status === 'claimed' && (
                    <button
                      type="button"
                      disabled={busyId === selectedOpp.id}
                      onClick={() => void handleWithdrawClaim(selectedOpp, myClaim)}
                      className="text-slate-600 hover:text-red-700 font-medium cursor-pointer"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-2.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>Crew Claims ({claims.length})</span>
                </div>
                {claims.length === 0 ? (
                  <p className="text-xs text-slate-500">No crew claims recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {claims.map((claim) => (
                      <div
                        key={claim.id}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-0"
                      >
                        <div>
                          <span className="font-medium text-slate-900">{claim.employeeName}</span>
                          <span className="text-slate-500 ml-1.5 capitalize">· {claim.status}</span>
                        </div>
                        {claim.status === 'claimed' && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === claim.id}
                              onClick={() => void handleManagerClaimDecision(selectedOpp, claim, 'approved')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === claim.id}
                              onClick={() => void handleManagerClaimDecision(selectedOpp, claim, 'declined')}
                              className="px-2 py-1 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {isManager && (
              <div className="flex items-center gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedOpp)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Shift
                </button>
                <button
                  type="button"
                  disabled={busyId === selectedOpp.id}
                  onClick={() => void handleDeleteOpportunity(selectedOpp)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            )}
          </aside>
        )}
      </div>

      {isModalVisible && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingOpp ? 'Edit Work Opportunity' : 'Post Work Opportunity'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveOpportunity(e)} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Shift Title</label>
                  <input
                    required
                    maxLength={140}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g., Banquet Servers — Autumn Charity Gala"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const nextCategory = e.target.value;
                      const nextRoles = getRolesForCategory(nextCategory);
                      setCustomRoleMode(nextRoles.length === 0);
                      setForm({
                        ...form,
                        category: nextCategory,
                        roleNeeded: nextRoles.includes(form.roleNeeded)
                          ? form.roleNeeded
                          : nextRoles[0] ?? '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                    {!categories.some((c) => c.name === form.category) && form.category && (
                      <option value={form.category}>{form.category}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Event Name</label>
                  <input
                    required
                    maxLength={140}
                    value={form.eventName}
                    onChange={(e) => setForm({ ...form, eventName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role Needed</label>
                  {!customRoleMode && getRolesForCategory(form.category).length > 0 ? (
                    <select
                      value={
                        getRolesForCategory(form.category).includes(form.roleNeeded)
                          ? form.roleNeeded
                          : getRolesForCategory(form.category)[0]
                      }
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setCustomRoleMode(true);
                          setForm({ ...form, roleNeeded: '' });
                        } else {
                          setForm({ ...form, roleNeeded: e.target.value });
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                    >
                      {getRolesForCategory(form.category).map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                      <option value="__custom__">Other (custom role)...</option>
                    </select>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        required
                        maxLength={80}
                        value={form.roleNeeded}
                        onChange={(e) => setForm({ ...form, roleNeeded: e.target.value })}
                        placeholder="Enter custom role title"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                      {getRolesForCategory(form.category).length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomRoleMode(false);
                            setForm({
                              ...form,
                              roleNeeded: getRolesForCategory(form.category)[0],
                            });
                          }}
                          className="px-2 py-2 text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          List
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Work Locations
                    </label>
                    {form.locations.length < 15 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({ ...form, locations: [...form.locations, ''] })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Location
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {form.locations.map((loc, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="font-mono-tabular text-xs text-slate-400 w-5 shrink-0 text-right">
                          {idx + 1}.
                        </span>
                        <input
                          required={idx === 0}
                          maxLength={200}
                          value={loc}
                          placeholder={
                            idx === 0
                              ? 'Primary venue or site address'
                              : `Additional work location #${idx + 1}`
                          }
                          onChange={(e) => {
                            const next = [...form.locations];
                            next[idx] = e.target.value;
                            setForm({ ...form, locations: next });
                          }}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                        />
                        {form.locations.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = form.locations.filter((_, i) => i !== idx);
                              setForm({ ...form, locations: next.length > 0 ? next : [''] });
                            }}
                            aria-label={`Remove location ${idx + 1}`}
                            className="p-2 text-slate-400 hover:text-red-700 rounded-lg cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Event Date</label>
                  <input
                    type="date"
                    required
                    value={form.eventDate}
                    onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Start</label>
                    <input
                      type="time"
                      required
                      value={form.startTime}
                      onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">End</label>
                    <input
                      type="time"
                      required
                      value={form.endTime}
                      onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hourly Rate ($/hr)</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    required
                    value={form.hourlyRate}
                    onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Crew Slots Needed</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={form.slotsTotal}
                    onChange={(e) => setForm({ ...form, slotsTotal: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
                {editingOpp && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value as OpportunityStatus })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 bg-white"
                    >
                      <option value="open">Open</option>
                      <option value="filled">Filled</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Uniform / Dress Code</label>
                  <input
                    maxLength={120}
                    value={form.dressCode}
                    onChange={(e) => setForm({ ...form, dressCode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Service Notes</label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                {/* Manager-Configurable Custom Fields */}
                <div className="sm:col-span-2 pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-800">Custom Fields</p>
                      <p className="text-[11px] text-slate-500">
                        Reusable fields saved for all future work opportunity posts
                      </p>
                    </div>
                    {!addingFieldOpen && fieldDefs.length < 20 && (
                      <button
                        type="button"
                        onClick={() => setAddingFieldOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Field
                      </button>
                    )}
                  </div>

                  {addingFieldOpen && (
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Field Label
                          </label>
                          <input
                            maxLength={80}
                            value={newFieldLabel}
                            onChange={(e) => setNewFieldLabel(e.target.value)}
                            placeholder="e.g., Parking Instructions, Site Contact"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Input Type
                          </label>
                          <select
                            value={newFieldType}
                            onChange={(e) =>
                              setNewFieldType(e.target.value as OpportunityFieldType)
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                          >
                            <option value="text">Short Text</option>
                            <option value="textarea">Long Text</option>
                            <option value="number">Number</option>
                            <option value="date">Date</option>
                            <option value="time">Time</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Placeholder Hint (Optional)
                          </label>
                          <input
                            maxLength={120}
                            value={newFieldPlaceholder}
                            onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                            placeholder="e.g., Enter garage code or validation note"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFieldRequired}
                            onChange={(e) => setNewFieldRequired(e.target.checked)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                          />
                          Required field
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAddingFieldOpen(false)}
                            className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingFieldDef || !newFieldLabel.trim()}
                            onClick={() => void handleAddFieldDef()}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md cursor-pointer"
                          >
                            {savingFieldDef ? 'Adding...' : 'Save Field'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {fieldDefs.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No custom fields added yet. Click &ldquo;Add Field&rdquo; to include extra details like Parking, Site Contact, or Uniform Notes.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {fieldDefs.map((field) => (
                        <div
                          key={field.id}
                          className={field.fieldType === 'textarea' ? 'sm:col-span-2' : ''}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-xs font-medium text-slate-700">
                              {field.label}
                              {field.required && <span className="text-red-600 ml-0.5">*</span>}
                            </label>
                            <button
                              type="button"
                              disabled={busyId === field.id}
                              onClick={() => void handleDeleteFieldDef(field)}
                              title={`Remove ${field.label} field`}
                              aria-label={`Remove ${field.label} field`}
                              className="text-slate-400 hover:text-red-700 p-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          {field.fieldType === 'textarea' ? (
                            <textarea
                              rows={2}
                              required={field.required}
                              maxLength={400}
                              value={customValues[field.label] ?? ''}
                              placeholder={field.placeholder}
                              onChange={(e) =>
                                setCustomValues((prev) => ({
                                  ...prev,
                                  [field.label]: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          ) : (
                            <input
                              type={field.fieldType}
                              required={field.required}
                              maxLength={400}
                              value={customValues[field.label] ?? ''}
                              placeholder={field.placeholder}
                              onChange={(e) =>
                                setCustomValues((prev) => ({
                                  ...prev,
                                  [field.label]: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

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
                  {saving ? 'Saving...' : editingOpp ? 'Save Changes' : 'Publish Opportunity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isManager && (
        <CategoryManagerModal
          open={categoryManagerOpen}
          onClose={() => setCategoryManagerOpen(false)}
          categories={categories}
          hasStoredCategories={hasStoredCategories}
          currentUserUid={currentUserUid}
        />
      )}
    </div>
  );
}
