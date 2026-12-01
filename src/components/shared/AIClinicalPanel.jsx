import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sparkles,
  RefreshCw,
  Volume2,
  AlertTriangle,
  CheckCircle2,
  Send,
  FileText,
  WifiOff,
  History,
  Trash2,
  Clock
} from 'lucide-react';
import { analyzeWithAI, buildLocalClinicalAnalysis } from '../../lib/ai/clinicalAi';
import {
  saveAiAnalysisRecord,
  loadAiAnalysisRecords,
  clearAiAnalysisRecords
} from '../../lib/ai/aiHistoryStore';
import { speakText, stopSpeech } from '../../lib/speech/speechSynthesis';
import { useLanguage } from './LanguageContext';
import { useToast } from './ToastContainer';

export default function AIClinicalPanel({
  task = 'global_assistant',
  payload = {},
  title,
  subtitle,
  currentUser = null,
  isOffline = false,
  compact = false,
  allowFollowUp = true,
  onInsertNotes = null,
  analysisKey = ''
}) {
  const { t, language } = useLanguage();
  const { toastWarning, toastSuccess, toastInfo } = useToast();
  const [analysis, setAnalysis] = useState(() => buildLocalClinicalAnalysis({ task, payload, language }));
  const [isLoading, setIsLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRecords, setHistoryRecords] = useState([]);
  const [activeQuestionLabel, setActiveQuestionLabel] = useState('');
  const payloadRef = useRef(payload);
  const userRef = useRef(currentUser);

  useEffect(() => {
    payloadRef.current = payload;
    userRef.current = currentUser;
  }, [payload, currentUser]);

  const patientId = payload?.patient?.id || null;
  const userId = currentUser?.id || null;
  const scopeAllForUser = task === 'global_assistant';

  const refreshHistoryList = useCallback(async () => {
    const recs = await loadAiAnalysisRecords({
      userId: userRef.current?.id,
      task,
      patientId: payloadRef.current?.patient?.id || null,
      scopeAllForUser
    });
    setHistoryRecords(recs);
  }, [task, scopeAllForUser]);

  const runAnalysis = useCallback(async (customQuestion = '', { forceSave = false } = {}) => {
    setIsLoading(true);
    setActiveQuestionLabel(customQuestion || '');
    try {
      const result = await analyzeWithAI({
        task,
        payload: payloadRef.current,
        language,
        currentUser: userRef.current,
        question: customQuestion,
        isOffline
      });
      setAnalysis(result);
      await saveAiAnalysisRecord({
        userId: userRef.current?.id,
        task,
        patientId: payloadRef.current?.patient?.id || null,
        patientName: payloadRef.current?.patient?.name || null,
        question: customQuestion,
        analysis: result,
        language,
        forceSave: forceSave || Boolean(customQuestion)
      });
      await refreshHistoryList();
    } finally {
      setIsLoading(false);
    }
  }, [task, language, isOffline, refreshHistoryList]);

  useEffect(() => {
    let cancelled = false;
    const localSnapshot = buildLocalClinicalAnalysis({ task, payload: payloadRef.current, language });

    Promise.resolve().then(async () => {
      if (cancelled) return;
      setAnalysis(localSnapshot);
      setActiveQuestionLabel('');
      setIsLoading(true);
      try {
        const result = await analyzeWithAI({
          task,
          payload: payloadRef.current,
          language,
          currentUser: userRef.current,
          question: '',
          isOffline
        });
        if (cancelled) return;
        setAnalysis(result);
        await saveAiAnalysisRecord({
          userId: userRef.current?.id,
          task,
          patientId: payloadRef.current?.patient?.id || null,
          patientName: payloadRef.current?.patient?.name || null,
          question: '',
          analysis: result,
          language,
          forceSave: false
        });
        const recs = await loadAiAnalysisRecords({
          userId: userRef.current?.id,
          task,
          patientId: payloadRef.current?.patient?.id || null,
          scopeAllForUser
        });
        if (!cancelled) setHistoryRecords(recs);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [task, language, isOffline, analysisKey, userId, patientId, scopeAllForUser]);

  useEffect(() => () => stopSpeech(), []);

  const handleAsk = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || isLoading) return;
    setQuestion('');
    await runAnalysis(trimmed, { forceSave: true });
  };

  const handleReadAloud = () => {
    stopSpeech();
    const spoken = [
      analysis.urgentAlert || '',
      analysis.summary || '',
      ...(analysis.recommendations || []).slice(0, 2)
    ].filter(Boolean).join('. ');
    speakText(spoken, {
      lang: language,
      onVoiceUnavailable: () => toastWarning(t('chatVoiceUnavailable'))
    });
  };

  const handleInsert = () => {
    if (!onInsertNotes || !analysis) return;
    const text = [
      analysis.summary,
      ...(analysis.recommendations || []).slice(0, 3).map(r => `- ${r}`)
    ].filter(Boolean).join('\n');
    onInsertNotes(text);
    toastSuccess(t('aiNotesInsertedToast'));
  };

  const handleLoadRecord = (record) => {
    setAnalysis({
      summary: record.summary,
      keyFindings: record.keyFindings || [],
      recommendations: record.recommendations || [],
      urgentAlert: record.urgentAlert || null,
      source: record.source || 'offline_clinical_ai'
    });
    setActiveQuestionLabel(record.question || '');
    setHistoryOpen(false);
    toastInfo(t('aiHistoryLoadedToast'));
  };

  const handleClearHistory = async () => {
    await clearAiAnalysisRecords({
      userId: userRef.current?.id,
      task,
      patientId: payloadRef.current?.patient?.id || null,
      scopeAllForUser
    });
    setHistoryRecords([]);
    toastInfo(t('aiHistoryClearedToast'));
  };

  const isOnlineAi = analysis?.source === 'gemini_ai';

  return (
    <section className={`card-box border border-sky-200 bg-sky-50/40 ${compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3.5'}`} aria-label={title || t('aiCopilotTitle')}>
      {/* Header */}
      <div className="flex justify-between items-start flex-wrap gap-2">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <Sparkles size={16} aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <strong className="text-xs font-bold text-slate-900">{title || t('aiCopilotTitle')}</strong>
              <span className={`badge text-3xs flex items-center gap-1 ${isOnlineAi ? 'badge-risk-low' : 'badge-neutral'}`}>
                {!isOnlineAi && <WifiOff size={10} aria-hidden="true" />}
                <span>{isOnlineAi ? t('aiOnlineBadge') : t('aiOfflineBadge')}</span>
              </span>
            </div>
            {subtitle && <p className="text-2xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            className="btn btn-secondary text-2xs py-1 px-2"
            onClick={() => setHistoryOpen(prev => !prev)}
            title={t('aiHistoryBtn')}
            aria-label={t('aiHistoryBtn')}
          >
            <History size={13} aria-hidden="true" />
            <span>{t('aiHistoryBtn')} ({historyRecords.length})</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary text-2xs py-1 px-2"
            onClick={handleReadAloud}
            title={t('aiReadAloudBtn')}
            aria-label={t('aiReadAloudBtn')}
          >
            <Volume2 size={13} aria-hidden="true" />
            <span>{t('aiReadAloudBtn')}</span>
          </button>

          {onInsertNotes && (
            <button
              type="button"
              className="btn btn-secondary text-2xs py-1 px-2"
              onClick={handleInsert}
              title={t('aiInsertNotesBtn')}
            >
              <FileText size={13} aria-hidden="true" />
              <span>{t('aiInsertNotesBtn')}</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary text-2xs py-1 px-2.5"
            onClick={() => runAnalysis('', { forceSave: true })}
            disabled={isLoading}
            title={t('aiRefreshBtn')}
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} aria-hidden="true" />
            <span>{isLoading ? t('aiAnalyzingLabel') : t('aiRefreshBtn')}</span>
          </button>
        </div>
      </div>

      {/* Expandable Previous AI Records Panel */}
      {historyOpen && (
        <div className="bg-white border border-sky-200 rounded-lg p-3 space-y-2.5 max-h-64 overflow-y-auto">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100">
            <strong className="text-xs text-slate-900 flex items-center gap-1.5">
              <History size={14} className="text-sky-600" aria-hidden="true" />
              <span>{t('aiHistoryBtn')} ({historyRecords.length})</span>
            </strong>
            {historyRecords.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary text-3xs py-0.5 px-2 text-rose-700"
                onClick={handleClearHistory}
              >
                <Trash2 size={11} aria-hidden="true" />
                <span>{t('aiHistoryClearBtn')}</span>
              </button>
            )}
          </div>

          {historyRecords.length === 0 ? (
            <p className="text-2xs text-slate-500 py-2">{t('aiHistoryEmpty')}</p>
          ) : (
            <div className="space-y-2">
              {historyRecords.map(rec => (
                <div key={rec.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="flex justify-between items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 text-3xs text-slate-500 font-mono">
                      <Clock size={11} aria-hidden="true" />
                      <span>{new Date(rec.created_at).toLocaleString()}</span>
                      {rec.patient_name && <span className="badge badge-neutral text-3xs">{rec.patient_name}</span>}
                      <span className={`badge text-3xs ${rec.source === 'gemini_ai' ? 'badge-risk-low' : 'badge-neutral'}`}>
                        {rec.source === 'gemini_ai' ? t('aiOnlineBadge') : t('aiOfflineBadge')}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary text-3xs py-0.5 px-2"
                      onClick={() => handleLoadRecord(rec)}
                    >
                      {t('aiHistoryViewBtn')}
                    </button>
                  </div>
                  {rec.question && (
                    <div className="text-2xs font-semibold text-sky-900">
                      {t('aiHistoryQuestionPrefix')} {rec.question}
                    </div>
                  )}
                  <p className="text-2xs text-slate-700 line-clamp-2">{rec.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Urgent Red Flag Banner */}
      {analysis?.urgentAlert && (
        <div className="p-2.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-900 text-xs flex items-start gap-2" role="alert">
          <AlertTriangle size={15} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="font-semibold leading-snug">{analysis.urgentAlert}</span>
        </div>
      )}

      {/* Active Follow-Up Question Badge */}
      {activeQuestionLabel && (
        <div className="px-3 py-1.5 rounded-lg bg-sky-100/70 border border-sky-200 text-2xs text-sky-900 font-semibold">
          {t('aiHistoryQuestionPrefix')} {activeQuestionLabel}
        </div>
      )}

      {/* Summary */}
      {analysis?.summary && (
        <p className="text-xs text-slate-800 leading-relaxed bg-white p-3 rounded-lg border border-slate-200">
          {analysis.summary}
        </p>
      )}

      {/* Key Findings & Recommendations */}
      {!compact && (
        <div className="grid-2-col gap-3">
          {Array.isArray(analysis?.keyFindings) && analysis.keyFindings.length > 0 && (
            <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5">
              <strong className="text-2xs uppercase tracking-wider text-slate-600 block">{t('aiFindingsTitle')}</strong>
              <ul className="list-disc pl-4 space-y-1 text-2xs text-slate-700">
                {analysis.keyFindings.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(analysis?.recommendations) && analysis.recommendations.length > 0 && (
            <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5">
              <strong className="text-2xs uppercase tracking-wider text-emerald-700 block">{t('aiRecommendationsTitle')}</strong>
              <ul className="space-y-1 text-2xs text-slate-700">
                {analysis.recommendations.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <CheckCircle2 size={12} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {compact && Array.isArray(analysis?.recommendations) && analysis.recommendations.length > 0 && (
        <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-1">
          <strong className="text-2xs text-emerald-700 block">{t('aiRecommendationsTitle')}</strong>
          <ul className="space-y-1 text-2xs text-slate-700">
            {analysis.recommendations.slice(0, 3).map((item, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Interactive Follow-Up Query */}
      {allowFollowUp && (
        <form onSubmit={handleAsk} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('aiFollowUpPlaceholder')}
            aria-label={t('aiFollowUpPlaceholder')}
            className="form-input text-xs flex-1 bg-white"
            disabled={isLoading}
          />
          <button
            type="submit"
            className="btn btn-primary text-xs"
            disabled={!question.trim() || isLoading}
            aria-label={t('aiAskBtn')}
          >
            <Send size={13} aria-hidden="true" />
            <span>{t('aiAskBtn')}</span>
          </button>
        </form>
      )}
    </section>
  );
}
