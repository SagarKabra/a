import React, { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  Ban,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, googleProvider } from '../firebase';
import type { AccessStatus } from '../services/firestoreWorkspace';
import { SkShippingLogoMark } from './MaritimeVisuals';

interface LoginScreenProps {
  onExplicitGoogleSignIn: () => void;
  blockedStatus?: Exclude<AccessStatus, 'approved'>;
  userEmail?: string | null;
  statusReason?: string;
  requestNote?: string;
  resubmitCount?: number;
  onResubmitRequest?: (note: string) => Promise<void>;
  onRefreshStatus?: () => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onExplicitGoogleSignIn,
  blockedStatus,
  userEmail,
  statusReason,
  requestNote: initialRequestNote,
  resubmitCount = 0,
  onResubmitRequest,
  onRefreshStatus,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [resubmitNote, setResubmitNote] = useState(initialRequestNote ?? '');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const authorizedDomainsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    setUnauthorizedDomain(null);
    onExplicitGoogleSignIn();
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      const msg =
        err instanceof Error ? err.message : 'Google sign-in could not be completed.';

      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host);
        setErrorMsg(
          `This domain (${host}) is not yet listed under Firebase Authorized Domains.`
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        msg.includes('popup-closed-by-user')
      ) {
        setErrorMsg('Sign-in popup was closed before completing login.');
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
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

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onResubmitRequest) return;
    setSubmittingRequest(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      await onResubmitRequest(resubmitNote);
      setActionNotice('Your access request has been resubmitted to the administrator.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not resubmit access request.'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleCheckStatus = async () => {
    if (!onRefreshStatus) return;
    setRefreshingStatus(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      await onRefreshStatus();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not refresh account status.'
      );
    } finally {
      setRefreshingStatus(false);
    }
  };

  const renderBlockedView = () => {
    if (!blockedStatus) return null;

    const statusConfig: Record<
      Exclude<AccessStatus, 'approved'>,
      {
        title: string;
        description: string;
        toneClass: string;
        icon: React.ReactNode;
      }
    > = {
      pending: {
        title: 'Approval Request Pending',
        description:
          'Your Google account sign-in has been sent to the administrator for approval. Once approved, you can access the full freight rate portal.',
        toneClass: 'text-amber-900 bg-amber-50 border-amber-200',
        icon: <Clock className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />,
      },
      declined: {
        title: 'Access Request Declined',
        description:
          'Your previous access request was declined and canceled by an administrator. You may include a short note below and resubmit your request for review.',
        toneClass: 'text-orange-900 bg-orange-50 border-orange-200',
        icon: <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />,
      },
      restricted: {
        title: 'Account Restricted',
        description:
          'Access for this account has been restricted by an administrator. Contact your portal administrator to restore access.',
        toneClass: 'text-amber-900 bg-amber-50 border-amber-200',
        icon: <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />,
      },
      suspended: {
        title: 'Account Suspended',
        description:
          'This account has been temporarily suspended by an administrator and cannot access shipping rates until reinstated.',
        toneClass: 'text-red-900 bg-red-50 border-red-200',
        icon: <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />,
      },
      banned: {
        title: 'Account Permanently Banned',
        description:
          'This Google account has been banned by an administrator and can no longer access CargoRate Hub or submit access requests.',
        toneClass: 'text-red-900 bg-red-50 border-red-200',
        icon: <Ban className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />,
      },
      revoked: {
        title: 'Workspace Access Revoked',
        description:
          'Workspace access for this account has been revoked by an administrator.',
        toneClass: 'text-red-900 bg-red-50 border-red-200',
        icon: <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />,
      },
    };

    const meta = statusConfig[blockedStatus];

    return (
      <div className="space-y-4">
        <div className={`flex items-start gap-3 border rounded-md p-3.5 ${meta.toneClass}`}>
          {meta.icon}
          <div className="text-xs space-y-1.5 min-w-0">
            <div className="font-semibold">{meta.title}</div>
            {userEmail && (
              <div className="font-mono text-[11px] opacity-85 truncate">
                {userEmail}
              </div>
            )}
            <p className="leading-relaxed opacity-90">{meta.description}</p>
            {statusReason && (
              <p className="pt-1 text-[11px] font-medium">
                Admin note: {statusReason}
              </p>
            )}
          </div>
        </div>

        {actionNotice && (
          <div className="px-3.5 py-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
            {actionNotice}
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
            {errorMsg}
          </div>
        )}

        {blockedStatus === 'declined' && onResubmitRequest && (
          <form onSubmit={handleResubmit} className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Message for Administrator (Optional)
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={resubmitNote}
                onChange={(e) => setResubmitNote(e.target.value)}
                placeholder="Share your company name, role, or reason for requesting access..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
              {resubmitCount > 0 && (
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Previous resubmissions: {resubmitCount}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={submittingRequest}
              className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-sky-700 rounded-md hover:bg-sky-800 disabled:opacity-60 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {submittingRequest ? 'Resubmitting Request...' : 'Resubmit Approval Request'}
            </button>
          </form>
        )}

        {(blockedStatus === 'pending' ||
          blockedStatus === 'restricted' ||
          blockedStatus === 'suspended') &&
          onRefreshStatus && (
            <button
              type="button"
              onClick={handleCheckStatus}
              disabled={refreshingStatus}
              className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`}
              />
              {refreshingStatus ? 'Checking Status...' : 'Refresh Approval Status'}
            </button>
          )}

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out & Switch Google Account
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen maritime-canvas flex flex-col justify-between p-6">
      <div className="max-w-md w-full m-auto glass-panel rounded-2xl overflow-hidden">
        <div className="maritime-sidebar px-6 py-5 flex items-center gap-3.5">
          <SkShippingLogoMark className="w-11 h-7 shrink-0" />
          <div>
            <h1 className="font-display text-lg font-bold text-white tracking-tight">
              SK Shipping · CargoRate Hub
            </h1>
            <p className="text-xs text-sky-200/85">
              Multi-Carrier Container Rate & Surcharge Portal
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5 bg-white/85">
          {blockedStatus ? (
            renderBlockedView()
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A3554]">
                  <Lock className="w-3.5 h-3.5 text-[#134B70]" />
                  <span>Sign in required to access freight rates</span>
                </div>
                <p className="text-xs text-[#4C6580] leading-relaxed">
                  Authenticate with your Google account to compare live carrier rates across 9 shipping lines, sync your private contract rate sheets, and export Excel quotes. New accounts require administrator approval.
                </p>
              </div>

              {errorMsg && (
                <div className="px-3.5 py-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl space-y-2.5">
                  <div>{errorMsg}</div>
                  {unauthorizedDomain && (
                    <div className="pt-2 border-t border-red-200/80 space-y-2">
                      <div className="flex items-center justify-between gap-2 bg-white border border-red-200 rounded-lg px-2.5 py-1.5">
                        <span className="font-mono text-[11px] text-slate-800 truncate">
                          {unauthorizedDomain}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyDomain}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#134B70] hover:text-[#0B1F38] shrink-0"
                        >
                          {copied ? (
                            <>
                              <Check className="w-3 h-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <a
                        href={authorizedDomainsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#134B70] hover:underline"
                      >
                        Add this domain in Firebase Authentication Settings
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={signingIn}
                className="teal-cta w-full h-11 px-4 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-white rounded-xl disabled:opacity-60 transition-all"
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

              <p className="text-[11px] text-[#5B738E] text-center">
                Your contract tariffs and saved lanes are stored privately per Google account.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
