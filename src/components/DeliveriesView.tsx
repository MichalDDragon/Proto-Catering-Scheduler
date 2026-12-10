import { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ArrowRight, CheckCircle2, Pencil, Thermometer, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  boundString,
  boundStringArray,
  createSafeId,
  type DeliveryDispatch,
  type DeliveryStatus,
  type FleetVehicle,
  type VehicleOwnership,
} from '../types/operations';

interface DeliveriesViewProps {
  deliveries: DeliveryDispatch[];
  vehicles: FleetVehicle[];
  currentUserUid: string;
  isManager: boolean;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
}

const STATUS_TABS: Array<{ id: 'all' | DeliveryStatus; label: string }> = [
  { id: 'all', label: 'All Runs' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'packed', label: 'Packed' },
  { id: 'in_transit', label: 'In Transit' },
  { id: 'delivered', label: 'Delivered' },
];

const STATUS_META: Record<
  DeliveryStatus,
  { label: string; color: string; next?: DeliveryStatus; nextLabel?: string }
> = {
  scheduled: {
    label: 'Scheduled',
    color: 'text-slate-600',
    next: 'packed',
    nextLabel: 'Mark Packed',
  },
  packed: {
    label: 'Packed',
    color: 'text-amber-700 font-medium',
    next: 'in_transit',
    nextLabel: 'Dispatch Vehicle',
  },
  in_transit: {
    label: 'In Transit',
    color: 'text-teal-700 font-medium',
    next: 'delivered',
    nextLabel: 'Complete Delivery',
  },
  delivered: {
    label: 'Delivered',
    color: 'text-emerald-700 font-medium',
  },
};

interface DeliveryFormState {
  eventName: string;
  clientName: string;
  destinationAddress: string;
  deliveryDate: string;
  windowStart: string;
  windowEnd: string;
  guestCount: string;
  driverName: string;
  vehicleId: string;
  vehicleName: string;
  vehicleOwnership: VehicleOwnership;
  manifestText: string;
  notes: string;
}

const EMPTY_FORM: DeliveryFormState = {
  eventName: '',
  clientName: '',
  destinationAddress: '',
  deliveryDate: new Date().toISOString().slice(0, 10),
  windowStart: '11:00',
  windowEnd: '11:30',
  guestCount: '120',
  driverName: '',
  vehicleId: '',
  vehicleName: '',
  vehicleOwnership: 'company',
  manifestText: '',
  notes: '',
};

