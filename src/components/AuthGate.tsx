import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { UtensilsCrossed, ShieldCheck, ClipboardCheck, Truck, CalendarClock } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

export function AuthGate() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left: Editorial Photography Panel */}
      <div className="relative lg:w-1/2 min-h-[300px] lg:min-h-screen bg-slate-900 overflow-hidden flex flex-col justify-between p-8 lg:p-12">
        {!imgFailed ? (
          <img
            src="/src/assets/images/catering_mise_en_place_1795108795513.jpg"
            alt="Catering kitchen prep station with ceramic platters, brass chafing dishes, and fresh herbs"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-teal-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-slate-950/25" />

        <div className="relative z-10 flex items-center gap-2.5 text-white">
          <UtensilsCrossed className="w-5 h-5 text-teal-300" />
          <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
            Have Some Charisma
          </span>
        </div>

        <div className="relative z-10 max-w-lg mt-12 lg:mt-0">
          <h1 className="font-display text-3xl lg:text-4xl font-semibold text-white tracking-tight leading-tight text-balance">
            Every shift staffed, every standard verified, every DMV delivery on time.
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-200 leading-relaxed">
            Staff and operations console for Have Some Charisma — coordinating full-service weddings, corporate and government catering, Rockville commissary prep, vehicle rentals, and delivery dispatch across Washington, D.C., Maryland, and Virginia.
          </p>
        </div>
      </div>

      {/* Right: Sign-In Workspace */}
      <div className="lg:w-1/2 flex items-center justify-center p-8 lg:p-16 bg-white">
        <div className="w-full max-w-md">
          <p className="text-xs font-medium text-teal-700 tracking-wide mb-2">
            Have Some Charisma · DMV Catering Operations
          </p>
          <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
            Sign in to your crew workspace
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Sign in with Google to claim catering, delivery, prep, and pick-up shifts, review HSC culinary standards, run SOP checklists, and manage fleet dispatches.
          </p>

          <div className="mt-8 space-y-3 border-y border-slate-200 py-6">
            <div className="flex items-start gap-3">
              <CalendarClock className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
              <div className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Work Opportunities</span>
                <span className="text-slate-500"> — Claim open event shifts and track crew rosters</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
              <div className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Standards &amp; Procedures</span>
                <span className="text-slate-500"> — HACCP thresholds, acknowledgments, and live SOP checklists</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Truck className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
              <div className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Deliveries &amp; Fleet Rentals</span>
                <span className="text-slate-500"> — Company vans, rented box trucks, and temperature logs</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ClipboardCheck className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
              <div className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">Role-Based Access</span>
                <span className="text-slate-500"> — Manager dispatch controls and crew field execution</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-5 p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="mt-6 w-full inline-flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>

          <div className="mt-3 flex justify-center">
            <PWAInstallButton variant="subtle" />
          </div>
        </div>
      </div>
    </div>
  );
}
