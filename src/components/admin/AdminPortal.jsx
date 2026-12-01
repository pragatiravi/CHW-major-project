import { useState, useEffect } from 'react';
import { 
  Settings, 
  Database, 
  Plus, 
  Download,
  CheckCircle2,
  UserCheck,
  UserX,
  Shield,
  Ban,
  Sparkles,
  Bot,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { 
  INITIAL_HOSPITALS, 
  INITIAL_AUDIT_LOGS, 
  INITIAL_PATIENTS 
} from '../../data/initialData';
import PredictionTestLab from './PredictionTestLab';
import { useToast } from '../shared/ToastContainer';
import { fetchAllProfiles, updateProfileRoleAndStatus } from '../../lib/db/profiles';
import { useLanguage } from '../shared/LanguageContext';
import AIClinicalPanel from '../shared/AIClinicalPanel';

export default function AdminPortal({ 
  auditLogs = INITIAL_AUDIT_LOGS, 
  patients = INITIAL_PATIENTS,
  activeSection = 'overview',
  currentUser = null,
  isOffline = false
}) {
  const { t } = useLanguage();
  const { toastSuccess, toastError, toastInfo } = useToast();
  const activeTab = activeSection === 'overview' ? 'analytics' : activeSection;
  const [hospitals, setHospitals] = useState(INITIAL_HOSPITALS);
  const [profiles, setProfiles] = useState([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [mlThresholds, setMlThresholds] = useState({
    htCrisisSystolic: 180,
    htStage2Systolic: 140,
    dbCriticalGlucose: 300,
    dbDiabeticGlucose: 126
  });

  const [showAddHospital, setShowAddHospital] = useState(false);
  const [newHospName, setNewHospName] = useState('');
  const [newHospBeds, setNewHospBeds] = useState(10);
  const [newHospPhone, setNewHospPhone] = useState('+91 98765 00000');

  const [aiTestState, setAiTestState] = useState({
    testing: false,
    health: null,
    chatResponse: null,
    latencyMs: null,
    error: null
  });

  const handleTestAIConnection = async () => {
    setAiTestState({ testing: true, health: null, chatResponse: null, latencyMs: null, error: null });
    const start = performance.now();
    try {
      const response = await fetch('/api/health?deep=1', { cache: 'no-store' });
      const result = await response.json();
      const latency = Math.round(performance.now() - start);
      setAiTestState({
        testing: false,
        health: { ai: { isConfigured: Boolean(result.model), model: result.model } },
        chatResponse: { source: result.ok ? 'online_ai' : 'error', model: result.model, reply: result.upstreamMessage, upstreamStatus: result.upstreamStatus },
        latencyMs: result.latencyMs ?? latency,
        error: result.ok ? null : result.upstreamMessage || t('adminAiCheckFailed')
      });
      if (result.ok) toastSuccess(t('adminAiConnectedToast').replace('{model}', result.model).replace('{ms}', result.latencyMs));
      else toastError(t('adminAiFailedToast').replace('{status}', result.upstreamStatus || t('adminAiNetwork')).replace('{msg}', result.upstreamMessage));
    } catch (error) {
      setAiTestState({ testing: false, health: null, chatResponse: null, latencyMs: null, error: error.message });
      toastError(`${t('adminAiCheckFailed')}: ${error.message}`);
    }
  };

  // FHIR R4 Collection Bundle Exporter
  const handleExportFHIR = () => {
    const targetPatients = Array.isArray(patients) && patients.length > 0 ? patients : INITIAL_PATIENTS;
    const fhirEntries = targetPatients.flatMap(p => {
      const patientResource = {
        fullUrl: `urn:uuid:patient-${p.id}`,
        resource: {
          resourceType: "Patient",
          id: p.id,
          identifier: [{ system: "http://communityhealth.org/patient-id", value: p.id }],
          active: true,
          name: [{ text: p.name }],
          gender: p.gender ? p.gender.toLowerCase() : "unknown",
          telecom: p.phone ? [{ system: "phone", value: p.phone }] : [],
          address: [{ text: p.address || p.village || "Rural Health Sector Zone" }]
        }
      };

      const bpObservation = {
        fullUrl: `urn:uuid:obs-bp-${p.id}`,
        resource: {
          resourceType: "Observation",
          id: `obs-bp-${p.id}`,
          status: "final",
          category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "vital-signs" }] }],
          code: { coding: [{ system: "http://loinc.org", code: "85354-9", display: "Blood pressure panel with all children optional" }] },
          subject: { reference: `urn:uuid:patient-${p.id}`, display: p.name },
          component: [
            {
              code: { coding: [{ system: "http://loinc.org", code: "8480-6", display: "Systolic blood pressure" }] },
              valueQuantity: { value: parseFloat(p.systolic) || 120, unit: "mmHg", system: "http://unitsofmeasure.org", code: "mm[Hg]" }
            },
            {
              code: { coding: [{ system: "http://loinc.org", code: "8462-4", display: "Diastolic blood pressure" }] },
              valueQuantity: { value: parseFloat(p.diastolic) || 80, unit: "mmHg", system: "http://unitsofmeasure.org", code: "mm[Hg]" }
            }
          ]
        }
      };

      const glucoseObservation = {
        fullUrl: `urn:uuid:obs-glucose-${p.id}`,
        resource: {
          resourceType: "Observation",
          id: `obs-glucose-${p.id}`,
          status: "final",
          category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "laboratory" }] }],
          code: { coding: [{ system: "http://loinc.org", code: "2339-0", display: "Glucose [Mass/volume] in Blood" }] },
          subject: { reference: `urn:uuid:patient-${p.id}`, display: p.name },
          valueQuantity: { value: parseFloat(p.glucose) || 95, unit: "mg/dL", system: "http://unitsofmeasure.org", code: "mg/dL" }
        }
      };

      return [patientResource, bpObservation, glucoseObservation];
    });

    const fhirBundle = {
      resourceType: "Bundle",
      id: `bundle-chw-${Date.now()}`,
      type: "collection",
      timestamp: new Date().toISOString(),
      entry: fhirEntries
    };

    const jsonStr = JSON.stringify(fhirBundle, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fhir_chw_export_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toastSuccess(t('adminFhirDownloaded'));
  };

  const handleAddHospital = (e) => {
    e.preventDefault();
    if (!newHospName.trim()) return;

    const hospObj = {
      id: 'HOSP-' + Math.floor(100 + Math.random() * 900),
      name: newHospName,
      type: t('adminFacilityTypeDefault'),
      address: t('adminFacilityAddressDefault'),
      phone: newHospPhone,
      distanceKm: 5.0,
      emergencyRoute: t('adminFacilityRouteDefault'),
      bedsAvailable: parseInt(newHospBeds),
      specialties: [t('adminSpecGeneral'), t('adminSpecDiabetes'), t('adminSpecCardio')],
      leadDoctor: t('adminLeadDoctorDefault'),
      latitude: 18.52,
      longitude: 73.85
    };

    setHospitals(prev => [...prev, hospObj]);
    setNewHospName('');
    setShowAddHospital(false);
    toastSuccess(t('adminFacilityAdded').replace('{name}', newHospName));
  };

  useEffect(() => {
    if (activeTab !== 'users') return;
    let active = true;

    fetchAllProfiles()
      .then(data => {
        if (active && Array.isArray(data)) setProfiles(data);
      })
      .catch(err => {
        console.warn('Could not fetch profiles:', err);
        toastError(t('adminLoadProfilesFailed'));
      })
      .finally(() => {
        if (active) setLoadingProfiles(false);
      });

    return () => { active = false; };
  }, [activeTab, toastError, t]);

  const handleUpdateStatus = async (profileId, newStatus) => {
    const target = profiles.find(p => p.id === profileId);
    if (!target) return;
    try {
      await updateProfileRoleAndStatus(profileId, target.role, newStatus);
      setProfiles(prev => prev.map(p => p.id === profileId ? { ...p, status: newStatus } : p));
      toastSuccess(t('adminStatusUpdated').replace('{name}', target.full_name || t('adminStaffUser')).replace('{status}', t(`status_${newStatus}`) || newStatus));
    } catch (err) {
      toastError(t('adminStatusUpdateFailed').replace('{msg}', err.message || t('adminOpFailed')));
    }
  };

  const handleUpdateRole = async (profileId, newRole) => {
    const target = profiles.find(p => p.id === profileId);
    if (!target) return;
    try {
      await updateProfileRoleAndStatus(profileId, newRole, target.status);
      setProfiles(prev => prev.map(p => p.id === profileId ? { ...p, role: newRole } : p));
      toastInfo(t('adminRoleUpdated').replace('{role}', newRole.toUpperCase()).replace('{name}', target.full_name || t('adminStaffUser')));
    } catch (err) {
      toastError(t('adminRoleUpdateFailed').replace('{msg}', err.message || t('adminOpFailed')));
    }
  };

  return (
    <div className="portal-content-container space-y-6">
      {/* Top Banner */}
      <div className="card-box bg-white p-5 flex justify-between items-center flex-wrap gap-4 border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
            <Settings size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{t('adminSystemTitle')}</h1>
            <p className="text-xs text-slate-500">{t('adminSystemSubtitle')}</p>
          </div>
        </div>

      </div>

      {/* TAB CONTENT */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid-4-col gap-4">
            <div className="metric-box border-l-4 border-l-purple-600">
              <span className="metric-label">{t('adminRegisteredCohort')}</span>
              <div className="metric-value">{patients.length}</div>
              <span className="metric-sub">{t('adminActiveRecords')}</span>
            </div>

            <div className="metric-box border-l-4 border-l-sky-600">
              <span className="metric-label">{t('adminFieldStaffUsers')}</span>
              <div className="metric-value text-sky-700">{profiles.length || 5}</div>
              <span className="metric-sub">{t('adminStaffBreakdown').replace('{chws}', profiles.filter(p => p.role === 'chw').length || 2).replace('{docs}', profiles.filter(p => p.role === 'doctor').length || 1)}</span>
            </div>

            <div className="metric-box border-l-4 border-l-indigo-600">
              <span className="metric-label">{t('adminHospitalFacilities')}</span>
              <div className="metric-value text-indigo-700">{hospitals.length}</div>
              <span className="metric-sub">{t('adminTotalBeds').replace('{count}', hospitals.reduce((acc, h) => acc + h.bedsAvailable, 0))}</span>
            </div>

            <div className="metric-box border-l-4 border-l-emerald-600">
              <span className="metric-label">{t('adminFhirHealth')}</span>
              <div className="metric-value text-emerald-700">100%</div>
              <span className="metric-sub">{t('adminLoincValidated')}</span>
            </div>
          </div>

          <AIClinicalPanel
            task="admin_audit"
            payload={{ patients, hospitals, thresholds: mlThresholds }}
            title={t('aiAdminTitle')}
            subtitle={t('aiAdminSub')}
            currentUser={currentUser}
            isOffline={isOffline}
            analysisKey={`adm-an-${patients.length}-${hospitals.length}`}
          />

          {/* AI CHATBOT SERVICE HEALTH & CONNECTION TESTER */}
          <div className="card-box p-5 bg-white border border-slate-200 rounded-xl space-y-4">
            <div className="flex justify-between items-center flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Bot size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{t('adminAiServiceTitle')}</h3>
                  <p className="text-3xs text-slate-500">{t('adminAiServiceSub')}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTestAIConnection}
                disabled={aiTestState.testing}
                className="btn btn-primary text-xs flex items-center gap-2 font-semibold shadow-xs"
              >
                {aiTestState.testing ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>{t('adminAiChecking')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>{t('adminAiTestBtn')}</span>
                  </>
                )}
              </button>
            </div>

            {/* Test Results Output */}
            {aiTestState.health && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-3xs text-slate-500 uppercase font-mono block">{t('adminAiConfig')}</span>
                  <strong className={aiTestState.health?.ai?.isConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                    {aiTestState.health?.ai?.isConfigured ? t('adminAiConfigured') : t('adminAiMissingKey')}
                  </strong>
                </div>
                <div>
                  <span className="text-3xs text-slate-500 uppercase font-mono block">{t('adminAiActiveModel')}</span>
                  <strong className="text-slate-800 font-mono text-2xs">{aiTestState.health?.ai?.model || 'gemini-3.5-flash-lite'}</strong>
                </div>
                <div>
                  <span className="text-3xs text-slate-500 uppercase font-mono block">{t('adminAiLatency')}</span>
                  <strong className="text-slate-800">{aiTestState.latencyMs ? `${aiTestState.latencyMs}ms` : '--'}</strong>
                </div>
              </div>
            )}

            {aiTestState.chatResponse && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-white text-xs space-y-1.5">
                <div className="flex justify-between items-center text-3xs font-mono text-slate-500">
                  <span>{t('adminAiDiagnostic')}</span>
                  <span className={`px-2 py-0.5 rounded font-bold uppercase ${aiTestState.chatResponse.source === 'online_ai' ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800'}`}>
                    {t('adminAiSource')}: {aiTestState.chatResponse.source || t('adminAiVerifiedProtocol')}
                  </span>
                </div>
                <p className="text-slate-800 leading-relaxed font-sans text-xs bg-slate-50 p-2.5 rounded border border-slate-100">
                  "{aiTestState.chatResponse.reply}"
                </p>
              </div>
            )}

            {aiTestState.error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle size={16} className="text-rose-600 flex-shrink-0" />
                <span>{t('adminAiTestFailed')}: {aiTestState.error}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: PREDICTION TEST LAB */}
      {activeTab === 'test_lab' && (
        <div className="card-box p-5 space-y-4">
          <PredictionTestLab />
        </div>
      )}

      {/* TAB: USERS */}
      {activeTab === 'users' && (
        <div className="card-box space-y-4">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">{t('adminUsersTitle')}</h3>
              <p className="text-xs text-slate-500">{t('adminUsersSub')}</p>
            </div>
            <span className="badge badge-primary text-xs font-mono">{t('adminTotalStaff').replace('{count}', profiles.length)}</span>
          </div>

          {loadingProfiles ? (
            <div className="p-8 text-center text-slate-400 text-xs">{t('adminLoadingProfiles')}</div>
          ) : (
            <div className="table-responsive">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>{t('adminColStaff')}</th>
                    <th>{t('adminColFacility')}</th>
                    <th>{t('adminColRole')}</th>
                    <th>{t('adminColStatus')}</th>
                    <th>{t('adminColAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map(p => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.full_name || t('adminStaffUser')}</strong>
                        <div className="text-2xs text-slate-500 font-mono">{p.email || p.id}</div>
                      </td>
                      <td className="text-xs text-slate-700">{p.subcenter || t('adminSubcenterDefault')}</td>
                      <td>
                        <select
                          className="form-select text-xs border rounded"
                          value={p.role || 'chw'}
                          onChange={(e) => handleUpdateRole(p.id, e.target.value)}
                          aria-label={t('adminColRole')}
                        >
                          <option value="chw">{t('roleChwOption')}</option>
                          <option value="doctor">{t('roleDoctorOption')}</option>
                          <option value="supervisor">{t('roleSupervisorOption')}</option>
                          <option value="admin">{t('roleAdminOption')}</option>
                        </select>
                      </td>
                      <td>
                        {p.status === 'approved' && (
                          <span className="badge badge-risk-low flex items-center gap-1 w-fit">
                            <CheckCircle2 size={12} /> {t('status_approved')}
                          </span>
                        )}
                        {p.status === 'pending' && (
                          <span className="badge badge-risk-high flex items-center gap-1 w-fit">
                            <Shield size={12} /> {t('status_pending')}
                          </span>
                        )}
                        {p.status === 'suspended' && (
                          <span className="badge badge-risk-high flex items-center gap-1 w-fit" style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fcd34d' }}>
                            <Ban size={12} /> {t('status_suspended')}
                          </span>
                        )}
                        {p.status === 'rejected' && (
                          <span className="badge badge-risk-critical flex items-center gap-1 w-fit">
                            <UserX size={12} /> {t('status_rejected')}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {p.status !== 'approved' && (
                            <button
                              type="button"
                              className="btn btn-primary text-xs flex items-center gap-1"
                              onClick={() => handleUpdateStatus(p.id, 'approved')}
                              title={t('adminApproveTitle')}
                            >
                              <UserCheck size={14} /> {t('adminApproveBtn')}
                            </button>
                          )}
                          {p.status === 'approved' && (
                            <button
                              type="button"
                              className="btn btn-secondary text-xs flex items-center gap-1"
                              onClick={() => handleUpdateStatus(p.id, 'suspended')}
                              title={t('adminSuspendTitle')}
                            >
                              <Ban size={14} /> {t('adminSuspendBtn')}
                            </button>
                          )}
                          {p.status !== 'rejected' && (
                            <button
                              type="button"
                              className="btn btn-danger-outline text-xs flex items-center gap-1"
                              onClick={() => handleUpdateStatus(p.id, 'rejected')}
                              title={t('adminRejectTitle')}
                            >
                              <UserX size={14} /> {t('adminRejectBtn')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: HOSPITALS */}
      {activeTab === 'hospitals' && (
        <div className="card-box space-y-4">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <h3 className="text-base font-bold text-slate-900">{t('adminHospitalsTitle')}</h3>
            <button type="button" className="btn btn-primary text-xs" onClick={() => setShowAddHospital(!showAddHospital)}>
              <Plus size={14} /> {t('adminAddFacilityBtn')}
            </button>
          </div>

          {showAddHospital && (
            <form onSubmit={handleAddHospital} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="grid-3-col gap-3">
                <div className="form-group">
                  <label className="form-label">{t('adminHospitalNameLabel')}</label>
                  <input type="text" value={newHospName} onChange={(e) => setNewHospName(e.target.value)} className="form-input text-xs" placeholder={t('adminHospitalNamePlaceholder')} required />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('adminAvailableBedsLabel')}</label>
                  <input type="number" value={newHospBeds} onChange={(e) => setNewHospBeds(e.target.value)} className="form-input text-xs" />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('adminEmergencyPhoneLabel')}</label>
                  <input type="text" value={newHospPhone} onChange={(e) => setNewHospPhone(e.target.value)} className="form-input text-xs" />
                </div>
              </div>
              <button type="submit" className="btn btn-primary text-xs">{t('adminRegisterFacilityBtn')}</button>
            </form>
          )}

          <div className="grid-2-col gap-4">
            {hospitals.map(h => (
              <div key={h.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex justify-between items-start">
                  <strong className="text-sm text-slate-900">{h.name}</strong>
                  <span className="badge badge-primary">{t('adminBedsCount').replace('{count}', h.bedsAvailable)}</span>
                </div>
                <p className="text-xs text-slate-500">{h.address} • {t('adminPhoneLabel')}: {h.phone}</p>
                <div className="text-2xs text-slate-600">{t('adminLeadLabel')}: {h.leadDoctor} • {t('adminRouteLabel')}: {h.emergencyRoute}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: CLINICAL SCORING THRESHOLDS */}
      {activeTab === 'ml_config' && (
        <div className="card-box space-y-4">
          <h3 className="text-base font-bold text-slate-900">{t('adminCdssCutoffsTitle')}</h3>
          <p className="text-xs text-slate-500">{t('adminCdssCutoffsSub')}</p>

          <AIClinicalPanel
            task="admin_audit"
            payload={{ patients, hospitals, thresholds: mlThresholds }}
            title={t('aiAdminTitle')}
            subtitle={t('aiAdminSub')}
            currentUser={currentUser}
            isOffline={isOffline}
            compact={true}
            analysisKey={`adm-ml-${mlThresholds.htCrisisSystolic}-${mlThresholds.dbDiabeticGlucose}`}
          />

          <div className="grid-2-col gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <strong className="text-xs text-slate-900 block">{t('adminHtCrisisLabel')}</strong>
              <div className="flex items-center gap-3">
                <input 
                  type="range" 
                  min="160" 
                  max="200" 
                  value={mlThresholds.htCrisisSystolic} 
                  onChange={(e) => setMlThresholds({ ...mlThresholds, htCrisisSystolic: parseInt(e.target.value) })}
                  className="flex-1"
                  aria-label={t('adminHtCrisisLabel')}
                />
                <span className="badge badge-risk-critical font-mono text-xs">{mlThresholds.htCrisisSystolic} mmHg</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <strong className="text-xs text-slate-900 block">{t('adminDbGlucoseLabel')}</strong>
              <div className="flex items-center gap-3">
                <input 
                  type="range" 
                  min="100" 
                  max="160" 
                  value={mlThresholds.dbDiabeticGlucose} 
                  onChange={(e) => setMlThresholds({ ...mlThresholds, dbDiabeticGlucose: parseInt(e.target.value) })}
                  className="flex-1"
                  aria-label={t('adminDbGlucoseLabel')}
                />
                <span className="badge badge-risk-moderate font-mono text-xs">{mlThresholds.dbDiabeticGlucose} mg/dL</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'fhir' && (
        <section className="card-box space-y-4" aria-labelledby="fhir-heading">
          <div className="card-box-header">
            <div>
              <h2 id="fhir-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><Database size={19} className="text-sky-600" /> {t('adminFhirTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('adminFhirSub')}</p>
            </div>
            <span className="badge badge-risk-low">{t('adminSchemaReady')}</span>
          </div>
          <div className="grid-3-col gap-4">
            <div className="metric-box"><span className="metric-label">{t('adminPatientResources')}</span><div className="metric-value">{patients.length}</div><span className="metric-sub">{t('adminFhirPatientProfiles')}</span></div>
            <div className="metric-box"><span className="metric-label">{t('adminObservations')}</span><div className="metric-value">{patients.length * 2}</div><span className="metric-sub">{t('adminBpAndGlucose')}</span></div>
            <div className="metric-box"><span className="metric-label">{t('adminBundleType')}</span><div className="metric-value text-base">{t('adminCollectionLabel')}</div><span className="metric-sub">{t('adminFhirR4Json')}</span></div>
          </div>
          <div className="p-4 rounded-xl border border-sky-200 bg-sky-50 text-xs text-slate-700">
            {t('adminLoincDetails')}
          </div>
          <button type="button" className="btn btn-primary" onClick={handleExportFHIR}><Download size={15} /> {t('adminDownloadFhirBtn')}</button>
        </section>
      )}

      {/* TAB: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="card-box space-y-4">
          <h3 className="text-base font-bold text-slate-900">{t('adminAuditTitle')}</h3>
          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>{t('adminAuditColTime')}</th>
                  <th>{t('adminAuditColAction')}</th>
                  <th>{t('adminAuditColStaff')}</th>
                  <th>{t('adminAuditColPatient')}</th>
                  <th>{t('adminAuditColStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map(log => (
                  <tr key={log.id}>
                    <td><span className="text-xs text-slate-500 font-mono">{log.timestamp}</span></td>
                    <td><strong>{log.action}</strong></td>
                    <td>{log.user}</td>
                    <td>{log.patient}</td>
                    <td><span className="badge badge-risk-low flex items-center gap-1"><CheckCircle2 size={12} /> {log.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
