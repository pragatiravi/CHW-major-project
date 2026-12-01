import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { INITIAL_PATIENTS } from '../../data/initialData';
import { assessPatientRisk } from '../../utils/predictionEngine';
import { recordPatientVisit, fetchVisitsForPatient, isValidUUID } from './visits';
import {
  savePatientLocally,
  deletePatientLocally,
  getLocalPatientsFromDB,
  enqueueSyncOperation,
  removeSyncQueueItem,
  getPendingSyncQueue
} from './dexieDb';

function getCacheKey(userId) {
  return 'chw_patients_' + (userId || 'anon');
}

function getLocalPatients(userId, userRole) {
  try {
    const key = getCacheKey(userId);
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);

    // Initial seed for known demo profiles if empty
    if (userId === '00000000-0000-0000-0000-000000000003' || (!userId && userRole === 'chw')) {
      return INITIAL_PATIENTS;
    }
    if (userRole === 'doctor' && (userId === '00000000-0000-0000-0000-000000000005' || !userId)) {
      return INITIAL_PATIENTS.filter(p => Boolean(p.referral));
    }
    if ((userRole === 'supervisor' || userRole === 'admin') &&
        (userId === '00000000-0000-0000-0000-000000000001' || userId === '00000000-0000-0000-0000-000000000002' || !userId)) {
      return INITIAL_PATIENTS;
    }
    return [];
  } catch {
    return [];
  }
}

function saveLocalPatients(patients, userId) {
  try {
    const key = getCacheKey(userId);
    localStorage.setItem(key, JSON.stringify(patients));
  } catch (e) {
    console.error('Failed to save local patient cache:', e);
  }
}

function mapSupabasePrescription(rx, idx) {
  return {
    id: rx.id || `M-${idx + 1}`,
    name: rx.medicine_name || rx.name || 'Medication',
    dosage: rx.dosage || 'Standard',
    frequency: rx.frequency || 'Once Daily',
    time: rx.time_schedule || rx.time || 'Morning',
    takenToday: Boolean(rx.taken_today ?? rx.takenToday),
    status: rx.is_active === false ? 'Inactive' : 'Active',
    missedDoses: rx.missed_doses || 0
  };
}

function ensureEvaluation(patient) {
  if (!patient) return patient;
  if (patient.evaluation && patient.evaluation.overallRiskLevel) return patient;
  return {
    ...patient,
    evaluation: assessPatientRisk(patient)
  };
}

/**
 * Fetch all active community patients scoped to the authenticated user context
 */
