import { assessPatientRisk } from '../../utils/predictionEngine';
import { detectClinicalRedFlag } from '../chat/redFlagDetector';
import { supabase } from '../supabaseClient';

/**
 * Summarize a patient record safely without exposing unnecessary raw keys
 */
export function buildCompactPatientSummary(patient, visitHistory = []) {
  if (!patient) return null;
  const evalData = patient.evaluation || assessPatientRisk(patient);
  return {
    id: patient.id,
    name: patient.name,
    age: patient.age,
    gender: patient.gender,
    systolic: patient.systolic,
    diastolic: patient.diastolic,
    glucose: patient.glucose,
    glucoseType: patient.glucoseType || 'random',
    bmi: patient.bmi,
    heartRate: patient.heartRate,
    symptoms: patient.symptoms || [],
    familyHistory: Boolean(patient.familyHistory),
    smoking: Boolean(patient.smoking),
    alcohol: Boolean(patient.alcohol),
    activeLifestyle: Boolean(patient.activeLifestyle),
    riskLevel: evalData.overallRiskLevel,
    riskScore: evalData.riskPercentage,
    hypertensionCategory: evalData.hypertension?.category,
    diabetesCategory: evalData.diabetes?.category,
    followUpDays: evalData.followUpDays,
    medicines: (patient.medicines || []).map(m => ({
      name: m.name,
      dosage: m.dosage,
      frequency: m.frequency,
      takenToday: Boolean(m.takenToday),
      missedDoses: m.missedDoses || 0
    })),
    referral: patient.referral ? {
      status: patient.referral.status,
      hospitalName: patient.referral.hospitalName,
      urgency: patient.referral.urgency,
      reason: patient.referral.reason
    } : null,
    recentVisits: (visitHistory || []).slice(0, 4).map(v => ({
      date: v.visit_date || v.created_at,
      systolic: v.systolic,
      diastolic: v.diastolic,
      glucose: v.glucose,
      riskLevel: v.risk_level
    }))
  };
}

function analyzeSinglePatient(patient, visitHistory = [], language = 'en', role = 'chw') {
  const evalData = patient?.evaluation || assessPatientRisk(patient || {});
  const risk = evalData.overallRiskLevel || 'Low';
  const sys = Number(patient?.systolic) || 120;
  const dia = Number(patient?.diastolic) || 80;
  const gluc = Number(patient?.glucose) || 95;
  const meds = Array.isArray(patient?.medicines) ? patient.medicines : [];
  const missedTotal = meds.reduce((acc, m) => acc + (Number(m.missedDoses) || 0), 0);

  const redFlagText = [
    `BP ${sys}/${dia}`,
    `sugar ${gluc}`,
    ...(Array.isArray(patient?.symptoms) ? patient.symptoms : []),
    patient?.referral?.reason || ''
  ].join(' ');
  const redFlag = detectClinicalRedFlag(redFlagText, language);

  const keyFindings = [];
  keyFindings.push(
    `Cardiometabolic Risk: ${risk} (${evalData.riskPercentage || 0}% score, ${evalData.confidenceScore || 95}% confidence)`
  );
  keyFindings.push(
    `BP ${sys}/${dia} mmHg (${evalData.hypertension?.category || 'Assessed'}) • Glucose ${gluc} mg/dL (${evalData.diabetes?.category || 'Assessed'})`
  );

  if (Array.isArray(visitHistory) && visitHistory.length >= 2) {
    const latest = visitHistory[0];
    const prev = visitHistory[1];
    const bpDiff = (Number(latest.systolic) || sys) - (Number(prev.systolic) || sys);
    const glDiff = Math.round((Number(latest.glucose) || gluc) - (Number(prev.glucose) || gluc));
    keyFindings.push(
      `Longitudinal Trend: Systolic BP ${bpDiff <= 0 ? `improved by ${Math.abs(bpDiff)}` : `rose by +${bpDiff}`} mmHg; Glucose ${glDiff <= 0 ? `improved by ${Math.abs(glDiff)}` : `rose by +${glDiff}`} mg/dL since prior visit.`
    );
  }

  if (meds.length > 0) {
    keyFindings.push(
      `Medications: ${meds.length} active order(s), ${missedTotal} total missed dose(s) recorded.`
    );
  } else {
    keyFindings.push('Medications: No active prescription orders logged on file.');
  }

  const recommendations = [...(evalData.suggestedActions || [])];
  if (missedTotal > 0) {
    recommendations.unshift(`Address medication adherence (${missedTotal} missed dose(s)) using habit-trigger counselling.`);
  }
  if (role === 'doctor' && patient?.referral) {
    recommendations.unshift(`Triage review: ${patient.referral.status} referral to ${patient.referral.hospitalName} (${patient.referral.urgency || 'Priority'}).`);
  }

  const followUpQuestions = [
    'Has the patient taken today’s scheduled blood pressure or diabetes medication?',
    'Have any new warning symptoms (chest tightness, dizziness, blurred vision) appeared since the last screening?'
  ];

  const summary = role === 'patient'
    ? `Your latest check shows ${risk} risk with Blood Pressure ${sys}/${dia} mmHg and Blood Glucose ${gluc} mg/dL. ${evalData.whyThisResult || ''}`
    : `${patient?.name || 'Patient'} is stratified as ${risk} risk (${evalData.riskPercentage || 0}%). ${evalData.whyThisResult || ''}`;

  return {
    summary,
    keyFindings: keyFindings.slice(0, 5),
    recommendations: recommendations.slice(0, 5),
    followUpQuestions,
    urgentAlert: redFlag.isRedFlag ? `${redFlag.alert.title}: ${redFlag.alert.action}` : null,
    source: 'offline_clinical_ai'
  };
}

