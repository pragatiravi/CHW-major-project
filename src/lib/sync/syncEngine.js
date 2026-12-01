import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { resolvePatientUuid, isValidUUID, generateUUID } from '../db/visits';
import {
  getPendingSyncQueue,
  removeSyncQueueItem,
  markSyncQueueFailed,
  recordConflict,
  getUnresolvedConflicts,
  savePatientLocally,
  getLocalPatientsFromDB
} from '../db/dexieDb';

let syncState = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  manualOffline: false,
  status: 'synced', // 'synced' | 'syncing' | 'offline' | 'error'
  pendingCount: 0,
  conflictsCount: 0,
  lastSyncedAt: null,
  lastError: null,
  lastPushedCount: 0,
  syncGeneration: 0
};

const listeners = new Set();
let syncTimer = null;
let activeSyncUser = null;
let isSyncInProgress = false;

function getSessionUserFallback() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem('chw_auth_session');
      if (raw) return JSON.parse(raw);
    }
  } catch {
    // Ignore storage parse error
  }
  return null;
}

function notify() {
  const snapshot = { ...syncState };
  listeners.forEach(fn => {
    try { fn(snapshot); } catch (e) { console.error('Sync listener error:', e); }
  });
}

export function getSyncStatusSnapshot() {
  return { ...syncState };
}

export function subscribeSyncStatus(listener) {
  listeners.add(listener);
  listener({ ...syncState });
  return () => listeners.delete(listener);
}

export function setSyncUser(user) {
  activeSyncUser = user || null;
}

export async function refreshSyncQueueCount() {
  try {
    const [pending, unresolved] = await Promise.all([
      getPendingSyncQueue(),
      getUnresolvedConflicts()
    ]);
    syncState.pendingCount = Array.isArray(pending) ? pending.length : 0;
    syncState.conflictsCount = Array.isArray(unresolved) ? unresolved.length : 0;
    notify();
    return syncState.pendingCount;
  } catch {
    return syncState.pendingCount;
  }
}

export function setManualOfflineMode(isManualOffline) {
  syncState.manualOffline = Boolean(isManualOffline);
  const deviceOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  syncState.isOnline = deviceOnline && !syncState.manualOffline;
  if (!syncState.isOnline) {
    syncState.status = 'offline';
    notify();
  } else {
    syncState.status = 'synced';
    notify();
    executeSync(activeSyncUser, { bypassBackoff: true });
  }
}

/**
 * Push an individual queued mutation to Supabase
 */
async function pushQueueItem(item) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase client not configured.');
  }

  const { entity, operation, payload } = item;

  if (entity === 'patients') {
    if (operation === 'DELETE') {
      const { error } = await supabase
        .from('patients')
        .update({ deleted_at: new Date().toISOString() })
        .eq('custom_id', payload.custom_id || payload.id);
      if (error) throw new Error(error.message);
    } else {
      const sanitizedPayload = {
        ...payload,
        created_by: isValidUUID(payload.created_by) ? payload.created_by : null,
        assigned_chw: isValidUUID(payload.assigned_chw) ? payload.assigned_chw : null
      };
      const { error } = await supabase
        .from('patients')
        .upsert([sanitizedPayload], { onConflict: 'custom_id' });
      if (error) throw new Error(error.message);
    }
  } else if (entity === 'visits') {
    const resolvedPatientId = await resolvePatientUuid(payload.patient_id);
    if (!resolvedPatientId) {
      throw new Error(`Waiting for patient ${payload.patient_id} to sync before uploading visit.`);
    }
    const visitPayload = {
      ...payload,
      id: isValidUUID(payload.id) ? payload.id : generateUUID(),
      patient_id: resolvedPatientId,
      chw_id: isValidUUID(payload.chw_id) ? payload.chw_id : null
    };
    const { error } = await supabase
      .from('visits')
      .upsert([visitPayload], { onConflict: 'id' });
    if (error) throw new Error(error.message);
  } else if (entity === 'referrals') {
    const resolvedPatientId = await resolvePatientUuid(payload.patient_id);
    const refPayload = resolvedPatientId ? { ...payload, patient_id: resolvedPatientId } : payload;
    const { error } = await supabase
      .from('referrals')
      .upsert([refPayload], { onConflict: 'id' });
    if (error) throw new Error(error.message);
  } else if (entity === 'prescriptions') {
    const rows = Array.isArray(payload) ? payload : [payload];
    const { error } = await supabase
      .from('prescriptions')
      .upsert(rows);
    if (error) throw new Error(error.message);
  } else if (entity === 'counselling_sessions') {
    const resolvedPatientId = await resolvePatientUuid(payload.patient_id);
    const sessionPayload = resolvedPatientId ? { ...payload, patient_id: resolvedPatientId } : payload;
    const { error } = await supabase
      .from('counselling_sessions')
      .upsert([sessionPayload], { onConflict: 'id' });
    if (error) throw new Error(error.message);
  } else if (entity === 'chat_logs') {
    const logPayload = {
      ...payload,
      user_id: isValidUUID(payload.user_id) ? payload.user_id : null
    };
    const { error } = await supabase
      .from('chat_logs')
      .insert([logPayload]);
    if (error) throw new Error(error.message);
  }
}