export async function fetchPatients(currentUser = null, options = {}) {
  const { forceOffline = false } = options;
  const userId = currentUser?.id;
  const userRole = currentUser?.role;
  const isDemo = currentUser?.source === 'local_demo';
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;

  if (isSupabaseConfigured && supabase && !isDemo && !forceOffline && isOnline) {
    try {
      const { data, error } = await supabase
        .from('patients')
        .select(`
          *,
          visits (*),
          referrals (*),
          prescriptions (*)
        `)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(error.message || 'Database query error');
      }

      if (Array.isArray(data)) {
        // Map normalized DB records to UI patient shape
        const mapped = data.map(record => {
          const sortedVisits = (record.visits || []).sort(
            (a, b) => new Date(b.visit_date) - new Date(a.visit_date)
          );
          const latestVisit = sortedVisits[0] || {};
          const latestReferral = (record.referrals || []).find(r => !r.deleted_at);

          const baseRecord = {
            id: record.custom_id || record.id,
            db_id: record.id,
            legacy_id: record.legacy_id || record.custom_id,
            name: record.name,
            age: record.age,
            gender: record.gender,
            village: record.village,
            address: record.address || record.village,
            phone: record.phone || '',
            abha_id: record.abha_id,
            created_by: record.created_by,
            assigned_chw: record.assigned_chw,
            systolic: latestVisit.systolic || 120,
            diastolic: latestVisit.diastolic || 80,
            glucose: latestVisit.glucose || 95,
            glucoseType: latestVisit.glucose_type || 'random',
            bmi: latestVisit.bmi || 24.0,
            weight: latestVisit.weight || 65,
            height: latestVisit.height || 165,
            heartRate: latestVisit.heart_rate || 75,
            symptoms: latestVisit.symptoms || [],
            familyHistory: latestVisit.family_history ?? true,
            smoking: latestVisit.smoking ?? false,
            alcohol: latestVisit.alcohol ?? false,
            activeLifestyle: latestVisit.active_lifestyle ?? true,
            medicines: (record.prescriptions || [])
              .filter(rx => rx.is_active !== false)
              .map(mapSupabasePrescription),
            referral: latestReferral ? {
              hospitalName: latestReferral.hospital_name,
              urgency: latestReferral.urgency,
              status: latestReferral.status,
              reason: latestReferral.reason,
              notes: latestReferral.doctor_notes
            } : null,
            assignedCHW: currentUser?.name || 'Field CHW',
            syncStatus: 'synced'
          };

          return ensureEvaluation(baseRecord);
        });

        // Merge any unsynced local patient edits/additions still waiting in Dexie outbox
        let merged = mapped;
        try {
          const pendingQueue = await getPendingSyncQueue();
          const pendingDeletes = new Set(
            pendingQueue.filter(q => q.entity === 'patients' && q.operation === 'DELETE').map(q => q.entity_id)
          );
          merged = merged.filter(p => !pendingDeletes.has(p.id));

          const pendingUpsertIds = new Set(
            pendingQueue.filter(q => q.entity === 'patients' && q.operation === 'UPSERT').map(q => q.entity_id)
          );
          if (pendingUpsertIds.size > 0) {
            const localDexie = await getLocalPatientsFromDB(userId);
            for (const localP of localDexie) {
              const localId = localP.id || localP.custom_id;
              if (!pendingUpsertIds.has(localId)) continue;
              const enriched = ensureEvaluation({ ...localP, syncStatus: 'pending' });
              const idx = merged.findIndex(m => m.id === localId);
              if (idx >= 0) merged[idx] = enriched;
              else merged.unshift(enriched);
            }
          }
        } catch {
          // Ignore queue merge fallback errors
        }

        // Update scoped local cache and IndexedDB with fresh remote records
        saveLocalPatients(merged, userId);
        for (const record of merged) {
          savePatientLocally(record).catch(() => {});
        }
        return merged;
      }
    } catch (err) {
      console.warn('Supabase fetchPatients query failed, falling back to scoped local store:', err);
    }
  }

  try {
    const dexieRecords = await getLocalPatientsFromDB(userId);
    if (Array.isArray(dexieRecords) && dexieRecords.length > 0) {
      const enriched = dexieRecords.map(ensureEvaluation);
      saveLocalPatients(enriched, userId);
      return enriched;
    }
  } catch {
    // Fall through to memory/localStorage
  }

  return getLocalPatients(userId, userRole).map(ensureEvaluation);
}

/**
 * Save or update a patient and persist a new longitudinal visit row.
 * Writes locally to IndexedDB + localStorage first, and queues/pushes to Supabase.
 */
