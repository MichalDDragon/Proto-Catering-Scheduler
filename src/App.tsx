import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  CalendarClock,
  Car,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Truck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { DeliveriesView } from './components/DeliveriesView';
import { FleetView } from './components/FleetView';
import { NotificationBell } from './components/NotificationBell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OpportunitiesView } from './components/OpportunitiesView';
import { OverviewView } from './components/OverviewView';
import { ProceduresView } from './components/ProceduresView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StandardsView } from './components/StandardsView';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { seedSampleOperationsData } from './lib/seedData';
import {
  boundString,
  DEFAULT_OPPORTUNITY_CATEGORIES,
  type CateringStandard,
  type DeliveryDispatch,
  type FleetVehicle,
  type NavSection,
  type OpportunityCategoryRecord,
  type OpportunityFieldDef,
  type Procedure,
  type UserProfile,
  type WorkOpportunity,
} from './types/operations';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  ctaLabel?: string;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  {
    id: 'opportunities',
    label: 'Work Opportunities',
    icon: CalendarClock,
    ctaLabel: 'Post Opportunity',
  },
  {
    id: 'standards',
    label: 'Standards',
    icon: ShieldCheck,
    ctaLabel: 'Add Standard',
  },
  {
    id: 'procedures',
    label: 'Procedures',
    icon: ClipboardCheck,
    ctaLabel: 'New Procedure',
  },
  {
    id: 'fleet',
    label: 'Fleet & Rentals',
    icon: Car,
    ctaLabel: 'Add Vehicle / Rental',
  },
  {
    id: 'deliveries',
    label: 'Deliveries',
    icon: Truck,
    ctaLabel: 'Schedule Delivery',
  },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createModalSection, setCreateModalSection] = useState<NavSection | null>(null);

  const [opportunities, setOpportunities] = useState<WorkOpportunity[]>([]);
  const [storedCategories, setStoredCategories] = useState<OpportunityCategoryRecord[]>([]);
  const [opportunityFieldDefs, setOpportunityFieldDefs] = useState<OpportunityFieldDef[]>([]);
  const [standards, setStandards] = useState<CateringStandard[]>([]);
  const [acknowledgedStandardIds, setAcknowledgedStandardIds] = useState<Set<string>>(new Set());
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryDispatch[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // 1. Auth listener & user profile bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const isBootstrappedAdmin =
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
        user.emailVerified;

      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          const initialRole = isBootstrappedAdmin ? 'manager' : 'employee';
          const displayName = boundString(
            user.displayName || user.email?.split('@')[0] || 'Crew Member',
            120
          );
          const newProfile = {
            uid: user.uid,
            displayName,
            email: boundString(user.email || 'crew@havesomecharisma.com', 200),
            role: initialRole,
            department: initialRole === 'manager' ? 'Operations' : 'Event Service',
            phone: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          await setDoc(doc(db, 'teamDirectory', user.uid), {
            uid: user.uid,
            displayName,
            role: initialRole,
            department: newProfile.department,
            visibility: 'team',
            updatedAt: serverTimestamp(),
          });
          const createdSnap = await getDoc(userRef);
          if (createdSnap.exists()) {
            setProfile(createdSnap.data() as UserProfile);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // 2. Real-time operational listeners (only after auth is ready & user signed in)
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setOpportunities([]);
      setStoredCategories([]);
      setOpportunityFieldDefs([]);
      setStandards([]);
      setProcedures([]);
      setVehicles([]);
      setDeliveries([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 5) setDataLoading(false);
    };

    const unsubOpps = onSnapshot(
      query(collection(db, 'opportunities'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkOpportunity, 'id'>) }))
          .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
        setOpportunities(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'opportunities')
    );

    const unsubStandards = onSnapshot(
      query(collection(db, 'standards'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CateringStandard, 'id'>) }))
          .sort((a, b) => Number(b.mandatory) - Number(a.mandatory) || a.title.localeCompare(b.title));
        setStandards(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'standards')
    );

    const unsubProcs = onSnapshot(
      query(collection(db, 'procedures'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Procedure, 'id'>) }))
          .sort((a, b) => a.phase.localeCompare(b.phase) || a.title.localeCompare(b.title));
        setProcedures(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'procedures')
    );

    const unsubVehicles = onSnapshot(
      query(collection(db, 'vehicles'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FleetVehicle, 'id'>) }))
          .sort((a, b) => a.ownership.localeCompare(b.ownership) || a.name.localeCompare(b.name));
        setVehicles(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vehicles')
    );

    const unsubDeliveries = onSnapshot(
      query(collection(db, 'deliveries'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryDispatch, 'id'>) }))
          .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
        setDeliveries(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'deliveries')
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'opportunityCategories'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OpportunityCategoryRecord, 'id'>),
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        setStoredCategories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'opportunityCategories')
    );

    const unsubFieldDefs = onSnapshot(
      query(collection(db, 'opportunityFieldDefs'), where('visibility', '==', 'team')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OpportunityFieldDef, 'id'>),
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
        setOpportunityFieldDefs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'opportunityFieldDefs')
    );

    return () => {
      unsubOpps();
      unsubCategories();
      unsubFieldDefs();
      unsubStandards();
      unsubProcs();
      unsubVehicles();
      unsubDeliveries();
    };
  }, [authReady, firebaseUser]);

  // 3. Track current user's acknowledgments per standard
  useEffect(() => {
    if (!firebaseUser || standards.length === 0) {
      setAcknowledgedStandardIds(new Set());
      return;
    }

    const unsubscribes = standards.map((std) => {
      const ackPath = `standards/${std.id}/acknowledgments/${firebaseUser.uid}`;
      return onSnapshot(
        doc(db, 'standards', std.id, 'acknowledgments', firebaseUser.uid),
        (snap) => {
          setAcknowledgedStandardIds((prev) => {
            const next = new Set(prev);
            if (snap.exists() && snap.data()?.revision === std.revision) {
              next.add(std.id);
            } else {
              next.delete(std.id);
            }
            return next;
          });
        },
        (err) => handleFirestoreError(err, OperationType.GET, ackPath)
      );
    });

    return () => {
      unsubscribes.forEach((u) => u());
    };
  }, [firebaseUser, standards]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading operations workspace...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <AuthGate />
        <OfflineIndicator />
      </>
    );
  }

  const isAdmin =
    firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
    firebaseUser.emailVerified;
  const isManager = isAdmin || profile?.role === 'manager';
  const currentUserName =
    profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'Crew Member';

  const activeNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const handleSeedData = async () => {
    setSeeding(true);
    try {
      await seedSampleOperationsData(firebaseUser.uid);
    } finally {
      setSeeding(false);
    }
  };

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200 shrink-0">
          <UtensilsCrossed className="w-5 h-5 text-teal-700 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Have Some Charisma
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-teal-50 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{currentUserName}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {isManager ? 'Operations Manager' : 'Catering Crew'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <UtensilsCrossed className="w-5 h-5 text-teal-700" />
                <span className="font-display text-base font-bold text-slate-900">
                  Have Some Charisma
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      isActive ? 'bg-teal-50 text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">{currentUserName}</p>
                <p className="text-[11px] text-slate-500">
                  {isManager ? 'Operations Manager' : 'Catering Crew'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="p-2 text-slate-500 hover:text-slate-900"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                Have Some Charisma
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton variant="header" />
            <NotificationBell
              userId={firebaseUser.uid}
              opportunities={opportunities}
              procedures={procedures}
              onNavigate={handleNavigate}
            />
            {isManager && activeNav.ctaLabel && (
              <button
                type="button"
                onClick={() => setCreateModalSection(activeSection)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {activeNav.ctaLabel}
              </button>
            )}
          </div>
        </header>

        {/* Viewport Workspace */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              opportunities={opportunities}
              standards={standards}
              acknowledgedStandardIds={acknowledgedStandardIds}
              procedures={procedures}
              vehicles={vehicles}
              deliveries={deliveries}
              isManager={isManager}
              loading={dataLoading}
              seeding={seeding}
              onSeedSampleData={handleSeedData}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'opportunities' && (
            <OpportunitiesView
              opportunities={opportunities}
              categories={
                storedCategories.length > 0
                  ? storedCategories
                  : DEFAULT_OPPORTUNITY_CATEGORIES.map((c) => ({
                      ...c,
                      visibility: 'team' as const,
                      createdBy: firebaseUser.uid,
                    }))
              }
              hasStoredCategories={storedCategories.length > 0}
              fieldDefs={opportunityFieldDefs}
              currentUserUid={firebaseUser.uid}
              currentUserName={currentUserName}
              isManager={isManager}
              isAdmin={isAdmin}
              createModalOpen={createModalSection === 'opportunities'}
              onCloseCreateModal={() => setCreateModalSection(null)}
            />
          )}

          {activeSection === 'standards' && (
            <StandardsView
              standards={standards}
              acknowledgedStandardIds={acknowledgedStandardIds}
              currentUserUid={firebaseUser.uid}
              currentUserName={currentUserName}
              isManager={isManager}
              createModalOpen={createModalSection === 'standards'}
              onCloseCreateModal={() => setCreateModalSection(null)}
            />
          )}

          {activeSection === 'procedures' && (
            <ProceduresView
              procedures={procedures}
              currentUserUid={firebaseUser.uid}
              currentUserName={currentUserName}
              isManager={isManager}
              isAdmin={isAdmin}
              createModalOpen={createModalSection === 'procedures'}
              onCloseCreateModal={() => setCreateModalSection(null)}
            />
          )}

          {activeSection === 'fleet' && (
            <FleetView
              vehicles={vehicles}
              currentUserUid={firebaseUser.uid}
              isManager={isManager}
              createModalOpen={createModalSection === 'fleet'}
              onCloseCreateModal={() => setCreateModalSection(null)}
            />
          )}

          {activeSection === 'deliveries' && (
            <DeliveriesView
              deliveries={deliveries}
              vehicles={vehicles}
              currentUserUid={firebaseUser.uid}
              isManager={isManager}
              createModalOpen={createModalSection === 'deliveries'}
              onCloseCreateModal={() => setCreateModalSection(null)}
            />
          )}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