/**
 * Execute full bidirectional sync: Outbox Push + Remote Pull with Conflict Detection
 */
export async function executeSync(currentUser = null, options = {}) {
  const { bypassBackoff = false } = options;
  const effectiveUser = currentUser || activeSyncUser || getSessionUserFallback();

  // Demo users: data is isolated locally and never synced to cloud
  if (effectiveUser?.source === 'local_demo') {
    syncState.status = 'synced';
    syncState.pendingCount = 0;
    syncState.lastSyncedAt = Date.now();
    notify();
    return { success: true, pushed: 0, failed: 0, pulled: 0, conflicts: 0, isDemo: true };
  }

  const deviceOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!deviceOnline || syncState.manualOffline) {
    syncState.isOnline = false;
    syncState.status = 'offline';
    await refreshSyncQueueCount();
    return { success: false, reason: 'offline' };
  }

  if (isSyncInProgress) {
    return { success: true, skipped: true, reason: 'already_syncing' };
  }

  isSyncInProgress = true;
  syncState.isOnline = true;
  syncState.status = 'syncing';
  notify();

  let pushedCount = 0;
  let failedCount = 0;
  let pulledCount = 0;

  try {
    // 1. Process Outbox Push Queue (patients first so FK dependencies exist)
    const rawQueue = await getPendingSyncQueue();
    const entityOrder = { patients: 1, visits: 2, referrals: 3, prescriptions: 4, counselling_sessions: 5, chat_logs: 6 };
    const pendingQueue = [...rawQueue].sort(
      (a, b) => (entityOrder[a.entity] || 99) - (entityOrder[b.entity] || 99) || (a.id || 0) - (b.id || 0)
    );
    syncState.pendingCount = pendingQueue.length;

    for (const item of pendingQueue) {
      if (!bypassBackoff && item.attempts > 0 && item.last_attempt) {
        const backoffMs = Math.min(300000, Math.pow(2, item.attempts) * 1000);
        const timeSince = Date.now() - new Date(item.last_attempt).getTime();
        if (timeSince < backoffMs) {
          continue;
        }
      }

      try {
        await pushQueueItem(item);
        await removeSyncQueueItem(item.id);
        pushedCount++;
      } catch (err) {
        failedCount++;
        await markSyncQueueFailed(item.id, err.message || 'Push failure');
      }
    }

    // 2. Pull Remote Changes & Detect Conflicts (if Supabase is available)
    if (isSupabaseConfigured && supabase && effectiveUser) {
      const lastSync = syncState.lastSyncedAt ? new Date(syncState.lastSyncedAt).toISOString() : null;
      let query = supabase.from('patients').select('*').is('deleted_at', null);
      if (lastSync) {
        query = query.gt('updated_at', lastSync);
      }

      const { data: remotePatients, error: pullErr } = await query;

      if (!pullErr && Array.isArray(remotePatients)) {
        const remainingQueue = await getPendingSyncQueue();

        for (const remoteRecord of remotePatients) {
          const localPending = remainingQueue.find(
            q => q.entity === 'patients' && q.entity_id === remoteRecord.custom_id
          );

          if (localPending) {
            await recordConflict({
              entity: 'patients',
              entityId: remoteRecord.custom_id,
              localRecord: localPending.payload,
              remoteRecord: remoteRecord
            });
          } else {
            await savePatientLocally({
              ...remoteRecord,
              id: remoteRecord.custom_id || remoteRecord.id,
              db_id: remoteRecord.id
            });
            pulledCount++;
          }
        }
      }
    }

    // 3. Update Sync State
    const remaining = await getPendingSyncQueue();
    const unresolvedConflicts = await getUnresolvedConflicts();

    syncState.pendingCount = remaining.length;
    syncState.conflictsCount = unresolvedConflicts.length;
    syncState.lastSyncedAt = new Date().toISOString();
    syncState.status = failedCount > 0 ? 'error' : 'synced';
    syncState.lastError = failedCount > 0 ? `${failedCount} item(s) could not sync.` : null;
    syncState.lastPushedCount = pushedCount;
    if (pushedCount > 0 || pulledCount > 0) {
      syncState.syncGeneration += 1;
    }
    notify();

    return {
      success: failedCount === 0,
      pushed: pushedCount,
      pulled: pulledCount,
      failed: failedCount,
      pending: remaining.length,
      conflicts: unresolvedConflicts.length
    };
  } catch (globalErr) {
    console.error('Sync engine error:', globalErr);
    syncState.status = 'error';
    syncState.lastError = globalErr.message || 'Sync failed';
    notify();
    return { success: false, error: globalErr.message };
  } finally {
    isSyncInProgress = false;
  }
}

