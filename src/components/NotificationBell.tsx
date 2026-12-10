import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CalendarClock, ClipboardCheck, CheckCheck } from 'lucide-react';
import type { NavSection, Procedure, WorkOpportunity } from '../types/operations';

interface NotificationBellProps {
  userId: string;
  opportunities: WorkOpportunity[];
  procedures: Procedure[];
  onNavigate: (section: NavSection) => void;
}

interface NotificationItem {
  key: string;
  kind: 'opportunity' | 'procedure';
  title: string;
  subtitle: string;
  targetSection: NavSection;
}

function getStorageKey(userId: string): string {
  return `mise_dispatch_seen_notifications_${userId}`;
}

function loadSeenKeys(userId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function NotificationBell({
  userId,
  opportunities,
  procedures,
  onNavigate,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [seenKeys, setSeenKeys] = useState<Set<string>>(() => loadSeenKeys(userId));
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSeenKeys(loadSeenKeys(userId));
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    for (const proc of procedures) {
      if (proc.urgent) {
        const version = proc.updatedAt?.seconds ?? 0;
        items.push({
          key: `proc_${proc.id}_${version}`,
          kind: 'procedure',
          title: proc.title,
          subtitle: `Urgent procedure update · ${proc.phase}`,
          targetSection: 'procedures',
        });
      }
    }

    for (const opp of opportunities) {
      const openSlots = Math.max(0, opp.slotsTotal - opp.slotsFilled);
      if (opp.status === 'open' && openSlots > 0) {
        const version = opp.createdAt?.seconds ?? 0;
        items.push({
          key: `opp_${opp.id}_${version}`,
          kind: 'opportunity',
          title: opp.title,
          subtitle: `${opp.eventDate} · ${openSlots} open ${openSlots === 1 ? 'slot' : 'slots'} · $${opp.hourlyRate}/hr`,
          targetSection: 'opportunities',
        });
      }
    }

    return items;
  }, [opportunities, procedures]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !seenKeys.has(item.key)).length,
    [notifications, seenKeys]
  );

  const persistSeen = (next: Set<string>) => {
    setSeenKeys(next);
    try {
      window.localStorage.setItem(getStorageKey(userId), JSON.stringify(Array.from(next)));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleItemClick = (item: NotificationItem) => {
    const next = new Set(seenKeys);
    next.add(item.key);
    persistSeen(next);
    setOpen(false);
    onNavigate(item.targetSection);
  };

  const handleMarkAllRead = () => {
    const next = new Set(seenKeys);
    for (const item of notifications) {
      next.add(item.key);
    }
    persistSeen(next);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications (no unread updates)'
        }
        aria-expanded={open}
        className="relative inline-flex items-center justify-center w-9 h-9 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-white bg-teal-700 rounded-full leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900">Notifications</h2>
              <span className="font-mono-tabular text-xs text-slate-500">
                {unreadCount} unread
              </span>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-medium text-slate-900">All caught up</p>
              <p className="text-xs text-slate-500 mt-1">
                No new work opportunities or urgent procedure updates right now.
              </p>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {notifications.map((item) => {
                const isUnread = !seenKeys.has(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 cursor-pointer ${
                      isUnread ? 'bg-teal-50/40' : 'bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 shrink-0 ${
                        item.kind === 'procedure' ? 'text-amber-700' : 'text-teal-700'
                      }`}
                    >
                      {item.kind === 'procedure' ? (
                        <ClipboardCheck className="w-4 h-4" />
                      ) : (
                        <CalendarClock className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={`text-xs truncate ${
                            isUnread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                          }`}
                        >
                          {item.title}
                        </p>
                        {isUnread && (
                          <span className="text-[11px] font-medium text-teal-700 shrink-0">
                            New
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
