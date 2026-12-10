import { useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import type { EventClickArg, EventInput } from '@fullcalendar/core';
import { ArrowRight, CalendarClock, Truck, X } from 'lucide-react';
import {
  getOpportunityLocations,
  type DeliveryDispatch,
  type NavSection,
  type WorkOpportunity,
} from '../types/operations';

interface OperationsCalendarProps {
  opportunities: WorkOpportunity[];
  deliveries: DeliveryDispatch[];
  onNavigate: (section: NavSection) => void;
}

type CalendarFilter = 'all' | 'opportunities' | 'deliveries';

interface SelectedCalendarItem {
  kind: 'opportunity' | 'delivery';
  title: string;
  date: string;
  timeWindow: string;
  location: string;
  meta: string;
  statusLabel: string;
  targetSection: NavSection;
}

function buildIsoDateTime(dateStr: string, timeStr: string): string {
  if (!dateStr) return new Date().toISOString();
  const cleanTime = timeStr && /^\d{1,2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '09:00';
  const paddedTime = cleanTime.length === 4 ? `0${cleanTime}` : cleanTime;
  return `${dateStr}T${paddedTime}:00`;
}

export function OperationsCalendar({
  opportunities,
  deliveries,
  onNavigate,
}: OperationsCalendarProps) {
  const [filter, setFilter] = useState<CalendarFilter>('all');
  const [selectedItem, setSelectedItem] = useState<SelectedCalendarItem | null>(null);

  const events = useMemo<EventInput[]>(() => {
    const items: EventInput[] = [];

    if (filter === 'all' || filter === 'opportunities') {
      for (const opp of opportunities) {
        if (opp.status === 'cancelled') continue;
        items.push({
          id: `opp_${opp.id}`,
          title: `${opp.eventName} · ${opp.roleNeeded}`,
          start: buildIsoDateTime(opp.eventDate, opp.startTime),
          end: buildIsoDateTime(opp.eventDate, opp.endTime),
          backgroundColor: opp.status === 'open' ? '#0f766e' : '#334155',
          borderColor: opp.status === 'open' ? '#0f766e' : '#334155',
          textColor: '#ffffff',
          extendedProps: {
            kind: 'opportunity',
            raw: opp,
          },
        });
      }
    }

    if (filter === 'all' || filter === 'deliveries') {
      for (const del of deliveries) {
        items.push({
          id: `del_${del.id}`,
          title: `Delivery: ${del.eventName}`,
          start: buildIsoDateTime(del.deliveryDate, del.windowStart),
          end: buildIsoDateTime(del.deliveryDate, del.windowEnd),
          backgroundColor: del.status === 'delivered' ? '#047857' : '#b45309',
          borderColor: del.status === 'delivered' ? '#047857' : '#b45309',
          textColor: '#ffffff',
          extendedProps: {
            kind: 'delivery',
            raw: del,
          },
        });
      }
    }

    return items;
  }, [opportunities, deliveries, filter]);

  const handleEventClick = (arg: EventClickArg) => {
    const { kind, raw } = arg.event.extendedProps as {
      kind: 'opportunity' | 'delivery';
      raw: WorkOpportunity | DeliveryDispatch;
    };

    if (kind === 'opportunity') {
      const opp = raw as WorkOpportunity;
      const oppLocations = getOpportunityLocations(opp);
      setSelectedItem({
        kind: 'opportunity',
        title: opp.title,
        date: opp.eventDate,
        timeWindow: `${opp.startTime}–${opp.endTime}`,
        location: oppLocations.join(' → '),
        meta: `${opp.category ?? 'Catering Event'} · ${opp.roleNeeded} · $${opp.hourlyRate}/hr · ${opp.slotsFilled}/${opp.slotsTotal} crew filled`,
        statusLabel: opp.status,
        targetSection: 'opportunities',
      });
    } else {
      const del = raw as DeliveryDispatch;
      const ownership = del.vehicleOwnership === 'rental' ? 'Rental' : 'Company';
      setSelectedItem({
        kind: 'delivery',
        title: `Delivery — ${del.eventName}`,
        date: del.deliveryDate,
        timeWindow: `${del.windowStart}–${del.windowEnd}`,
        location: del.destinationAddress,
        meta: `${del.vehicleName || 'Unassigned vehicle'} (${ownership}) · ${del.guestCount} guests`,
        statusLabel: del.status.replace('_', ' '),
        targetSection: 'deliveries',
      });
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Operations Schedule Calendar
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Upcoming catering shifts and delivery windows · Click any event for details
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Legend */}
          <div className="hidden md:flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 inline-block" />
              Work Opportunities
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-700 inline-block" />
              Deliveries
            </span>
          </div>

          {/* Segmented Filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'opportunities', label: 'Shifts' },
                { id: 'deliveries', label: 'Deliveries' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Event Summary Strip */}
      {selectedItem && (
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`mt-0.5 shrink-0 ${
                selectedItem.kind === 'delivery' ? 'text-amber-700' : 'text-teal-700'
              }`}
            >
              {selectedItem.kind === 'delivery' ? (
                <Truck className="w-4 h-4" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {selectedItem.title}
                </span>
                <span className="text-xs text-slate-500 capitalize">
                  · {selectedItem.statusLabel}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                <span className="font-mono-tabular">
                  {selectedItem.date} ({selectedItem.timeWindow})
                </span>
                <span aria-hidden="true"> · </span>
                <span>{selectedItem.location}</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{selectedItem.meta}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(selectedItem.targetSection)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap cursor-pointer"
            >
              {selectedItem.kind === 'delivery' ? 'Open Deliveries' : 'Open Opportunities'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              aria-label="Dismiss event details"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* FullCalendar Surface */}
      <div className="p-5 mise-calendar">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek',
          }}
          events={events}
          eventClick={handleEventClick}
          height="auto"
          dayMaxEvents={3}
          eventTimeFormat={{
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }}
        />
      </div>
    </section>
  );
}