/**
 * Start the sync engine (registers window online/offline events & periodic sync)
 */
export function initSyncEngine(currentUser = null) {
  if (currentUser) {
    setSyncUser(currentUser);
  }
  if (typeof window === 'undefined') return;

  const handleOnline = () => {
    syncState.isOnline = !syncState.manualOffline;
    if (syncState.isOnline) {
      notify();
      executeSync(activeSyncUser, { bypassBackoff: true });
    }
  };

  const handleOffline = () => {
    syncState.isOnline = false;
    syncState.status = 'offline';
    notify();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(() => {
    if (navigator.onLine && !syncState.manualOffline && syncState.status !== 'syncing') {
      executeSync(activeSyncUser);
    }
  }, 30000);

  refreshSyncQueueCount();
  if (navigator.onLine && !syncState.manualOffline && activeSyncUser) {
    executeSync(activeSyncUser, { bypassBackoff: true });
  }

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
  };
}

/**
 * Migrate local IndexedDB patients created offline to Supabase on first user login without duplicates
 */
export async function migrateLocalDataToCloud(currentUser) {
  if (!isSupabaseConfigured || !supabase || !currentUser?.id || currentUser?.source === 'local_demo') {
    return { migratedCount: 0, reason: 'unconfigured_or_unauthenticated' };
  }

  try {
    const localPatients = await getLocalPatientsFromDB();
    if (!Array.isArray(localPatients) || localPatients.length === 0) {
      return { migratedCount: 0, reason: 'no_local_records' };
    }

    let migratedCount = 0;
    for (const p of localPatients) {
      const createdBy = p.created_by && p.created_by !== 'anon' && isValidUUID(p.created_by)
        ? p.created_by
        : (isValidUUID(currentUser.id) ? currentUser.id : currentUser.id);
      const assignedChw = p.assigned_chw && p.assigned_chw !== 'anon' && isValidUUID(p.assigned_chw)
        ? p.assigned_chw
        : (isValidUUID(currentUser.id) ? currentUser.id : currentUser.id);

      const payload = {
        custom_id: p.custom_id || p.id,
        legacy_id: p.legacy_id || p.custom_id || p.id,
        name: p.name,
        age: parseInt(p.age, 10) || 45,
        gender: (p.gender || 'female').toLowerCase(),
        village: p.village || 'Community Sector',
        address: p.address || '',
        phone: p.phone || '',
        created_by: createdBy,
        assigned_chw: assignedChw,
        updated_at: p.updated_at || new Date().toISOString()
      };

      const { error } = await supabase
        .from('patients')
        .upsert([payload], { onConflict: 'custom_id' });

      if (!error) {
        migratedCount++;
      }
    }

    return { migratedCount, totalChecked: localPatients.length };
  } catch (err) {
    console.warn('Local data cloud migration error:', err);
    return { migratedCount: 0, error: err.message };
  }
}
