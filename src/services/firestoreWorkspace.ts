import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { SavedLanePreset } from '../components/SavedLanesView';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CargoNature,
  CarrierRateResult,
  ContainerSize,
  ContractTariffRow,
  CurrencyCode,
  ServiceTerm,
  ShipmentQuery,
} from '../shared/types';

export type AccessStatus =
  | 'approved'
  | 'pending'
  | 'declined'
  | 'restricted'
  | 'suspended'
  | 'banned'
  | 'revoked';

export type UserRole = 'admin' | 'member';

export interface UserAccessRecord {
  uid: string;
  displayName: string;
  role: UserRole;
  accessStatus: AccessStatus;
  email?: string;
  statusReason?: string;
  requestNote?: string;
  resubmitCount?: number;
  requestedAt?: string;
  statusUpdatedAt?: string;
  statusUpdatedBy?: string;
  createdAt?: string;
  lastLoginAt?: string;
  hasAdminGrant?: boolean;
}

export interface AdminLoginLogEntry {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  providerId: string;
  userAgent: string;
  loginAt: string;
}

export interface SearchLogEntry {
  id: string;
  uid: string;
  displayName: string;
  userEmail: string;
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  containerSize: ContainerSize;
  quantity: number;
  serviceTerm: ServiceTerm;
  cargoNature: CargoNature;
  currency: CurrencyCode;
  quotedCount: number;
  bestCarrierName?: string;
  bestTotalCost?: number;
  rateLines: string[];
  searchedAt: string;
}

export interface AdminDashboardData {
  users: UserAccessRecord[];
  loginLogs: AdminLoginLogEntry[];
  searchLogs: SearchLogEntry[];
}

export const OWNER_ADMIN_EMAIL = 'datapro.vandana@gmail.com';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function toIsoString(ts: unknown): string | undefined {
  if (!ts) return undefined;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate?: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return undefined;
}

function buildCleanTariffPayload(uid: string, row: ContractTariffRow) {
  const id = sanitizeId(row.id);
  const payload: Record<string, unknown> = {
    id,
    uid,
    carrierId: row.carrierId,
    carrierName: String(row.carrierName).slice(0, 80),
    originCode: row.originCode.trim().toUpperCase(),
    destinationCode: row.destinationCode.trim().toUpperCase(),
    containerSize: row.containerSize,
    serviceType: (row.serviceType || 'Direct').trim().slice(0, 60),
    currency: row.currency,
    baseOceanFreight: Number(row.baseOceanFreight) || 1,
    bafFuel: Number(row.bafFuel) || 0,
    lssLowSulfur: Number(row.lssLowSulfur) || 0,
    originThc: Number(row.originThc) || 0,
    destinationThc: Number(row.destinationThc) || 0,
    docFee: Number(row.docFee) || 0,
    sealFee: Number(row.sealFee) || 0,
    extraSurcharges: Number(row.extraSurcharges) || 0,
    transitDays:
      row.transitDays !== null && row.transitDays !== undefined
        ? Number(row.transitDays)
        : null,
    freeDays:
      row.freeDays !== null && row.freeDays !== undefined ? Number(row.freeDays) : null,
    validUntil: String(row.validUntil ?? '').slice(0, 20),
    createdAt: serverTimestamp(),
  };

  if (row.notes && row.notes.trim()) {
    payload.notes = row.notes.trim().slice(0, 400);
  }
  return { id, payload };
}

function buildCleanLaneQuery(q: ShipmentQuery): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    originCode: q.originCode.trim().toUpperCase(),
    originName: String(q.originName || q.originCode).slice(0, 100),
    destinationCode: q.destinationCode.trim().toUpperCase(),
    destinationName: String(q.destinationName || q.destinationCode).slice(0, 100),
    serviceTerm: q.serviceTerm,
    incoterm: q.incoterm,
    containerSize: q.containerSize,
    quantity: Math.max(1, Math.min(100, Number(q.quantity) || 1)),
    grossWeightKg: Math.max(100, Math.min(50000, Number(q.grossWeightKg) || 18000)),
    cargoNature: q.cargoNature,
    readyDate: String(q.readyDate).slice(0, 20),
    currency: q.currency,
    freeDaysRequested: Math.max(0, Math.min(60, Number(q.freeDaysRequested) || 0)),
    includeLocalCharges: Boolean(q.includeLocalCharges),
  };

  if (q.imoClass && q.imoClass.trim()) clean.imoClass = q.imoClass.trim().slice(0, 20);
  if (q.unNumber && q.unNumber.trim()) clean.unNumber = q.unNumber.trim().slice(0, 20);
  if (
    q.cargoNature === 'REEFER' &&
    q.reeferTempC !== undefined &&
    Number.isFinite(q.reeferTempC)
  ) {
    clean.reeferTempC = Math.max(-50, Math.min(50, Number(q.reeferTempC)));
  }
  if (q.hsCode && q.hsCode.trim()) clean.hsCode = q.hsCode.trim().slice(0, 20);
  if (q.commodity && q.commodity.trim()) {
    clean.commodity = q.commodity.trim().slice(0, 100);
  }

  return clean;
}

