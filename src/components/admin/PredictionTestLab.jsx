import { useState } from 'react';
import {
  FlaskConical,
  Play,
  Sliders,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import {
  assessPatientRisk,
  RISK_SCORING_MODELS,
  CLINICAL_BENCHMARK_TEST_CASES,
  ALGORITHM_METADATA
} from '../../utils/predictionEngine';
import { useLanguage } from '../shared/LanguageContext';

export default function PredictionTestLab() {
  const { t } = useLanguage();
  const [selectedModel, setSelectedModel] = useState(RISK_SCORING_MODELS.GUIDELINE_ENSEMBLE);
  const [testResults, setTestResults] = useState(() => {
    return CLINICAL_BENCHMARK_TEST_CASES.map(tc => {
      const actual = assessPatientRisk(tc.patient, RISK_SCORING_MODELS.GUIDELINE_ENSEMBLE);
      const isRiskMatch = actual.overallRiskLevel === tc.expectedRisk;
      return {
        ...tc,
        actual,
        passed: isRiskMatch
      };
    });
  });

  const [customInput, setCustomInput] = useState({
    name: 'Custom Laboratory Case',
    age: 50,
    gender: 'female',
    systolic: 145,
    diastolic: 92,
    glucose: 165,
    glucoseType: 'fasting',
    bmi: 28.2,
    symptoms: ['headache'],
    familyHistory: true,
    smoking: false,
    alcohol: false,
    activeLifestyle: false
  });

  const handleRunAllTests = (model = selectedModel) => {
    const updated = CLINICAL_BENCHMARK_TEST_CASES.map(tc => {
      const actual = assessPatientRisk(tc.patient, model);
      const isRiskMatch = actual.overallRiskLevel === tc.expectedRisk;
      return {
        ...tc,
        actual,
        passed: isRiskMatch
      };
    });
    setTestResults(updated);
  };

  const handleModelChange = (model) => {
    setSelectedModel(model);
    handleRunAllTests(model);
  };

  const customEvaluation = assessPatientRisk(customInput, selectedModel);
  const passedCount = testResults.filter(r => r.passed).length;
  const totalCount = testResults.length;

  return (
    <div className="space-y-4">
      {/* Test Lab Header Banner */}
      <div className="card-box bg-slate-900 text-white border-indigo-900 p-5 rounded-xl flex justify-between items-center flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="text-cyan-400" size={24} />
            <h2 className="text-base font-bold text-white">{t('testLabTitle')}</h2>
            <span className="badge badge-primary text-2xs">{t('testLabBadge')}</span>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {t('testLabSub')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-xs text-slate-400 block">{t('testLabValidationLabel')}:</span>
            <strong className="text-emerald-400 text-sm font-mono">{t('testLabAligned').replace('{passed}', passedCount).replace('{total}', totalCount)}</strong>
          </div>
          <button
            type="button"
            className="btn btn-primary text-xs flex items-center gap-1.5 font-bold shadow-md bg-cyan-600 hover:bg-cyan-700"
            onClick={() => handleRunAllTests()}
          >
            <Play size={14} /> {t('testLabExecuteBtn')}
          </button>
        </div>
      </div>

      {/* Model & Metadata Bar */}
      <div className="card-box bg-white border-slate-200 p-4 flex justify-between items-center flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Sliders size={16} className="text-slate-500" />
          <span className="text-xs font-bold text-slate-700">{t('testLabActiveAlgo')}:</span>
          <select
            value={selectedModel}
            onChange={(e) => handleModelChange(e.target.value)}
            className="form-select text-xs font-semibold"
            aria-label={t('testLabActiveAlgo')}
          >
            {Object.values(RISK_SCORING_MODELS).map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-2xs text-slate-500">
          <ShieldCheck size={14} className="text-emerald-600" />
          <span>{t('testLabStandard')}: <strong>{ALGORITHM_METADATA.standards.join(' • ')}</strong></span>
        </div>
      </div>

      {/* Test Cases Grid */}
      <div className="space-y-3">
        {testResults.map((test) => {
          const act = test.actual;
          return (
            <div
              key={test.id}
              className={`card-box p-4 border rounded-xl bg-white ${test.passed ? 'border-slate-200' : 'border-amber-400 bg-amber-50/20'}`}
            >
              <div className="flex justify-between items-start flex-wrap gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-2xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{test.id}</span>
                    <h3 className="text-xs font-bold text-slate-900">{test.title}</h3>
                    <span className={`badge ${test.passed ? 'badge-success' : 'badge-warning'} text-3xs`}>
                      {test.passed ? t('testLabPassed') : t('testLabDeviated')}
                    </span>
                  </div>
                  <p className="text-2xs text-slate-500 mt-1">{test.description}</p>
                </div>

                <div className="text-right">
                  <span className="text-3xs text-slate-400 uppercase font-semibold block">{t('testLabPredictedRisk')}</span>
                  <div className="flex items-center gap-2 justify-end mt-0.5">
                    <span className={`badge badge-risk-${act.overallRiskLevel.toLowerCase()} text-xs`}>
                      {t(`risk_${act.overallRiskLevel.toLowerCase()}`) || act.overallRiskLevel}
                    </span>
                    <span className="text-2xs font-mono text-slate-600">({act.riskPercentage}%)</span>
                  </div>
                </div>
              </div>

              {/* Input Vector Preview */}
              <div className="grid-5-col gap-2 mt-3 pt-2.5 border-t border-slate-100 text-2xs bg-slate-50 p-2.5 rounded-lg">
                <div>
                  <span className="text-slate-400 block">{t('testLabVitalsBp')}:</span>
                  <strong className="text-slate-800">{test.patient.systolic}/{test.patient.diastolic} mmHg</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">{t('testLabGlucose')} ({test.patient.glucoseType}):</span>
                  <strong className="text-slate-800">{test.patient.glucose} mg/dL</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">{t('testLabDemographics')}:</span>
                  <strong className="text-slate-800">{test.patient.age}{t('yrsShort')} • {test.patient.gender} • {t('bmiLabel')} {test.patient.bmi}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">{t('testLabSymptoms')}:</span>
                  <strong className="text-slate-800">{test.patient.symptoms.length > 0 ? test.patient.symptoms.join(', ') : t('noneLabel')}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">{t('testLabExpectedTier')}:</span>
                  <strong className="text-sky-700">{t(`risk_${test.expectedRisk.toLowerCase()}`) || test.expectedRisk}</strong>
                </div>
              </div>

              {/* Evaluation Drivers & Attribution */}
              <div className="mt-2.5 flex justify-between items-center text-2xs text-slate-600 flex-wrap gap-2">
                <span>
                  <strong>{t('testLabRationale')}:</strong> {act.whyThisResult}
                </span>
                <span className="text-slate-400 font-mono">
                  {t('testLabConfidence')}: {act.confidenceScore}% • {t('testLabRescreen')}: {act.followUpDays}{t('daysShort')}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Custom Case Simulation Sandbox */}
      <div className="card-box bg-slate-50 border-slate-200 p-4 rounded-xl space-y-3">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="text-indigo-600" size={18} />
            <h3 className="text-xs font-bold text-slate-900">{t('testLabSandboxTitle')}</h3>
          </div>
          <span className="text-2xs text-slate-500">{t('testLabSandboxSub')}</span>
        </div>

        <div className="grid-4-col gap-3">
          <div className="form-group">
            <label className="text-2xs font-semibold text-slate-600">{t('systolicBpLabel')} (mmHg)</label>
            <input
              type="number"
              value={customInput.systolic}
              onChange={(e) => setCustomInput({ ...customInput, systolic: parseInt(e.target.value) || 120 })}
              className="form-input text-xs"
            />
          </div>
          <div className="form-group">
            <label className="text-2xs font-semibold text-slate-600">{t('diastolicBpLabel')} (mmHg)</label>
            <input
              type="number"
              value={customInput.diastolic}
              onChange={(e) => setCustomInput({ ...customInput, diastolic: parseInt(e.target.value) || 80 })}
              className="form-input text-xs"
            />
          </div>
          <div className="form-group">
            <label className="text-2xs font-semibold text-slate-600">{t('bloodGlucoseLabel')} (mg/dL)</label>
            <input
              type="number"
              value={customInput.glucose}
              onChange={(e) => setCustomInput({ ...customInput, glucose: parseInt(e.target.value) || 90 })}
              className="form-input text-xs"
            />
          </div>
          <div className="form-group">
            <label className="text-2xs font-semibold text-slate-600">{t('testLabAgeBmi')}</label>
            <div className="flex gap-1">
              <input
                type="number"
                placeholder={t('ageLabel')}
                aria-label={t('ageLabel')}
                value={customInput.age}
                onChange={(e) => setCustomInput({ ...customInput, age: parseInt(e.target.value) || 0 })}
                className="form-input text-xs w-1/2"
              />
              <input
                type="number"
                placeholder={t('bmiLabel')}
                aria-label={t('bmiLabel')}
                value={customInput.bmi}
                onChange={(e) => setCustomInput({ ...customInput, bmi: parseFloat(e.target.value) || 22 })}
                className="form-input text-xs w-1/2"
              />
            </div>
          </div>
        </div>

        {/* Real-time Sandbox Output */}
        <div className="p-3 bg-white border border-slate-200 rounded-lg flex justify-between items-center flex-wrap gap-3">
          <div>
            <span className="text-3xs font-bold text-slate-400 uppercase">{t('testLabLiveOutput')}:</span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`badge badge-risk-${customEvaluation.overallRiskLevel.toLowerCase()} text-xs`}>
                {t(`risk_${customEvaluation.overallRiskLevel.toLowerCase()}`) || customEvaluation.overallRiskLevel}
              </span>
              <span className="text-2xs text-slate-600 font-semibold">({customEvaluation.riskPercentage}% {t('testLabScore')} • {customEvaluation.confidenceScore}% {t('testLabConfidence')})</span>
            </div>
            <p className="text-2xs text-slate-500 mt-1">{customEvaluation.whyThisResult}</p>
          </div>

          <div className="text-right text-2xs text-slate-500">
            <div>{t('testLabReferralRequired')}: <strong>{customEvaluation.requiresReferral ? `${t('yesLabel')} (${customEvaluation.referralUrgency})` : t('noLabel')}</strong></div>
            <div>{t('testLabSuggestedRescreen')}: <strong>{customEvaluation.followUpDays} {t('daysLabel')}</strong></div>
          </div>
        </div>
      </div>
    </div>
  );
}
