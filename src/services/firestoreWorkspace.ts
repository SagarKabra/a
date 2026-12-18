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
import type { ContractTariffRow, ShipmentQuery } from '../shared/types';

export type AccessStatus = 'approved' | 'pending' | 'revoked';
export type UserRole = 'admin' | 'member';

export interface UserAccessRecord {
  uid: string;
  displayName: string;
  role: UserRole;
  accessStatus: AccessStatus;
}

const OWNER_ADMIN_EMAIL = 'datapro.vandana@gmail.com';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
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
    transitDays: row.transitDays !== null && row.transitDays !== undefined ? Number(row.transitDays) : null,
    freeDays: row.freeDays !== null && row.freeDays !== undefined ? Number(row.freeDays) : null,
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
  if (q.cargoNature === 'REEFER' && q.reeferTempC !== undefined && Number.isFinite(q.reeferTempC)) {
    clean.reeferTempC = Math.max(-50, Math.min(50, Number(q.reeferTempC)));
  }
  if (q.hsCode && q.hsCode.trim()) clean.hsCode = q.hsCode.trim().slice(0, 20);
  if (q.commodity && q.commodity.trim()) clean.commodity = q.commodity.trim().slice(0, 100);

  return clean;
}

export async function syncUserAccountAndLogLogin(
  user: User,
  forceLog = false
): Promise<UserAccessRecord> {
  const uid = user.uid;
  const displayName = (user.displayName || user.email || 'CargoRate User').slice(0, 120);
  const email = (user.email || '').slice(0, 254);
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let record: UserAccessRecord;

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const role: UserRole =
        email.toLowerCase() === OWNER_ADMIN_EMAIL ? 'admin' : 'member';
      await setDoc(userRef, {
        uid,
        displayName,
        role,
        accessStatus: 'approved',
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
      record = { uid, displayName, role, accessStatus: 'approved' };
    } else {
      const existingData = snap.data();
      const accessStatus = (existingData.accessStatus as AccessStatus) || 'approved';
      const role = (existingData.role as UserRole) || 'member';
      if (accessStatus === 'approved') {
        await updateDoc(userRef, {
          displayName,
          lastLoginAt: serverTimestamp(),
        });
      }
      record = { uid, displayName, role, accessStatus };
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
        userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : 'web').slice(0, 300),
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
    // Firestore batch limit is 500 writes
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
      const ts = data.savedAt?.toDate ? data.savedAt.toDate().toISOString() : new Date().toISOString();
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
