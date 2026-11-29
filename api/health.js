/* global process */
/** GET /api/health; deep mode makes one small, rate-limited Gemini request. */
const deepChecks = new Map();
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

function clean(value) { return (value || '').trim().replace(/^['"]|['"]$/g, ''); }
function deepRateLimited(ip) {
  const now = Date.now();
  const recent = (deepChecks.get(ip) || []).filter(time => now - time < 60_000);
  if (recent.length >= 3) return true;
  recent.push(now);
  deepChecks.set(ip, recent);
  return false;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed. Use GET.', code: 'method_not_allowed' });
  }

  const apiKey = clean(process.env.GEMINI_API_KEY || process.env.AI_API_KEY);
  const configuredModel = clean(process.env.GEMINI_MODEL);
  const model = configuredModel || DEFAULT_MODEL;
  const allowDemoChat = ['true', '1'].includes(clean(process.env.ALLOW_DEMO_CHAT).toLowerCase());
  const configured = Boolean(apiKey && apiKey.length > 20 && !apiKey.includes('your-gemini-api-key'));

  if (req.query?.deep === '1') {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
    if (deepRateLimited(ip)) {
      return res.status(429).json({ ok: false, model, latencyMs: 0, upstreamStatus: 429, upstreamMessage: 'Health check rate limit reached.' });
    }
    if (!configured) {
      return res.status(503).json({ ok: false, model, latencyMs: 0, upstreamStatus: null, upstreamMessage: 'Gemini API key is not configured.' });
    }
    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
          generationConfig: { maxOutputTokens: 8, thinkingConfig: { thinkingLevel: 'minimal' } }
        })
      });
      const latencyMs = Date.now() - started;
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        let upstreamMessage = body;
        try { upstreamMessage = JSON.parse(body).error?.message || body; } catch { /* Keep plain provider message. */ }
        upstreamMessage = String(upstreamMessage).replace(/AIza[\w-]+/g, '[redacted]').split(apiKey).join('[redacted]').slice(0, 240);
        return res.status(response.status).json({ ok: false, model, latencyMs, upstreamStatus: response.status, upstreamMessage });
      }
      const payload = await response.json();
      const hasText = Boolean(payload.candidates?.[0]?.content?.parts?.some(part => part.text));
      return res.status(hasText ? 200 : 502).json({
        ok: hasText, model, latencyMs, upstreamStatus: response.status,
        upstreamMessage: hasText ? 'Gemini connection succeeded.' : 'Gemini returned no text.'
      });
    } catch (error) {
      const timeoutFailure = error?.name === 'AbortError';
      return res.status(timeoutFailure ? 504 : 502).json({
        ok: false, model, latencyMs: Date.now() - started,
        upstreamStatus: null,
        upstreamMessage: timeoutFailure ? 'Gemini health request timed out.' : 'Could not reach Gemini.'
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  const supabaseUrl = clean(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
  const supabaseKey = clean(process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY);
  let supabaseHost = null;
  try { supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : null; } catch { /* invalid config */ }
  return res.status(200).json({
    status: 'ok',
    ai: { isConfigured: configured, keyConfigured: configured, modelConfigured: Boolean(configuredModel), model, provider: 'Google Gemini', allowDemoChat },
    database: { isConfigured: Boolean(supabaseUrl && supabaseKey && supabaseHost), host: supabaseHost },
    version: '1.0.0-clinical', environment: process.env.NODE_ENV || 'production'
  });
}
