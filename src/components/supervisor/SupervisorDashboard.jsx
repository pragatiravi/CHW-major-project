import { useState, useEffect } from 'react';
import { 
  Users, 
  BarChart2, 
  FileText, 
  Hospital, 
  Download, 
  Printer, 
  CheckCircle2,
  BrainCircuit,
  Search,
  UserCheck,
  UserX,
  Ban,
  Shield
} from 'lucide-react';
import AnalyticsCharts from './AnalyticsCharts';
import { escapeHTML, exportToCSV, printPDFReport } from '../../utils/pdfExport';
import { useToast } from '../shared/ToastContainer';
import PatientDetailModal from '../shared/PatientDetailModal';
import { fetchAllProfiles, updateProfileRoleAndStatus } from '../../lib/db/profiles';
import { useLanguage } from '../shared/LanguageContext';
import AIClinicalPanel from '../shared/AIClinicalPanel';

export default function SupervisorDashboard({ 
  patients = [], 
  chwList = [], 
  syncLogs = [], 
  activeSection = 'overview',
  currentUser = null,
  isOffline = false
}) {
  const { t } = useLanguage();
  const { toastSuccess, toastError } = useToast();
  const activeTab = activeSection || 'overview';
  const [chartView, setChartView] = useState('risk'); // 'risk' | 'prevalence' | 'age'
  const [filterRisk, setFilterRisk] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [inspectedPatient, setInspectedPatient] = useState(null);
  const [staffProfiles, setStaffProfiles] = useState([]);

  useEffect(() => {
    let active = true;
    fetchAllProfiles()
      .then(data => {
        if (active && Array.isArray(data)) {
          // Filter to CHWs and field staff
          setStaffProfiles(data.filter(p => p.role === 'chw' || p.role === 'doctor'));
        }
      })
      .catch(err => console.warn('Could not fetch staff profiles:', err));
    return () => { active = false; };
  }, [activeTab]);

  const handleUpdateStaffStatus = async (profileId, newStatus) => {
    const target = staffProfiles.find(p => p.id === profileId);
    if (!target) return;
    try {
      await updateProfileRoleAndStatus(profileId, target.role, newStatus);
      setStaffProfiles(prev => prev.map(p => p.id === profileId ? { ...p, status: newStatus } : p));
      toastSuccess(t('adminStatusUpdated').replace('{name}', target.full_name || t('adminStaffUser')).replace('{status}', t(`status_${newStatus}`) || newStatus));
    } catch (err) {
      toastError(t('adminStatusUpdateFailed').replace('{msg}', err.message || t('adminOpFailed')));
    }
  };

  const criticalCount = patients.filter(p => (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel) === 'Critical').length;
  const highCount = patients.filter(p => (p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel) === 'High').length;
  const pendingReferralCount = patients.filter(p => p.referral && p.referral.status === 'Pending').length;

  const filteredPatients = patients.filter(p => {
    const risk = p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel || 'Low';
    const matchesRisk = filterRisk === 'all' || risk.toLowerCase() === filterRisk.toLowerCase();
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.id.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesRisk && matchesSearch;
  });

  const handleDownloadCSVReport = () => {
    const reportData = patients.map(p => ({
      ID: p.id,
      Name: p.name,
      Age: p.age,
      Gender: p.gender,
      Systolic_BP: p.systolic,
      Diastolic_BP: p.diastolic,
      Glucose_mgdL: p.glucose,
      BMI: p.bmi,
      Risk_Level: p.evaluation?.overallRiskLevel || p.evaluation?.overall?.riskLevel || 'Low',
      Referral_Required: p.evaluation?.requiresReferral ? 'Yes' : 'No',
      Referral_Status: p.referral?.status || 'N/A',
      Assigned_CHW: p.assignedCHW || 'Field CHW'
    }));

    exportToCSV(reportData, `Supervisor_Population_Report_${new Date().toISOString().split('T')[0]}.csv`);
    toastSuccess(t('supCsvGenerated'));
  };

  const handlePrintPDF = () => {
    const safe = (value) => escapeHTML(value);
    const tableRows = filteredPatients.map(p => `
      <tr>
        <td><strong>${safe(p.id)}</strong></td>
        <td>${safe(p.name)}</td>
        <td>${safe(p.age)} ${safe(t('yrsLabel'))} (${safe(p.gender)})</td>
        <td>${safe(p.systolic)}/${safe(p.diastolic)} mmHg</td>
        <td>${safe(p.glucose)} mg/dL</td>
        <td><span class="badge badge-${safe((p.evaluation?.overallRiskLevel || 'Low').toLowerCase())}">${safe(t(`risk_${(p.evaluation?.overallRiskLevel || 'Low').toLowerCase()}`) || p.evaluation?.overallRiskLevel || 'Low')}</span></td>
        <td>${safe(p.referral?.status || t('noneLabel'))}</td>
        <td>${safe(p.assignedCHW || t('fieldChwDefault'))}</td>
      </tr>
    `).join('');

    const htmlContent = `
      <h3>${safe(t('supReportTitle'))}</h3>
      <p>${safe(t('supTotalFiltered'))}: <strong>${filteredPatients.length}</strong> | ${safe(t('supHighCriticalCases'))}: <strong>${criticalCount + highCount}</strong></p>
      <table>
        <thead>
          <tr>
            <th>${safe(t('supColPatientId'))}</th>
            <th>${safe(t('supColName'))}</th>
            <th>${safe(t('supColAgeGender'))}</th>
            <th>${safe(t('supColBp'))}</th>
            <th>${safe(t('supColGlucose'))}</th>
            <th>${safe(t('supColRiskLevel'))}</th>
            <th>${safe(t('supColReferralStatus'))}</th>
            <th>${safe(t('supColAssignedChw'))}</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    `;

    printPDFReport(t('populationRiskAnalyticsTitle'), htmlContent, t);
    toastSuccess(t('printableReportOpened'));
  };

  return (
    <div className="portal-content-container space-y-6">
      {/* Top Banner */}
      <div className="card-box bg-white p-5 flex justify-between items-center flex-wrap gap-4 border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <BarChart2 size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {activeTab === 'analytics' ? (t('populationRiskAnalyticsTitle') || 'Population Health Analytics') : activeTab === 'chws' ? (t('chwFieldCoverageTitle') || 'CHW Field Activity') : activeTab === 'reports' ? (t('downloadConsolidatedReport') || 'Program Reports') : (t('roleSupervisor') || 'Health Program Supervisor Dashboard')}
            </h1>
            <p className="text-xs text-slate-500">{t('populationRiskAnalyticsTitle') || 'Population health, field operations, referral oversight, and auditable reporting'}</p>
          </div>
        </div>

        {activeTab === 'reports' && (
          <div className="flex gap-2">
            <button className="btn btn-secondary text-xs flex items-center gap-1.5" onClick={handlePrintPDF}>
              <Printer size={14} /> {t('printPDF') || 'Print Summary'}
            </button>
            <button className="btn btn-primary text-xs flex items-center gap-1.5" onClick={handleDownloadCSVReport}>
              <Download size={14} /> {t('exportCSV') || 'Export CSV Audit'}
            </button>
          </div>
        )}
      </div>

      {/* Top 4 Core Metrics */}
      {activeTab === 'overview' && (
      <div className="grid-4-col gap-4">
        <div className="metric-box border-l-4 border-l-amber-600">
          <span className="metric-label">{t('assignedPatients') || 'Registered Population'}</span>
          <div className="metric-value">{patients.length}</div>
          <span className="metric-sub">{t('activeCommunityCasesSub') || 'Active community cohort'}</span>
        </div>

        <div className="metric-box border-l-4 border-l-sky-600">
          <span className="metric-label">{t('roleCHW') || 'Active Field CHWs'}</span>
          <div className="metric-value text-sky-700">{chwList.length}</div>
          <span className="metric-sub">{t('chwFieldCoverageTitle') || 'Frontline field agents'}</span>
        </div>

        <div className="metric-box border-l-4 border-l-rose-600">
          <span className="metric-label">{t('criticalRisk')} / {t('highRisk')}</span>
          <div className="metric-value text-rose-700">{criticalCount + highCount}</div>
          <span className="metric-sub">{criticalCount} {t('criticalRisk')} • {highCount} {t('highRisk')}</span>
        </div>

        <div className="metric-box border-l-4 border-l-indigo-600">
          <span className="metric-label">{t('pendingReferralCount') || 'Pending Hospital Referrals'}</span>
          <div className="metric-value text-indigo-700">{pendingReferralCount}</div>
          <span className="metric-sub">{t('awaitingHospitalReviewSub') || 'In hospital triage review'}</span>
        </div>
      </div>
      )}

      {(activeTab === 'overview' || activeTab === 'analytics') && (
        <AIClinicalPanel
          task="supervisor_cohort"
          payload={{ patients, chwList }}
          title={t('aiSupervisorTitle')}
          subtitle={t('aiSupervisorSub')}
          currentUser={currentUser}
          isOffline={isOffline}
          analysisKey={`sup-${patients.length}-${activeTab}`}
        />
      )}

      {/* Focused Analytics: One Primary Chart with Switcher */}
      {(activeTab === 'overview' || activeTab === 'analytics') && (
      <div className="card-box space-y-4">
        <div className="flex justify-between items-center flex-wrap gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BrainCircuit size={18} className="text-sky-600" /> {t('populationRiskAnalyticsTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('popAnalyticsDesc')}</p>
          </div>

          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
            <button 
              className={`btn text-xs ${chartView === 'risk' ? 'btn-primary' : 'text-slate-600'}`}
              onClick={() => setChartView('risk')}
            >
              {t('riskDistTab')}
            </button>
            <button 
              className={`btn text-xs ${chartView === 'prevalence' ? 'btn-primary' : 'text-slate-600'}`}
              onClick={() => setChartView('prevalence')}
            >
              {t('diseasePrevTab')}
            </button>
            <button 
              className={`btn text-xs ${chartView === 'age' ? 'btn-primary' : 'text-slate-600'}`}
              onClick={() => setChartView('age')}
            >
              {t('ageCohortsTab')}
            </button>
          </div>
        </div>

        {/* Render Single Clean Chart */}
        <div className="p-2">
          <AnalyticsCharts patients={patients} view={chartView} />
        </div>
      </div>
      )}

      {/* Staff Registration & Approval Queue */}
      {activeTab === 'chws' && (
        <div className="card-box space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Shield size={18} className="text-amber-600" /> {t('staffRegApprovalsTitle')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('staffRegApprovalsDesc')}
              </p>
            </div>
            <span className="badge badge-warning text-xs font-mono">
              {staffProfiles.filter(s => s.status === 'pending').length} {t('pendingApprovalBadge')}
            </span>
          </div>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>{t('colStaffMember')}</th>
                  <th>{t('colAssignedRole')}</th>
                  <th>{t('colSubcenter')}</th>
                  <th>{t('colStatus')}</th>
                  <th>{t('colSupervisorActions')}</th>
                </tr>
              </thead>
              <tbody>
                {staffProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-6 text-xs text-slate-400">
                      {t('noStaffRegFound')}
                    </td>
                  </tr>
                ) : (
                  staffProfiles.map(p => (
                    <tr key={p.id}>
                      <td>
                        <strong className="text-xs text-slate-900 block">{p.full_name || t('colStaffMember')}</strong>
                        <span className="text-3xs text-slate-400 font-mono">{p.email}</span>
                      </td>
                      <td>
                        <span className="badge badge-primary uppercase text-3xs font-mono">{p.role}</span>
                      </td>
                      <td>
                        <span className="text-xs text-slate-700">{p.subcenter || t('colSubcenter')}</span>
                      </td>
                      <td>
                        {p.status === 'approved' && (
                          <span className="badge badge-risk-low flex items-center gap-1 w-fit">
                            <CheckCircle2 size={12} /> {t('statusApproved')}
                          </span>
                        )}
                        {p.status === 'pending' && (
                          <span className="badge badge-risk-high flex items-center gap-1 w-fit">
                            <Shield size={12} /> {t('pendingApprovalBadge')}
                          </span>
                        )}
                        {p.status === 'suspended' && (
                          <span className="badge badge-risk-high flex items-center gap-1 w-fit" style={{ background: '#fef3c7', color: '#92400e', borderColor: '#fcd34d' }}>
                            <Ban size={12} /> {t('statusSuspended')}
                          </span>
                        )}
                        {p.status === 'rejected' && (
                          <span className="badge badge-risk-critical flex items-center gap-1 w-fit">
                            <UserX size={12} /> {t('statusRejected')}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          {p.status !== 'approved' && (
                            <button
                              type="button"
                              className="btn btn-primary text-2xs py-1 px-2 flex items-center gap-1"
                              onClick={() => handleUpdateStaffStatus(p.id, 'approved')}
                              title={t('approveStaffTitle')}
                            >
                              <UserCheck size={13} /> {t('approveBtn')}
                            </button>
                          )}
                          {p.status === 'approved' && (
                            <button
                              type="button"
                              className="btn btn-secondary text-2xs py-1 px-2 flex items-center gap-1"
                              onClick={() => handleUpdateStaffStatus(p.id, 'suspended')}
                              title={t('suspendStaffTitle')}
                            >
                              <Ban size={13} /> {t('suspendBtn')}
                            </button>
                          )}
                          {p.status !== 'rejected' && (
                            <button
                              type="button"
                              className="btn btn-danger-outline text-2xs py-1 px-2 flex items-center gap-1"
                              onClick={() => handleUpdateStaffStatus(p.id, 'rejected')}
                              title={t('rejectStaffTitle')}
                            >
                              <UserX size={13} /> {t('rejectBtn')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CHW Field Activity Summary Table */}
      {(activeTab === 'overview' || activeTab === 'chws') && (
      <div className="card-box space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users size={18} className="text-sky-600" /> {t('chwCaseloadTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('chwCaseloadDesc')}</p>
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t('colHealthWorker')}</th>
                <th>{t('colVillageSector')}</th>
                <th>{t('colScreeningsDone')}</th>
                <th>{t('colHighRiskFound')}</th>
                <th>{t('colReferralsSent')}</th>
                <th>{t('colSyncHealth')}</th>
              </tr>
            </thead>
            <tbody>
              {chwList.map(chw => (
                <tr key={chw.id}>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <div className="patient-avatar-sm">{chw.name.charAt(0)}</div>
                      <div>
                        <strong className="text-sm text-slate-900 block">{chw.name}</strong>
                        <span className="text-2xs text-slate-400 font-mono">{chw.id} • {chw.phone}</span>
                      </div>
                    </div>
                  </td>
                  <td><span className="text-xs text-slate-700">{chw.village}</span></td>
                  <td><strong className="text-xs text-slate-900">{chw.screeningsCompleted}</strong></td>
                  <td><span className="badge badge-risk-high">{chw.highRiskIdentified} {t('casesSuffix')}</span></td>
                  <td><span className="badge badge-primary">{chw.referralsDispatched} {t('referralsSuffix')}</span></td>
                  <td><span className="badge badge-risk-low flex items-center gap-1"><CheckCircle2 size={12} /> {t('syncedBadge')}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {activeTab === 'referrals' && (
        <section className="card-box space-y-4" aria-labelledby="referral-operations-heading">
          <div className="card-box-header">
            <div>
              <h2 id="referral-operations-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><Hospital size={19} className="text-indigo-600" /> {t('referralOpsTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('referralOpsDesc')}</p>
            </div>
            <span className="badge badge-risk-moderate">{pendingReferralCount} {t('pendingStatus')}</span>
          </div>
          <div className="grid-2-col gap-4">
            {patients.filter((patient) => patient.referral).map((patient) => (
              <article key={patient.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <strong className="text-sm text-slate-900 block">{patient.name}</strong>
                    <span className="text-xs text-slate-500">{patient.id} · {patient.referral.hospitalName}</span>
                  </div>
                  <span className={`badge ${patient.referral.status === 'Approved' ? 'badge-risk-low' : patient.referral.status === 'Declined' ? 'badge-neutral' : 'badge-risk-moderate'}`}>{patient.referral.status}</span>
                </div>
                <p className="text-xs text-slate-600">{patient.referral.reason}</p>
                <button type="button" className="btn btn-secondary text-xs w-full" onClick={() => setInspectedPatient(patient)}>{t('inspectRecordBtn')}</button>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'reports' && (
        <section className="card-box space-y-4" aria-labelledby="reports-heading">
          <div className="card-box-header">
            <div>
              <h2 id="reports-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2"><FileText size={19} className="text-sky-600" /> {t('reportBuilderTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('reportBuilderDesc')}</p>
            </div>
            <span className="badge badge-primary">{filteredPatients.length} {t('recordsSuffix')} · {syncLogs.length} {t('syncEventsSuffix')}</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="search-bar-sm flex-1">
              <Search size={14} className="text-slate-400" />
              <input className="form-input text-xs" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t('searchNameIdPlaceholder')} />
            </div>
            <select className="form-input text-xs w-36" value={filterRisk} onChange={(event) => setFilterRisk(event.target.value)} aria-label={t('filterByRiskAria')}>
              <option value="all">{t('allRiskLevelsOption')}</option>
              <option value="critical">{t('criticalRisk')}</option>
              <option value="high">{t('highRisk')}</option>
              <option value="moderate">{t('moderateRisk')}</option>
              <option value="low">{t('lowRisk')}</option>
            </select>
          </div>
          <div className="table-responsive">
            <table className="custom-table">
              <thead><tr><th>{t('colPatient')}</th><th>{t('colVitals')}</th><th>{t('colRisk')}</th><th>{t('colReferral')}</th><th>{t('colAssignedChw')}</th><th>{t('colAction')}</th></tr></thead>
              <tbody>
                {filteredPatients.map((patient) => (
                  <tr key={patient.id}>
                    <td><strong>{patient.name}</strong><span className="block text-2xs text-slate-500">{patient.id}</span></td>
                    <td>{patient.systolic}/{patient.diastolic} mmHg · {patient.glucose} mg/dL</td>
                    <td><span className="badge badge-neutral">{patient.evaluation?.overallRiskLevel || t('lowRisk')}</span></td>
                    <td>{patient.referral?.status || t('noneLabel')}</td>
                    <td>{patient.assignedCHW || t('fieldChwLabel')}</td>
                    <td><button type="button" className="btn btn-secondary text-xs" onClick={() => setInspectedPatient(patient)}>{t('viewBtn')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Patient Detail Drawer */}
      {inspectedPatient && (
        <PatientDetailModal 
          patient={inspectedPatient}
          onClose={() => setInspectedPatient(null)}
          onOpenDecisionSupport={() => {}}
          onOpenCounselling={() => {}}
          onOpenReferral={() => {}}
          onOpenMedicationModal={() => {}}
          onDeletePatient={() => {}}
          onAddReport={() => {}}
          userRole="supervisor"
        />
      )}
    </div>
  );
}