export async function savePatient(patientRecord, currentUser = null, options = {}) {
  const { forceOffline = false } = options;
  const userId = currentUser?.id || 'anon';
  const userName = currentUser?.name || 'Field CHW';
  const isDemo = currentUser?.source === 'local_demo';
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const canUseCloud = Boolean(isSupabaseConfigured && supabase && !isDemo && !forceOffline && isOnline);

  const validUserUuid = isValidUUID(userId) ? userId : null;
  const nowIso = new Date().toISOString();

  // 1. Prepare normalized patient payload & local UI record
  const patientPayload = {
    custom_id: patientRecord.id,
    legacy_id: patientRecord.legacy_id || patientRecord.id,
    name: patientRecord.name,
    age: parseInt(patientRecord.age, 10) || 45,
    gender: (patientRecord.gender || 'female').toLowerCase(),
    village: patientRecord.village || patientRecord.address || 'Community Sector',
    address: patientRecord.address || '',
    phone: patientRecord.phone || '',
    created_by: isValidUUID(patientRecord.created_by) ? patientRecord.created_by : validUserUuid,
    assigned_chw: isValidUUID(patientRecord.assigned_chw) ? patientRecord.assigned_chw : validUserUuid,
    updated_at: nowIso
  };

  const recordWithStaff = ensureEvaluation({
    ...patientRecord,
    ...patientPayload,
    assignedCHW: patientRecord.assignedCHW || userName,
    created_by: userId !== 'anon' ? userId : patientPayload.created_by,
    syncStatus: canUseCloud ? 'synced' : (isDemo ? 'synced' : 'pending')
  });

  // 2. Write to IndexedDB & scoped localStorage immediately (Offline-First)
  await savePatientLocally(recordWithStaff);

  const currentPatients = getLocalPatients(userId, currentUser?.role);
  const existingIdx = currentPatients.findIndex(p => p.id === patientRecord.id);
  const updatedPatients = existingIdx >= 0
    ? currentPatients.map((p, idx) => (idx === existingIdx ? recordWithStaff : p))
    : [recordWithStaff, ...currentPatients];
  saveLocalPatients(updatedPatients, userId);

  let syncError = null;

  // 3. Queue and sync patient to Supabase first (before visit FK) unless in demo mode
  if (!isDemo) {
    const syncItem = await enqueueSyncOperation({
      entity: 'patients',
      entityId: patientRecord.id,
      operation: 'UPSERT',
      payload: patientPayload
    });

    if (canUseCloud) {
      try {
        const { error } = await supabase
          .from('patients')
          .upsert([patientPayload], { onConflict: 'custom_id' });

        if (!error) {
          if (syncItem?.id) await removeSyncQueueItem(syncItem.id);
          recordWithStaff.syncStatus = 'synced';
        } else {
          syncError = error.message;
          recordWithStaff.syncStatus = 'pending';
        }
      } catch (err) {
        syncError = err?.message || 'Cloud save failed';
        recordWithStaff.syncStatus = 'pending';
      }
    }
  }

  // 4. Record the new longitudinal visit row AFTER patient is saved/queued
  try {
    await recordPatientVisit(
      {
        patientId: patientRecord.db_id || patientRecord.id,
        chwId: userId,
        systolic: patientRecord.systolic,
        diastolic: patientRecord.diastolic,
        glucose: patientRecord.glucose,
        glucoseType: patientRecord.glucoseType,
        weight: patientRecord.weight,
        height: patientRecord.height,
        bmi: patientRecord.bmi,
        heartRate: patientRecord.heartRate,
        symptoms: patientRecord.symptoms,
        familyHistory: patientRecord.familyHistory,
        smoking: patientRecord.smoking,
        alcohol: patientRecord.alcohol,
        activeLifestyle: patientRecord.activeLifestyle,
        riskLevel: recordWithStaff.evaluation?.overallRiskLevel || 'Low',
        riskScore: recordWithStaff.evaluation?.riskPercentage || recordWithStaff.evaluation?.overall?.score || 0,
        visitDate: nowIso
      },
      { forceOffline: !canUseCloud, isDemo }
    );
  } catch (err) {
    console.error('Error logging visit encounter:', err);
  }

  if (syncError) {
    recordWithStaff.syncError = syncError;
    await savePatientLocally(recordWithStaff);
    const refreshedLocal = updatedPatients.map(p => (p.id === patientRecord.id ? recordWithStaff : p));
    saveLocalPatients(refreshedLocal, userId);
  }

  return recordWithStaff;
}

/**
 * Soft delete a patient record
 */
export async function deletePatient(patientId, currentUser = null, options = {}) {
  const { forceOffline = false } = options;
  const isDemo = currentUser?.source === 'local_demo';
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const canUseCloud = Boolean(isSupabaseConfigured && supabase && !isDemo && !forceOffline && isOnline);

  // Remove from local IndexedDB and localStorage immediately
  await deletePatientLocally(patientId);
  const currentPatients = getLocalPatients(currentUser?.id, currentUser?.role);
  const filtered = currentPatients.filter(p => p.id !== patientId);
  saveLocalPatients(filtered, currentUser?.id);

  if (isDemo) {
    return true;
  }

  // Queue delete operation in outbox
  const syncItem = await enqueueSyncOperation({
    entity: 'patients',
    entityId: patientId,
    operation: 'DELETE',
    payload: { custom_id: patientId }
  });

  if (canUseCloud) {
    try {
      const { error } = await supabase
        .from('patients')
        .update({ deleted_at: new Date().toISOString() })
        .eq('custom_id', patientId);

      if (!error) {
        if (syncItem?.id) await removeSyncQueueItem(syncItem.id);
      } else {
        console.warn('Supabase delete queued for retry:', error.message);
      }
    } catch (err) {
      console.warn('Supabase delete queued for retry:', err);
    }
  }

  return true;
}

/**
 * Fetch patient longitudinal visit history
 */
export async function fetchPatientVisitHistory(patientId, currentUser = null) {
  return fetchVisitsForPatient(patientId, currentUser?.id);
}
