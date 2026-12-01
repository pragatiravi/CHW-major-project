import { getActiveDb } from '../db/dexieDb';
import { supabase, isSupabaseConfigured } from '../supabaseClient';

const LS_CHAT_PREFIX = 'chw_ai_chat_history:';
const LS_AI_PREFIX = 'chw_ai_analysis_records:';
const LS_SESSION_PREFIX = 'chw_ai_active_session:';
const MAX_CHAT_ITEMS = 250;
const MAX_AI_ITEMS = 120;

const memoryChatMessages = new Map();
const memoryAiRecords = new Map();
const memoryActiveSessions = new Map();
const memoryExplicitNew = new Map();

function createRecordId(prefix = 'rec') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readLocalJson(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getChatThreadKey(userId, patientId) {
  return `thread:${userId || 'anon'}:${patientId || 'general'}`;
}

export function getAiScopeKey({ userId = null, task = 'global_assistant', patientId = null } = {}) {
  return `ai:${userId || 'anon'}:${task || 'global_assistant'}:${patientId || 'cohort'}`;
}

export function getActiveChatSessionId(threadKey) {
  const cached = memoryActiveSessions.get(threadKey);
  if (cached) return cached;
  const stored = readLocalJson(`${LS_SESSION_PREFIX}${threadKey}`, null);
  if (stored && typeof stored === 'string') {
    memoryActiveSessions.set(threadKey, stored);
    return stored;
  }
  const fresh = createRecordId('sess');
  memoryActiveSessions.set(threadKey, fresh);
  writeLocalJson(`${LS_SESSION_PREFIX}${threadKey}`, fresh);
  return fresh;
}

export function startNewChatSession(threadKey) {
  const fresh = createRecordId('sess');
  memoryActiveSessions.set(threadKey, fresh);
  writeLocalJson(`${LS_SESSION_PREFIX}${threadKey}`, fresh);
  return fresh;
}

export function setActiveChatSessionId(threadKey, sessionId) {
  if (!sessionId) return getActiveChatSessionId(threadKey);
  memoryActiveSessions.set(threadKey, sessionId);
  writeLocalJson(`${LS_SESSION_PREFIX}${threadKey}`, sessionId);
  return sessionId;
}

/**
 * Save or update a single chat message locally in Dexie (and localStorage / memory fallback)
 */
export async function saveChatMessageToHistory(entry) {
  if (!entry || !entry.id) return null;
  const threadKey = entry.thread_key || getChatThreadKey(entry.user_id, entry.patient_id);
  const record = {
    ...entry,
    thread_key: threadKey,
    session_id: entry.session_id || getActiveChatSessionId(threadKey),
    user_id: entry.user_id || 'anon',
    patient_id: entry.patient_id || null,
    created_at: entry.created_at || new Date().toISOString()
  };

  memoryChatMessages.set(record.id, record);

  const existingLs = readLocalJson(`${LS_CHAT_PREFIX}${threadKey}`, []);
  const nextLs = [...existingLs.filter(m => m.id !== record.id), record]
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .slice(-MAX_CHAT_ITEMS);
  writeLocalJson(`${LS_CHAT_PREFIX}${threadKey}`, nextLs);

  const activeDb = getActiveDb();
  if (activeDb?.chat_messages) {
    try {
      await activeDb.chat_messages.put(record);
    } catch {
      // Fallback already saved in memory/localStorage
    }
  }

  return record;
}

export async function updateChatMessageRatingInHistory(messageId, rating, threadKey = null) {
  if (!messageId) return false;
  const inMem = memoryChatMessages.get(messageId);
  if (inMem) {
    memoryChatMessages.set(messageId, { ...inMem, rating });
  }

  if (threadKey) {
    const existingLs = readLocalJson(`${LS_CHAT_PREFIX}${threadKey}`, []);
    const updatedLs = existingLs.map(m => (m.id === messageId ? { ...m, rating } : m));
    writeLocalJson(`${LS_CHAT_PREFIX}${threadKey}`, updatedLs);
  }

  const activeDb = getActiveDb();
  if (activeDb?.chat_messages) {
    try {
      await activeDb.chat_messages.update(messageId, { rating });
    } catch {
      // ignore
    }
  }
  return true;
}

function formatCloudLogPair(row, threadKey) {
  const ts = row.created_at || new Date().toISOString();
  const timeLabel = new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const sessionId = `cloud-${String(ts).slice(0, 10)}`;
  const userMsg = {
    id: `${row.id}-u`,
    thread_key: threadKey,
    session_id: sessionId,
    user_id: row.user_id,
    patient_id: null,
    sender: 'user',
    text: row.user_message,
    timestamp: timeLabel,
    created_at: ts,
    source: 'cloud_log'
  };
  const botMsg = {
    id: `${row.id}-b`,
    thread_key: threadKey,
    session_id: sessionId,
    user_id: row.user_id,
    patient_id: null,
    sender: 'bot',
    text: row.bot_response,
    timestamp: timeLabel,
    created_at: new Date(new Date(ts).getTime() + 1).toISOString(),
    source: row.red_flag_detected ? 'red_flag_engine' : (row.mode === 'online' ? 'online_ai' : 'cloud_log'),
    isEmergency: Boolean(row.red_flag_detected)
  };
  return [userMsg, botMsg];
}

function groupPastSessions(allMessages, activeSessionId) {
  const bySession = new Map();
  for (const msg of allMessages) {
    const sid = msg.session_id || 'legacy';
    if (!bySession.has(sid)) bySession.set(sid, []);
    bySession.get(sid).push(msg);
  }

  const sessions = [];
  for (const [sessionId, msgs] of bySession.entries()) {
    if (sessionId === activeSessionId || msgs.length === 0) continue;
    const sorted = [...msgs].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    const firstUser = sorted.find(m => m.sender === 'user');
    sessions.push({
      sessionId,
      startedAt: sorted[0].created_at,
      lastMessageAt: sorted[sorted.length - 1].created_at,
      messageCount: sorted.length,
      preview: firstUser?.text || sorted[0].text || '',
      messages: sorted
    });
  }

  return sessions.sort((a, b) => String(b.lastMessageAt).localeCompare(String(a.lastMessageAt)));
}

/**
 * Load all persisted chat messages and previous archived/cloud sessions for a user thread
 */
export async function loadChatHistoryForThread({
  userId = null,
  patientId = null,
  currentUser = null,
  isOffline = false
} = {}) {
  const threadKey = getChatThreadKey(userId || currentUser?.id, patientId);
  const activeSessionId = getActiveChatSessionId(threadKey);
  const byId = new Map();

  for (const m of memoryChatMessages.values()) {
    if (m.thread_key === threadKey) byId.set(m.id, m);
  }

  const lsItems = readLocalJson(`${LS_CHAT_PREFIX}${threadKey}`, []);
  for (const m of lsItems) {
    if (m?.id && !byId.has(m.id)) byId.set(m.id, m);
  }

  const activeDb = getActiveDb();
  if (activeDb?.chat_messages) {
    try {
      const dbRows = await activeDb.chat_messages.where('thread_key').equals(threadKey).toArray();
      for (const m of dbRows) {
        if (m?.id) byId.set(m.id, m);
      }
    } catch {
      // ignore IndexedDB read errors
    }
  }

  // Merge cloud-saved logs when authenticated online with Supabase
  const deviceOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!isOffline && deviceOnline && isSupabaseConfigured && supabase && currentUser?.source === 'supabase' && currentUser?.id) {
    try {
      const { data, error } = await supabase
        .from('chat_logs')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: true })
        .limit(60);

      if (!error && Array.isArray(data)) {
        const existingTexts = new Set(Array.from(byId.values()).map(m => `${m.sender}:${m.text}`));
        for (const row of data) {
          const [uMsg, bMsg] = formatCloudLogPair(row, threadKey);
          if (!existingTexts.has(`user:${uMsg.text}`) && !byId.has(uMsg.id)) {
            byId.set(uMsg.id, uMsg);
          }
          if (!existingTexts.has(`bot:${bMsg.text}`) && !byId.has(bMsg.id)) {
            byId.set(bMsg.id, bMsg);
          }
        }
      }
    } catch {
      // Cloud chat_logs unavailable; local records are preserved
    }
  }

  const allMessages = Array.from(byId.values()).sort((a, b) =>
    String(a.created_at).localeCompare(String(b.created_at))
  );

  // If the current active session is empty, check if there is a recent local session to display inline on reload
  let resolvedActiveSessionId = activeSessionId;
  let activeMessages = allMessages.filter(m => m.session_id === resolvedActiveSessionId);
  if (activeMessages.length === 0 && allMessages.length > 0) {
    // Only auto-restore the latest non-cloud local session if the activeSession wasn't freshly started by user click
    const latestExplicit = memoryExplicitNew.has(threadKey)
      ? memoryExplicitNew.get(threadKey)
      : readLocalJson(`${LS_SESSION_PREFIX}${threadKey}:explicit_new`, false);
    if (!latestExplicit) {
      const latestLocal = [...allMessages].reverse().find(m => m.source !== 'cloud_log');
      if (latestLocal?.session_id) {
        resolvedActiveSessionId = latestLocal.session_id;
        setActiveChatSessionId(threadKey, resolvedActiveSessionId);
        activeMessages = allMessages.filter(m => m.session_id === resolvedActiveSessionId);
      }
    }
  }

  const pastSessions = groupPastSessions(allMessages, resolvedActiveSessionId);

  return {
    threadKey,
    activeSessionId: resolvedActiveSessionId,
    activeMessages,
    pastSessions,
    totalCount: allMessages.length
  };
}

