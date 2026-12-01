import { useState } from 'react';
import {
  UserPlus, 
  BrainCircuit, 
  BookOpen, 
  Pill, 
  Hospital, 
  WifiOff, 
  Search, 
  AlertTriangle,
  Clock,
  CheckCircle2, 
  Plus,
  MapPin,
  Bot
} from 'lucide-react';
import PatientRegistrationModal from './PatientRegistrationModal';
import GuidedScreeningWizard from './GuidedScreeningWizard';
import ClinicalDecisionSupportModal from './ClinicalDecisionSupportModal';
import ThinkLetsCounsellingModal from './ThinkLetsCounsellingModal';
import MedicationTrackerModal from './MedicationTrackerModal';
import OfflineSyncQueueModal from './OfflineSyncQueueModal';
import NearbyHospitalsMap from '../maps/NearbyHospitalsMap';
import PatientDetailModal from '../shared/PatientDetailModal';
import HealthAssistantChat from '../chat/HealthAssistantChat';
import AIClinicalPanel from '../shared/AIClinicalPanel';
import { Sparkles } from 'lucide-react';
import { useLanguage } from '../shared/LanguageContext';

export default function CHWPortal({
  patients = [],
  onSavePatient,
  onDeletePatient,
  onUpdatePatientMedicines,
  onAddReport,
  onSaveCounsellingSession,
  onSaveReferral,
  isOffline,
  toggleOffline,
  offlineQueue = [],
  syncLogs = [],
  onSyncOfflineData,
  onRestoreBackup,
  userRole,
  globalSearch = '',
  activeSection = 'home',
  currentUser
}) {
  const { t } = useLanguage();
  const activeTab = activeSection || 'home';
  const [filterRisk, setFilterRisk] = useState('all');
  const [localSearch, setLocalSearch] = useState('');

  // Modals & Drawers
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showWizardModal, setShowWizardModal] = useState(false);
  const [selectedPatientForEdit, setSelectedPatientForEdit] = useState(null);
  const [showDetailPatient, setShowDetailPatient] = useState(null);
  const [detailInitialTab, setDetailInitialTab] = useState('overview');
  const [showDecisionSupportPatient, setShowDecisionSupportPatient] = useState(null);
  const [showCounsellingPatient, setShowCounsellingPatient] = useState(null);
  const [showMedicationPatient, setShowMedicationPatient] = useState(null);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showAssistantModal, setShowAssistantModal] = useState(false);

  // Compute Metrics
  const totalPatients = patients.length;
  const criticalPatients = patients.filter(p => (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel) === 'Critical');
  const highRiskPatients = patients.filter(p => (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel) === 'High');
  const needsAttentionList = [...criticalPatients, ...highRiskPatients];
  const pendingReferralCount = patients.filter(p => p.referral && p.referral.status === 'Pending').length;
  const followupsDueList = patients.filter(p => (p.evaluation?.followUpDays || p.evaluation?.overall?.followUpDays || 30) <= 7);

  const searchQuery = globalSearch || localSearch;

  const filteredPatients = patients.filter(p => {
    const risk = (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel || 'Low').toLowerCase();
    const matchesRisk = filterRisk === 'all' || risk === filterRisk.toLowerCase();
    const matchesSearch = !searchQuery || 
      (p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) || 
      (p.id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.address && p.address.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesRisk && matchesSearch;
  });

  const getRiskBadge = (level) => {
    switch (level) {
      case 'Critical': return <span className="badge badge-risk-critical">{t('criticalRisk') || 'Critical Risk'}</span>;
      case 'High': return <span className="badge badge-risk-high">{t('highRisk') || 'High Risk'}</span>;
      case 'Moderate': return <span className="badge badge-risk-moderate">{t('moderateRisk') || 'Moderate Risk'}</span>;
      default: return <span className="badge badge-risk-low">{t('lowRisk') || 'Low Risk'}</span>;
    }
  };

  const handleOpenReferralForm = (patient) => {
    const hospName = 'District Memorial Community Hospital';
    const doctorName = 'Dr. Ananya Roy';
    const reason = patient.evaluation?.whyThisResult || 'Elevated chronic risk criteria requiring clinical consultation.';

    const referralObj = {
      status: 'Pending',
      hospitalName: hospName,
      doctorName: doctorName,
      urgency: patient.evaluation?.overallRiskLevel === 'Critical' ? 'Urgent' : 'Normal',
      reason: reason,
      dateGenerated: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    };

    onSaveReferral(patient.id, referralObj);
  };

  return (
    <div className="portal-content-container space-y-6">
      {/* =============================================================
          1. CHW HOME: 5-SECOND "WHAT DO I NEED TO DO TODAY?"
          ============================================================= */}
      {activeTab === 'home' && (
        <div className="space-y-6">
          {/* Header Card: Greeting + Primary Actions */}
          <div className="chw-workflow-header text-white flex justify-between items-center flex-wrap gap-4">
            <div>
              <span className="text-sky-300 text-xs font-semibold uppercase tracking-wider block">{t('appTitle') || 'Frontline Field Dashboard'}</span>
              <h1 className="text-2xl font-bold mt-1 text-white">
                {t('greetingCHW') || 'Good morning'}, {currentUser?.name ? currentUser.name.split(' ')[0] : 'Sunita'}
              </h1>
              <p className="text-xs text-slate-300 mt-1 max-w-xl">
                {t('clinicalSummaryPrefix') || 'Here is your clinical summary for today:'} <strong>{needsAttentionList.length} {t('clinicalSummarySuffix') || 'priority cases need follow-up or referral.'}</strong>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button 
                type="button"
                className="btn btn-secondary text-sm font-semibold flex items-center gap-2"
                onClick={() => setShowAssistantModal(true)}
              >
                <Bot size={16} className="text-sky-600" /> {t('healthAssistantButton') || 'Health Assistant'}
              </button>
              <button 
                className="btn btn-primary btn-lg shadow-md font-bold"
                onClick={() => setShowWizardModal(true)}
              >
                <Plus size={18} /> {t('newScreeningButton') || 'New Patient Screening'}
              </button>
            </div>
          </div>

          {/* Today's Overview: 4 Compact Metrics */}
          <AIClinicalPanel
            task="chw_guidance"
            payload={{ patients }}
            title={t('aiChwCopilotTitle')}
            subtitle={t('aiChwCopilotSub')}
            currentUser={currentUser}
            isOffline={isOffline}
            analysisKey={`chw-home-${patients.length}`}
          />
          <div className="grid-4-col gap-4">
            <div className="metric-box border-l-4 border-l-sky-600">
              <span className="metric-label">{t('assignedPatients') || 'Assigned Patients'}</span>
              <div className="metric-value">{totalPatients}</div>
              <span className="metric-sub">{t('activeCommunityCasesSub') || 'Active community cases'}</span>
            </div>

            <div className="metric-box border-l-4 border-l-rose-600">
              <span className="metric-label">{t('needsAttention') || 'Needs Attention'}</span>
              <div className="metric-value text-rose-700">{needsAttentionList.length}</div>
              <span className="metric-sub">{criticalPatients.length} {t('criticalRisk')} • {highRiskPatients.length} {t('highRisk')}</span>
            </div>

            <div className="metric-box border-l-4 border-l-amber-600">
              <span className="metric-label">{t('followupsDueMetric') || 'Follow-ups Due'}</span>
              <div className="metric-value text-amber-700">{followupsDueList.length}</div>
              <span className="metric-sub">{t('within7DaysSub') || 'Within next 7 days'}</span>
            </div>

            <div className="metric-box border-l-4 border-l-indigo-600">
              <span className="metric-label">{t('pendingReferralCount') || 'Pending Referrals'}</span>
              <div className="metric-value text-indigo-700">{pendingReferralCount}</div>
              <span className="metric-sub">{t('awaitingHospitalReviewSub') || 'Awaiting hospital review'}</span>
            </div>
          </div>

          {/* Core Focus Split: "Needs Attention" & "Today's Follow-ups" */}
          <div className="grid-2-col gap-6">
            {/* Needs Attention Panel */}
            <div className="card-box space-y-4">
              <div className="card-box-header">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <AlertTriangle size={18} className="text-rose-600" /> {t('needsAttention') || 'Needs Immediate Attention'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{t('criticalAndHighSub') || 'High or critical risk patients requiring clinical review'}</p>
                </div>
                <span className="badge badge-risk-critical font-mono">{needsAttentionList.length} {t('flaggedLabel')}</span>
              </div>

              <div className="space-y-2.5">
                {needsAttentionList.length > 0 ? (
                  needsAttentionList.slice(0, 4).map(p => (
                    <div 
                      key={p.id} 
                      className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors flex justify-between items-center cursor-pointer"
                      onClick={() => setShowDetailPatient(p)}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <strong className="text-sm text-slate-900">{p.name}</strong>
                          <span className="text-xs text-slate-400 font-mono">({p.id})</span>
                          {getRiskBadge(p.evaluation?.overallRiskLevel || 'High')}
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {t('bloodPressure')} <strong>{p.systolic}/{p.diastolic}</strong> mmHg • {t('bloodSugar')} <strong>{p.glucose}</strong> mg/dL • {p.address}
                        </p>
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button 
                          className="btn btn-secondary text-xs"
                          onClick={() => setShowDetailPatient(p)}
                        >
                          {t('details') || 'Details'}
                        </button>
                        <button 
                          className="btn btn-primary text-xs"
                          onClick={() => handleOpenReferralForm(p)}
                        >
                          {t('refer') || 'Refer'}
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty-state py-8 text-center text-slate-500 text-xs">
                    <CheckCircle2 size={32} className="text-emerald-500 mx-auto mb-2" />
                    {t('noUrgentCasesToday') || 'No urgent attention cases today. All high-risk patients are managed.'}
                  </div>
                )}
              </div>
            </div>

            {/* Today's Follow-up Schedule & Tools */}
            <div className="space-y-6">
              <div className="card-box space-y-4">
                <div className="card-box-header">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Clock size={18} className="text-sky-600" /> {t('upcomingFollowups') || 'Upcoming Follow-ups'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{t('upcomingRecallsSub') || 'Recalls due based on clinical guidelines'}</p>
                  </div>
                  <span className="badge badge-primary">{followupsDueList.length} {t('dueInLabel') || 'Due'}</span>
                </div>

                <div className="space-y-2.5">
                  {followupsDueList.length > 0 ? (
                    followupsDueList.slice(0, 3).map(p => (
                      <div key={p.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex justify-between items-center">
                        <div>
                          <strong className="text-sm text-slate-900">{p.name}</strong>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {t('dueInLabel') || 'Due in'} <strong>{p.evaluation?.followUpDays || 7} {t('daysSuffix') || 'days'}</strong> • {p.phone}
                          </div>
                        </div>
                        <button 
                          className="btn btn-secondary text-xs"
                          onClick={() => setShowDetailPatient(p)}
                        >
                          {t('details') || 'Start Visit'}
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500 py-4 text-center">{t('noUrgentCasesToday') || 'No follow-ups due today.'}</p>
                  )}
                </div>
              </div>

              {/* Contextual field tool not already exposed by the sidebar */}
              <div>
                <button 
                  className="field-tool-card w-full"
                  onClick={() => setShowMapModal(true)}
                >
                  <Hospital size={20} className="text-indigo-600 mb-1" />
                  <strong className="text-sm text-slate-900">{t('navHospitals') || 'Hospital Bed Map'}</strong>
                  <span className="text-xs text-slate-500">{t('facilityRegistryTitle') || 'Nearest facility emergency routes'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =============================================================
          2. DEDICATED PATIENTS DIRECTORY
          ============================================================= */}
      {activeTab === 'patients' && (
        <div className="card-box space-y-4">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t('navPatients') || 'Patient Directory'}</h2>
              <p className="text-xs text-slate-500">{t('activeCommunityCasesSub') || 'Search and manage electronic health records for community patients.'}</p>
            </div>

            <div className="flex items-center gap-3">
              <div className="search-bar-sm">
                <Search size={14} className="text-slate-400" />
                <input 
                  type="text" 
                  placeholder={t('searchDirectoryPlaceholder') || 'Search name, ID, village...'}
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  className="form-input text-xs"
                />
              </div>

              <select 
                value={filterRisk} 
                onChange={(e) => setFilterRisk(e.target.value)} 
                className="form-input text-xs w-36"
              >
                <option value="all">{t('allRiskLevelsOption') || 'All Risk Levels'}</option>
                <option value="critical">{t('criticalRisk') || 'Critical Risk'}</option>
                <option value="high">{t('highRisk') || 'High Risk'}</option>
                <option value="moderate">{t('moderateRisk') || 'Moderate Risk'}</option>
                <option value="low">{t('lowRisk') || 'Low Risk'}</option>
              </select>

              <button 
                className="btn btn-primary text-xs"
                onClick={() => { setSelectedPatientForEdit(null); setShowRegisterModal(true); }}
              >
                <UserPlus size={14} /> {t('registerPatientBtn')}
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>{t('colPatientNameId')}</th>
                  <th>{t('colAgeGender')}</th>
                  <th>{t('colClinicalRisk')}</th>
                  <th>{t('colLastScreening')}</th>
                  <th>{t('colNextFollowup')}</th>
                  <th style={{ textAlign: 'right' }}>{t('colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatients.length > 0 ? (
                  filteredPatients.map(p => {
                    const evalData = p.evaluation || {};
                    const risk = evalData.overallRiskLevel || evalData.overall?.riskLevel || 'Low';
                    const followDays = evalData.followUpDays || evalData.overall?.followUpDays || 30;

                    return (
                      <tr 
                        key={p.id}
                        onClick={() => setShowDetailPatient(p)}
                        className="cursor-pointer"
                      >
                        <td>
                          <div className="flex items-center gap-3">
                            <div className="patient-avatar-sm">{(p.name || 'P').charAt(0)}</div>
                            <div>
                              <strong className="text-sm text-slate-900 hover:text-sky-600 block">{p.name}</strong>
                              <span className="text-xs text-slate-400 font-mono">ID: {p.id} • {p.phone}</span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <span className="text-xs text-slate-700">{p.age} {t('yrsLabel')}</span>
                          <span className="text-xs text-slate-400 block uppercase">{p.gender}</span>
                        </td>

                        <td>
                          {getRiskBadge(risk)}
                        </td>

                        <td>
                          <div className="text-xs font-semibold text-slate-800">
                            {p.systolic}/{p.diastolic} mmHg
                          </div>
                          <div className="text-xs text-slate-500">
                            {p.glucose} mg/dL
                          </div>
                        </td>

                        <td>
                          <span className="text-xs text-slate-700 font-medium">{t('inDaysPrefix')} {followDays} {t('daysSuffix')}</span>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              className="btn btn-primary text-xs"
                              onClick={(e) => { e.stopPropagation(); setDetailInitialTab('ai'); setShowDetailPatient(p); }}
                            >
                              <Sparkles size={13} aria-hidden="true" /> {t('aiAnalyzePatientBtn')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary text-xs"
                              onClick={(e) => { e.stopPropagation(); setDetailInitialTab('overview'); setShowDetailPatient(p); }}
                            >
                              {t('details')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-400 text-xs">
                      {t('noPatientsFound')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'screening' && (
        <section className="card-box space-y-4" aria-labelledby="screening-heading">
          <div className="card-box-header">
            <div>
              <h2 id="screening-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><BrainCircuit size={19} className="text-sky-600" /> {t('guidedScreeningTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('guidedScreeningDesc')}</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setShowWizardModal(true)}><Plus size={16} /> {t('startNewScreeningBtn')}</button>
          </div>
          <div className="grid-3-col gap-4">
            {patients.slice(0, 6).map((patient) => (
              <article key={patient.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex justify-between items-start gap-3">
                  <div><strong className="text-sm text-slate-900 block">{patient.name}</strong><span className="text-xs text-slate-500">{patient.id} · {patient.age} {t('yearsLabel')}</span></div>
                  {getRiskBadge(patient.evaluation?.overallRiskLevel || 'Low')}
                </div>
                <button type="button" className="btn btn-secondary text-xs w-full" onClick={() => setShowDecisionSupportPatient(patient)}>{t('reviewAssessmentBtn')}</button>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'counselling' && (
        <section className="card-box space-y-4" aria-labelledby="counselling-heading">
          <div className="card-box-header">
            <div>
              <h2 id="counselling-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><BookOpen size={19} className="text-emerald-600" /> {t('navCounselling')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('counsellingDesc')}</p>
            </div>
            <span className="badge badge-primary">{patients.length} {t('eligiblePatientsSuffix')}</span>
          </div>
          <div className="grid-3-col gap-4">
            {patients.map((patient) => (
              <article key={patient.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <strong className="text-sm text-slate-900 block">{patient.name}</strong>
                <span className="text-xs text-slate-500 block mt-1">{patient.id} · {patient.address}</span>
                <button type="button" className="btn btn-primary text-xs w-full mt-4" onClick={() => setShowCounsellingPatient(patient)}>{t('beginCounsellingBtn')}</button>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'medications' && (
        <section className="card-box space-y-4" aria-labelledby="medications-heading">
          <div className="card-box-header">
            <div>
              <h2 id="medications-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><Pill size={19} className="text-indigo-600" /> {t('medTrackingTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('medTrackingDesc')}</p>
            </div>
          </div>
          <div className="grid-3-col gap-4">
            {patients.map((patient) => (
              <article key={patient.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex justify-between items-start gap-3"><div><strong className="text-sm text-slate-900 block">{patient.name}</strong><span className="text-xs text-slate-500">{(patient.medicines || []).length} {t('activeMedsSuffix')}</span></div>{getRiskBadge(patient.evaluation?.overallRiskLevel || 'Low')}</div>
                <button type="button" className="btn btn-secondary text-xs w-full" onClick={() => setShowMedicationPatient(patient)}>{t('openMedTrackerBtn')}</button>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'offline' && (
        <section className="card-box space-y-4" aria-labelledby="offline-heading">
          <div className="card-box-header">
            <div>
              <h2 id="offline-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><WifiOff size={19} className="text-amber-600" /> {t('offlineDataTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('offlineDataDesc')}</p>
            </div>
            <span className={`badge ${isOffline ? 'badge-risk-high' : 'badge-risk-low'}`}>{isOffline ? t('offlineMode') : t('cloudConnected')}</span>
          </div>
          <div className="grid-3-col gap-4">
            <div className="metric-box"><span className="metric-label">{t('queuedRecordsLabel')}</span><div className="metric-value">{offlineQueue.length}</div><span className="metric-sub">{t('waitingUploadSub')}</span></div>
            <div className="metric-box"><span className="metric-label">{t('syncEventsLabel')}</span><div className="metric-value">{syncLogs.length}</div><span className="metric-sub">{t('recordedDeviceSub')}</span></div>
            <div className="metric-box"><span className="metric-label">{t('connectionLabel')}</span><div className="metric-value text-base">{isOffline ? t('localOnly') : t('synchronizedLabel')}</div><span className="metric-sub">{t('patientDataAvailableSub')}</span></div>
          </div>
          <div className="flex gap-3 flex-wrap">
            <button type="button" className="btn btn-secondary" onClick={toggleOffline}>{isOffline ? t('restoreCloudBtn') : t('simulateOfflineBtn')}</button>
            <button type="button" className="btn btn-primary" onClick={() => setShowSyncModal(true)}>{t('openSyncManagerBtn')}</button>
          </div>
        </section>
      )}

      {/* =============================================================
          3. FOLLOW-UPS TAB
          ============================================================= */}
      {activeTab === 'followups' && (
        <div className="card-box space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t('navFollowups')}</h2>
            <p className="text-xs text-slate-500">{t('followupTimelineDesc')}</p>
          </div>

          <div className="grid-3-col gap-4">
            {patients.map(p => {
              const days = p.evaluation?.followUpDays || p.evaluation?.overall?.followUpDays || 30;
              const risk = p.evaluation?.overallRiskLevel || 'Low';
              return (
                <div key={p.id} className="card-box p-4 border border-slate-200 bg-slate-50 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <strong className="text-sm text-slate-900">{p.name}</strong>
                      {getRiskBadge(risk)}
                    </div>
                    <p className="text-xs text-slate-500">{p.phone} • {p.address}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between items-center">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Clock size={14} className="text-sky-600" /> {t('dueInLabel')} {days} {t('daysSuffix')}
                    </span>
                    <button className="btn btn-primary text-xs" onClick={() => setShowDetailPatient(p)}>
                      {t('startVisitBtn')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =============================================================
          4. HOSPITAL REFERRALS TAB
          ============================================================= */}
      {activeTab === 'referrals' && (
        <div className="card-box space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t('hospitalReferralPipelineTitle')}</h2>
              <p className="text-xs text-slate-500">{t('hospitalReferralPipelineDesc')}</p>
            </div>
            <button className="btn btn-secondary text-xs" onClick={() => setShowMapModal(true)}>
              <MapPin size={14} /> {t('navHospitals')}
            </button>
          </div>

          <div className="grid-2-col gap-4">
            {patients.filter(p => p.referral).map(p => (
              <div key={p.id} className="card-box p-4 border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">{p.name} ({p.id})</h4>
                    <p className="text-xs text-slate-500 mt-0.5">{t('facilityLabel')} <strong>{p.referral?.hospitalName}</strong></p>
                  </div>
                  <span className={`badge ${p.referral?.status === 'Approved' ? 'badge-risk-low' : 'badge-risk-moderate'}`}>
                    {p.referral?.status}
                  </span>
                </div>

                <div className="p-3 bg-white rounded border border-slate-200 text-xs text-slate-700">
                  <strong>{t('referralReasonLabel')}</strong> {p.referral?.reason}
                </div>

                <div className="flex justify-between items-center text-xs text-slate-500 pt-1">
                  <span>{t('generatedLabel')} {p.referral?.dateGenerated}</span>
                  <button className="btn btn-secondary text-xs" onClick={() => setShowDetailPatient(p)}>
                    {t('details')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALS & DRAWERS */}
      {showRegisterModal && (
        <PatientRegistrationModal 
          onClose={() => setShowRegisterModal(false)}
          onSavePatient={onSavePatient}
          initialData={selectedPatientForEdit}
          currentUser={currentUser}
        />
      )}

      {showWizardModal && (
        <GuidedScreeningWizard 
          patients={patients}
          onSavePatient={onSavePatient}
          onOpenCounselling={(p) => { setShowWizardModal(false); setShowCounsellingPatient(p); }}
          onOpenReferral={(p) => { setShowWizardModal(false); handleOpenReferralForm(p); }}
          onClose={() => setShowWizardModal(false)}
          currentUser={currentUser}
        />
      )}

      {showDetailPatient && (
        <PatientDetailModal 
          patient={showDetailPatient}
          initialTab={detailInitialTab}
          currentUser={currentUser}
          isOffline={isOffline}
          onClose={() => { setShowDetailPatient(null); setDetailInitialTab('overview'); }}

          onOpenDecisionSupport={(p) => { setShowDetailPatient(null); setShowDecisionSupportPatient(p); }}
          onOpenCounselling={(p) => { setShowDetailPatient(null); setShowCounsellingPatient(p); }}
          onOpenReferral={(p) => { setShowDetailPatient(null); handleOpenReferralForm(p); }}
          onOpenMedicationModal={(p) => { setShowDetailPatient(null); setShowMedicationPatient(p); }}
          onDeletePatient={(id) => { onDeletePatient(id); setShowDetailPatient(null); }}
          onAddReport={onAddReport}
          userRole={userRole}
        />
      )}

      {showDecisionSupportPatient && (
        <ClinicalDecisionSupportModal
          patient={showDecisionSupportPatient}
          onClose={() => setShowDecisionSupportPatient(null)}
          onOpenReferral={(p) => { setShowDecisionSupportPatient(null); handleOpenReferralForm(p); }}
        />
      )}

      {showCounsellingPatient && (
        <ThinkLetsCounsellingModal 
          patient={showCounsellingPatient}
          onClose={() => setShowCounsellingPatient(null)}
          onSaveCounsellingSession={onSaveCounsellingSession}
        />
      )}

      {showMedicationPatient && (
        <MedicationTrackerModal 
          patient={showMedicationPatient}
          onClose={() => setShowMedicationPatient(null)}
          onUpdatePatientMedicines={onUpdatePatientMedicines}
        />
      )}

      {showSyncModal && (
        <OfflineSyncQueueModal 
          onClose={() => setShowSyncModal(false)}
          offlineQueue={offlineQueue}
          syncLogs={syncLogs}
          onSyncOfflineData={onSyncOfflineData}
          patients={patients}
          onRestoreBackup={onRestoreBackup}
        />
      )}

      {showMapModal && (
        <NearbyHospitalsMap 
          onClose={() => setShowMapModal(false)}
          onSelectHospitalForReferral={() => {
            setShowMapModal(false);
          }}
        />
      )}

      {showAssistantModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: '640px', width: '95%', padding: 0, overflow: 'hidden' }}>
            <HealthAssistantChat 
              currentUser={currentUser} 
              patientContext={showDetailPatient || patients[0]} 
            />
            <div style={{ padding: '8px 16px', display: 'flex', justifyContent: 'flex-end', background: 'var(--surface-muted)' }}>
              <button 
                type="button" 
                className="btn btn-secondary text-xs" 
                onClick={() => setShowAssistantModal(false)}
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
