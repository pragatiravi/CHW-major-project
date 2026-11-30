import { useState } from 'react';
import { X, BrainCircuit, Activity, Heart, Hospital, Sparkles } from 'lucide-react';
import { assessPatientRisk, RISK_SCORING_MODELS } from '../../utils/predictionEngine';
import { useLanguage } from '../shared/LanguageContext';

export default function ClinicalDecisionSupportModal({ patient, onClose, onOpenReferral }) {
  const { t } = useLanguage();
  const [selectedModel, setSelectedModel] = useState(RISK_SCORING_MODELS.GUIDELINE_ENSEMBLE);
  
  if (!patient) return null;

  // Run assessment dynamically with chosen clinical model
  const result = assessPatientRisk(patient, selectedModel);
  const overall = result.overallRiskLevel;
  const ht = result.hypertension;
  const db = result.diabetes;

  const getRiskBadge = (level) => {
    switch (level) {
      case 'Critical': return <span className="badge badge-risk-critical">{t('risk_critical')}</span>;
      case 'High': return <span className="badge badge-risk-high">{t('risk_high')}</span>;
      case 'Moderate': return <span className="badge badge-risk-moderate">{t('risk_moderate')}</span>;
      default: return <span className="badge badge-risk-low">{t('risk_low')}</span>;
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div 
        className="card-box w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl p-0 flex flex-col overflow-hidden" 
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
              <BrainCircuit size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('cdssTitle')}</h2>
              <p className="text-2xs text-slate-500">{t('cdssSubtitle').replace('{name}', patient.name).replace('{id}', patient.id)}</p>
            </div>
          </div>
          <button type="button" className="btn-icon-xs" onClick={onClose} aria-label={t('cdssCloseAria')}><X size={16} /></button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* Model Selector Bar */}
          <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50 flex justify-between items-center flex-wrap gap-2">
            <span className="text-xs font-bold text-sky-950">{t('cdssModelLabel')}:</span>
            <div className="flex gap-1.5 flex-wrap">
              {Object.values(RISK_SCORING_MODELS).map((m) => (
                <button 
                  type="button"
                  key={m}
                  className={`btn text-xs ${selectedModel === m ? 'btn-primary font-bold' : 'btn-secondary bg-white'}`}
                  onClick={() => setSelectedModel(m)}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Top Metric Cards */}
          <div className="grid-3-col gap-3">
            <div className="metric-box border-l-4 border-l-sky-600">
              <span className="metric-label">{t('cdssOverallTier')}</span>
              <div className="flex items-center gap-2 mt-1">
                {getRiskBadge(overall)}
                <span className="text-xs text-slate-600 font-mono font-bold">({result.riskPercentage}%)</span>
              </div>
            </div>

            <div className="metric-box border-l-4 border-l-emerald-600">
              <span className="metric-label">{t('cdssConfidence')}</span>
              <div className="text-xl font-extrabold text-emerald-800 mt-1">{result.confidenceScore}%</div>
              <span className="metric-sub">{t('cdssCrossValidation')}</span>
            </div>

            <div className="metric-box border-l-4 border-l-amber-600">
              <span className="metric-label">{t('cdssSuggestedRecall')}</span>
              <div className="text-xl font-extrabold text-amber-800 mt-1">{result.followUpDays} {t('daysLabel')}</div>
              <span className="metric-sub">{result.requiresReferral ? t('cdssReferralAdvised') : t('cdssCommunityMonitoring')}</span>
            </div>
          </div>

          {/* Disease Risk Breakdown */}
          <div className="grid-2-col gap-4">
            {/* Hypertension */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex justify-between items-center">
                <strong className="text-xs text-slate-900 flex items-center gap-1.5">
                  <Heart size={16} className="text-sky-600" /> {t('wizHtnRiskTitle')}
                </strong>
                <span className="badge badge-risk-high">{ht.riskScore}%</span>
              </div>
              <p className="text-2xs text-slate-600">{t('wizCategoryLabel')}: <strong>{ht.category}</strong></p>

              <div>
                <strong className="text-2xs text-slate-700 block mb-1">{t('wizKeyFactorsTitle')}:</strong>
                <div className="space-y-1">
                  {ht.explanations?.map((exp, idx) => (
                    <div key={idx} className="p-2 bg-white rounded border border-slate-200 text-2xs flex justify-between items-center">
                      <span className="text-slate-900">{exp.feature}: {exp.detail}</span>
                      <span className="badge badge-risk-moderate text-3xs">{exp.impact}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Diabetes */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex justify-between items-center">
                <strong className="text-xs text-slate-900 flex items-center gap-1.5">
                  <Activity size={16} className="text-amber-600" /> {t('wizDiabetesRiskTitle')}
                </strong>
                <span className="badge badge-risk-moderate">{db.riskScore}%</span>
              </div>
              <p className="text-2xs text-slate-600">{t('wizCategoryLabel')}: <strong>{db.category}</strong></p>

              <div>
                <strong className="text-2xs text-slate-700 block mb-1">{t('wizKeyFactorsTitle')}:</strong>
                <div className="space-y-1">
                  {db.explanations?.map((exp, idx) => (
                    <div key={idx} className="p-2 bg-white rounded border border-slate-200 text-2xs flex justify-between items-center">
                      <span className="text-slate-900">{exp.feature}: {exp.detail}</span>
                      <span className="badge badge-risk-moderate text-3xs">{exp.impact}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Plain Language Clinical Recommendation */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1">
            <strong className="text-xs text-slate-900 block flex items-center gap-1.5">
              <Sparkles size={14} className="text-sky-600" /> {t('cdssSummaryLabel')}:
            </strong>
            <p className="text-xs text-slate-700 leading-relaxed">
              {result.whyThisResult}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          <button type="button" className="btn btn-secondary text-xs" onClick={onClose}>{t('closeBtn')}</button>
          {result.requiresReferral && onOpenReferral && (
            <button 
              type="button"
              className="btn btn-primary text-xs flex items-center gap-1.5 font-bold"
              onClick={() => {
                onClose();
                onOpenReferral(patient);
              }}
            >
              <Hospital size={14} /> {t('cdssDispatchReferralBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
