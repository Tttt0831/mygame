const MAX_REQUEST_BYTES = 8192;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function json(status, body, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function readPayload(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_REQUEST_BYTES);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > buffer.length) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, offset);
      offset += value.length;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset)));
  } catch (_) {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function acceptFeedback(request, env, url) {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
  if (request.headers.get('Origin') !== url.origin) return json(403, { error: 'origin_not_allowed' });
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return json(415, { error: 'json_required' });
  }
  const payload = await readPayload(request);
  if (!payload || typeof payload.id !== 'string' || !uuid.test(payload.id) ||
      typeof payload.author !== 'string' || typeof payload.message !== 'string') {
    return json(400, { error: 'invalid_feedback' });
  }
  const author = payload.author.trim(), message = payload.message.trim();
  if (author.length > 24 || !message || message.length > 1000) return json(400, { error: 'invalid_feedback' });
  try {
    await env.DB.prepare('INSERT INTO feedback (id, author, message) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING')
      .bind(payload.id, author || null, message).run();
  } catch (_) {
    return json(503, { error: 'feedback_unavailable' });
  }
  return json(201, { accepted: true });
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/feedback') return acceptFeedback(request, env, url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const route = url.pathname === '/' ? '/index.html' : url.pathname === '/art/' ? '/art/index.html' : url.pathname;
    const asset = Object.hasOwn(assets, route) ? assets[route] : null;
    if (!asset) return new Response('Not found', { status: 404 });
    const headers = {
      'Content-Type': asset.type, ETag: asset.etag,
      'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff'
    };
    if (request.headers.get('If-None-Match') === asset.etag) return new Response(null, { status: 304, headers });
    return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
  }
};