export async function syncUserAccountAndLogLogin(
  user: User,
  forceLog = false
): Promise<UserAccessRecord> {
  const uid = user.uid;
  const displayName = (user.displayName || user.email || 'CargoRate User').slice(0, 120);
  const email = (user.email || '').slice(0, 254);
  const isOwnerAdminEmail = email.toLowerCase() === OWNER_ADMIN_EMAIL;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let record: UserAccessRecord;

  try {
    const [snap, adminSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(doc(db, 'admins', uid)).catch(() => null),
    ]);
    const hasAdminMarker = Boolean(adminSnap?.exists());

    if (!snap.exists()) {
      const isAdminUser = isOwnerAdminEmail || hasAdminMarker;
      const role: UserRole = isAdminUser ? 'admin' : 'member';
      const accessStatus: AccessStatus = isAdminUser ? 'approved' : 'pending';

      const payload: Record<string, unknown> = {
        uid,
        displayName,
        role,
        accessStatus,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      if (accessStatus === 'pending') {
        payload.requestedAt = serverTimestamp();
        payload.resubmitCount = 0;
      }

      await setDoc(userRef, payload);

      if (isOwnerAdminEmail && !hasAdminMarker) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          grantedBy: email,
          grantedAt: serverTimestamp(),
        });
      }

      record = {
        uid,
        displayName,
        email,
        role,
        accessStatus,
        resubmitCount: 0,
        hasAdminGrant: isAdminUser,
      };
    } else {
      const existingData = snap.data();
      let accessStatus = (existingData.accessStatus as AccessStatus) || 'pending';
      let role = (existingData.role as UserRole) || 'member';

      if (isOwnerAdminEmail && (role !== 'admin' || accessStatus !== 'approved')) {
        role = 'admin';
        accessStatus = 'approved';
        await updateDoc(userRef, {
          role: 'admin',
          accessStatus: 'approved',
          displayName,
          lastLoginAt: serverTimestamp(),
          statusUpdatedAt: serverTimestamp(),
          statusUpdatedBy: email,
        });
      } else if (hasAdminMarker && (role !== 'admin' || accessStatus !== 'approved')) {
        role = 'admin';
        accessStatus = 'approved';
        await updateDoc(userRef, {
          role: 'admin',
          accessStatus: 'approved',
          displayName,
          lastLoginAt: serverTimestamp(),
          statusUpdatedAt: serverTimestamp(),
          statusUpdatedBy: email,
        });
      } else if (accessStatus === 'approved' || accessStatus === 'pending') {
        await updateDoc(userRef, {
          displayName,
          lastLoginAt: serverTimestamp(),
        });
      }

      if (isOwnerAdminEmail && !hasAdminMarker) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          grantedBy: email,
          grantedAt: serverTimestamp(),
        });
      }

      record = {
        uid,
        displayName,
        email,
        role,
        accessStatus,
        statusReason:
          typeof existingData.statusReason === 'string'
            ? existingData.statusReason
            : undefined,
        requestNote:
          typeof existingData.requestNote === 'string'
            ? existingData.requestNote
            : undefined,
        resubmitCount:
          typeof existingData.resubmitCount === 'number'
            ? existingData.resubmitCount
            : 0,
        requestedAt: toIsoString(existingData.requestedAt),
        statusUpdatedAt: toIsoString(existingData.statusUpdatedAt),
        statusUpdatedBy:
          typeof existingData.statusUpdatedBy === 'string'
            ? existingData.statusUpdatedBy
            : undefined,
        createdAt: toIsoString(existingData.createdAt),
        lastLoginAt: toIsoString(existingData.lastLoginAt),
        hasAdminGrant: hasAdminMarker || isOwnerAdminEmail,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  // Sync isolated PII profile document
  const profilePath = `users/${uid}/private/profile`;
  try {
    const profilePayload: Record<string, unknown> = {
      uid,
      email,
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      profilePayload.photoUrl = user.photoURL.slice(0, 1000);
    }
    await setDoc(doc(db, 'users', uid, 'private', 'profile'), profilePayload, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  // Record background login audit log (once per browser session unless explicitly forced)
  const sessionKey = `cargorate_login_logged_${uid}`;
  const alreadyLoggedSession =
    typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionKey) === '1';

  if (forceLog || !alreadyLoggedSession) {
    const logId = sanitizeId(`log_${Date.now()}_${uid.slice(0, 10)}`);
    const logPath = `loginLogs/${logId}`;
    try {
      await setDoc(doc(db, 'loginLogs', logId), {
        uid,
        email,
        displayName,
        providerId: 'google.com',
        userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : 'web').slice(
          0,
          300
        ),
        loginAt: serverTimestamp(),
      });
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(sessionKey, '1');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, logPath);
    }
  }

  return record;
}