function analyzeCohort({ patients = [], hospitals = [], role = 'chw', question = '' }) {
  const total = patients.length;
  const critical = patients.filter(p => (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel) === 'Critical');
  const high = patients.filter(p => (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel) === 'High');
  const pendingRefs = patients.filter(p => p.referral?.status === 'Pending');
  const nonAdherent = patients.filter(p => (p.medicines || []).some(m => (m.missedDoses || 0) > 0));
  const dueSoon = patients.filter(p => (p.evaluation?.followUpDays || 30) <= 7);

  const keyFindings = [
    `Cohort Size: ${total} patient(s) — ${critical.length} Critical, ${high.length} High risk.`,
    `Referral Pipeline: ${pendingRefs.length} referral(s) awaiting Medical Officer review.`,
    `Follow-ups & Adherence: ${dueSoon.length} recall(s) due within 7 days; ${nonAdherent.length} patient(s) have missed medication doses.`
  ];

  if (hospitals.length > 0) {
    const totalBeds = hospitals.reduce((sum, h) => sum + (Number(h.bedsAvailable) || 0), 0);
    keyFindings.push(`Facility Capacity: ${totalBeds} beds available across ${hospitals.length} registered hospitals.`);
  }

  const topCriticalNames = [...critical, ...high].slice(0, 3).map(p => `${p.name} (${p.systolic}/${p.diastolic} mmHg)`).join(', ');
  const recommendations = [];
  if (topCriticalNames) {
    recommendations.push(`Prioritize immediate review/visit for: ${topCriticalNames}.`);
  }
  if (pendingRefs.length > 0) {
    recommendations.push(`Follow up on ${pendingRefs.length} pending hospital referral(s) with the PHC Medical Officer.`);
  }
  if (nonAdherent.length > 0) {
    recommendations.push(`Run ThinkLets Medication Discipline counselling for ${nonAdherent.length} patient(s) with missed doses.`);
  }
  if (recommendations.length === 0) {
    recommendations.push('All monitored patients are stable; continue routine 30-day community screening schedule.');
  }

  const roleHeadline = role === 'supervisor'
    ? `Population AI Brief: ${critical.length + high.length} of ${total} community patients require elevated clinical attention.`
    : role === 'admin'
      ? `Governance AI Brief: Monitoring ${total} patient records, ${pendingRefs.length} pending referrals, and ${hospitals.length} network facilities.`
      : `CHW Shift AI Copilot: ${critical.length + high.length} priority patient(s) and ${dueSoon.length} near-term follow-up(s) identified for today.`;

  return {
    summary: question ? `${roleHeadline} Focus query: "${question}"` : roleHeadline,
    keyFindings,
    recommendations,
    followUpQuestions: [
      'Which Critical or High-risk patient needs a home visit or 108 referral first?',
      'Which patients have missed doses or overdue follow-up screenings?'
    ],
    urgentAlert: critical.length > 0
      ? `${critical.length} Critical-risk patient(s) flagged (${critical.map(p => p.name).join(', ')}). Verify 108 / PHC escalation.`
      : null,
    source: 'offline_clinical_ai'
  };
}

/**
 * Deterministic local Clinical AI synthesis (runs 100% offline with zero network)
 */
export function buildLocalClinicalAnalysis({ task = 'global_assistant', payload = {}, language = 'en', question = '' }) {
  if (payload?.patient) {
    const role = task === 'doctor_triage' ? 'doctor' : task === 'patient_coach' ? 'patient' : 'chw';
    return analyzeSinglePatient(payload.patient, payload.visitHistory || [], language, role);
  }
  const role = task === 'supervisor_cohort' ? 'supervisor' : task === 'admin_audit' ? 'admin' : 'chw';
  return analyzeCohort({
    patients: payload?.patients || [],
    hospitals: payload?.hospitals || [],
    role,
    question
  });
}

/**
 * Unified AI analyzer: Uses live Gemini AI (/api/analyze) when online & authenticated,
 * and seamlessly falls back to the offline deterministic Clinical AI engine when offline.
 */
export async function analyzeWithAI({
  task = 'global_assistant',
  payload = {},
  language = 'en',
  currentUser = null,
  question = '',
  isOffline = false
}) {
  const localResult = buildLocalClinicalAnalysis({ task, payload, language, question });
  const deviceOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (isOffline || !deviceOnline) {
    return localResult;
  }

  try {
    const isDemo = currentUser?.source === 'local_demo' || !currentUser?.source;
    let sessionToken = null;
    if (currentUser?.source === 'supabase' && supabase) {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: null }));
      sessionToken = data?.session?.access_token || null;
    }

    const headers = { 'Content-Type': 'application/json' };
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
    else if (isDemo) headers['x-chw-demo-session'] = 'true';

    const compactPayload = {
      ...payload,
      ...(payload?.patient ? { patient: buildCompactPatientSummary(payload.patient, payload.visitHistory) } : {}),
      ...(Array.isArray(payload?.patients)
        ? { patients: payload.patients.slice(0, 25).map(p => buildCompactPatientSummary(p)) }
        : {})
    };
    delete compactPayload.visitHistory;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 16_000);
    let response;
    try {
      response = await fetch('/api/analyze', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({ task, payload: compactPayload, language, question })
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (response.ok) {
      const remoteData = await response.json();
      if (remoteData && remoteData.summary) {
        return {
          ...remoteData,
          urgentAlert: remoteData.urgentAlert || localResult.urgentAlert
        };
      }
    }
  } catch {
    // Graceful fallback to offline clinical AI engine
  }

  return localResult;
}
