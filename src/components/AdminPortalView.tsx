import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  loadAdminDashboardData,
  OWNER_ADMIN_EMAIL,
  setUserAdminRole,
  updateUserAccessStatus,
  type AccessStatus,
  type AdminDashboardData,
  type UserAccessRecord,
} from '../services/firestoreWorkspace';

interface AdminPortalViewProps {
  currentAdminUid: string;
  currentAdminEmail: string;
  onNotify: (message: string) => void;
}

type AdminSubTab = 'users' | 'searches' | 'logins';
type UserStatusFilter = 'all' | 'pending' | 'approved' | 'declined' | 'blocked';

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function summarizeUserAgent(ua: string): string {
  if (!ua) return 'Browser';
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('Chrome/')) return 'Google Chrome';
  if (ua.includes('Firefox/')) return 'Mozilla Firefox';
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Apple Safari';
  return ua.slice(0, 36);
}

const STATUS_META: Record<
  AccessStatus,
  { label: string; textClass: string; icon: React.ReactNode }
> = {
  approved: {
    label: 'Approved',
    textClass: 'text-emerald-700',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
  },
  pending: {
    label: 'Pending Approval',
    textClass: 'text-amber-700',
    icon: <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
  },
  declined: {
    label: 'Declined (Can Resubmit)',
    textClass: 'text-orange-700',
    icon: <XCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" />,
  },
  restricted: {
    label: 'Restricted',
    textClass: 'text-amber-800',
    icon: <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />,
  },
  suspended: {
    label: 'Suspended',
    textClass: 'text-red-700',
    icon: <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />,
  },
  banned: {
    label: 'Banned Permanently',
    textClass: 'text-red-800',
    icon: <Ban className="w-3.5 h-3.5 text-red-700 shrink-0" />,
  },
  revoked: {
    label: 'Revoked',
    textClass: 'text-red-700',
    icon: <Ban className="w-3.5 h-3.5 text-red-600 shrink-0" />,
  },
};

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  currentAdminUid,
  currentAdminEmail,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('users');
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [data, setData] = useState<AdminDashboardData>({
    users: [],
    loginLogs: [],
    searchLogs: [],
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<{
    user: UserAccessRecord;
    nextStatus: Exclude<AccessStatus, 'approved' | 'pending'>;
    reason: string;
  } | null>(null);

  const [expandedSearchId, setExpandedSearchId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await loadAdminDashboardData();
      setData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load admin records from Firebase.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    const pending = data.users.filter((u) => u.accessStatus === 'pending').length;
    const approved = data.users.filter((u) => u.accessStatus === 'approved').length;
    const blocked = data.users.filter((u) =>
      ['declined', 'restricted', 'suspended', 'banned', 'revoked'].includes(
        u.accessStatus
      )
    ).length;
    return {
      totalUsers: data.users.length,
      pending,
      approved,
      blocked,
      searches: data.searchLogs.length,
    };
  }, [data]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return data.users.filter((u) => {
      if (statusFilter === 'pending' && u.accessStatus !== 'pending') return false;
      if (statusFilter === 'approved' && u.accessStatus !== 'approved') return false;
      if (statusFilter === 'declined' && u.accessStatus !== 'declined') return false;
      if (
        statusFilter === 'blocked' &&
        !['restricted', 'suspended', 'banned', 'revoked'].includes(u.accessStatus)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [data.users, statusFilter, searchTerm]);

  const filteredSearches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return data.searchLogs;
    return data.searchLogs.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.userEmail.toLowerCase().includes(q) ||
        s.originCode.toLowerCase().includes(q) ||
        s.destinationCode.toLowerCase().includes(q) ||
        (s.bestCarrierName ?? '').toLowerCase().includes(q)
    );
  }, [data.searchLogs, searchTerm]);

  const filteredLogins = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return data.loginLogs;
    return data.loginLogs.filter(
      (l) =>
        l.displayName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.uid.toLowerCase().includes(q)
    );
  }, [data.loginLogs, searchTerm]);

  const handleApproveUser = async (u: UserAccessRecord) => {
    setBusyUid(u.uid);
    setErrorMsg(null);
    try {
      await updateUserAccessStatus(u.uid, 'approved', currentAdminEmail, '');
      onNotify(`Approved access for ${u.email || u.displayName}`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to approve user.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAction) return;
    const { user, nextStatus, reason } = pendingAction;
    setBusyUid(user.uid);
    setErrorMsg(null);
    try {
      await updateUserAccessStatus(user.uid, nextStatus, currentAdminEmail, reason);
      onNotify(`Updated ${user.email || user.displayName} status to ${nextStatus}`);
      setPendingAction(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleAdmin = async (u: UserAccessRecord) => {
    const nextAdmin = u.role !== 'admin';
    setBusyUid(u.uid);
    setErrorMsg(null);
    try {
      await setUserAdminRole(u.uid, u.email, nextAdmin, currentAdminEmail);
      onNotify(
        nextAdmin
          ? `Granted Admin access to ${u.email || u.displayName}`
          : `Removed Admin access from ${u.email || u.displayName}`
      );
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update admin role.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner & Top KPI Strip */}
      <section className="hero-banner-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="border-l-2 border-[#0F2744]/25 pl-4 space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F38]">
              Admin Portal
            </h1>
            <p className="text-xs sm:text-sm text-[#3E5875]">
              Approve, decline, restrict, suspend, or ban accounts, manage admin roles, and inspect latest user searches.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-[#0B1F38] bg-white border border-[#C2D6EA] rounded-lg hover:bg-[#EAF3FC] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#134B70] ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing...' : 'Refresh Records'}
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel rounded-xl p-4">
            <div className="text-xs font-medium text-[#4C6580]">Registered Accounts</div>
            <div className="mt-1 text-2xl font-bold text-[#0B1F38] font-mono tabular-nums">
              {counts.totalUsers}
            </div>
            <div className="mt-1 text-[11px] text-[#5B738E] tabular-nums">
              {counts.approved} active approved
            </div>
          </div>
          <div className="glass-panel rounded-xl p-4">
            <div className="text-xs font-medium text-[#4C6580]">Pending Approvals</div>
            <div className="mt-1 text-2xl font-bold text-amber-700 font-mono tabular-nums">
              {counts.pending}
            </div>
            <div className="mt-1 text-[11px] text-[#5B738E]">
              Awaiting admin decision
            </div>
          </div>
          <div className="glass-panel rounded-xl p-4">
            <div className="text-xs font-medium text-[#4C6580]">Declined / Restricted / Banned</div>
            <div className="mt-1 text-2xl font-bold text-[#0B1F38] font-mono tabular-nums">
              {counts.blocked}
            </div>
            <div className="mt-1 text-[11px] text-[#5B738E]">
              Blocked from rate portal
            </div>
          </div>
          <div className="glass-panel rounded-xl p-4">
            <div className="text-xs font-medium text-[#4C6580]">Tracked Rate Searches</div>
            <div className="mt-1 text-2xl font-bold text-[#134B70] font-mono tabular-nums">
              {counts.searches}
            </div>
            <div className="mt-1 text-[11px] text-[#5B738E]">
              Latest quotes by user
            </div>
          </div>
        </div>
      </section>

      {/* Main Admin Workspace Card */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        {/* Sub-Navigation & Search Filter */}
        <div className="px-5 py-3.5 border-b border-[#D5E3F1] bg-white/65 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E4EDF7] border border-[#CADBEB] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('users')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'users'
                  ? 'bg-[#0F2744] text-white shadow-xs'
                  : 'text-[#395573] hover:text-[#0B1F38]'
              }`}
            >
              Users & Approvals ({data.users.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('searches')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'searches'
                  ? 'bg-[#0F2744] text-white shadow-xs'
                  : 'text-[#395573] hover:text-[#0B1F38]'
              }`}
            >
              Latest User Searches ({data.searchLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('logins')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                subTab === 'logins'
                  ? 'bg-[#0F2744] text-white shadow-xs'
                  : 'text-[#395573] hover:text-[#0B1F38]'
              }`}
            >
              Login History ({data.loginLogs.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#647D99] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                subTab === 'searches'
                  ? 'Filter by user, origin, or dest port...'
                  : 'Filter by name, email, or UID...'
              }
              className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-[#C2D6EA] rounded-lg text-[#0B1F38] focus:outline-none focus:ring-2 focus:ring-[#16556F]"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-4 px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
            {errorMsg}
          </div>
        )}

        {/* Users & Approvals Tab */}
        {subTab === 'users' && (
          <div>
            <div className="px-5 py-2.5 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 mr-1">Filter status:</span>
              {(
                [
                  ['all', 'All'],
                  ['pending', `Pending (${counts.pending})`],
                  ['approved', `Approved (${counts.approved})`],
                  ['declined', 'Declined'],
                  ['blocked', 'Restricted / Suspended / Banned'],
                ] as Array<[UserStatusFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {pendingAction && (
              <form
                onSubmit={handleConfirmModeration}
                className="mx-5 my-4 p-4 bg-slate-50 border border-slate-300 rounded-md space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900">
                    Confirm action: Set{' '}
                    <span className="font-mono">
                      {pendingAction.user.email || pendingAction.user.displayName}
                    </span>{' '}
                    to <span className="uppercase">{pendingAction.nextStatus}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {pendingAction.nextStatus === 'declined'
                      ? 'Request will be canceled; user can resubmit.'
                      : pendingAction.nextStatus === 'banned'
                        ? 'Permanent ban; user cannot resubmit or sign in.'
                        : 'User access is blocked until reinstated by an admin.'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    maxLength={300}
                    value={pendingAction.reason}
                    onChange={(e) =>
                      setPendingAction({ ...pendingAction, reason: e.target.value })
                    }
                    placeholder="Optional admin reason shown to the user (max 300 chars)"
                    className="flex-1 min-w-[240px] h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    disabled={busyUid === pendingAction.user.uid}
                    className="h-9 px-4 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    {busyUid === pendingAction.user.uid
                      ? 'Applying...'
                      : `Confirm ${pendingAction.nextStatus}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {loading && data.users.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Loading Firebase accounts...
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No accounts match the selected filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 px-4">User & Email</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Access Status</th>
                      <th className="py-2.5 px-3 font-mono">Last Login</th>
                      <th className="py-2.5 px-4 text-right">Moderation & Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredUsers.map((u) => {
                      const statusInfo = STATUS_META[u.accessStatus] ?? STATUS_META.pending;
                      const isOwnerAccount =
                        u.email?.toLowerCase() === OWNER_ADMIN_EMAIL ||
                        u.uid === currentAdminUid;
                      const isBusy = busyUid === u.uid;

                      return (
                        <tr key={u.uid} className="hover:bg-slate-50/80 align-top">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {u.displayName}
                            </div>
                            <div className="text-[11px] text-slate-600 font-mono">
                              {u.email || `UID: ${u.uid}`}
                            </div>
                            {u.requestNote && (
                              <div className="mt-1 text-[11px] text-slate-600">
                                Request note: {u.requestNote}
                                {u.resubmitCount && u.resubmitCount > 0
                                  ? ` · Resubmitted ${u.resubmitCount}x`
                                  : ''}
                              </div>
                            )}
                            {u.statusReason && (
                              <div className="mt-1 text-[11px] text-red-700">
                                Admin note: {u.statusReason}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {u.role === 'admin' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-sky-800">
                                <ShieldCheck className="w-3.5 h-3.5 text-sky-700" />
                                Admin
                              </span>
                            ) : (
                              <span className="text-slate-600">Member</span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className={`inline-flex items-center gap-1.5 font-medium ${statusInfo.textClass}`}>
                              {statusInfo.icon}
                              <span>{statusInfo.label}</span>
                            </div>
                            {u.statusUpdatedBy && (
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                By {u.statusUpdatedBy}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTime(u.lastLoginAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isOwnerAccount ? (
                              <span className="text-[11px] text-slate-400">
                                Protected current admin
                              </span>
                            ) : (
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {u.accessStatus !== 'approved' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleApproveUser(u)}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Approve
                                  </button>
                                )}
                                {u.accessStatus !== 'declined' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setPendingAction({
                                        user: u,
                                        nextStatus: 'declined',
                                        reason: u.statusReason ?? '',
                                      })
                                    }
                                    className="px-2.5 py-1 text-[11px] font-medium text-orange-800 bg-orange-50 border border-orange-200 rounded hover:bg-orange-100 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Decline
                                  </button>
                                )}
                                {u.accessStatus !== 'restricted' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setPendingAction({
                                        user: u,
                                        nextStatus: 'restricted',
                                        reason: u.statusReason ?? '',
                                      })
                                    }
                                    className="px-2.5 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Restrict
                                  </button>
                                )}
                                {u.accessStatus !== 'suspended' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setPendingAction({
                                        user: u,
                                        nextStatus: 'suspended',
                                        reason: u.statusReason ?? '',
                                      })
                                    }
                                    className="px-2.5 py-1 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Suspend
                                  </button>
                                )}
                                {u.accessStatus !== 'banned' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setPendingAction({
                                        user: u,
                                        nextStatus: 'banned',
                                        reason: u.statusReason ?? '',
                                      })
                                    }
                                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-700 rounded hover:bg-red-800 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    Ban
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleAdmin(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <Shield className="w-3 h-3" />
                                  {u.role === 'admin' ? 'Remove Admin' : 'Make Admin'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Latest User Searches Tab */}
        {subTab === 'searches' && (
          <div>
            {filteredSearches.length === 0 ? (
              <div className="p-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-slate-800">
                  No rate search activity recorded yet
                </p>
                <p className="text-xs text-slate-500">
                  When approved users run rate comparisons, their lane parameters and quoted shipping line summaries appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 px-4 font-mono">Time</th>
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3">Lane & Equipment</th>
                      <th className="py-2.5 px-3 text-right font-mono">Quoted</th>
                      <th className="py-2.5 px-3">Best Quote</th>
                      <th className="py-2.5 px-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredSearches.map((s) => {
                      const isExpanded = expandedSearchId === s.id;
                      return (
                        <React.Fragment key={s.id}>
                          <tr className="hover:bg-slate-50/80">
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDateTime(s.searchedAt)}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-medium text-slate-900">
                                {s.displayName}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {s.userEmail}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-mono font-semibold text-slate-900">
                                {s.originCode} → {s.destinationCode}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {s.quantity}x {s.containerSize} · {s.serviceTerm} ·{' '}
                                {s.cargoNature}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                              {s.quotedCount} / 9
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums">
                              {s.bestCarrierName && s.bestTotalCost !== undefined ? (
                                <span className="font-semibold text-emerald-700">
                                  {s.bestCarrierName} · {s.currency}{' '}
                                  {s.bestTotalCost.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  No quoted rates (portal links only)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSearchId(isExpanded ? null : s.id)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap"
                              >
                                {isExpanded ? (
                                  <>
                                    Hide
                                    <ChevronUp className="w-3 h-3" />
                                  </>
                                ) : (
                                  <>
                                    Results
                                    <ChevronDown className="w-3 h-3" />
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={6} className="px-4 py-3 text-xs">
                                <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                                  {s.originName} → {s.destinationName}
                                </div>
                                {s.rateLines.length > 0 ? (
                                  <ul className="space-y-1 font-mono text-[11px] text-slate-700">
                                    {s.rateLines.map((line, idx) => (
                                      <li key={idx}>{line}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <div className="text-[11px] text-slate-500">
                                    All 9 shipping lines returned portal quote links or required API credentials/contract tariff rows.
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Login History Tab */}
        {subTab === 'logins' && (
          <div>
            {filteredLogins.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No login logs found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-semibold">
                      <th className="py-2.5 px-4 font-mono">Timestamp</th>
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3 font-mono">Email</th>
                      <th className="py-2.5 px-3">Provider</th>
                      <th className="py-2.5 px-4">Client</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredLogins.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTime(log.loginAt)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {log.displayName}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">
                          {log.email}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                            Google
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-500">
                          {summarizeUserAgent(log.userAgent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