export async function resubmitAccessRequest(
  user: User,
  requestNote: string,
  currentResubmitCount = 0
): Promise<UserAccessRecord> {
  const uid = user.uid;
  const displayName = (user.displayName || user.email || 'CargoRate User').slice(0, 120);
  const cleanNote = requestNote.trim().slice(0, 300);
  const nextCount = Math.min(100, Math.max(0, currentResubmitCount) + 1);
  const path = `users/${uid}`;

  try {
    await updateDoc(doc(db, 'users', uid), {
      accessStatus: 'pending',
      requestNote: cleanNote,
      requestedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      displayName,
      resubmitCount: nextCount,
    });
    return {
      uid,
      displayName,
      email: user.email || undefined,
      role: 'member',
      accessStatus: 'pending',
      requestNote: cleanNote,
      resubmitCount: nextCount,
      requestedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logUserRateSearch(
  user: User,
  searchQuery: ShipmentQuery,
  results: CarrierRateResult[]
): Promise<void> {
  const uid = user.uid;
  const email = (user.email || '').slice(0, 254);
  if (!email) return;

  const displayName = (user.displayName || email || 'CargoRate User').slice(0, 120);
  const id = sanitizeId(`srch_${Date.now()}_${uid.slice(0, 8)}`);
  const path = `searchLogs/${id}`;

  const quoted = results.filter(
    (r) => r.totalShipmentCost !== null && Number.isFinite(r.totalShipmentCost)
  );
  const sortedQuoted = [...quoted].sort(
    (a, b) => (a.totalShipmentCost ?? Infinity) - (b.totalShipmentCost ?? Infinity)
  );
  const best = sortedQuoted[0];

  const rateLines = sortedQuoted
    .slice(0, 9)
    .map((r) => {
      const total = r.totalShipmentCost ?? 0;
      const transit = r.transitDays ? `${r.transitDays}d` : 'n/a';
      return `${r.carrierName} (${r.sourceLabel}): ${r.currency} ${total.toLocaleString()} · ${transit}`.slice(
        0,
        160
      );
    });

  const payload: Record<string, unknown> = {
    id,
    uid,
    displayName,
    userEmail: email,
    originCode: searchQuery.originCode.trim().toUpperCase().slice(0, 8),
    originName: String(searchQuery.originName || searchQuery.originCode).slice(0, 120),
    destinationCode: searchQuery.destinationCode.trim().toUpperCase().slice(0, 8),
    destinationName: String(
      searchQuery.destinationName || searchQuery.destinationCode
    ).slice(0, 120),
    containerSize: searchQuery.containerSize,
    quantity: Math.max(1, Math.min(100, Number(searchQuery.quantity) || 1)),
    serviceTerm: searchQuery.serviceTerm,
    cargoNature: searchQuery.cargoNature,
    currency: searchQuery.currency,
    quotedCount: Math.min(20, quoted.length),
    rateLines,
    searchedAt: serverTimestamp(),
  };

  if (best && best.totalShipmentCost !== null) {
    payload.bestCarrierName = best.carrierName.slice(0, 80);
    payload.bestTotalCost = Math.max(0, Math.min(100000000, best.totalShipmentCost));
  }

  try {
    await setDoc(doc(db, 'searchLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadAdminDashboardData(): Promise<AdminDashboardData> {
  try {
    const [usersSnap, adminsSnap, loginSnap, searchSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), orderBy('lastLoginAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'admins'), limit(50))),
      getDocs(query(collection(db, 'loginLogs'), orderBy('loginAt', 'desc'), limit(100))),
      getDocs(
        query(collection(db, 'searchLogs'), orderBy('searchedAt', 'desc'), limit(100))
      ),
    ]);

    const adminUidSet = new Set<string>(adminsSnap.docs.map((d) => d.id));

    const loginLogs: AdminLoginLogEntry[] = loginSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid ?? ''),
        email: String(data.email ?? ''),
        displayName: String(data.displayName ?? ''),
        providerId: String(data.providerId ?? 'google.com'),
        userAgent: String(data.userAgent ?? ''),
        loginAt: toIsoString(data.loginAt) ?? '',
      };
    });

    const emailByUid = new Map<string, string>();
    loginLogs.forEach((log) => {
      if (log.uid && log.email && !emailByUid.has(log.uid)) {
        emailByUid.set(log.uid, log.email);
      }
    });

    // Fetch isolated private profile only for users whose email wasn't already found in recent loginLogs
    const missingEmailUids = usersSnap.docs
      .map((d) => d.id)
      .filter((uid) => !emailByUid.has(uid));

    if (missingEmailUids.length > 0) {
      await Promise.all(
        missingEmailUids.slice(0, 50).map(async (uid) => {
          try {
            const pSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
            if (pSnap.exists()) {
              const pEmail = pSnap.data()?.email;
              if (typeof pEmail === 'string' && pEmail) {
                emailByUid.set(uid, pEmail);
              }
            }
          } catch {
            // Skip unreachable private doc
          }
        })
      );
    }

    const users: UserAccessRecord[] = usersSnap.docs.map((d) => {
      const data = d.data();
      const email = emailByUid.get(d.id);
      const isOwner = email?.toLowerCase() === OWNER_ADMIN_EMAIL;
      const hasMarker = adminUidSet.has(d.id) || isOwner;
      return {
        uid: d.id,
        displayName: String(data.displayName ?? 'CargoRate User'),
        email,
        role: hasMarker || data.role === 'admin' ? 'admin' : 'member',
        accessStatus: (data.accessStatus as AccessStatus) || 'pending',
        statusReason:
          typeof data.statusReason === 'string' ? data.statusReason : undefined,
        requestNote: typeof data.requestNote === 'string' ? data.requestNote : undefined,
        resubmitCount:
          typeof data.resubmitCount === 'number' ? data.resubmitCount : 0,
        requestedAt: toIsoString(data.requestedAt),
        statusUpdatedAt: toIsoString(data.statusUpdatedAt),
        statusUpdatedBy:
          typeof data.statusUpdatedBy === 'string' ? data.statusUpdatedBy : undefined,
        createdAt: toIsoString(data.createdAt),
        lastLoginAt: toIsoString(data.lastLoginAt),
        hasAdminGrant: hasMarker,
      };
    });

    const searchLogs: SearchLogEntry[] = searchSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid ?? ''),
        displayName: String(data.displayName ?? ''),
        userEmail: String(data.userEmail ?? ''),
        originCode: String(data.originCode ?? ''),
        originName: String(data.originName ?? ''),
        destinationCode: String(data.destinationCode ?? ''),
        destinationName: String(data.destinationName ?? ''),
        containerSize: data.containerSize as ContainerSize,
        quantity: Number(data.quantity) || 1,
        serviceTerm: (data.serviceTerm as ServiceTerm) || 'CY-CY',
        cargoNature: (data.cargoNature as CargoNature) || 'GENERAL',
        currency: (data.currency as CurrencyCode) || 'USD',
        quotedCount: Number(data.quotedCount) || 0,
        bestCarrierName:
          typeof data.bestCarrierName === 'string' ? data.bestCarrierName : undefined,
        bestTotalCost:
          typeof data.bestTotalCost === 'number' ? data.bestTotalCost : undefined,
        rateLines: Array.isArray(data.rateLines)
          ? data.rateLines.map((x) => String(x))
          : [],
        searchedAt: toIsoString(data.searchedAt) ?? '',
      };
    });

    return { users, loginLogs, searchLogs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserAccessStatus(
  targetUid: string,
  nextStatus: AccessStatus,
  adminEmail: string,
  reason = ''
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      accessStatus: nextStatus,
      statusReason: reason.trim().slice(0, 300),
      statusUpdatedAt: serverTimestamp(),
      statusUpdatedBy: adminEmail.slice(0, 254),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setUserAdminRole(
  targetUid: string,
  targetEmail: string | undefined,
  makeAdmin: boolean,
  adminEmail: string
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    const batch = writeBatch(db);
    const adminRef = doc(db, 'admins', targetUid);
    const userRef = doc(db, 'users', targetUid);

    if (makeAdmin) {
      batch.set(adminRef, {
        uid: targetUid,
        ...(targetEmail ? { email: targetEmail.slice(0, 254) } : {}),
        grantedBy: adminEmail.slice(0, 254),
        grantedAt: serverTimestamp(),
      });
      batch.update(userRef, {
        role: 'admin',
        accessStatus: 'approved',
        statusReason: '',
        statusUpdatedAt: serverTimestamp(),
        statusUpdatedBy: adminEmail.slice(0, 254),
      });
    } else {
      batch.delete(adminRef);
      batch.update(userRef, {
        role: 'member',
        statusUpdatedAt: serverTimestamp(),
        statusUpdatedBy: adminEmail.slice(0, 254),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserTariffs(uid: string): Promise<ContractTariffRow[]> {
  const path = `users/${uid}/tariffs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'tariffs'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        carrierId: data.carrierId,
        carrierName: data.carrierName,
        originCode: data.originCode,
        destinationCode: data.destinationCode,
        containerSize: data.containerSize,
        serviceType: data.serviceType,
        currency: data.currency,
        baseOceanFreight: Number(data.baseOceanFreight),
        bafFuel: Number(data.bafFuel),
        lssLowSulfur: Number(data.lssLowSulfur),
        originThc: Number(data.originThc),
        destinationThc: Number(data.destinationThc),
        docFee: Number(data.docFee),
        sealFee: Number(data.sealFee),
        extraSurcharges: Number(data.extraSurcharges),
        transitDays: data.transitDays ?? null,
        freeDays: data.freeDays ?? null,
        validUntil: data.validUntil ?? '',
        notes: data.notes,
      } as ContractTariffRow;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserTariff(
  uid: string,
  row: ContractTariffRow
): Promise<ContractTariffRow> {
  const { id, payload } = buildCleanTariffPayload(uid, row);
  const path = `users/${uid}/tariffs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tariffs', id), payload);
    return { ...row, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveUserTariffsBatch(
  uid: string,
  rows: ContractTariffRow[]
): Promise<ContractTariffRow[]> {
  const path = `users/${uid}/tariffs`;
  const saved: ContractTariffRow[] = [];
  try {
    for (let i = 0; i < rows.length; i += 400) {
      const slice = rows.slice(i, i + 400);
      const batch = writeBatch(db);
      slice.forEach((row) => {
        const { id, payload } = buildCleanTariffPayload(uid, row);
        batch.set(doc(db, 'users', uid, 'tariffs', id), payload);
        saved.push({ ...row, id });
      });
      await batch.commit();
    }
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserTariff(uid: string, tariffId: string): Promise<void> {
  const id = sanitizeId(tariffId);
  const path = `users/${uid}/tariffs/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tariffs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearUserTariffs(uid: string, tariffIds: string[]): Promise<void> {
  const path = `users/${uid}/tariffs`;
  try {
    for (let i = 0; i < tariffIds.length; i += 400) {
      const slice = tariffIds.slice(i, i + 400);
      const batch = writeBatch(db);
      slice.forEach((rawId) => {
        batch.delete(doc(db, 'users', uid, 'tariffs', sanitizeId(rawId)));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserSavedLanes(uid: string): Promise<SavedLanePreset[]> {
  const path = `users/${uid}/savedLanes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'savedLanes'),
      orderBy('savedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = toIsoString(data.savedAt) ?? new Date().toISOString();
      return {
        id: d.id,
        label: data.label,
        savedAt: ts,
        query: data.query as ShipmentQuery,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserLane(
  uid: string,
  preset: SavedLanePreset
): Promise<SavedLanePreset> {
  const id = sanitizeId(preset.id);
  const path = `users/${uid}/savedLanes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedLanes', id), {
      id,
      uid,
      label: String(preset.label).slice(0, 120),
      query: buildCleanLaneQuery(preset.query),
      savedAt: serverTimestamp(),
    });
    return { ...preset, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserLane(uid: string, laneId: string): Promise<void> {
  const id = sanitizeId(laneId);
  const path = `users/${uid}/savedLanes/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedLanes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
