import { supabase, isSupabaseConfigured } from '../supabaseClient';
import {
  saveVisitLocally,
  getLocalVisitsFromDB,
  enqueueSyncOperation,
  removeSyncQueueItem
} from './dexieDb';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUUID(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getLocalVisits(userId) {
  try {
    const key = 'chw_visits_' + (userId || 'anon');
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalVisits(visits, userId) {
  try {
    const key = 'chw_visits_' + (userId || 'anon');
    localStorage.setItem(key, JSON.stringify(visits));
  } catch (e) {
    console.error('Failed to save local visits:', e);
  }
}

/**
 * Resolve a Supabase patients.id UUID from either a UUID or custom_id (e.g., P7204)
 */
export async function resolvePatientUuid(patientIdOrCustomId) {
  if (!patientIdOrCustomId) return null;
  if (isValidUUID(patientIdOrCustomId)) return patientIdOrCustomId;
  if (!isSupabaseConfigured || !supabase) return null;

  try {
    const query = supabase.from('patients').select('id');
    if (typeof query?.eq !== 'function') return null;
    const { data, error } = await query.eq('custom_id', patientIdOrCustomId).maybeSingle();
    if (!error && data?.id) return data.id;
  } catch (err) {
    console.warn('Could not resolve patient UUID:', err);
  }
  return null;
}

/**
 * Record a new clinical screening visit (never overwrites historical visits)
 */
export async function recordPatientVisit(visitData, options = {}) {
  const { forceOffline = false, isDemo = false } = options;
  const rawPatientId = visitData.patientId || visitData.patient_id;
  const rawChwId = visitData.chwId || visitData.chw_id || null;

  const visitPayload = {
    id: isValidUUID(visitData.id) ? visitData.id : generateUUID(),
    patient_id: rawPatientId,
    chw_id: isValidUUID(rawChwId) ? rawChwId : null,
    visit_date: visitData.visitDate || new Date().toISOString(),
    systolic: parseInt(visitData.systolic, 10) || 120,
    diastolic: parseInt(visitData.diastolic, 10) || 80,
    glucose: parseFloat(visitData.glucose) || 90,
    glucose_type: visitData.glucoseType || 'random',
    weight: parseFloat(visitData.weight) || null,
    height: parseFloat(visitData.height) || null,
    bmi: parseFloat(visitData.bmi) || null,
    heart_rate: parseInt(visitData.heartRate, 10) || 75,
    symptoms: Array.isArray(visitData.symptoms) ? visitData.symptoms : [],
    family_history: Boolean(visitData.familyHistory),
    smoking: Boolean(visitData.smoking),
    alcohol: Boolean(visitData.alcohol),
    active_lifestyle: Boolean(visitData.activeLifestyle),
    risk_level: visitData.riskLevel || 'Low',
    risk_score: parseInt(visitData.riskScore, 10) || 0,
    created_at: new Date().toISOString(),
  };

  // 1. Write to local IndexedDB & localStorage first (Offline-First)
  await saveVisitLocally(visitPayload);

  const allVisits = getLocalVisits(rawChwId);
  const nextVisits = [visitPayload, ...allVisits];
  saveLocalVisits(nextVisits, rawChwId);

  if (isDemo) {
    return visitPayload;
  }

  // 2. Queue in outbox
  const syncItem = await enqueueSyncOperation({
    entity: 'visits',
    entityId: visitPayload.id,
    operation: 'INSERT',
    payload: visitPayload
  });

  // 3. Persist to Supabase if online and configured
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  if (isSupabaseConfigured && supabase && !forceOffline && isOnline) {
    try {
      const resolvedPatientUuid = await resolvePatientUuid(rawPatientId);
      if (resolvedPatientUuid) {
        const remotePayload = { ...visitPayload, patient_id: resolvedPatientUuid };
        const { data, error } = await supabase
          .from('visits')
          .insert([remotePayload])
          .select()
          .single();
        if (!error && data) {
          if (syncItem?.id) await removeSyncQueueItem(syncItem.id);
          return data;
        }
      }
    } catch (err) {
      console.warn('Supabase visit recording failed, kept in outbox queue:', err);
    }
  }

  return visitPayload;
}

/**
 * Retrieve longitudinal visit history for a specific patient
 */
export async function fetchVisitsForPatient(patientId, userId = null) {
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  if (isSupabaseConfigured && supabase && isOnline) {
    try {
      const resolvedUuid = await resolvePatientUuid(patientId);
      if (resolvedUuid) {
        const { data, error } = await supabase
          .from('visits')
          .select('*')
          .eq('patient_id', resolvedUuid)
          .order('visit_date', { ascending: false });
        if (!error && data) return data;
      }
    } catch (err) {
      console.warn('Supabase visit fetch error:', err);
    }
  }

  try {
    const dbVisits = await getLocalVisitsFromDB(patientId);
    if (Array.isArray(dbVisits) && dbVisits.length > 0) {
      return dbVisits.sort((a, b) => new Date(b.visit_date) - new Date(a.visit_date));
    }
  } catch {
    // Fall through
  }

  const allVisits = getLocalVisits(userId);
  return allVisits
    .filter(v => v.patient_id === patientId || v.patientId === patientId)
    .sort((a, b) => new Date(b.visit_date) - new Date(a.visit_date));
}
