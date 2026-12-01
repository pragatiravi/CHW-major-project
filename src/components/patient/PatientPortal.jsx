import { useState } from 'react';
import { 
  Pill, 
  Calendar, 
  PhoneCall, 
  Users, 
  Camera, 
  CheckCircle2, 
  Plus, 
  Check
} from 'lucide-react';
import { useToast } from '../shared/ToastContainer';
import HealthAssistantChat from '../chat/HealthAssistantChat';
import { useLanguage } from '../shared/LanguageContext';
import AIClinicalPanel from '../shared/AIClinicalPanel';

export default function PatientPortal({ patientRecord, patients = [], currentUser = null, onSavePatient, activeSection = 'overview', isOffline = false }) {
  const { t } = useLanguage();
  const { toastSuccess, toastInfo, toastWarning } = useToast();

  const activePatient = patientRecord || patients[0] || {
    id: 'P7204',
    name: 'Priya Sharma',
    age: 54,
    gender: 'FEMALE',
    village: 'Vimanapura Sector 3',
    phone: '+91 98450 12345',
    systolic: 142,
    diastolic: 92,
    glucose: 155,
    glucoseType: 'fasting',
    bmi: 27.4,
    medicines: [
      { name: 'Amlodipine', dosage: '5mg', frequency: 'Once Daily (Morning)', time: '08:00 AM', takenToday: true },
      { name: 'Metformin', dosage: '500mg', frequency: 'Twice Daily', time: '08:00 AM & 08:00 PM', takenToday: false }
    ],
    evaluation: {
      hypertension: { category: 'Stage 2 Hypertension', score: 68 },
      diabetes: { category: 'Diabetic Range', score: 62 },
      overallRiskLevel: 'Moderate'
    }
  };

  const activeTab = activeSection || 'overview';
  const [sosTriggered, setSosTriggered] = useState(false);
  const [medOverrides, setMedOverrides] = useState({});
  const medicines = medOverrides[activePatient.id] || activePatient.medicines || [];

  // OCR Scanner State
  const [scanning, setScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);

  // Household Members State
  const [familyMembers] = useState([
    { id: 'FAM-1', name: 'Ramesh Sharma (Husband)', age: 58, risk: 'High Risk (BP 152/98)', status: 'Follow-up Due' },
    { id: 'FAM-2', name: 'Anita Sharma (Daughter)', age: 26, risk: 'Low Risk (Normal)', status: 'Healthy' }
  ]);
  const [appointments, setAppointments] = useState([
    { id: 'APT-101', date: '2026-08-26', time: '10:30 AM', clinician: 'Dr. Ananya Roy', type: 'Hypertension follow-up', status: 'Confirmed' }
  ]);
  const [appointmentDate, setAppointmentDate] = useState('2026-09-02');

  const handleBookAppointment = (event) => {
    event.preventDefault();
    const nextAppointment = {
      id: `APT-${Date.now()}`,
      date: appointmentDate,
      time: '11:00 AM',
      clinician: t('appTitle'),
      type: t('upcomingCareVisits'),
      status: t('pendingStatus')
    };
    setAppointments((current) => [...current, nextAppointment]);
    toastSuccess(t('appointmentSentToast'));
  };

  const toggleMedication = (index) => {
    const updated = medicines.map((medicine, medicineIndex) => (
      medicineIndex === index ? { ...medicine, takenToday: !medicine.takenToday } : medicine
    ));
    setMedOverrides(prev => ({ ...prev, [activePatient.id]: updated }));
    onSavePatient?.({ ...activePatient, medicines: updated });
    if (updated[index].takenToday) {
      toastSuccess(`${t('markedTakenPrefix')} ${updated[index].name}`);
    }
  };

  const handleSosClick = () => {
    setSosTriggered(true);
    toastWarning(t('sosDispatchedToast'));
  };

  const handleSimulateScan = () => {
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      setOcrResult({
        doctorName: 'Dr. Ananya Roy (M.D.)',
        date: '2026-06-10',
        medicines: [
          { name: 'Amlodipine Besylate', dosage: '5mg', frequency: '1-0-0', duration: t('days7Label') },
          { name: 'Metformin HCl', dosage: '500mg', frequency: '1-0-1', duration: t('days7Label') }
        ]
      });
      toastSuccess(t('prescriptionScannedToast'));
    }, 1200);
  };

  const takenCount = medicines.filter(m => m.takenToday).length;
  const adherencePercent = medicines.length > 0 ? Math.round((takenCount / medicines.length) * 100) : 100;

  return (
    <div className="portal-content-container space-y-6">
      {/* Warm Header Bar: Greeting + Language Toggle + Emergency SOS */}
      <div className="card-box bg-white p-5 flex justify-between items-center flex-wrap gap-4 border-slate-200">
        <div>
          <span className="text-2xs font-bold text-sky-700 uppercase tracking-wider block">
            {t('bilingualHealthPassportTitle') || 'Personal Health Hub'}
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            {t('greetingPatient') || 'Hello'}, {activePatient.name.split(' ')[0]}!
          </h1>
          <p className="text-xs text-slate-500">
            {t('vitalsHistoryTitle') || 'Here is your health snapshot, daily medicines, and care schedule.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Emergency SOS Button */}
          <button 
            className={`btn text-xs font-bold ${sosTriggered ? 'bg-emerald-600 text-white' : 'btn-danger-outline'}`}
            onClick={handleSosClick}
          >
            <PhoneCall size={15} /> {sosTriggered ? t('sosDispatched') : t('sos')}
          </button>
        </div>
      </div>

      {/* Primary Health Vitals Snapshot Card */}
      {activeTab === 'overview' && (
      <div className="grid-4-col gap-4">
        <div className="card-box bg-sky-50/60 border-sky-200 p-4">
          <span className="text-2xs font-bold text-sky-800 uppercase tracking-wider block">{t('bloodPressure')}</span>
          <div className="text-2xl font-bold text-sky-950 mt-1">
            {activePatient.systolic}/{activePatient.diastolic} <span className="text-xs font-normal text-slate-500">mmHg</span>
          </div>
          <span className="text-2xs text-sky-700 block mt-1 font-medium">{t('mockupStage2Htn')}</span>
        </div>

        <div className="card-box bg-amber-50/60 border-amber-200 p-4">
          <span className="text-2xs font-bold text-amber-800 uppercase tracking-wider block">{t('bloodSugar')}</span>
          <div className="text-2xl font-bold text-amber-950 mt-1">
            {activePatient.glucose} <span className="text-xs font-normal text-slate-500">mg/dL</span>
          </div>
          <span className="text-2xs text-amber-700 block mt-1 font-medium">{t('mockupFastingReading')}</span>
        </div>

        <div className="card-box bg-emerald-50/60 border-emerald-200 p-4">
          <span className="text-2xs font-bold text-emerald-800 uppercase tracking-wider block">{t('medAdherenceLabel')}</span>
          <div className="text-2xl font-bold text-emerald-950 mt-1">
            {adherencePercent}%
          </div>
          <span className="text-2xs text-emerald-700 block mt-1 font-medium">{takenCount}/{medicines.length} {t('dosesTakenSuffix')}</span>
        </div>

        <div className="card-box bg-indigo-50/60 border-indigo-200 p-4">
          <span className="text-2xs font-bold text-indigo-800 uppercase tracking-wider block">{t('nextChwVisit')}</span>
          <div className="text-2xl font-bold text-indigo-950 mt-1">
            {t('days7Label')}
          </div>
          <span className="text-2xs text-indigo-700 block mt-1 font-medium">{activePatient?.assignedCHW || t('fieldChwLabel')}</span>
        </div>
      </div>
      )}

      {(activeTab === 'overview' || activeTab === 'medicines') && (
        <AIClinicalPanel
          task="patient_coach"
          payload={{ patient: { ...activePatient, medicines } }}
          title={t('aiPatientCoachTitle')}
          subtitle={t('aiPatientCoachSub')}
          currentUser={currentUser}
          isOffline={isOffline}
          analysisKey={`pat-${activePatient.id}-${takenCount}`}
        />
      )}

      {/* Main Sections: Daily Medicines & Care Pathway */}
      {(activeTab === 'overview' || activeTab === 'medicines' || activeTab === 'chatbot') && (
      <div className={activeTab === 'overview' ? 'grid-2-col gap-6' : 'space-y-6'}>
        {/* Daily Medicines Checklist */}
        {activeTab !== 'chatbot' && (
        <div className="card-box space-y-4">
          <div className="card-box-header">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Pill size={18} className="text-sky-600" /> {t('todaysMedsTitle')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('tapToMarkTaken')}</p>
            </div>
            <span className="badge badge-primary">{takenCount}/{medicines.length} {t('completedLabel')}</span>
          </div>

          <div className="space-y-3">
            {medicines.map((med, idx) => (
              <div 
                key={idx}
                onClick={() => toggleMedication(idx)}
                className={`p-4 rounded-xl border transition-all flex justify-between items-center cursor-pointer ${
                  med.takenToday 
                    ? 'border-emerald-300 bg-emerald-50/70' 
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                    med.takenToday ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                  }`}>
                    {med.takenToday ? <Check size={16} /> : idx + 1}
                  </div>
                  <div>
                    <strong className="text-sm text-slate-900 block">{med.name} ({med.dosage})</strong>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="badge bg-amber-100 text-amber-900 border border-amber-300 text-3xs font-bold">
                        {med.time?.toLowerCase().includes('night') ? `🌙 ${t('night')}` : `☀️ ${t('morning')}`} • 💊 {t('pillLabel')}
                      </span>
                      <span className="text-xs text-slate-500">{med.frequency}</span>
                    </div>
                  </div>
                </div>

                <span className={`badge ${med.takenToday ? 'badge-risk-low' : 'badge-neutral'} text-xs`}>
                  {med.takenToday ? t('doseTakenStatus') : t('pendingStatus')}
                </span>
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Shared Health Assistant Chat (Online AI + Offline KB + Red Flag Safety) */}
        {activeTab !== 'medicines' && (
          <HealthAssistantChat 
            currentUser={{ ...(currentUser || {}), id: currentUser?.id || activePatient?.id || 'patient-user', role: 'patient' }}
            patientContext={activePatient}
            embedded={true}
          />
        )}
      </div>
      )}

      {/* Prescription OCR Scanner */}
      {activeTab === 'ocr' && (
      <div className="card-box space-y-4">
        <div className="card-box-header">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Camera size={18} className="text-sky-600" /> {t('ocrTitle')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('ocrSubtitle')}</p>
          </div>
          <button 
            className="btn btn-primary text-xs"
            onClick={handleSimulateScan}
            disabled={scanning}
          >
            {scanning ? t('digitizingLabel') : t('scanPrescriptionBtn')}
          </button>
        </div>

        {ocrResult ? (
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
            <div className="flex justify-between items-center">
              <strong className="text-xs text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 size={16} className="text-emerald-600" /> {t('digitizedRecordTitle')}
              </strong>
              <span className="text-2xs text-slate-500">{t('doctorLabel')} {ocrResult.doctorName}</span>
            </div>

            <div className="grid-2-col gap-3 text-xs">
              {ocrResult.medicines.map((m, i) => (
                <div key={i} className="p-3 bg-white rounded-lg border border-slate-200">
                  <strong className="text-slate-900 block">{m.name} {m.dosage}</strong>
                  <span className="text-2xs text-slate-500">{m.frequency} • {t('durationLabel')} {m.duration}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-slate-500">
            <Camera size={28} className="mx-auto mb-2 text-slate-400" />
            <p className="text-xs font-semibold">{t('noPrescriptionScanned')}</p>
            <p className="text-2xs text-slate-400 mt-0.5">{t('scanPromptDesc')}</p>
          </div>
        )}
      </div>
      )}

      {activeTab === 'family' && (
        <section className="card-box space-y-4" aria-labelledby="family-heading">
          <div className="card-box-header">
            <div>
              <h2 id="family-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users size={19} className="text-sky-600" /> {t('familyCircleTitle')}
              </h2>
              <p className="text-xs text-slate-500 mt-1">{t('familyCircleSubtitle')}</p>
            </div>
            <span className="badge badge-primary">{familyMembers.length} {t('membersCountSuffix')}</span>
          </div>
          <div className="grid-2-col gap-4">
            {familyMembers.map((member) => (
              <article key={member.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="patient-avatar-sm">{member.name.charAt(0)}</div>
                    <div>
                      <strong className="text-sm text-slate-900 block">{member.name}</strong>
                      <span className="text-xs text-slate-500">{t('age')} {member.age} · {member.id}</span>
                    </div>
                  </div>
                  <span className={`badge ${member.risk.startsWith('High') ? 'badge-risk-high' : 'badge-risk-low'}`}>{member.status}</span>
                </div>
                <p className="text-xs text-slate-600">{t('latestStatusLabel')} <strong>{member.risk}</strong></p>
                <button type="button" className="btn btn-secondary text-xs w-full" onClick={() => toastInfo(`${t('screeningRequestedPrefix')} ${member.name}`)}>
                  {t('requestChwScreening')}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'appointments' && (
        <div className="grid-3-7-col gap-6">
          <form className="card-box space-y-4" onSubmit={handleBookAppointment}>
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><Calendar size={19} className="text-sky-600" /> {t('requestAppointmentTitle')}</h2>
              <p className="text-xs text-slate-500 mt-1">{t('requestAppointmentDesc')}</p>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="appointment-date">{t('preferredDateLabel')}</label>
              <input id="appointment-date" type="date" className="form-input" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary w-full"><Plus size={15} /> {t('sendAppointmentBtn')}</button>
          </form>
          <section className="card-box space-y-4" aria-labelledby="appointments-heading">
            <h2 id="appointments-heading" className="text-lg font-bold text-slate-900">{t('upcomingCareVisits')}</h2>
            {appointments.map((appointment) => (
              <article key={appointment.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex justify-between items-center flex-wrap gap-3">
                <div>
                  <strong className="text-sm text-slate-900 block">{appointment.type}</strong>
                  <span className="text-xs text-slate-500">{appointment.date} · {appointment.time} · {appointment.clinician}</span>
                </div>
                <span className={`badge ${appointment.status === 'Confirmed' ? 'badge-risk-low' : 'badge-risk-moderate'}`}>{appointment.status}</span>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
