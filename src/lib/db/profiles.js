import { supabase, isSupabaseConfigured } from '../supabaseClient';

const LOCAL_PROFILES_KEY = 'chw_profiles';

const DEFAULT_PROFILES = (import.meta.env?.VITE_DEMO_MODE === 'true' || import.meta.env?.VITE_DEMO_MODE === '1' || import.meta.env?.DEV) ? [
  { id: '00000000-0000-0000-0000-000000000001', full_name: 'Admin Operations', email: 'admin.lead@healthsystem.gov', role: 'admin', status: 'approved', subcenter: 'District Health Office' },
  { id: '00000000-0000-0000-0000-000000000002', full_name: 'Vikram Singh', email: 'vikram.singh@subdistrictops.org', role: 'supervisor', status: 'approved', subcenter: 'Belagavi Sub-District PHC' },
  { id: '00000000-0000-0000-0000-000000000003', full_name: 'Sunita Patil', email: 'sunita.patil@communityhealth.org', role: 'chw', status: 'approved', subcenter: 'Vimanapura Subcenter' },
  { id: '00000000-0000-0000-0000-000000000004', full_name: 'Ramesh Kumar', email: 'ramesh.kumar@communityhealth.org', role: 'chw', status: 'approved', subcenter: 'Kittur Rural Subcenter' },
  { id: '00000000-0000-0000-0000-000000000005', full_name: 'Dr. Ananya Roy (M.D.)', email: 'ananya.roy@districtmed.org', role: 'doctor', status: 'approved', subcenter: 'District Civil Hospital' }
] : [];

function getLocalProfiles() {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILES_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_PROFILES;
  } catch {
    return DEFAULT_PROFILES;
  }
}

function saveLocalProfiles(profiles) {
  try {
    localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(profiles));
  } catch (e) {
    console.error('Failed to save local profiles:', e);
  }
}

/**
 * Fetch verified server-side profile for an authenticated user
 */
export async function fetchUserProfile(userId) {
  if (!userId) return null;

  if (isSupabaseConfigured && supabase && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (!error && data) {
        try {
          const cached = getLocalProfiles();
          const idx = cached.findIndex(p => p.id === userId);
          const next = idx >= 0
            ? cached.map((p, i) => (i === idx ? { ...p, ...data } : p))
            : [data, ...cached];
          saveLocalProfiles(next);
        } catch {
          // Ignore cache write errors
        }
        return data;
      }
    } catch (err) {
      console.warn('Supabase fetchUserProfile error:', err);
    }
  }

  const profiles = getLocalProfiles();
  return profiles.find(p => p.id === userId) || null;
}

/**
 * Fetch all profiles (Admin only)
 */
export async function fetchAllProfiles() {
  if (isSupabaseConfigured && supabase && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) return data;
    } catch (err) {
      console.warn('Supabase fetchAllProfiles error:', err);
    }
  }

  return getLocalProfiles();
}

/**
 * Admin / Supervisor approval: update staff status and assign role, supervisor, or subcenter
 */
export async function updateProfileRoleAndStatus(profileId, newRole, newStatus, supervisorId = null, subcenter = null) {
  if (isSupabaseConfigured && supabase) {
    try {
      const updatePayload = {
        role: newRole,
        status: newStatus,
        updated_at: new Date().toISOString()
      };
      if (supervisorId) updatePayload.supervisor_id = supervisorId;
      if (subcenter) updatePayload.subcenter = subcenter;

      const { data, error } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', profileId)
        .select()
        .single();

      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase updateProfileRoleAndStatus error:', err);
    }
  }

  const profiles = getLocalProfiles();
  const idx = profiles.findIndex(p => p.id === profileId);
  if (idx >= 0) {
    profiles[idx] = { 
      ...profiles[idx], 
      role: newRole, 
      status: newStatus,
      ...(supervisorId ? { supervisor_id: supervisorId } : {}),
      ...(subcenter ? { subcenter } : {})
    };
    saveLocalProfiles(profiles);
    return profiles[idx];
  }
  return null;
}