export function archiveAndStartNewChat({ userId = null, patientId = null } = {}) {
  const threadKey = getChatThreadKey(userId, patientId);
  const nextSession = startNewChatSession(threadKey);
  memoryExplicitNew.set(threadKey, true);
  writeLocalJson(`${LS_SESSION_PREFIX}${threadKey}:explicit_new`, true);
  return nextSession;
}

export function markActiveChatResumed({ userId = null, patientId = null } = {}) {
  const threadKey = getChatThreadKey(userId, patientId);
  memoryExplicitNew.set(threadKey, false);
  writeLocalJson(`${LS_SESSION_PREFIX}${threadKey}:explicit_new`, false);
}

export async function clearThreadChatHistory({ userId = null, patientId = null } = {}) {
  const threadKey = getChatThreadKey(userId, patientId);

  for (const [id, msg] of memoryChatMessages.entries()) {
    if (msg.thread_key === threadKey) memoryChatMessages.delete(id);
  }
  memoryExplicitNew.set(threadKey, false);
  writeLocalJson(`${LS_CHAT_PREFIX}${threadKey}`, []);
  writeLocalJson(`${LS_SESSION_PREFIX}${threadKey}:explicit_new`, false);

  const activeDb = getActiveDb();
  if (activeDb?.chat_messages) {
    try {
      await activeDb.chat_messages.where('thread_key').equals(threadKey).delete();
    } catch {
      // ignore
    }
  }
  return startNewChatSession(threadKey);
}

