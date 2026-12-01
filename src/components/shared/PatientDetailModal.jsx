import { useState, useEffect } from 'react';
import { 
  X, 
  Pill, 
  Hospital, 
  BookOpen, 
  BrainCircuit,
  Printer,
  Trash2,
  Activity,
  TrendingDown,
  TrendingUp,
  Clock
} from 'lucide-react';
import { exportPatientSummaryPDF } from '../../utils/pdfExport';
import { fetchPatientVisitHistory } from '../../lib/db';
import { useLanguage } from './LanguageContext';
import { formatLocalizedDate } from '../../utils/localeFormat';
import AIClinicalPanel from './AIClinicalPanel';

export default function PatientDetailModal({
  patient,
  onClose,
  onOpenDecisionSupport,
  onOpenCounselling,
  onOpenReferral,
  onOpenMedicationModal,
  onDeletePatient,
  onAddReport,
  userRole,
  currentUser = null,
  isOffline = false,
  initialTab = 'overview'
}) {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState(initialTab); // overview | ai | vitals | medications | counselling | referrals | reports
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [visitHistory, setVisitHistory] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(false);

  useEffect(() => {
    if (!patient?.id) return;
    let isMounted = true;
    fetchPatientVisitHistory(patient.id)
      .then(visits => {
        if (isMounted) {
          setVisitHistory(Array.isArray(visits) ? visits : []);
        }
      })
      .catch(err => console.error('Failed to load visit history:', err))
      .finally(() => {
        if (isMounted) setLoadingVisits(false);
      });
    return () => { isMounted = false; };
  }, [patient?.id]);

  if (!patient) return null;

  const evalData = patient.evaluation || {};
  const overallRisk = evalData.overallRiskLevel || evalData.overall?.riskLevel || 'Low';

  const getRiskBadge = (level) => {
    switch (level) {
      case 'Critical': return <span className="badge badge-risk-critical">{t('risk_critical')}</span>;
      case 'High': return <span className="badge badge-risk-high">{t('risk_high')}</span>;
      case 'Moderate': return <span className="badge badge-risk-moderate">{t('risk_moderate')}</span>;
      default: return <span className="badge badge-risk-low">{t('risk_low')}</span>;
    }
  };

  const handleUploadReport = (e) => {
    e.preventDefault();
    if (!reportTitle.trim()) return;
    
    const newRep = {
      id: 'REP-' + Math.floor(100 + Math.random() * 900),
      title: reportTitle,
      date: new Date().toISOString().split('T')[0],
      fileType: 'pdf',
      summary: reportSummary || t('pdDefaultReportSummary')
    };
    onAddReport(patient.id, newRep);
    setReportTitle('');
    setReportSummary('');
    setShowUploadForm(false);
  };

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="patient-detail-title">
        {/* Drawer Header */}
        <div className="drawer-header">
          <div className="flex items-center gap-3">
            <div className="patient-avatar-sm" style={{ width: 44, height: 44, fontSize: '1.2rem' }}>
              {(patient.name || 'P').charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="patient-detail-title" className="text-lg font-bold text-slate-900">{patient.name}</h2>
                <span className="badge badge-primary font-mono text-2xs">{t('pdIdPrefix')}: {patient.id}</span>
                {getRiskBadge(overallRisk)}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {patient.age} {t('yrsLabel')} • {t(`gender${(patient.gender || 'other').charAt(0).toUpperCase() + (patient.gender || 'other').slice(1)}`) || patient.gender} • {t('pdSectorLabel')}: {patient.address} • {t('pdContactLabel')}: {patient.phone}
              </p>
            </div>
          </div>
          <button type="button" className="btn-icon-xs" onClick={onClose} aria-label={t('pdCloseAria')}><X size={16} /></button>
        </div>

        {/* Action Toolbar */}
        <div className="flex gap-2 p-3 px-6 bg-slate-50 border-b border-slate-200 overflow-x-auto">
          {userRole === 'chw' && <button type="button" className="btn btn-primary text-xs" onClick={() => onOpenDecisionSupport(patient)}>
            <BrainCircuit size={14} /> {t('pdRunScreeningBtn')}
          </button>}
          {userRole === 'chw' && <button type="button" className="btn btn-secondary text-xs" onClick={() => onOpenCounselling(patient)}>
            <BookOpen size={14} /> {t('pdCounsellingBtn')}
          </button>}
          {userRole === 'chw' && <button type="button" className="btn btn-secondary text-xs" onClick={() => onOpenReferral(patient)}>
            <Hospital size={14} /> {t('pdReferBtn')}
          </button>}
          {(userRole === 'chw' || userRole === 'doctor') && <button type="button" className="btn btn-secondary text-xs" onClick={() => onOpenMedicationModal(patient)}>
            <Pill size={14} /> {t('pdMedicinesBtn')}
          </button>}
          <button type="button" className="btn btn-secondary text-xs" onClick={() => exportPatientSummaryPDF(patient, t, language)}>
            <Printer size={14} /> {t('pdPdfPassportBtn')}
          </button>
          {userRole === 'chw' && <button type="button" className="btn btn-danger-outline text-xs ml-auto" onClick={() => onDeletePatient(patient.id)}>
            <Trash2 size={14} /> {t('deleteBtn')}
          </button>}
        </div>

        {/* Drawer Tabs */}
        <div className="drawer-tabs">
          <button 
            type="button"
            className={`drawer-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            {t('pdTabOverview')}
          </button>
          <button
            type="button"
            className={`drawer-tab-btn ${activeTab === 'ai' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai')}
          >
            {t('aiPatientTab')}
          </button>
          <button 
            type="button"
            className={`drawer-tab-btn ${activeTab === 'vitals' ? 'active' : ''}`}
            onClick={() => setActiveTab('vitals')}
          >
            {t('pdTabVitals')}
          </button>
          <button 
            type="button"
            className={`drawer-tab-btn ${activeTab === 'medications' ? 'active' : ''}`}
            onClick={() => setActiveTab('medications')}
          >
            {t('pdTabMedications')} ({patient.medicines?.length || 0})
          </button>
          <button 
            type="button"
            className={`drawer-tab-btn ${activeTab === 'counselling' ? 'active' : ''}`}
            onClick={() => setActiveTab('counselling')}
          >
            {t('pdTabCounselling')}
          </button>
          <button 
            type="button"
            className={`drawer-tab-btn ${activeTab === 'referrals' ? 'active' : ''}`}
            onClick={() => setActiveTab('referrals')}
          >
            {t('pdTabReferrals')}
          </button>
        </div>

        {/* Drawer Content Body */}
        <div className="drawer-content space-y-4">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid-3-col gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-sky-50/50">
                  <span className="text-2xs font-bold text-sky-700 uppercase tracking-wider block">{t('pdBloodPressure')}</span>
                  <div className="text-xl font-bold text-sky-950 mt-0.5">{patient.systolic}/{patient.diastolic} <span className="text-xs font-normal text-slate-500">mmHg</span></div>
                  <span className="text-2xs text-slate-600 block mt-0.5 font-medium">{evalData.hypertension?.category || t('pdStage2Htn')}</span>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-amber-50/50">
                  <span className="text-2xs font-bold text-amber-700 uppercase tracking-wider block">{t('pdBloodSugar')}</span>
                  <div className="text-xl font-bold text-amber-950 mt-0.5">{patient.glucose} <span className="text-xs font-normal text-slate-500">mg/dL</span></div>
                  <span className="text-2xs text-slate-600 block mt-0.5 font-medium">{patient.glucoseType || t('glucoseRandomShort')} {t('pdReadingSuffix')}</span>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-emerald-50/50">
                  <span className="text-2xs font-bold text-emerald-700 uppercase tracking-wider block">{t('bmiLabel')}</span>
                  <div className="text-xl font-bold text-emerald-950 mt-0.5">{patient.bmi} <span className="text-xs font-normal text-slate-500">kg/m²</span></div>
                  <span className="text-2xs text-slate-600 block mt-0.5 font-medium">{patient.weight || 65} kg • {patient.height || 160} cm</span>
                </div>
              </div>

              {/* Presenting Symptoms */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <strong className="text-xs text-slate-900 block">{t('pdReportedSymptoms')}</strong>
                <div className="flex flex-wrap gap-1.5">
                  {patient.symptoms && patient.symptoms.length > 0 ? (
                    patient.symptoms.map(s => (
                      <span key={s} className="tag-pill text-xs">
                        {s.replace(/_/g, ' ')}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">{t('pdNoSymptoms')}</span>
                  )}
                </div>
              </div>

              {/* Clinical Assessment Summary */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex justify-between items-center">
                  <strong className="text-xs text-slate-900 flex items-center gap-1.5">
                    <BrainCircuit size={16} className="text-sky-600" /> {t('pdRiskSummaryTitle')}
                  </strong>
                  <span className="badge badge-neutral text-2xs font-mono">{t('testLabConfidence')}: {evalData.confidenceScore || 95}%</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {evalData.whyThisResult || t('pdDefaultWhyResult')}
                </p>
                <div className="text-2xs text-slate-500 pt-1">
                  {t('pdRecommendedRecall')}: <strong>{evalData.followUpDays || 30} {t('daysLabel')}</strong>
                </div>
              </div>
              <AIClinicalPanel
                task="patient_record"
                payload={{ patient, visitHistory }}
                title={t('aiPatientTab')}
                currentUser={currentUser}
                isOffline={isOffline}
                compact={true}
                allowFollowUp={false}
                analysisKey={`pd-ov-${patient.id}-${visitHistory.length}`}
              />
            </div>
          )}

          {/* AI ANALYSIS TAB */}
          {activeTab === 'ai' && (
            <AIClinicalPanel
              task="patient_record"
              payload={{ patient, visitHistory }}
              title={t('aiPatientTab')}
              subtitle={t('aiCopilotSubtitle')}
              currentUser={currentUser}
              isOffline={isOffline}
              analysisKey={`pd-full-${patient.id}-${visitHistory.length}`}
            />
          )}

          {/* TAB 2: VITALS & LONGITUDINAL TRENDS */}
          {activeTab === 'vitals' && (
            <div className="space-y-4">
              {/* Longitudinal Trend Header & Timeline */}
              <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/60 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Activity size={18} className="text-sky-700" />
                    <div>
                      <strong className="text-xs text-sky-950 block">{t('pdLongitudinalTitle')}</strong>
                      <span className="text-3xs text-slate-500">{t('pdLongitudinalSub')}</span>
                    </div>
                  </div>
                  <span className="badge badge-primary text-3xs">
                    {loadingVisits ? t('loadingLabel') : t('pdRecordedEncounters').replace('{count}', visitHistory.length)}
                  </span>
                </div>

                {visitHistory.length > 0 ? (
                  <div className="space-y-2 mt-2">
                    {visitHistory.map((v, i) => {
                      const prev = visitHistory[i + 1];
                      const bpDelta = prev ? v.systolic - prev.systolic : 0;
                      const glucDelta = prev ? Math.round(v.glucose - prev.glucose) : 0;

                      return (
                        <div key={v.id || i} className="p-3 rounded-lg border border-slate-200 bg-white flex justify-between items-center flex-wrap gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <Clock size={14} className="text-slate-400" />
                            <div>
                              <strong className="text-slate-900 block">
                                {formatLocalizedDate(v.visit_date || v.created_at, language)}
                              </strong>
                              <span className="text-3xs text-slate-500">{t('pdScreenedBy')} {v.chw_id || t('fieldChwDefault')}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <span className="text-2xs text-slate-400 uppercase tracking-wider block">{t('pdBpReading')}</span>
                              <strong className="text-xs font-mono text-slate-900">{v.systolic}/{v.diastolic} mmHg</strong>
                              {prev && (
                                <span className={`text-3xs flex items-center justify-end gap-0.5 ${bpDelta <= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  {bpDelta <= 0 ? <TrendingDown size={10} /> : <TrendingUp size={10} />}
                                  {Math.abs(bpDelta)} mmHg
                                </span>
                              )}
                            </div>

                            <div className="text-right">
                              <span className="text-2xs text-slate-400 uppercase tracking-wider block">{t('pdBloodSugar')}</span>
                              <strong className="text-xs font-mono text-slate-900">{v.glucose} mg/dL</strong>
                              {prev && (
                                <span className={`text-3xs flex items-center justify-end gap-0.5 ${glucDelta <= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  {glucDelta <= 0 ? <TrendingDown size={10} /> : <TrendingUp size={10} />}
                                  {Math.abs(glucDelta)} mg/dL
                                </span>
                              )}
                            </div>

                            <div className="text-right">
                              <span className="text-2xs text-slate-400 uppercase tracking-wider block">{t('pdClassification')}</span>
                              {getRiskBadge(v.risk_level || 'Moderate')}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 bg-white rounded-lg border border-slate-200 text-center text-xs text-slate-500">
                    {t('pdBaselineActive')}
                  </div>
                )}
              </div>

              <div className="grid-2-col gap-3">
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <strong className="text-xs text-rose-700 block">
                    {t('pdHtnFactorsTitle').replace('{score}', evalData.hypertension?.riskScore || 0)}:
                  </strong>
                  <ul className="list-disc pl-4 text-slate-600 space-y-1 text-2xs">
                    {evalData.hypertension?.explanations?.map((exp, i) => (
                      <li key={i}><strong>{exp.feature}</strong> ({exp.impact}): {exp.detail}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <strong className="text-xs text-amber-700 block">
                    {t('pdDiabetesFactorsTitle').replace('{score}', evalData.diabetes?.riskScore || 0)}:
                  </strong>
                  <ul className="list-disc pl-4 text-slate-600 space-y-1 text-2xs">
                    {evalData.diabetes?.explanations?.map((exp, i) => (
                      <li key={i}><strong>{exp.feature}</strong> ({exp.impact}): {exp.detail}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MEDICATIONS */}
          {activeTab === 'medications' && (
            <div className="space-y-3">
              {patient.medicines && patient.medicines.length > 0 ? (
                patient.medicines.map((med, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex justify-between items-center">
                    <div>
                      <strong className="text-sm text-slate-900 block">{med.name} ({med.dosage})</strong>
                      <span className="text-xs text-slate-500">{med.frequency} • {t('pdTimeLabel')}: {med.time}</span>
                    </div>
                    <span className={`badge ${med.takenToday ? 'badge-risk-low' : 'badge-neutral'} text-xs`}>
                      {med.takenToday ? t('pdTakenToday') : t('pdPendingBadge')}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">{t('pdNoMeds')}</p>
              )}
            </div>
          )}

          {/* TAB 4: COUNSELLING */}
          {activeTab === 'counselling' && (
            <div className="space-y-3">
              {patient.counsellingHistory && patient.counsellingHistory.length > 0 ? (
                patient.counsellingHistory.map((sess, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1 text-xs">
                    <div className="flex justify-between items-center">
                      <strong className="text-slate-900">{sess.topic}</strong>
                      <span className="text-2xs text-slate-400">{sess.date}</span>
                    </div>
                    <p className="text-slate-600">{sess.notes}</p>
                  </div>
                ))
              ) : (
                <div className="text-center py-6">
                  <p className="text-xs text-slate-400 mb-3">{t('pdNoCounselling')}</p>
                  <button type="button" className="btn btn-primary text-xs" onClick={() => onOpenCounselling(patient)}>
                    {t('pdConductSessionBtn')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: REFERRALS & REPORTS */}
          {activeTab === 'referrals' && (
            <div className="space-y-4">
              {patient.referral ? (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <strong className="text-slate-900">{patient.referral.hospitalName}</strong>
                    <span className={`badge ${patient.referral.status === 'Approved' ? 'badge-risk-low' : 'badge-risk-moderate'}`}>
                      {patient.referral.status}
                    </span>
                  </div>
                  <p className="text-slate-600"><strong>{t('pdReasonLabel')}:</strong> {patient.referral.reason}</p>
                  {patient.referral.notes && (
                    <p className="p-2.5 rounded bg-white border border-slate-200 text-slate-700">
                      <strong>{t('pdDoctorNotesLabel')}:</strong> {patient.referral.notes}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-4 text-center">{t('pdNoReferrals')}</p>
              )}

              {/* Upload Report Section */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-xs font-bold text-slate-900">{t('pdReportsTitle')}</h4>
                  <button type="button" className="btn btn-secondary text-xs" onClick={() => setShowUploadForm(!showUploadForm)}>
                    + {t('pdUploadReportBtn')}
                  </button>
                </div>

                {showUploadForm && (
                  <form onSubmit={handleUploadReport} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 mb-3">
                    <div className="form-group">
                      <label className="form-label">{t('pdReportTitleLabel')}</label>
                      <input type="text" value={reportTitle} onChange={(e) => setReportTitle(e.target.value)} className="form-input text-xs" placeholder={t('pdReportTitlePlaceholder')} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">{t('pdReportSummaryLabel')}</label>
                      <input type="text" value={reportSummary} onChange={(e) => setReportSummary(e.target.value)} className="form-input text-xs" placeholder={t('pdReportSummaryPlaceholder')} />
                    </div>
                    <button type="submit" className="btn btn-primary text-xs">{t('pdSaveReportBtn')}</button>
                  </form>
                )}

                <div className="space-y-2">
                  {patient.reports && patient.reports.length > 0 ? (
                    patient.reports.map((rep, idx) => (
                      <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-white flex justify-between items-center text-xs">
                        <div>
                          <strong className="text-slate-900 block">{rep.title}</strong>
                          <span className="text-2xs text-slate-500">{rep.summary}</span>
                        </div>
                        <span className="text-2xs text-slate-400">{rep.date}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-2xs text-slate-400">{t('pdNoExternalReports')}</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
