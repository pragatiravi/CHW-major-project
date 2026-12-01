import { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  Bot, 
  User, 
  Volume2, 
  AlertTriangle, 
  PhoneCall, 
  FileText, 
  Wifi, 
  Info, 
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  Copy,
  CheckCircle2,
  RotateCcw,
  History,
  Trash2,
  Clock
} from 'lucide-react';
import { detectClinicalRedFlag } from '../../lib/chat/redFlagDetector';
import { logChatInteraction } from '../../lib/chat/chatLogger';
import {
  saveChatMessageToHistory,
  updateChatMessageRatingInHistory,
  loadChatHistoryForThread,
  archiveAndStartNewChat,
  setActiveChatSessionId,
  markActiveChatResumed,
  clearThreadChatHistory,
  getChatThreadKey,
  getActiveChatSessionId
} from '../../lib/ai/aiHistoryStore';
import { speakText, stopSpeech } from '../../lib/speech/speechSynthesis';
import VoiceInputButton from '../shared/VoiceInputButton';
import { useLanguage } from '../shared/LanguageContext';
import { useToast } from '../shared/ToastContainer';
import { supabase } from '../../lib/supabaseClient';

let msgCounter = 1;
function createMessageId(prefix) {
  msgCounter += 1;
  return `${prefix}-${Date.now()}-${msgCounter}`;
}