/**
 * Save a structured AI analysis / Q&A record to Dexie & localStorage
 */
export async function saveAiAnalysisRecord({
  userId = null,
  task = 'global_assistant',
  patientId = null,
  patientName = null,
  question = '',
  analysis,
  language = 'en',
  forceSave = false
}) {
  if (!analysis || !analysis.summary) return null;
  const scopeKey = getAiScopeKey({ userId, task, patientId });
  const existing = await loadAiAnalysisRecords({ userId, task, patientId, limit: 10 });

  // Deduplicate identical consecutive automatic snapshots when no follow-up question was asked
  if (!forceSave && !question && existing.length > 0) {
    const latest = existing[0];
    if (
      latest.summary === analysis.summary &&
      latest.source === analysis.source &&
      !latest.question
    ) {
      return latest;
    }
  }

  const record = {
    id: createRecordId('ai'),
    scope_key: scopeKey,
    task,
    user_id: userId || 'anon',
    patient_id: patientId || null,
    patient_name: patientName || null,
    question: String(question || '').trim(),
    summary: analysis.summary,
    keyFindings: Array.isArray(analysis.keyFindings) ? analysis.keyFindings : [],
    recommendations: Array.isArray(analysis.recommendations) ? analysis.recommendations : [],
    urgentAlert: analysis.urgentAlert || null,
    source: analysis.source || 'offline_clinical_ai',
    language,
    created_at: new Date().toISOString()
  };

  memoryAiRecords.set(record.id, record);

  const userKey = `${LS_AI_PREFIX}${userId || 'anon'}`;
  const existingLs = readLocalJson(userKey, []);
  const nextLs = [record, ...existingLs.filter(r => r.id !== record.id)].slice(0, MAX_AI_ITEMS);
  writeLocalJson(userKey, nextLs);

  const activeDb = getActiveDb();
  if (activeDb?.ai_records) {
    try {
      await activeDb.ai_records.put(record);
    } catch {
      // ignore
    }
  }

  return record;
}

