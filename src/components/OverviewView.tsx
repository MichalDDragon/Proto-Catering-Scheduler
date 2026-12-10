import { ArrowRight, Database } from 'lucide-react';
import { OperationsCalendar } from './OperationsCalendar';
import {
  formatOpportunityLocationSummary,
  type CateringStandard,
  type DeliveryDispatch,
  type FleetVehicle,
  type NavSection,
  type Procedure,
  type WorkOpportunity,
} from '../types/operations';

interface OverviewViewProps {
  opportunities: WorkOpportunity[];
  standards: CateringStandard[];
  acknowledgedStandardIds: Set<string>;
  procedures: Procedure[];
  vehicles: FleetVehicle[];
  deliveries: DeliveryDispatch[];
  isManager: boolean;
  loading: boolean;
  seeding: boolean;
  onSeedSampleData: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

const DELIVERY_STATUS_LABELS: Record<DeliveryDispatch['status'], { label: string; color: string }> = {
  scheduled: { label: 'Scheduled', color: 'text-slate-600' },
  packed: { label: 'Packed', color: 'text-amber-700' },
  in_transit: { label: 'In Transit', color: 'text-teal-700 font-medium' },
  delivered: { label: 'Delivered', color: 'text-emerald-700 font-medium' },
};

export function OverviewView({
  opportunities,
  standards,
  acknowledgedStandardIds,
  procedures,
  vehicles,
  deliveries,
  isManager,
  loading,
  seeding,
  onSeedSampleData,
  onNavigate,
}: OverviewViewProps) {
  const openOpportunities = opportunities.filter((o) => o.status === 'open');
  const openSlotsCount = openOpportunities.reduce(
    (sum, opp) => sum + Math.max(0, opp.slotsTotal - opp.slotsFilled),
    0
  );

  const mandatoryStandards = standards.filter((s) => s.mandatory);
  const ackedMandatoryCount = mandatoryStandards.filter((s) =>
    acknowledgedStandardIds.has(s.id)
  ).length;

  const activeDeliveries = deliveries.filter((d) => d.status !== 'delivered');
  const rentedVehicles = vehicles.filter((v) => v.ownership === 'rental' && v.status !== 'returned');
  const availableVehicles = vehicles.filter((v) => v.status === 'available');

  const isEmptyWorkspace =
    !loading &&
    opportunities.length === 0 &&
    standards.length === 0 &&
    procedures.length === 0 &&
    vehicles.length === 0 &&
    deliveries.length === 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 h-64 animate-pulse" />
      </div>
    );
  }

  if (isEmptyWorkspace) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <h2 className="font-display text-xl font-semibold text-slate-900">
          Have Some Charisma operations console is ready
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
          Start by loading the Have Some Charisma base operations data (DMV events, Rockville commissary prep, HACCP standards, SOPs, fleet &amp; rentals, and deliveries) or create your first shift manually.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {isManager && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedSampleData()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading Base Data...' : 'Load Have Some Charisma Base Data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('opportunities')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Go to Work Opportunities
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {isManager && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Have Some Charisma · Washington, D.C., Rockville, MD &amp; Northern Virginia Operations
          </p>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedSampleData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-teal-700" />
            {seeding ? 'Loading Base Data...' : 'Load HSC Base Data'}
          </button>
        </div>
      )}
      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('opportunities')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Open Shift Slots</p>
          <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900">
            {openSlotsCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Across {openOpportunities.length} open events
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('standards')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Your Mandatory Standards</p>
          <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900">
            {ackedMandatoryCount}/{mandatoryStandards.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {ackedMandatoryCount === mandatoryStandards.length && mandatoryStandards.length > 0
              ? 'All mandatory standards signed'
              : 'Acknowledgment required'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('deliveries')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Active Deliveries</p>
          <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900">
            {activeDeliveries.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {deliveries.filter((d) => d.status === 'in_transit').length} currently in transit
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fleet')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Fleet &amp; Event Rentals</p>
          <p className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-900">
            {vehicles.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {availableVehicles.length} available · {rentedVehicles.length} active rentals
          </p>
        </button>
      </div>

      {/* Operations Schedule Calendar (Work Opportunities & Deliveries) */}
      <OperationsCalendar
        opportunities={opportunities}
        deliveries={deliveries}
        onNavigate={onNavigate}
      />

      {/* Two-Column Operations Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Upcoming Work Opportunities */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Upcoming Work Opportunities
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Next scheduled catering shifts requiring crew coverage
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('opportunities')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {opportunities.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No shifts scheduled yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-5">Event &amp; Role</th>
                    <th className="py-2.5 px-4">Date &amp; Call</th>
                    <th className="py-2.5 px-4 text-right">Rate</th>
                    <th className="py-2.5 px-5 text-right">Crew</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {opportunities.slice(0, 5).map((opp) => (
                    <tr
                      key={opp.id}
                      onClick={() => onNavigate('opportunities')}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{opp.eventName}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {opp.category ?? 'Catering Event'} · {opp.roleNeeded} · {formatOpportunityLocationSummary(opp)}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        <div>{opp.eventDate}</div>
                        <div className="text-slate-500">
                          {opp.startTime}–{opp.endTime}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs font-medium text-slate-900 whitespace-nowrap">
                        ${opp.hourlyRate}/hr
                      </td>
                      <td className="py-3 px-5 text-right font-mono-tabular text-xs whitespace-nowrap">
                        <span
                          className={
                            opp.slotsFilled >= opp.slotsTotal
                              ? 'text-emerald-700 font-medium'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          {opp.slotsFilled}/{opp.slotsTotal}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Active Delivery Dispatches & Vehicles */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Delivery Dispatch &amp; Vehicles
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live catering transport assignments
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deliveries')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              Dispatch board
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {deliveries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No deliveries scheduled.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {deliveries.slice(0, 4).map((del) => {
                const statusInfo = DELIVERY_STATUS_LABELS[del.status];
                return (
                  <div
                    key={del.id}
                    onClick={() => onNavigate('deliveries')}
                    className="px-5 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {del.eventName}
                      </span>
                      <span className={`text-xs whitespace-nowrap shrink-0 ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono-tabular">
                        {del.deliveryDate} {del.windowStart}–{del.windowEnd}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {del.vehicleName || 'No vehicle'} (
                        {del.vehicleOwnership === 'rental' ? 'Rental' : 'Company'})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{del.guestCount} guests</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SOPs Quick Strip */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-600">
              {procedures.length} Standard Operating Procedures ready for field checklists
            </span>
            <button
              type="button"
              onClick={() => onNavigate('procedures')}
              className="font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              Open SOPs
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