function getCurrentTimeStr() {
  const now = new Date();
  const hours = now.getHours().toString().padStart(2, '0');
  const minutes = now.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getChatErrorMessage(t, code) {
  const keys = {
    no_key: 'chatError_noKey', bad_model: 'chatError_badModel',
    unauthenticated: 'chatError_unauthenticated', rate_limited: 'chatError_rateLimited',
    demo_rate_limited: 'chatError_rateLimited', quota_exceeded: 'chatError_quota',
    overloaded: 'chatError_overloaded', invalid_api_key: 'chatError_invalidKey',
    malformed_response: 'chatError_malformed', timeout: 'chatError_timeout',
    network_error: 'chatError_network', upstream_error: 'chatError_upstream'
  };
  return t(keys[code] || 'chatError_upstream');
}

export default function HealthAssistantChat({ 
  currentUser, 
  patientContext = null, 
  embedded = false,
  onGenerateEmergencySlip = null
}) {
  const { language, t } = useLanguage();
  const { toastWarning, toastInfo } = useToast();

  const threadKey = getChatThreadKey(currentUser?.id, patientContext?.id);
  const makeWelcomeMsg = (lang) => ({
    id: 'welcome',
    sender: 'bot',
    text: getWelcomeMessage(lang),
    timestamp: getCurrentTimeStr(),
    source: 'system'
  });

  const [messages, setMessages] = useState(() => [makeWelcomeMsg(language)]);
  const [pastSessions, setPastSessions] = useState([]);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [aiConnected, setAiConnected] = useState(false);
  const activeSessionRef = useRef(getActiveChatSessionId(threadKey));

  const persistMessage = (msg) => {
    const nowIso = msg.created_at || new Date().toISOString();
    saveChatMessageToHistory({
      ...msg,
      thread_key: threadKey,
      session_id: activeSessionRef.current,
      user_id: currentUser?.id || 'anon',
      patient_id: patientContext?.id || null,
      created_at: nowIso
    });
  };

  const handleClearChat = async () => {
    stopSpeech();
    const nextSessionId = archiveAndStartNewChat({
      userId: currentUser?.id,
      patientId: patientContext?.id
    });
    activeSessionRef.current = nextSessionId;
    setMessages([makeWelcomeMsg(language)]);
    const res = await loadChatHistoryForThread({
      userId: currentUser?.id,
      patientId: patientContext?.id,
      currentUser,
      isOffline: !isOnline
    });
    setPastSessions(res.pastSessions);
    toastInfo(t('chatHistoryArchivedToast'));
  };

  const handleOpenPastSession = async (session) => {
    stopSpeech();
    setActiveChatSessionId(threadKey, session.sessionId);
    markActiveChatResumed({ userId: currentUser?.id, patientId: patientContext?.id });
    activeSessionRef.current = session.sessionId;
    setMessages([makeWelcomeMsg(language), ...session.messages]);
    setShowHistoryPanel(false);
    const res = await loadChatHistoryForThread({
      userId: currentUser?.id,
      patientId: patientContext?.id,
      currentUser,
      isOffline: !isOnline
    });
    setPastSessions(res.pastSessions);
    toastInfo(t('chatHistoryLoadedNotice'));
  };

  const handleDeleteAllHistory = async () => {
    stopSpeech();
    const freshSessionId = await clearThreadChatHistory({
      userId: currentUser?.id,
      patientId: patientContext?.id
    });
    activeSessionRef.current = freshSessionId;
    setPastSessions([]);
    setMessages([makeWelcomeMsg(language)]);
    setShowHistoryPanel(false);
    toastInfo(t('chatHistoryClearedToast'));
  };
  const [consentLogging, setConsentLogging] = useState(false);
  const [activeEmergencySlip, setActiveEmergencySlip] = useState(null);

  const messagesEndRef = useRef(null);
  const streamedReplyRef = useRef('');

  // Auto-detect online/offline status
  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); setAiConnected(false); };
    const handleOffline = () => { setIsOnline(false); setAiConnected(false); };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      stopSpeech();
    };
  }, []);

  // Restore persisted conversation & previous sessions on load / thread change
  const currentUserRef = useRef(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const userIdProp = currentUser?.id || null;
  const userSourceProp = currentUser?.source || null;
  const patientIdProp = patientContext?.id || null;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(async () => {
      const res = await loadChatHistoryForThread({
        userId: userIdProp,
        patientId: patientIdProp,
        currentUser: currentUserRef.current,
        isOffline: !isOnline
      });
      if (cancelled) return;
      activeSessionRef.current = res.activeSessionId;
      setPastSessions(res.pastSessions);
      setMessages(
        res.activeMessages.length > 0
          ? [makeWelcomeMsg(language), ...res.activeMessages]
          : [makeWelcomeMsg(language)]
      );
    });
    return () => {
      cancelled = true;
    };
  }, [userIdProp, userSourceProp, patientIdProp, language, isOnline]);

  // Auto-scroll chat to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const effectiveMode = isOnline ? 'online' : 'offline';

  const quickPrompts = getQuickPrompts(language);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const handleCopyMessage = async (msgId, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 2000);
    } catch {
      // fallback
    }
  };

  const handleRateMessage = (msgId, rating, topic, source) => {
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, rating } : m));
    updateChatMessageRatingInHistory(msgId, rating, threadKey);
    try {
      const feedbackLogs = JSON.parse(localStorage.getItem('chw_chat_feedback') || '[]');
      feedbackLogs.push({
        id: msgId,
        rating,
        topic: topic || 'general',
        source: source || 'unknown',
        timestamp: new Date().toISOString()
      });
      localStorage.setItem('chw_chat_feedback', JSON.stringify(feedbackLogs.slice(-100)));
    } catch {
      // ignore
    }
  };

  const handleSendMessage = async (queryText = null) => {
    const textToSend = (typeof queryText === 'string' ? queryText : inputText).trim();
    if (!textToSend || isTyping) return;

    const userMsg = {
      id: createMessageId('user'),
      sender: 'user',
      text: textToSend,
      timestamp: getCurrentTimeStr(),
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMsg]);
    markActiveChatResumed({ userId: currentUser?.id, patientId: patientContext?.id });
    persistMessage(userMsg);
    setInputText('');
    setIsTyping(true);
    let onlineFailureCode;

    // =========================================================================
    // 1. DETERMINISTIC RED-FLAG DETECTOR (Runs BEFORE any AI or KB search)
    // =========================================================================
    const redFlagResult = detectClinicalRedFlag(textToSend, language);

    if (redFlagResult.isRedFlag) {
      setTimeout(async () => {
        const emergencyAlert = redFlagResult.alert;
        const botEmergencyMsg = {
          id: createMessageId('bot-emergency'),
          sender: 'bot',
          isEmergency: true,
          redFlagCategory: redFlagResult.category,
          matchedKeyword: redFlagResult.matchedKeyword,
          text: `${emergencyAlert.title}: ${emergencyAlert.warning}\n\n${emergencyAlert.action}`,
          emergencyData: emergencyAlert,
          timestamp: getCurrentTimeStr(),
          source: 'red_flag_engine'
        };

        setMessages(prev => [...prev, botEmergencyMsg]);
        persistMessage({ ...botEmergencyMsg, created_at: new Date().toISOString() });
        setIsTyping(false);

        // Optional log if consent given
        await logChatInteraction({
          userId: currentUser?.id,
          language,
          mode: effectiveMode,
          userMessage: textToSend,
          botResponse: botEmergencyMsg.text,
          redFlagDetected: true,
          retrievedTopic: redFlagResult.category,
          consentGiven: consentLogging
        });
      }, 350);
      return;
    }

    // The assistant is online-only. Never substitute a canned or local answer.
    if (!isOnline) {
      onlineFailureCode = 'network_error';
    } else {
      try {
        const isDemo = currentUser?.source === 'local_demo';
        let sessionToken = null;
        if (!isDemo && supabase) {
          const { data } = await supabase.auth.getSession().catch(() => ({ data: null }));
          sessionToken = data?.session?.access_token || null;
        }
        const headers = { 'Content-Type': 'application/json' };
        if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
        if (isDemo) headers['x-chw-demo-session'] = 'true';
        const requestController = new AbortController();
        const requestTimeoutId = setTimeout(() => requestController.abort(), 60_000);
        let response;
        try {
          response = await fetch('/api/chat', {
            method: 'POST', headers, signal: requestController.signal,
            body: JSON.stringify({
              message: textToSend, language,
              history: messages.slice(-6).map(m => ({ role: m.sender === 'user' ? 'user' : 'model', text: m.text })),
              context: {}, stream: true
            })
          });
        } finally {
          clearTimeout(requestTimeoutId);
        }
        if (response.ok && response.headers.get('content-type')?.includes('text/event-stream') && response.body) {
          const streamedMessage = { id: createMessageId('bot'), sender: 'bot', text: '', timestamp: getCurrentTimeStr(), source: 'online_ai' };
          setMessages(prev => [...prev, streamedMessage]);
          setAiConnected(true);
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          streamedReplyRef.current = '';
          while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
            const lines = buffer.split(/\r?\n/);
            buffer = done ? '' : (lines.pop() || '');
            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              try {
                const event = JSON.parse(line.slice(5).trim());
                if (event.delta) {
                  streamedReplyRef.current += event.delta;
                  setMessages(prev => prev.map(msg => msg.id === streamedMessage.id ? { ...msg, text: streamedReplyRef.current } : msg));
                }
                if (event.error) throw new Error(event.error);
              } catch (streamError) {
                if (streamError instanceof SyntaxError) continue;
                throw streamError;
              }
            }
            if (done) break;
          }
          setIsTyping(false);
          persistMessage({
            ...streamedMessage,
            text: streamedReplyRef.current,
            created_at: new Date().toISOString()
          });
          await logChatInteraction({ userId: currentUser?.id, language, mode: 'online', userMessage: textToSend, botResponse: streamedReplyRef.current, redFlagDetected: false, consentGiven: consentLogging });
          return;
        }
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.reply) {
          if (data.wasTruncated) toastWarning(t('chatInputShortened'));
          const botMsg = {
            id: createMessageId('bot'), sender: 'bot', text: data.reply,
            timestamp: getCurrentTimeStr(), source: data.source || 'online_ai',
            badge: data.badge || 'online_ai',
            disclaimer: t('chatAiGeneratedDisclaimer')
          };
          setMessages(prev => [...prev, botMsg]);
          setAiConnected(true);
          persistMessage({ ...botMsg, created_at: new Date().toISOString() });
          await logChatInteraction({ userId: currentUser?.id, language, mode: 'online', userMessage: textToSend, botResponse: botMsg.text, redFlagDetected: false, consentGiven: consentLogging });
          setIsTyping(false);
          return;
        }
        onlineFailureCode = data.code || (response.status === 401 ? 'unauthenticated' : 'upstream_error');
        console.warn('[chat] request failed:', onlineFailureCode);
      } catch (err) {
        console.warn('[chat] request failed:', err?.name || 'network');
        onlineFailureCode = err?.name === 'AbortError' ? 'timeout' : 'network_error';
      }
    }
    const botMsg = {
      id: createMessageId('bot-error'), sender: 'bot',
      text: getChatErrorMessage(t, onlineFailureCode),
      timestamp: getCurrentTimeStr(), source: 'chat_error', retryText: textToSend
    };
    setAiConnected(false);
    setMessages(prev => [...prev, botMsg]);
    setIsTyping(false);
  };

  const handleReadAloud = (text) => {
    stopSpeech();
    speakText(text, {
      lang: language,
      onVoiceUnavailable: () => {
        toastWarning(t('chatVoiceUnavailable'));
      }
    });
  };

  const handleGenerateEmergencyReport = (msg) => {
    const reportData = {
      patientName: patientContext?.name || t('chatDefaultPatient'),
      patientId: patientContext?.id || patientContext?.legacy_id || 'ID-EMERGENCY',
      village: patientContext?.village || t('chatDefaultVillage'),
      trigger: msg.matchedKeyword || msg.redFlagCategory || t('criticalRisk'),
      detectedAt: new Date().toLocaleString(),
      reportedBy: currentUser?.name || t('chatAssistantTitle'),
      adviceGiven: t('chatDefaultAdvice')
    };

    if (onGenerateEmergencySlip) {
      onGenerateEmergencySlip(reportData);
    } else {
      setActiveEmergencySlip(reportData);
    }
  };

  return (
    <div className={`health-assistant-chat-container ${embedded ? 'embedded' : ''}`}>
      {/* 1. CHAT HEADER & MODE INDICATOR */}
      <div className="chat-header">
        <div className="chat-header-identity">
          <div className="chat-avatar bot-avatar">
            <Bot size={22} />
          </div>
          <div>
            <h3 className="chat-title">
              {language === 'kn' ? 'ಆರೋಗ್ಯ ಸಹಾಯಕ (Health Assistant)' :
               language === 'hi' ? 'स्वास्थ्य सहायक (Health Assistant)' :
               language === 'mr' ? 'आरोग्य सहाय्यक (Health Assistant)' :
               'CHW Health Assistant'}
            </h3>
            <span className="chat-subtitle">
              {language === 'kn' ? 'ಮಧುಮೇಹ ಮತ್ತು ರಕ್ತದೊತ್ತಡ ಕ್ಲಿನಿಕಲ್ ಗೈಡ್' :
               language === 'hi' ? 'मधुमेह और उच्च रक्तचाप क्लिनिकल गाइड' :
               language === 'mr' ? 'मधुमेह आणि रक्तदाब क्लिनिकल मार्गदर्शक' :
               'NCD Clinical & Lifestyle Support'}
            </span>
          </div>
        </div>

        <div className="chat-mode-control">
          <span className={`chat-mode-badge ${aiConnected ? 'mode-online' : 'mode-offline'}`}>
            <Wifi size={14} className="mode-icon" />
            <span>{aiConnected ? t('chatConnected') : (isOnline ? t('chatNotConnected') : t('chatDeviceOffline'))}</span>
          </span>
          <button
            type="button"
            className="chat-mode-toggle-btn"
            onClick={() => setShowHistoryPanel(prev => !prev)}
            aria-label={t('chatHistoryBtn')}
            title={t('chatHistoryTitle')}
          >
            <History size={12} />
            <span>{t('chatHistoryBtn')} ({pastSessions.length})</span>
          </button>
          <button 
            type="button"
            className="chat-mode-toggle-btn"
            onClick={handleClearChat}
            aria-label={t('chatNewChatBtn')}
            title={t('chatNewChatBtn')}
          >
            <RotateCcw size={12} />
            <span>{t('chatNewChatBtn')}</span>
          </button>
        </div>
      </div>

      {/* Saved Previous Chat Sessions Drawer */}
      {showHistoryPanel && (
        <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 max-h-56 overflow-y-auto">
          <div className="flex justify-between items-center gap-2">
            <strong className="text-xs text-slate-900 flex items-center gap-1.5">
              <History size={13} className="text-sky-600" />
              <span>{t('chatHistoryTitle')} ({pastSessions.length})</span>
            </strong>
            {(pastSessions.length > 0 || messages.length > 1) && (
              <button
                type="button"
                className="btn btn-secondary text-3xs py-0.5 px-2 text-rose-700"
                onClick={handleDeleteAllHistory}
              >
                <Trash2 size={11} />
                <span>{t('chatHistoryDeleteAllBtn')}</span>
              </button>
            )}
          </div>

          {pastSessions.length === 0 ? (
            <p className="text-2xs text-slate-500">{t('chatHistoryEmpty')}</p>
          ) : (
            <div className="space-y-1.5">
              {pastSessions.map(sess => (
                <div key={sess.sessionId} className="p-2 rounded-lg border border-slate-200 bg-white flex justify-between items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-3xs text-slate-500 font-mono">
                      <Clock size={10} />
                      <span>{new Date(sess.lastMessageAt).toLocaleString()}</span>
                      <span>• {sess.messageCount} {t('chatHistoryMessagesCount')}</span>
                    </div>
                    <p className="text-2xs text-slate-800 truncate mt-0.5">{sess.preview}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary text-3xs py-1 px-2 shrink-0"
                    onClick={() => handleOpenPastSession(sess)}
                  >
                    {t('chatHistoryLoadBtn')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. PROMINENT MEDICAL DISCLAIMER */}
      <div className="chat-disclaimer-banner" role="note">
        <Info size={16} className="disclaimer-icon" />
        <p className="disclaimer-text">
          {language === 'kn' ? 'ವೈದ್ಯಕೀಯ ಎಚ್ಚರಿಕೆ: ಈ ಸಹಾಯಕ ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ನೀಡುತ್ತದೆ. ಇದು ವೈದ್ಯರ ಬದಲಿಯಲ್ಲ. ತೀವ್ರ ಎದೆನೋವು ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆಗೆ ತಕ್ಷಣ 108 ಗೆ ಕರೆ ಮಾಡಿ.' :
           language === 'hi' ? 'चिकित्सा अस्वीकरण: यह सहायक सामान्य स्वास्थ्य जानकारी देता है। यह डॉक्टर का विकल्प नहीं है। गंभीर सीने में दर्द या सांस की तकलीफ होने पर तुरंत 108 पर कॉल करें।' :
           language === 'mr' ? 'वैद्यकीय अस्वीकरण: हा सहाय्यक सामान्य आरोग्य माहिती देतो. हा डॉक्टरांचा पर्याय नाही. छातीत तीव्र वेदना किंवा श्वास घेण्यास त्रास झाल्यास त्वरित 108 वर संपर्क साधा.' :
           'Clinical Disclaimer: Provides general health information. Does not replace certified medical diagnosis or prescriptions. In emergencies, call 108 immediately.'}
        </p>
      </div>

      {/* 3. MESSAGE STREAM */}
      <div className="chat-messages-scroll" role="log" aria-live="polite">
        {messages.map(msg => (
          <div 
            key={msg.id} 
            className={`chat-bubble-row ${msg.sender === 'user' ? 'row-user' : 'row-bot'}`}
          >
            {msg.sender === 'bot' && (
              <div className="bubble-avatar bot">
                {msg.isEmergency ? <AlertTriangle size={18} color="#dc2626" /> : <Bot size={18} />}
              </div>
            )}

            <div className={`chat-bubble ${msg.sender} ${msg.isEmergency ? 'bubble-emergency' : ''}`}>
              {/* Emergency Alert Card */}
              {msg.isEmergency ? (
                <div className="emergency-alert-card">
                  <div className="emergency-alert-header">
                    <AlertTriangle size={20} className="emergency-pulse-icon" />
                    <h4>{msg.emergencyData?.title || 'CRITICAL EMERGENCY DETECTED'}</h4>
                  </div>
                  <p className="emergency-alert-body">{msg.text}</p>
                  
                  {msg.matchedKeyword && (
                    <div className="emergency-matched-trigger">
                      <strong>{t('chatTriggerKeyword')}</strong> <code>{msg.matchedKeyword}</code>
                    </div>
                  )}

                  <div className="emergency-action-buttons">
                    <a href="tel:108" className="btn-call-108" role="button">
                      <PhoneCall size={18} />
                      <span>{msg.emergencyData?.callBtn || t('sos')}</span>
                    </a>

                    <button 
                      type="button" 
                      className="btn-emergency-slip"
                      onClick={() => handleGenerateEmergencyReport(msg)}
                    >
                      <FileText size={16} />
                      <span>{msg.emergencyData?.reportBtn || t('refer')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="bubble-text">{msg.text}</p>
                  
                  {/* Source Badge — HONEST: reflects what actually produced the answer */}
                  {['online_ai', 'online_ai_verified', 'online_ai_general'].includes(msg.source) ? (
                    <div className="bubble-fallback-tag" style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0', color: '#065f46' }}>
                      <Sparkles size={13} className="text-emerald-600" />
                      <span>{msg.source === 'online_ai_verified' ? (t('onlineAiVerified') || 'Online AI + verified guide') : (t('onlineAiGeneral') || 'Online AI (general answer)')}</span>
                    </div>
                  ) : (msg.source === 'red_flag_pregnancy' || msg.source === 'red_flag_engine' || msg.badge === 'urgent_referral') ? (
                    <div className="bubble-fallback-tag" style={{ backgroundColor: '#fef2f2', borderColor: '#fecaca', color: '#991b1b' }}>
                      <AlertTriangle size={13} />
                      <span>{t('urgentReferralBadge') || (language === 'kn' ? 'ತುರ್ತು ಎಚ್ಚರಿಕೆ' : language === 'hi' ? 'आपातकालीन अलर्ट' : language === 'mr' ? 'आणीबाणी अलर्ट' : 'Emergency alert')}</span>
                    </div>
                  ) : null}
                  {/* Show why AI fell back (e.g., timeout, bad key) */}
                  {msg.retryText && <button type="button" className="chat-mode-toggle-btn" onClick={() => handleSendMessage(msg.retryText)}>{t('chatRetry')}</button>}
                  {msg.fallbackReason && (
                    <p style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px', fontStyle: 'italic' }}>
                      ℹ️ {msg.fallbackReason}
                    </p>
                  )}
                </>
              )}

              {/* Bubble Footer with timestamp, Copy, TTS, and Thumbs Up/Down */}
              <div className="bubble-meta" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                <span className="bubble-time">{msg.timestamp}</span>
                {msg.sender === 'bot' && !msg.isEmergency && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' }}>
                    <button 
                      type="button" 
                      className="bubble-audio-btn"
                      onClick={() => handleCopyMessage(msg.id, msg.text)}
                      aria-label={t('chatCopyLabel')}
                      title={t('copyResponseButton')}
                      style={{ padding: '3px 5px', fontSize: '11px', display: 'flex', alignItems: 'center' }}
                    >
                      {copiedMsgId === msg.id ? <CheckCircle2 size={13} color="#059669" /> : <Copy size={13} />}
                    </button>
                    <button 
                      type="button" 
                      className="bubble-audio-btn"
                      onClick={() => handleReadAloud(msg.text)}
                      aria-label={t('speechReadAloudButton')}
                      title={t('speechReadAloudButton')}
                      style={{ padding: '3px 5px', fontSize: '11px', display: 'flex', alignItems: 'center' }}
                    >
                      <Volume2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="bubble-audio-btn"
                      onClick={() => handleRateMessage(msg.id, 'up', msg.topic, msg.source)}
                      aria-label={t('chatHelpfulLabel')}
                      title={t('chatHelpfulLabel')}
                      style={{ 
                        padding: '3px 5px', 
                        fontSize: '11px', 
                        display: 'flex', 
                        alignItems: 'center',
                        color: msg.rating === 'up' ? '#059669' : 'inherit'
                      }}
                    >
                      <ThumbsUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="bubble-audio-btn"
                      onClick={() => handleRateMessage(msg.id, 'down', msg.topic, msg.source)}
                      aria-label={t('chatUnhelpfulLabel')}
                      title={t('chatUnhelpfulLabel')}
                      style={{ 
                        padding: '3px 5px', 
                        fontSize: '11px', 
                        display: 'flex', 
                        alignItems: 'center',
                        color: msg.rating === 'down' ? '#dc2626' : 'inherit'
                      }}
                    >
                      <ThumbsDown size={13} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {msg.sender === 'user' && (
              <div className="bubble-avatar user">
                <User size={18} />
              </div>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="chat-bubble-row row-bot">
            <div className="bubble-avatar bot"><Bot size={18} /></div>
            <div className="chat-bubble bot typing-indicator-bubble">
              <span className="dot"></span>
              <span className="dot"></span>
              <span className="dot"></span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 4. QUICK PROMPT PILLS */}
      <div className="chat-quick-prompts">
        {quickPrompts.map((prompt, idx) => (
          <button 
            key={idx}
            type="button"
            className="quick-prompt-pill"
            onClick={() => handleSendMessage(prompt)}
          >
            <Sparkles size={12} className="pill-sparkle" />
            <span>{prompt}</span>
          </button>
        ))}
      </div>

      {/* 5. CONSENT CHECKBOX & INPUT FORM */}
      <div className="chat-input-wrapper">
        <label className="chat-consent-row">
          <input 
            type="checkbox" 
            checked={consentLogging} 
            onChange={(e) => setConsentLogging(e.target.checked)}
            className="consent-checkbox"
          />
          <span className="consent-text">
            {language === 'kn' ? 'ಕ್ಲಿನಿಕಲ್ ಫಾಲೋ-ಅಪ್‌ಗಾಗಿ ಸಂಭಾಷಣೆಯನ್ನು ಉಳಿಸಲು ಒಪ್ಪಿಗೆ (Consent to store chat)' :
             language === 'hi' ? 'फॉलो-अप के लिए बातचीत सुरक्षित करने की सहमति (Consent to store chat)' :
             language === 'mr' ? 'फॉलो-अपसाठी संभाषण जतन करण्यास संमती (Consent to store chat)' :
             'Consent to log interaction for clinical continuity'}
          </span>
        </label>

        <form 
          className="chat-input-form" 
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
        >
          <input 
            type="text"
            className="chat-text-input"
            placeholder={t('chatInputPlaceholderText')}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={isTyping}
            aria-label={t('chatInputPlaceholderText')}
          />

          <VoiceInputButton 
            onTranscript={(spokenText) => {
              setInputText(prev => (prev ? `${prev} ${spokenText}` : spokenText));
            }}
            language={language}
          />

          <button 
            type="submit" 
            className="chat-send-btn"
            disabled={!inputText.trim() || isTyping}
            aria-label={t('chatSendLabel')}
          >
            <Send size={18} />
          </button>
        </form>
      </div>

      {/* 6. MODAL: EMERGENCY SLIP REPORT PREVIEW */}
      {activeEmergencySlip && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card emergency-slip-modal">
            <div className="modal-header emergency-header">
              <div className="emergency-title-box">
                <AlertTriangle size={24} color="#dc2626" />
                <h3>{t('chatSlipTitle')}</h3>
              </div>
              <button 
                type="button" 
                className="btn-icon close-btn" 
                onClick={() => setActiveEmergencySlip(null)}
                aria-label={t('close')}
              >
                ✕
              </button>
            </div>

            <div className="emergency-slip-content">
              <div className="emergency-notice-banner">
                {t('chatSlipNotice')}
              </div>

              <div className="emergency-details-grid">
                <div><strong>{t('chatSlipPatientName')}</strong> {activeEmergencySlip.patientName}</div>
                <div><strong>{t('chatSlipId')}</strong> {activeEmergencySlip.patientId}</div>
                <div><strong>{t('chatSlipVillage')}</strong> {activeEmergencySlip.village}</div>
                <div><strong>{t('chatSlipTime')}</strong> {activeEmergencySlip.detectedAt}</div>
                <div className="full-width">
                  <strong>{t('chatSlipTrigger')}</strong> 
                  <span className="badge badge-risk-critical" style={{ marginLeft: '8px' }}>
                    {activeEmergencySlip.trigger}
                  </span>
                </div>
                <div className="full-width">
                  <strong>{t('chatSlipDirective')}</strong> {activeEmergencySlip.adviceGiven}
                </div>
                <div className="full-width">
                  <strong>{t('chatSlipPreparedBy')}</strong> {activeEmergencySlip.reportedBy}
                </div>
              </div>

              <div className="emergency-slip-actions">
                <a href="tel:108" className="btn btn-primary" style={{ backgroundColor: '#dc2626', borderColor: '#b91c1c' }}>
                  <PhoneCall size={16} /> {t('chatSlipDial108')}
                </a>
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  onClick={() => {
                    window.print();
                  }}
                >
                  <FileText size={16} /> {t('chatSlipPrint')}
                </button>
                <button 
                  type="button" 
                  className="btn btn-secondary"
                  onClick={() => setActiveEmergencySlip(null)}
                >
                  {t('close')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getWelcomeMessage(lang) {
  switch (lang) {
    case 'kn':
      return 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಸಮುದಾಯ ಆರೋಗ್ಯ ಸಹಾಯಕ. ಮಧುಮೇಹ (ಶುಗರ್), ರಕ್ತದೊತ್ತಡ (ಬಿಪಿ), ಆಹಾರ ಪದ್ಧತಿ ಮತ್ತು ಔಷಧಿಗಳ ಬಗ್ಗೆ ನೀವು ನನ್ನನ್ನು ಕೇಳಬಹುದು.';
    case 'hi':
      return 'नमस्ते! मैं आपका सामुदायिक स्वास्थ्य सहायक हूं। आप मुझसे मधुमेह (शुगर), रक्तचाप (बीपी), खानपान और दवाओं के बारे में पूछ सकते हैं।';
    case 'mr':
      return 'नमस्कार! मी आपला समुदाय आरोग्य सहाय्यक आहे. आपण मला मधुमेह, रक्तदाब, आहार आणि औषधांबद्दल विचारू शकता.';
    default:
      return 'Hello! I am your CHW Health Assistant. Ask me about blood pressure, blood glucose ranges, diet, medications, or community referral guidelines.';
  }
}

function getQuickPrompts(lang) {
  switch (lang) {
    case 'kn':
      return [
        'ಸಾಮಾನ್ಯ ಬಿಪಿ ಎಷ್ಟು?',
        'ಶುಗರ್ ರೋಗಿಗಳಿಗೆ ಆಹಾರ',
        'ಲೋ ಶುಗರ್ ಲಕ್ಷಣಗಳು',
        'ಪಿಎಚ್‌ಸಿ ರೆಫರ್ ಯಾವಾಗ?'
      ];
    case 'hi':
      return [
        'सामान्य बीपी कितना है?',
        'शुगर में क्या खाएं?',
        'लो शुगर के लक्षण',
        'डॉक्टर को कब दिखाएं?'
      ];
    case 'mr':
      return [
        'सामान्य रक्तदाब किती असावा?',
        'मधुमेहातील आहार कोणता?',
        'लो शुगरची लक्षणे',
        'पीएचसीला कधी पाठवावे?'
      ];
    default:
      return [
        'What is normal BP?',
        'Millet diet for diabetes',
        'Low sugar symptoms',
        'When to refer to PHC?'
      ];
  }
}