/**
 * Load previous AI analysis & follow-up Q&A records
 */
export async function loadAiAnalysisRecords({
  userId = null,
  task = 'global_assistant',
  patientId = null,
  scopeAllForUser = false,
  limit = 40
} = {}) {
  const effectiveUser = userId || 'anon';
  const scopeKey = getAiScopeKey({ userId: effectiveUser, task, patientId });
  const byId = new Map();

  for (const r of memoryAiRecords.values()) {
    const matches = scopeAllForUser ? r.user_id === effectiveUser : r.scope_key === scopeKey;
    if (matches) byId.set(r.id, r);
  }

  const lsItems = readLocalJson(`${LS_AI_PREFIX}${effectiveUser}`, []);
  for (const r of lsItems) {
    const matches = scopeAllForUser ? r.user_id === effectiveUser : r.scope_key === scopeKey;
    if (r?.id && matches && !byId.has(r.id)) {
      byId.set(r.id, r);
    }
  }

  const activeDb = getActiveDb();
  if (activeDb?.ai_records) {
    try {
      const dbRows = scopeAllForUser
        ? await activeDb.ai_records.where('user_id').equals(effectiveUser).toArray()
        : await activeDb.ai_records.where('scope_key').equals(scopeKey).toArray();
      for (const r of dbRows) {
        if (r?.id) byId.set(r.id, r);
      }
    } catch {
      // ignore
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, limit);
}

export async function clearAiAnalysisRecords({
  userId = null,
  task = 'global_assistant',
  patientId = null,
  scopeAllForUser = false
} = {}) {
  const effectiveUser = userId || 'anon';
  const scopeKey = getAiScopeKey({ userId: effectiveUser, task, patientId });

  for (const [id, rec] of memoryAiRecords.entries()) {
    const matches = scopeAllForUser ? rec.user_id === effectiveUser : rec.scope_key === scopeKey;
    if (matches) memoryAiRecords.delete(id);
  }

  const userKey = `${LS_AI_PREFIX}${effectiveUser}`;
  if (scopeAllForUser) {
    writeLocalJson(userKey, []);
  } else {
    const remaining = readLocalJson(userKey, []).filter(r => r.scope_key !== scopeKey);
    writeLocalJson(userKey, remaining);
  }

  const activeDb = getActiveDb();
  if (activeDb?.ai_records) {
    try {
      if (scopeAllForUser) {
        await activeDb.ai_records.where('user_id').equals(effectiveUser).delete();
      } else {
        await activeDb.ai_records.where('scope_key').equals(scopeKey).delete();
      }
    } catch {
      // ignore
    }
  }
}

export function _resetAiHistoryMemoryForTests() {
  memoryChatMessages.clear();
  memoryAiRecords.clear();
  memoryActiveSessions.clear();
  memoryExplicitNew.clear();
}
