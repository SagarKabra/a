import React, { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Anchor, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import type { AccessStatus } from '../services/firestoreWorkspace';

interface LoginScreenProps {
  onExplicitGoogleSignIn: () => void;
  blockedStatus?: Exclude<AccessStatus, 'approved'>;
  userEmail?: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onExplicitGoogleSignIn,
  blockedStatus,
  userEmail,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    onExplicitGoogleSignIn();
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in popup was closed before completing login.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg(
          'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.'
        );
      } else {
        setErrorMsg(msg);
      }
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6">
      <div className="max-w-md w-full m-auto bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-slate-900 px-6 py-5 flex items-center gap-3">
          <Anchor className="w-5 h-5 text-sky-400 shrink-0" />
          <div>
            <h1 className="font-display text-lg font-bold text-white tracking-tight">
              CargoRate Hub
            </h1>
            <p className="text-xs text-slate-300">
              Multi-Carrier Container Rate & Surcharge Portal
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {blockedStatus ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3.5">
                <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="text-xs space-y-1">
                  <div className="font-semibold">
                    {blockedStatus === 'pending'
                      ? 'Account Pending Admin Approval'
                      : 'Workspace Access Revoked'}
                  </div>
                  <p className="text-amber-700 leading-relaxed">
                    {userEmail ? `${userEmail} currently has ` : 'Your account has '}
                    status <span className="font-mono font-semibold">{blockedStatus}</span>.
                    Contact your portal administrator to enable access.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out & Switch Google Account
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Sign in required to access freight rates</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Authenticate with your Google account to compare live carrier rates across 9 shipping lines, sync your private contract rate sheets, and export Excel quotes.
                </p>
              </div>

              {errorMsg && (
                <div className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={signingIn}
                className="w-full h-11 px-4 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                {signingIn ? 'Signing in with Google...' : 'Continue with Google'}
              </button>

              <p className="text-[11px] text-slate-400 text-center">
                Your contract tariffs and saved lanes are stored privately per Google account.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
