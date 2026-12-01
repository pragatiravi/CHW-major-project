import { Fragment, useState } from 'react';
import { 
  X, 
  BrainCircuit, 
  Heart, 
  Activity,
  CheckCircle2, 
  Hospital, 
  BookOpen, 
  ArrowRight, 
  ArrowLeft,
  Save,
  Sparkles
} from 'lucide-react';
import { assessPatientRisk, RISK_SCORING_MODELS } from '../../utils/predictionEngine';
import VoiceInputButton from '../shared/VoiceInputButton';
import { parseSpokenBloodPressure } from '../../lib/speech/speechRecognition';
import { useLanguage } from '../shared/LanguageContext';
import AIClinicalPanel from '../shared/AIClinicalPanel';

export default function GuidedScreeningWizard({
  patients = [],
  onSavePatient,
  onOpenCounselling,
  onOpenReferral,
  onClose,
  currentUser = null
}) {
  const { t } = useLanguage();
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedModel] = useState(RISK_SCORING_MODELS.GUIDELINE_ENSEMBLE);

  // Form State
  const [formData, setFormData] = useState(() => ({
    id: 'P' + Math.floor(1000 + Math.random() * 9000),
    name: '',
    age: 48,
    gender: 'female',
    address: 'Sector 4, Central Health Zone',
    phone: '+91 98450 00000',
    systolic: 138,
    diastolic: 88,
    glucose: 145,
    glucoseType: 'random',
    bmi: 26.5,
    weight: 70,
    height: 162,
    heartRate: 78,
    symptoms: [],
    familyHistory: true,
    smoking: false,
    alcohol: false,
    activeLifestyle: false,
    assignedCHW: currentUser?.name || t('fieldChwDefault'),
    dateRegistered: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    syncStatus: 'synced',
    medicines: [],
    referral: null,
    reports: [],
    counsellingHistory: []
  }));

  const availableSymptoms = [
    { id: 'chest_pain', label: t('symChestPain'), icon: '🫀', tag: t('tagCritical'), critical: true, desc: t('symChestPainDesc') },
    { id: 'headache', label: t('symHeadache'), icon: '🧠', tag: t('tagHigh'), desc: t('symHeadacheDesc') },
    { id: 'dizziness', label: t('symDizziness'), icon: '🌀', tag: t('tagModerate'), desc: t('symDizzinessDesc') },
    { id: 'polyuria', label: t('symPolyuria'), icon: '💧', tag: t('tagModerate'), desc: t('symPolyuriaDesc') },
    { id: 'polydipsia', label: t('symPolydipsia'), icon: '🥤', tag: t('tagModerate'), desc: t('symPolydipsiaDesc') },
    { id: 'blurred_vision', label: t('symBlurredVision'), icon: '👁️', tag: t('tagHigh'), desc: t('symBlurredVisionDesc') },
    { id: 'fatigue', label: t('symFatigue'), icon: '🪫', tag: t('tagMild'), desc: t('symFatigueDesc') }
  ];

  const steps = [
    { num: 1, title: t('stepPatient') },
    { num: 2, title: t('stepVitals') },
    { num: 3, title: t('stepSymptoms') },
    { num: 4, title: t('stepHistory') },
    { num: 5, title: t('stepLifestyle') },
    { num: 6, title: t('stepAssessment') },
    { num: 7, title: t('stepAction') }
  ];

  const handleSelectExistingPatient = (e) => {
    const pId = e.target.value;
    setSelectedPatientId(pId);
    if (!pId) return;

    const matched = patients.find(p => p.id === pId);
    if (matched) {
      setFormData({
        ...matched,
        systolic: matched.systolic || 130,
        diastolic: matched.diastolic || 85,
        glucose: matched.glucose || 130
      });
    }
  };

  const handleSymptomToggle = (symptomId) => {
    setFormData(prev => {
      const exists = prev.symptoms.includes(symptomId);
      const nextSymptoms = exists 
        ? prev.symptoms.filter(s => s !== symptomId)
        : [...prev.symptoms, symptomId];
      return { ...prev, symptoms: nextSymptoms };
    });
  };

  const calculateBMI = (w, h) => {
    if (!w || !h || h <= 0) return 22;
    const heightInMeters = h / 100;
    return parseFloat((w / (heightInMeters * heightInMeters)).toFixed(1));
  };

  const handleWeightHeightChange = (w, h) => {
    const computedBMI = calculateBMI(w, h);
    setFormData(prev => ({ ...prev, weight: w, height: h, bmi: computedBMI }));
  };

  // Run assessment on current form state
  const evaluation = assessPatientRisk(formData, selectedModel);
  const overallRisk = evaluation.overallRiskLevel;
  const isHighRisk = overallRisk === 'High' || overallRisk === 'Critical' || formData.systolic >= 180;

  const handleCompleteScreening = () => {
    const finalRecord = {
      ...formData,
      evaluation,
      name: formData.name.trim() || `Patient ${formData.id}`
    };
    onSavePatient(finalRecord);
    onClose();
  };

  const getRiskColor = (level) => {
    switch (level) {
      case 'Critical': return { text: 'text-rose-700', bg: 'bg-rose-50', border: 'border-rose-300' };
      case 'High': return { text: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-300' };
      case 'Moderate': return { text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-300' };
      default: return { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-300' };
    }
  };

  const riskTheme = getRiskColor(overallRisk);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="wizard-fullpage-container w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Top Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
              <BrainCircuit size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('wizTitle')}</h2>
              <p className="text-2xs text-slate-500">{t('wizSubtitle')}</p>
            </div>
          </div>
          <button type="button" className="btn-icon-xs" onClick={onClose} aria-label={t('wizCloseAria')}><X size={16} /></button>
        </div>

        {/* Stepper Progress Bar */}
        <div className="wizard-stepper-bar">
          {steps.map((s, idx) => {
            const isCompleted = currentStep > s.num;
            const isActive = currentStep === s.num;
            return (
              <Fragment key={s.num}>
                <div className={`wizard-step-item ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}>
                  <div className="wizard-step-circle">
                    {isCompleted ? <CheckCircle2 size={16} /> : s.num}
                  </div>
                  <span className="wizard-step-title">{s.title}</span>
                </div>
                {idx < steps.length - 1 && <div className="wizard-step-divider" />}
              </Fragment>
            );
          })}
        </div>

        {/* Wizard Body Content */}
        <div className="wizard-body overflow-y-auto flex-1 p-6">
          {/* STEP 1: PATIENT SELECTION / DEMOGRAPHICS */}
          {currentStep === 1 && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="text-center mb-6">
                <h3 className="text-lg font-bold text-slate-900">{t('wizStep1Title')}</h3>
                <p className="text-xs text-slate-500">{t('wizStep1Sub')}</p>
              </div>

              {patients.length > 0 && (
                <div className="form-group">
                  <label className="form-label">{t('wizSelectPatientLabel')}</label>
                  <select 
                    value={selectedPatientId} 
                    onChange={handleSelectExistingPatient}
                    className="form-input text-xs"
                  >
                    <option value="">{t('wizCreateNewOption')}</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.id}) • {t('ageLabel')} {p.age} • {p.address}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid-2-col gap-3">
                <div className="form-group">
                  <label className="form-label">{t('regFullNameLabel')}</label>
                  <input 
                    type="text" 
                    value={formData.name} 
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder={t('regNamePlaceholder')}
                    className="form-input text-xs"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('wizPatientIdLabel')}</label>
                  <input 
                    type="text" 
                    value={formData.id} 
                    readOnly
                    className="form-input text-xs bg-slate-100 text-slate-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid-3-col gap-3">
                <div className="form-group">
                  <label className="form-label">{t('regAgeLabel')}</label>
                  <input 
                    type="number" 
                    value={formData.age} 
                    onChange={(e) => setFormData({ ...formData, age: parseInt(e.target.value) || 30 })}
                    className="form-input text-xs"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('genderLabel')}</label>
                  <select 
                    value={formData.gender} 
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="form-input text-xs"
                  >
                    <option value="female">{t('genderFemale')}</option>
                    <option value="male">{t('genderMale')}</option>
                    <option value="other">{t('genderOther')}</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{t('wizContactPhoneLabel')}</label>
                  <input 
                    type="text" 
                    value={formData.phone} 
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="form-input text-xs"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{t('regVillageLabel')}</label>
                <input 
                  type="text" 
                  value={formData.address} 
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="form-input text-xs"
                />
              </div>
            </div>
          )}

          {/* STEP 2: VITALS & BIOMETRICS */}
          {currentStep === 2 && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="text-center mb-6">
                <h3 className="text-lg font-bold text-slate-900">{t('wizStep2Title')}</h3>
                <p className="text-xs text-slate-500">{t('wizStep2Sub')}</p>
              </div>

              <div className="grid-2-col gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-sky-50/50 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-sky-900 block flex items-center gap-1.5">
                      <Heart size={16} className="text-sky-600" /> {t('wizBpHeader')}
                    </span>
                    <VoiceInputButton 
                      title={t('regSpeakBpTitle')}
                      onTranscript={(text) => {
                        const parsed = parseSpokenBloodPressure(text);
                        if (parsed) {
                          setFormData(prev => ({ ...prev, systolic: parsed.systolic, diastolic: parsed.diastolic }));
                        }
                      }}
                    />
                  </div>
                  <div className="grid-2-col gap-2">
                    <div className="form-group">
                      <label className="form-label text-2xs">{t('systolicShort')}</label>
                      <input 
                        type="number" 
                        value={formData.systolic} 
                        onChange={(e) => setFormData({ ...formData, systolic: parseFloat(e.target.value) || 120 })}
                        className="form-input text-sm font-bold text-sky-950"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label text-2xs">{t('diastolicShort')}</label>
                      <input 
                        type="number" 
                        value={formData.diastolic} 
                        onChange={(e) => setFormData({ ...formData, diastolic: parseFloat(e.target.value) || 80 })}
                        className="form-input text-sm font-bold text-sky-950"
                      />
                    </div>
                  </div>
                  <span className="text-2xs text-slate-500 block">
                    {t('wizCategoryLabel')}: <strong>{formData.systolic >= 140 ? t('bpRangeHypertensive') : (formData.systolic >= 120 ? t('bpRangeElevated') : t('rangeNormal'))}</strong>
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-amber-50/50 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-amber-900 block flex items-center gap-1.5">
                      <Activity size={16} className="text-amber-600" /> {t('wizGlucoseHeader')}
                    </span>
                    <VoiceInputButton 
                      title={t('wizSpeakGlucoseTitle')}
                      onTranscript={(_, numbers) => {
                        if (numbers && numbers.length > 0) {
                          setFormData(prev => ({ ...prev, glucose: numbers[0] }));
                        }
                      }}
                    />
                  </div>
                  <div className="grid-2-col gap-2">
                    <div className="form-group">
                      <label className="form-label text-2xs">{t('wizGlucoseValueLabel')}</label>
                      <input 
                        type="number" 
                        value={formData.glucose} 
                        onChange={(e) => setFormData({ ...formData, glucose: parseFloat(e.target.value) || 100 })}
                        className="form-input text-sm font-bold text-amber-950"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label text-2xs">{t('wizReadingTypeLabel')}</label>
                      <select 
                        value={formData.glucoseType} 
                        onChange={(e) => setFormData({ ...formData, glucoseType: e.target.value })}
                        className="form-input text-xs"
                      >
                        <option value="random">{t('glucoseRandomShort')}</option>
                        <option value="fasting">{t('glucoseFastingShort')}</option>
                        <option value="postprandial">{t('glucosePostMealShort')}</option>
                      </select>
                    </div>
                  </div>
                  <span className="text-2xs text-slate-500 block">
                    {t('wizCategoryLabel')}: <strong>{formData.glucose >= 200 ? t('glucoseRangeDiabetic') : (formData.glucose >= 140 ? t('glucoseRangePrediabetic') : t('rangeNormal'))}</strong>
                  </span>
                </div>
              </div>

              <div className="grid-3-col gap-3 pt-2">
                <div className="form-group">
                  <label className="form-label">{t('regWeightLabel')}</label>
                  <input 
                    type="number" 
                    value={formData.weight} 
                    onChange={(e) => handleWeightHeightChange(parseFloat(e.target.value) || 60, formData.height)}
                    className="form-input text-xs"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('regHeightLabel')}</label>
                  <input 
                    type="number" 
                    value={formData.height} 
                    onChange={(e) => handleWeightHeightChange(formData.weight, parseFloat(e.target.value) || 160)}
                    className="form-input text-xs"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{t('regCalcBmiLabel')}</label>
                  <input 
                    type="text" 
                    value={`${formData.bmi} kg/m²`} 
                    readOnly
                    className="form-input text-xs bg-slate-100 font-bold text-slate-700"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: SYMPTOMS CHECKLIST */}
          {currentStep === 3 && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{t('wizStep3Title')}</h3>
                  <p className="text-xs text-slate-500">{t('wizStep3Sub')}</p>
                </div>
                <VoiceInputButton 
                  title={t('wizSpeakSymptomsTitle')}
                  onTranscript={(transcript) => {
                    const lower = transcript.toLowerCase();
                    availableSymptoms.forEach(sym => {
                      if (lower.includes(sym.id.replace('_', ' ')) || lower.includes(sym.label.toLowerCase())) {
                        handleSymptomToggle(sym.id);
                      }
                    });
                  }}
                />
              </div>

              <div className="space-y-2">
                {availableSymptoms.map(sym => {
                  const isChecked = formData.symptoms.includes(sym.id);
                  return (
                    <div 
                      key={sym.id}
                      onClick={() => handleSymptomToggle(sym.id)}
                      className={`p-3 rounded-xl border transition-colors flex justify-between items-center cursor-pointer ${
                        isChecked 
                          ? (sym.critical ? 'border-rose-400 bg-rose-50' : 'border-sky-400 bg-sky-50') 
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl" aria-hidden="true">{sym.icon}</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <strong className="text-xs text-slate-900">{sym.label}</strong>
                            <span className={`badge ${sym.critical ? 'badge-risk-critical' : 'badge-risk-moderate'} text-3xs`}>
                              {sym.tag}
                            </span>
                          </div>
                          <span className="text-2xs text-slate-500">{sym.desc}</span>
                        </div>
                      </div>
                      <input 
                        type="checkbox" 
                        checked={isChecked} 
                        onChange={() => {}} 
                        className="w-4 h-4 text-sky-600 rounded"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: MEDICAL HISTORY */}
          {currentStep === 4 && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="text-center mb-6">
                <h3 className="text-lg font-bold text-slate-900">{t('wizStep4Title')}</h3>
                <p className="text-xs text-slate-500">{t('wizStep4Sub')}</p>
              </div>

              <div className="space-y-3">
                <div 
                  onClick={() => setFormData({ ...formData, familyHistory: !formData.familyHistory })}
                  className={`p-4 rounded-xl border flex justify-between items-center cursor-pointer ${formData.familyHistory ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white'}`}
                >
                  <div>
                    <strong className="text-xs text-slate-900 block">{t('wizFamilyHistoryTitle')}</strong>
                    <span className="text-2xs text-slate-500">{t('wizFamilyHistorySub')}</span>
                  </div>
                  <input type="checkbox" checked={formData.familyHistory} onChange={() => {}} className="w-4 h-4" />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: LIFESTYLE FACTORS */}
          {currentStep === 5 && (
            <div className="space-y-4 max-w-xl mx-auto">
              <div className="text-center mb-6">
                <h3 className="text-lg font-bold text-slate-900">{t('wizStep5Title')}</h3>
                <p className="text-xs text-slate-500">{t('wizStep5Sub')}</p>
              </div>

              <div className="space-y-3">
                <div 
                  onClick={() => setFormData({ ...formData, smoking: !formData.smoking })}
                  className={`p-3.5 rounded-xl border flex justify-between items-center cursor-pointer ${formData.smoking ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}
                >
                  <div>
                    <strong className="text-xs text-slate-900 block">{t('wizTobaccoTitle')}</strong>
                    <span className="text-2xs text-slate-500">{t('wizTobaccoSub')}</span>
                  </div>
                  <input type="checkbox" checked={formData.smoking} onChange={() => {}} className="w-4 h-4" />
                </div>

                <div 
                  onClick={() => setFormData({ ...formData, activeLifestyle: !formData.activeLifestyle })}
                  className={`p-3.5 rounded-xl border flex justify-between items-center cursor-pointer ${formData.activeLifestyle ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}
                >
                  <div>
                    <strong className="text-xs text-slate-900 block">{t('wizActivityTitle')}</strong>
                    <span className="text-2xs text-slate-500">{t('wizActivitySub')}</span>
                  </div>
                  <input type="checkbox" checked={formData.activeLifestyle} onChange={() => {}} className="w-4 h-4" />
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: CRYSTAL-CLEAR CLINICAL DECISION SUPPORT RESULT */}
          {currentStep === 6 && (
            <div className="space-y-5 max-w-2xl mx-auto">
              <div className="text-center mb-4">
                <span className="text-2xs font-bold text-sky-700 uppercase tracking-wider block">{t('wizStep6Eyebrow')}</span>
                <h3 className="text-xl font-bold text-slate-900">{t('wizStep6Title')}</h3>
                <p className="text-xs text-slate-500">{t('wizStep6Sub')}</p>
              </div>

              {/* Overall Risk Card with Traffic Light Indicator */}
              <div className={`p-5 rounded-2xl border ${riskTheme.border} ${riskTheme.bg} flex justify-between items-center flex-wrap gap-3`}>
                <div className="flex items-center gap-3.5">
                  <div className="text-3xl" aria-hidden="true">
                    {overallRisk === 'Critical' ? '🚨' : overallRisk === 'High' ? '🔴' : overallRisk === 'Moderate' ? '🟡' : '🟢'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xs uppercase font-bold text-slate-600">{t('wizRiskTierLabel')}</span>
                      <span className={`badge ${overallRisk === 'Critical' ? 'badge-risk-critical' : overallRisk === 'High' ? 'badge-risk-high' : overallRisk === 'Moderate' ? 'badge-risk-moderate' : 'badge-risk-low'} text-3xs`}>
                        {t(`risk_${overallRisk.toLowerCase()}`) || overallRisk}
                      </span>
                    </div>
                    <div className={`text-2xl font-extrabold ${riskTheme.text} mt-0.5`}>
                      {t(`risk_${overallRisk.toLowerCase()}`) || overallRisk}
                    </div>
                    <p className="text-xs text-slate-700 mt-1 max-w-md">
                      {evaluation.whyThisResult}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="badge badge-neutral text-2xs font-mono">{t('testLabConfidence')}: {evaluation.confidenceScore}%</span>
                  <div className="text-xs font-semibold text-slate-600 mt-1">
                    {t('wizFollowUpLabel')}: <strong>{evaluation.followUpDays} {t('daysLabel')}</strong>
                  </div>
                </div>
              </div>

              {/* Hypertension vs Diabetes Cards */}
              <div className="grid-2-col gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <div className="flex justify-between items-center">
                    <strong className="text-xs text-slate-900 flex items-center gap-1.5">
                      <Heart size={16} className="text-sky-600" /> {t('wizHtnRiskTitle')}
                    </strong>
                    <span className="text-xs font-bold text-sky-700">{evaluation.hypertension?.riskScore}%</span>
                  </div>
                  <p className="text-2xs text-slate-600 font-semibold">{evaluation.hypertension?.category}</p>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-sky-600 h-2 rounded-full" 
                      style={{ width: `${Math.min(evaluation.hypertension?.riskScore || 0, 100)}%` }} 
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <div className="flex justify-between items-center">
                    <strong className="text-xs text-slate-900 flex items-center gap-1.5">
                      <Activity size={16} className="text-amber-600" /> {t('wizDiabetesRiskTitle')}
                    </strong>
                    <span className="text-xs font-bold text-amber-700">{evaluation.diabetes?.riskScore}%</span>
                  </div>
                  <p className="text-2xs text-slate-600 font-semibold">{evaluation.diabetes?.category}</p>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-amber-600 h-2 rounded-full" 
                      style={{ width: `${Math.min(evaluation.diabetes?.riskScore || 0, 100)}%` }} 
                    />
                  </div>
                </div>
              </div>

              {/* Key Contributing Factors */}
              <AIClinicalPanel
                task="screening_copilot"
                payload={{ patient: { ...formData, evaluation } }}
                title={t('aiScreeningCopilotTitle')}
                subtitle={t('aiScreeningCopilotSub')}
                currentUser={currentUser}
                analysisKey={`wiz-6-${formData.systolic}-${formData.diastolic}-${formData.glucose}-${formData.symptoms.length}`}
              />
              <div className="card-box p-4 bg-slate-50 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles size={16} className="text-sky-600" /> {t('wizKeyFactorsTitle')}
                </h4>

                <div className="space-y-2">
                  {[...(evaluation.hypertension?.explanations || []), ...(evaluation.diabetes?.explanations || [])].slice(0, 4).map((exp, i) => (
                    <div key={i} className="flex justify-between items-center text-xs bg-white p-2.5 rounded border border-slate-200">
                      <div>
                        <strong className="text-slate-900">{exp.feature}</strong>
                        <span className="text-2xs text-slate-500 block">{exp.detail}</span>
                      </div>
                      <span className={`badge ${exp.impact === 'High Impact' ? 'badge-risk-high' : 'badge-risk-moderate'} text-3xs`}>
                        {exp.impact}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: CLINICAL ACTION & DISPATCH */}
          {currentStep === 7 && (
            <div className="space-y-5 max-w-xl mx-auto text-center">
              <div>
                <CheckCircle2 size={40} className="text-emerald-600 mx-auto mb-2" />
                <h3 className="text-xl font-bold text-slate-900">{t('wizStep7Title')}</h3>
                <p className="text-xs text-slate-500 mt-1">{t('wizStep7Sub').replace('{name}', formData.name || t('wizThisPatient'))}</p>
              </div>
              <AIClinicalPanel
                task="screening_copilot"
                payload={{ patient: { ...formData, evaluation } }}
                title={t('aiScreeningCopilotTitle')}
                currentUser={currentUser}
                compact={true}
                allowFollowUp={false}
                analysisKey={`wiz-7-${formData.systolic}-${formData.diastolic}-${formData.glucose}-${formData.symptoms.length}`}
              />
              <div>
              </div>

              <div className="space-y-3 text-left">
                {isHighRisk && (
                  <button 
                    type="button"
                    className="w-full p-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 transition-colors flex justify-between items-center text-left"
                    onClick={() => {
                      const finalRecord = { ...formData, evaluation, name: formData.name.trim() || `Patient ${formData.id}` };
                      onSavePatient(finalRecord);
                      onOpenReferral(finalRecord);
                    }}
                  >
                    <div>
                      <strong className="text-xs text-rose-900 block flex items-center gap-1">
                        <Hospital size={16} /> {t('wizUrgentReferralTitle')}
                      </strong>
                      <span className="text-2xs text-rose-700">{t('wizUrgentReferralSub')}</span>
                    </div>
                    <ArrowRight size={16} className="text-rose-600" />
                  </button>
                )}

                <button 
                  type="button"
                  className="w-full p-4 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors flex justify-between items-center text-left"
                  onClick={() => {
                    const finalRecord = { ...formData, evaluation, name: formData.name.trim() || `Patient ${formData.id}` };
                    onSavePatient(finalRecord);
                    onOpenCounselling(finalRecord);
                  }}
                >
                  <div>
                    <strong className="text-xs text-emerald-900 block flex items-center gap-1">
                      <BookOpen size={16} /> {t('wizCounsellingTitle')}
                    </strong>
                    <span className="text-2xs text-emerald-700">{t('wizCounsellingSub')}</span>
                  </div>
                  <ArrowRight size={16} className="text-emerald-600" />
                </button>

                <button 
                  type="button"
                  className="w-full p-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors flex justify-between items-center text-left"
                  onClick={handleCompleteScreening}
                >
                  <div>
                    <strong className="text-xs text-slate-900 block flex items-center gap-1">
                      <Save size={16} /> {t('wizSaveReturnTitle')}
                    </strong>
                    <span className="text-2xs text-slate-500">{t('wizSaveReturnSub')}</span>
                  </div>
                  <ArrowRight size={16} className="text-slate-400" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="wizard-footer px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-between items-center">
          <button 
            type="button"
            className="btn btn-secondary text-xs" 
            onClick={() => {
              if (currentStep > 1) setCurrentStep(currentStep - 1);
              else onClose();
            }}
          >
            <ArrowLeft size={14} /> {currentStep === 1 ? t('cancelBtn') : t('backBtn')}
          </button>

          <div className="flex gap-2">
            {currentStep < 7 ? (
              <button 
                type="button"
                className="btn btn-primary text-xs font-bold" 
                onClick={() => setCurrentStep(currentStep + 1)}
              >
                {t('continueBtn')} <ArrowRight size={14} />
              </button>
            ) : (
              <button 
                type="button"
                className="btn btn-primary text-xs font-bold bg-emerald-600 hover:bg-emerald-700"
                onClick={handleCompleteScreening}
              >
                {t('wizCompleteBtn')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