export function DeliveriesView({
  deliveries,
  vehicles,
  currentUserUid,
  isManager,
  createModalOpen,
  onCloseCreateModal,
}: DeliveriesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryStatus>('all');
  const [editingDelivery, setEditingDelivery] = useState<DeliveryDispatch | null>(null);
  const [form, setForm] = useState<DeliveryFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Chain-of-custody quick log state per delivery card
  const [custodyTarget, setCustodyTarget] = useState<DeliveryDispatch | null>(null);
  const [departureTemp, setDepartureTemp] = useState('');
  const [arrivalTemp, setArrivalTemp] = useState('');
  const [recipientName, setRecipientName] = useState('');

  useEffect(() => {
    if (createModalOpen) {
      setEditingDelivery(null);
      const firstVeh = vehicles.find((v) => v.status !== 'returned');
      setForm({
        ...EMPTY_FORM,
        vehicleId: firstVeh?.id || '',
        vehicleName: firstVeh?.name || '',
        vehicleOwnership: firstVeh?.ownership || 'company',
      });
    }
  }, [createModalOpen, vehicles]);

  const filtered = deliveries.filter(
    (d) => statusFilter === 'all' || d.status === statusFilter
  );

  const openEditModal = (del: DeliveryDispatch) => {
    setEditingDelivery(del);
    setForm({
      eventName: del.eventName,
      clientName: del.clientName,
      destinationAddress: del.destinationAddress,
      deliveryDate: del.deliveryDate,
      windowStart: del.windowStart,
      windowEnd: del.windowEnd,
      guestCount: String(del.guestCount),
      driverName: del.driverName,
      vehicleId: del.vehicleId,
      vehicleName: del.vehicleName,
      vehicleOwnership: del.vehicleOwnership,
      manifestText: del.equipmentManifest.join('\n'),
      notes: del.notes,
    });
  };

  const closeModal = () => {
    setEditingDelivery(null);
    onCloseCreateModal();
  };

  const handleVehicleSelect = (vehId: string) => {
    const found = vehicles.find((v) => v.id === vehId);
    if (found) {
      setForm({
        ...form,
        vehicleId: found.id,
        vehicleName: found.name,
        vehicleOwnership: found.ownership,
      });
    } else {
      setForm({
        ...form,
        vehicleId: '',
        vehicleName: '',
        vehicleOwnership: 'company',
      });
    }
  };

  const handleSaveDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const manifest = boundStringArray(form.manifestText.split('\n'), 20, 180);
    const guests = Math.max(1, Math.min(50000, Number(form.guestCount) || 1));

    try {
      if (editingDelivery) {
        await updateDoc(doc(db, 'deliveries', editingDelivery.id), {
          eventName: boundString(form.eventName, 140),
          clientName: boundString(form.clientName, 120),
          destinationAddress: boundString(form.destinationAddress, 240),
          deliveryDate: boundString(form.deliveryDate, 32),
          windowStart: boundString(form.windowStart, 16),
          windowEnd: boundString(form.windowEnd, 16),
          guestCount: guests,
          driverName: boundString(form.driverName || 'Unassigned', 120),
          vehicleId: boundString(form.vehicleId, 128),
          vehicleName: boundString(form.vehicleName || 'Unassigned Vehicle', 120),
          vehicleOwnership: form.vehicleOwnership,
          equipmentManifest: manifest,
          notes: boundString(form.notes, 800),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = createSafeId('del');
        await setDoc(doc(db, 'deliveries', id), {
          eventName: boundString(form.eventName, 140),
          clientName: boundString(form.clientName, 120),
          destinationAddress: boundString(form.destinationAddress, 240),
          deliveryDate: boundString(form.deliveryDate, 32),
          windowStart: boundString(form.windowStart, 16),
          windowEnd: boundString(form.windowEnd, 16),
          guestCount: guests,
          driverId: '',
          driverName: boundString(form.driverName || 'Unassigned', 120),
          vehicleId: boundString(form.vehicleId, 128),
          vehicleName: boundString(form.vehicleName || 'Unassigned Vehicle', 120),
          vehicleOwnership: form.vehicleOwnership,
          equipmentManifest: manifest,
          departureTempF: '',
          arrivalTempF: '',
          recipientName: '',
          notes: boundString(form.notes, 800),
          status: 'scheduled',
          visibility: 'team',
          createdBy: currentUserUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(
        error,
        editingDelivery ? OperationType.UPDATE : OperationType.CREATE,
        'deliveries'
      );
    } finally {
      setSaving(false);
    }
  };

  const openCustodyModal = (del: DeliveryDispatch) => {
    setCustodyTarget(del);
    setDepartureTemp(del.departureTempF);
    setArrivalTemp(del.arrivalTempF);
    setRecipientName(del.recipientName);
  };

  const handleAdvanceStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custodyTarget) return;
    const nextStatus = STATUS_META[custodyTarget.status].next;
    if (!nextStatus) return;

    setBusyId(custodyTarget.id);
    try {
      await updateDoc(doc(db, 'deliveries', custodyTarget.id), {
        status: nextStatus,
        departureTempF: boundString(departureTemp, 24),
        arrivalTempF: boundString(arrivalTemp, 24),
        recipientName: boundString(recipientName, 120),
        updatedAt: serverTimestamp(),
      });
      setCustodyTarget(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `deliveries/${custodyTarget.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (del: DeliveryDispatch) => {
    setBusyId(del.id);
    try {
      await deleteDoc(doc(db, 'deliveries', del.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `deliveries/${del.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const isModalVisible = createModalOpen || editingDelivery !== null;

  return (
    <div className="space-y-6">
      {/* Status Pipeline Filter */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No delivery runs match this stage</p>
          <p className="text-xs text-slate-500 mt-1">
            Schedule a catering delivery and assign a company van or rented truck.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((del) => {
            const meta = STATUS_META[del.status];
            return (
              <article
                key={del.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className={meta.color}>{meta.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {del.deliveryDate} ({del.windowStart}–{del.windowEnd})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{del.guestCount} guests</span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
                      {del.eventName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Client: {del.clientName} · {del.destinationAddress}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {meta.next && (
                      <button
                        type="button"
                        disabled={busyId === del.id}
                        onClick={() => openCustodyModal(del)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        {meta.nextLabel}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {del.status === 'delivered' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        Signed by {del.recipientName || 'Client'}
                      </span>
                    )}
                    {isManager && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(del)}
                          aria-label="Edit delivery"
                          className="p-2 text-slate-400 hover:text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === del.id}
                          onClick={() => void handleDelete(del)}
                          aria-label="Delete delivery"
                          className="p-2 text-slate-400 hover:text-red-700 border border-slate-200 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Vehicle, Driver, & HACCP Temp Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3.5 border-y border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">Assigned Vehicle</span>
                    <span className="font-medium text-slate-900 mt-0.5 block">
                      {del.vehicleName || 'Unassigned'}
                    </span>
                    <span className="text-slate-500">
                      {del.vehicleOwnership === 'rental' ? 'Event Rental' : 'Company Fleet'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Driver / Lead</span>
                    <span className="font-medium text-slate-900 mt-0.5 block">
                      {del.driverName || 'Unassigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 flex items-center gap-1">
                      <Thermometer className="w-3.5 h-3.5 text-slate-400" />
                      Cold / Hot Chain Temps
                    </span>
                    <span className="font-mono-tabular font-medium text-slate-900 mt-0.5 block">
                      Depart: {del.departureTempF || '—'} · Arrive: {del.arrivalTempF || '—'}
                    </span>
                  </div>
                </div>

                {/* Equipment Manifest & Notes */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                  {del.equipmentManifest.length > 0 && (
                    <div className="lg:col-span-7">
                      <span className="font-medium text-slate-700 block mb-1.5">
                        Equipment Manifest
                      </span>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                        {del.equipmentManifest.map((item, i) => (
                          <span key={i}>
                            {item}
                            {i < del.equipmentManifest.length - 1 ? ' ·' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {del.notes && (
                    <div className="lg:col-span-5">
                      <span className="font-medium text-slate-700 block mb-1">
                        Loading &amp; Access Notes
                      </span>
                      <p className="text-slate-600 leading-relaxed">{del.notes}</p>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Advance Status / Chain of Custody Modal */}
      {custodyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {STATUS_META[custodyTarget.status].nextLabel}
              </h3>
              <button
                type="button"
                onClick={() => setCustodyTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleAdvanceStatus(e)} className="p-6 space-y-4 text-sm">
              <p className="text-xs text-slate-600">
                Updating <span className="font-medium text-slate-900">{custodyTarget.eventName}</span>{' '}
                from <span className="capitalize">{custodyTarget.status.replace('_', ' ')}</span> to{' '}
                <span className="font-medium text-teal-700 capitalize">
                  {STATUS_META[custodyTarget.status].next?.replace('_', ' ')}
                </span>
                .
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Departure Temp (°F)
                  </label>
                  <input
                    maxLength={24}
                    value={departureTemp}
                    onChange={(e) => setDepartureTemp(e.target.value)}
                    placeholder="e.g., 162°F / 39°F"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Arrival Temp (°F)
                  </label>
                  <input
                    maxLength={24}
                    value={arrivalTemp}
                    onChange={(e) => setArrivalTemp(e.target.value)}
                    placeholder="e.g., 154°F / 40°F"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              {STATUS_META[custodyTarget.status].next === 'delivered' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    On-Site Recipient Sign-Off Name
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Full name of client or venue receiver"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCustodyTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === custodyTarget.id}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {busyId === custodyTarget.id ? 'Updating...' : 'Confirm Status Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Delivery Modal */}
      {isModalVisible && isManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingDelivery ? 'Edit Delivery Dispatch' : 'Schedule Delivery Dispatch'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveDelivery(e)} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Client Contact</label>
                  <input
                    required
                    maxLength={120}
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Destination / Loading Dock Address
                  </label>
                  <input
                    required
                    maxLength={240}
                    value={form.destinationAddress}
                    onChange={(e) => setForm({ ...form, destinationAddress: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Date</label>
                  <input
                    type="date"
                    required
                    value={form.deliveryDate}
                    onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Window Start</label>
                    <input
                      type="time"
                      required
                      value={form.windowStart}
                      onChange={(e) => setForm({ ...form, windowStart: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Window End</label>
                    <input
                      type="time"
                      required
                      value={form.windowEnd}
                      onChange={(e) => setForm({ ...form, windowEnd: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Guest Count</label>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    required
                    value={form.guestCount}
                    onChange={(e) => setForm({ ...form, guestCount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Driver Name</label>
                  <input
                    maxLength={120}
                    value={form.driverName}
                    onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                    placeholder="Assigned driver or lead"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assign Fleet or Rental Vehicle
                  </label>
                  <select
                    value={form.vehicleId}
                    onChange={(e) => handleVehicleSelect(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-teal-700"
                  >
                    <option value="">Select a vehicle from Fleet &amp; Rentals...</option>
                    {vehicles
                      .filter((v) => v.status !== 'returned')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} — {v.ownership === 'rental' ? 'Rental' : 'Company'} (
                          {v.refrigerated ? 'Refrigerated' : v.vehicleType})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Equipment Manifest (one item per line, max 20)
                  </label>
                  <textarea
                    rows={4}
                    value={form.manifestText}
                    onChange={(e) => setForm({ ...form, manifestText: e.target.value })}
                    placeholder="8x Insulated Cambro Carriers&#10;12x Brass Chafing Dishes&#10;15x White Table Linens"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Loading &amp; Access Notes
                  </label>
                  <textarea
                    rows={2}
                    maxLength={800}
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
                  {saving ? 'Saving...' : editingDelivery ? 'Save Changes' : 'Schedule Delivery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
