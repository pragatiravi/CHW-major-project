import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveChatMessageToHistory,
  updateChatMessageRatingInHistory,
  loadChatHistoryForThread,
  archiveAndStartNewChat,
  clearThreadChatHistory,
  saveAiAnalysisRecord,
  loadAiAnalysisRecords,
  clearAiAnalysisRecords,
  getChatThreadKey,
  getActiveChatSessionId,
  _resetAiHistoryMemoryForTests
} from './aiHistoryStore';

describe('aiHistoryStore — persistent chat and AI analysis records', () => {
  beforeEach(() => {
    _resetAiHistoryMemoryForTests();
  });

  it('stores chat messages, restores active session, and archives previous sessions on new chat', async () => {
    const userId = 'chw-user-1';
    const patientId = 'P1001';
    const threadKey = getChatThreadKey(userId, patientId);
    const firstSession = getActiveChatSessionId(threadKey);

    await saveChatMessageToHistory({
      id: 'm-1',
      thread_key: threadKey,
      session_id: firstSession,
      user_id: userId,
      patient_id: patientId,
      sender: 'user',
      text: 'What is target BP?',
      created_at: '2026-12-01T09:00:00.000Z'
    });
    await saveChatMessageToHistory({
      id: 'm-2',
      thread_key: threadKey,
      session_id: firstSession,
      user_id: userId,
      patient_id: patientId,
      sender: 'bot',
      text: 'Target blood pressure is below 140/90 mmHg.',
      source: 'online_ai',
      created_at: '2026-12-01T09:00:05.000Z'
    });
    await updateChatMessageRatingInHistory('m-2', 'up', threadKey);

    const restored = await loadChatHistoryForThread({ userId, patientId, isOffline: true });
    expect(restored.activeMessages).toHaveLength(2);
    expect(restored.activeMessages[1].rating).toBe('up');
    expect(restored.pastSessions).toHaveLength(0);

    // Archiving starts a fresh active session while keeping prior messages accessible in pastSessions
    const secondSession = archiveAndStartNewChat({ userId, patientId });
    expect(secondSession).not.toBe(firstSession);

    const afterArchive = await loadChatHistoryForThread({ userId, patientId, isOffline: true });
    expect(afterArchive.activeMessages).toHaveLength(0);
    expect(afterArchive.pastSessions).toHaveLength(1);
    expect(afterArchive.pastSessions[0].messageCount).toBe(2);
    expect(afterArchive.pastSessions[0].preview).toBe('What is target BP?');

    await clearThreadChatHistory({ userId, patientId });
    const afterClear = await loadChatHistoryForThread({ userId, patientId, isOffline: true });
    expect(afterClear.totalCount).toBe(0);
  });

  it('stores AI analysis records, deduplicates consecutive auto snapshots, and preserves follow-up queries', async () => {
    const userId = 'doc-user-1';
    const patientId = 'P2002';

    const r1 = await saveAiAnalysisRecord({
      userId,
      task: 'doctor_triage',
      patientId,
      patientName: 'Asha Devi',
      analysis: {
        summary: 'Stage 2 hypertension requiring PHC review.',
        keyFindings: ['BP 168/102 mmHg'],
        recommendations: ['Start Amlodipine per protocol'],
        source: 'offline_clinical_ai'
      }
    });
    expect(r1.id).toBeTruthy();

    // Identical automatic snapshot is deduplicated
    const r2 = await saveAiAnalysisRecord({
      userId,
      task: 'doctor_triage',
      patientId,
      patientName: 'Asha Devi',
      analysis: {
        summary: 'Stage 2 hypertension requiring PHC review.',
        keyFindings: ['BP 168/102 mmHg'],
        recommendations: ['Start Amlodipine per protocol'],
        source: 'offline_clinical_ai'
      }
    });
    expect(r2.id).toBe(r1.id);

    // Follow-up question always creates a distinct saved record
    await saveAiAnalysisRecord({
      userId,
      task: 'doctor_triage',
      patientId,
      patientName: 'Asha Devi',
      question: 'Should we repeat creatinine before starting ACE inhibitor?',
      analysis: {
        summary: 'Recommend baseline serum creatinine and potassium check within 1 week.',
        keyFindings: ['Elevated BP'],
        recommendations: ['Order baseline renal panel'],
        source: 'gemini_ai'
      }
    });

    const scoped = await loadAiAnalysisRecords({ userId, task: 'doctor_triage', patientId });
    expect(scoped).toHaveLength(2);
    expect(scoped.some(r => r.question.includes('creatinine'))).toBe(true);

    // Global user query sees all tasks across scopes for that user
    const allForUser = await loadAiAnalysisRecords({ userId, scopeAllForUser: true });
    expect(allForUser).toHaveLength(2);

    await clearAiAnalysisRecords({ userId, task: 'doctor_triage', patientId });
    const afterClear = await loadAiAnalysisRecords({ userId, task: 'doctor_triage', patientId });
    expect(afterClear).toHaveLength(0);
  });
});
