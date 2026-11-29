import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from './health.js';

function response() {
  return {
    statusCode: 200,
    body: null,
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

function request(deep = false) {
  return { method: 'GET', query: deep ? { deep: '1' } : {}, headers: { 'x-forwarded-for': '198.51.100.5' }, socket: { remoteAddress: '198.51.100.5' } };
}

describe('GET /api/health', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('reports configuration without exposing secret values', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-secret-key-12345678901234567890');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    vi.stubEnv('ALLOW_DEMO_CHAT', 'true');
    const res = response();
    await handler(request(), res);
    expect(res.body.ai).toMatchObject({ isConfigured: true, model: 'gemini-3.5-flash-lite', allowDemoChat: true });
    expect(JSON.stringify(res.body)).not.toContain('test-secret-key');
  });

  it('deep checks Gemini once and returns only safe diagnostic fields', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-secret-key-12345678901234567890');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }), { status: 200 }));
    const res = response();
    await handler(request(true), res);
    expect(res.body).toMatchObject({ ok: true, model: 'gemini-3.5-flash-lite', upstreamStatus: 200, upstreamMessage: 'Gemini connection succeeded.' });
    expect(res.body.latencyMs).toEqual(expect.any(Number));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(res.body)).not.toContain('test-secret-key');
  });

  it('preserves Gemini failure status and never returns its key in provider text', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-secret-key-12345678901234567890');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Invalid key test-secret-key-12345678901234567890' } }), { status: 403 }));
    const res = response();
    await handler(request(true), res);
    expect(res.statusCode).toBe(403);
    expect(res.body.upstreamStatus).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain('test-secret-key');
  });
});
