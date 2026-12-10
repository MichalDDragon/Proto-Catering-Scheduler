import { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Pencil, Snowflake, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  boundString,
  createSafeId,
  VEHICLE_TYPES,
  type FleetVehicle,
  type VehicleOwnership,
  type VehicleStatus,
  type VehicleType,
} from '../types/operations';

interface FleetViewProps {
  vehicles: FleetVehicle[];
  currentUserUid: string;
  isManager: boolean;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
}

const STATUS_META: Record<VehicleStatus, { label: string; color: string }> = {
  available: { label: 'Available', color: 'text-emerald-700 font-medium' },
  assigned: { label: 'Assigned to Event', color: 'text-teal-700 font-medium' },
  maintenance: { label: 'In Maintenance', color: 'text-amber-700 font-medium' },
  returned: { label: 'Rental Returned', color: 'text-slate-500' },
};

interface VehicleFormState {
  name: string;
  ownership: VehicleOwnership;
  vehicleType: VehicleType;
  licensePlate: string;
  capacityNote: string;
  refrigerated: boolean;
  status: VehicleStatus;
  rentalVendor: string;
  rentalConfirmation: string;
  rentalStartDate: string;
  rentalEndDate: string;
  dailyRate: string;
  assignedEventName: string;
  notes: string;
}

const EMPTY_FORM: VehicleFormState = {
  name: '',
  ownership: 'rental',
  vehicleType: 'Box Truck',
  licensePlate: '',
  capacityNote: '',
  refrigerated: false,
  status: 'available',
  rentalVendor: '',
  rentalConfirmation: '',
  rentalStartDate: new Date().toISOString().slice(0, 10),
  rentalEndDate: new Date().toISOString().slice(0, 10),
  dailyRate: '185',
  assignedEventName: '',
  notes: '',
};

export function FleetView({
  vehicles,
  currentUserUid,
  isManager,
  createModalOpen,
  onCloseCreateModal,
}: FleetViewProps) {
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | VehicleOwnership>('all');
  const [editingVehicle, setEditingVehicle] = useState<FleetVehicle | null>(null);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (createModalOpen) {
      setEditingVehicle(null);
      setForm(EMPTY_FORM);
    }
  }, [createModalOpen]);

  const filtered = vehicles.filter(
    (v) => ownershipFilter === 'all' || v.ownership === ownershipFilter
  );

  const openEditModal = (v: FleetVehicle) => {
    setEditingVehicle(v);
    setForm({
      name: v.name,
      ownership: v.ownership,
      vehicleType: v.vehicleType,
      licensePlate: v.licensePlate,
      capacityNote: v.capacityNote,
      refrigerated: v.refrigerated,
      status: v.status,
      rentalVendor: v.rentalVendor,
      rentalConfirmation: v.rentalConfirmation,
      rentalStartDate: v.rentalStartDate,
      rentalEndDate: v.rentalEndDate,
      dailyRate: String(v.dailyRate),
      assignedEventName: v.assignedEventName,
      notes: v.notes,
    });
  };

  const closeModal = () => {
    setEditingVehicle(null);
    onCloseCreateModal();
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const rate = form.ownership === 'rental' ? Math.max(0, Math.min(10000, Number(form.dailyRate) || 0)) : 0;

    const payload = {
      name: boundString(form.name, 120),
      ownership: form.ownership,
      vehicleType: form.vehicleType,
      licensePlate: boundString(form.licensePlate, 32),
      capacityNote: boundString(form.capacityNote, 160),
      refrigerated: form.refrigerated,
      status: form.status,
      rentalVendor: form.ownership === 'rental' ? boundString(form.rentalVendor, 100) : '',
      rentalConfirmation: form.ownership === 'rental' ? boundString(form.rentalConfirmation, 64) : '',
      rentalStartDate: form.ownership === 'rental' ? boundString(form.rentalStartDate, 32) : '',
      rentalEndDate: form.ownership === 'rental' ? boundString(form.rentalEndDate, 32) : '',
      dailyRate: rate,
      assignedEventName: boundString(form.assignedEventName, 140),
      notes: boundString(form.notes, 600),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingVehicle) {
        await updateDoc(doc(db, 'vehicles', editingVehicle.id), payload);
      } else {
        const id = createSafeId('veh');
        await setDoc(doc(db, 'vehicles', id), {
          ...payload,
          visibility: 'team',
          createdBy: currentUserUid,
          createdAt: serverTimestamp(),
        });
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(
        error,
        editingVehicle ? OperationType.UPDATE : OperationType.CREATE,
        'vehicles'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleMarkReturned = async (v: FleetVehicle) => {
    setBusyId(v.id);
    try {
      await updateDoc(doc(db, 'vehicles', v.id), {
        status: 'returned',
        assignedEventName: '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `vehicles/${v.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (v: FleetVehicle) => {
    setBusyId(v.id);
    try {
      await deleteDoc(doc(db, 'vehicles', v.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `vehicles/${v.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const isModalVisible = createModalOpen || editingVehicle !== null;

  return (
    <div className="space-y-6">
      {/* Ownership Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'all', label: `All Vehicles (${vehicles.length})` },
            {
              id: 'company',
              label: `Company Fleet (${vehicles.filter((v) => v.ownership === 'company').length})`,
            },
            {
              id: 'rental',
              label: `Event Rentals (${vehicles.filter((v) => v.ownership === 'rental').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOwnershipFilter(tab.id as 'all' | VehicleOwnership)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                ownershipFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500">
          Vehicles listed here can be assigned directly to event delivery dispatches.
        </p>
      </div>

      {/* Fleet Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No vehicles registered</p>
            <p className="text-xs text-slate-500 mt-1">
              Add company catering vans or log short-term truck rentals for large events.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Vehicle &amp; Capacity</th>
                  <th className="py-3 px-4">Ownership &amp; Vendor</th>
                  <th className="py-3 px-4">Rental Window / Plate</th>
                  <th className="py-3 px-4">Assigned Event</th>
                  <th className="py-3 px-4 text-right">Daily Rate</th>
                  <th className="py-3 px-4">Status</th>
                  {isManager && <th className="py-3 px-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((v) => {
                  const statusMeta = STATUS_META[v.status];
                  return (
                    <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{v.name}</span>
                          {v.refrigerated && (
                            <span
                              title="Refrigerated cargo bay"
                              className="inline-flex items-center gap-1 text-xs text-sky-700"
                            >
                              <Snowflake className="w-3.5 h-3.5" />
                              Cold Chain
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {v.vehicleType}
                          {v.capacityNote ? ` · ${v.capacityNote}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-medium text-slate-800">
                          {v.ownership === 'rental' ? 'Event Rental' : 'Company Fleet'}
                        </div>
                        {v.ownership === 'rental' && (
                          <div className="text-slate-500 mt-0.5">
                            {v.rentalVendor || 'Rental vendor'}
                            {v.rentalConfirmation ? ` · #${v.rentalConfirmation}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        <div>{v.licensePlate || 'Pending plate'}</div>
                        {v.ownership === 'rental' && v.rentalStartDate && (
                          <div className="text-slate-500 mt-0.5">
                            {v.rentalStartDate} → {v.rentalEndDate || 'TBD'}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        {v.assignedEventName || <span className="text-slate-400">Unassigned</span>}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-slate-900 whitespace-nowrap">
                        {v.ownership === 'rental' ? `$${v.dailyRate}/day` : 'Owned'}
                      </td>
                      <td className={`py-3.5 px-4 text-xs whitespace-nowrap ${statusMeta.color}`}>
                        {statusMeta.label}
                      </td>
                      {isManager && (
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {v.ownership === 'rental' && v.status !== 'returned' && (
                              <button
                                type="button"
                                disabled={busyId === v.id}
                                onClick={() => void handleMarkReturned(v)}
                                className="px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded cursor-pointer"
                              >
                                Mark Returned
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(v)}
                              aria-label="Edit vehicle"
                              className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === v.id}
                              onClick={() => void handleDelete(v)}
                              aria-label="Delete vehicle"
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Vehicle or Rental Modal */}
      {isModalVisible && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingVehicle ? 'Edit Vehicle Record' : 'Add Vehicle or Event Rental'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveVehicle(e)} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Vehicle Name / Identifier
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., 16ft Box Truck w/ Liftgate (Penske)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ownership</label>
                  <select
                    value={form.ownership}
                    onChange={(e) =>
                      setForm({ ...form, ownership: e.target.value as VehicleOwnership })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    <option value="company">Company Fleet</option>
                    <option value="rental">Event Rental</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Type</label>
                  <select
                    value={form.vehicleType}
                    onChange={(e) =>
                      setForm({ ...form, vehicleType: e.target.value as VehicleType })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    License Plate
                  </label>
                  <input
                    maxLength={32}
                    value={form.licensePlate}
                    onChange={(e) => setForm({ ...form, licensePlate: e.target.value })}
                    placeholder="e.g., CAT-4821"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    <option value="available">Available</option>
                    <option value="assigned">Assigned to Event</option>
                    <option value="maintenance">In Maintenance</option>
                    {form.ownership === 'rental' && (
                      <option value="returned">Rental Returned</option>
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Capacity &amp; Equipment Notes
                  </label>
                  <input
                    maxLength={160}
                    value={form.capacityNote}
                    onChange={(e) => setForm({ ...form, capacityNote: e.target.value })}
                    placeholder="e.g., 18 Cambros · Liftgate · 300 guests"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.refrigerated}
                      onChange={(e) => setForm({ ...form, refrigerated: e.target.checked })}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    Active refrigerated cargo bay (Cold Chain capable)
                  </label>
                </div>

                {form.ownership === 'rental' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Rental Vendor
                      </label>
                      <input
                        maxLength={100}
                        value={form.rentalVendor}
                        onChange={(e) => setForm({ ...form, rentalVendor: e.target.value })}
                        placeholder="Penske, Enterprise Truck, Ryder..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Confirmation #
                      </label>
                      <input
                        maxLength={64}
                        value={form.rentalConfirmation}
                        onChange={(e) => setForm({ ...form, rentalConfirmation: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Pickup Date
                      </label>
                      <input
                        type="date"
                        value={form.rentalStartDate}
                        onChange={(e) => setForm({ ...form, rentalStartDate: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Return Date
                      </label>
                      <input
                        type="date"
                        value={form.rentalEndDate}
                        onChange={(e) => setForm({ ...form, rentalEndDate: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Daily Rental Rate ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        value={form.dailyRate}
                        onChange={(e) => setForm({ ...form, dailyRate: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </>
                )}

                <div className={form.ownership === 'rental' ? '' : 'sm:col-span-2'}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Event (Optional)
                  </label>
                  <input
                    maxLength={140}
                    value={form.assignedEventName}
                    onChange={(e) => setForm({ ...form, assignedEventName: e.target.value })}
                    placeholder="e.g., Meridian Foundation Gala"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Pickup / Fuel / Return Notes
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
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
                  {saving ? 'Saving...' : editingVehicle ? 'Save Changes' : 'Save Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
