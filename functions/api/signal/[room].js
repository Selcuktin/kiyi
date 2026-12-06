/* KIYI 2.1 — Lightweight Same-Origin WebRTC Signaling Endpoint (Cloudflare Pages Function + KV)
 * Routes: GET / POST / DELETE /api/signal/:room
 * Stores ephemeral SDP offer/answer pairs with 5-minute TTL (300s). Zero personal data retained.
 */

const ROOM_RE = /^[A-Z0-9-]{3,16}$/;
const MAX_BODY_BYTES = 16384;
const TTL_SECONDS = 300;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
      'x-content-type-options': 'nosniff'
    }
  });
}

function normalizeRoom(raw) {
  const code = String(raw || '').trim().toUpperCase();
  if (!ROOM_RE.test(code)) return null;
  return code;
}

export async function onRequestGet({ params, request, env }) {
  const room = normalizeRoom(params.room);
  if (!room) return json({ ok: false, error: 'invalid_room' }, 400);
  const kv = env && env.KIYI_SIGNAL;
  if (!kv) return json({ ok: false, error: 'signaling_unavailable' }, 503);

  const url = new URL(request.url);
  const want = url.searchParams.get('want') || 'both';
  const out = { ok: true, room, offer: null, answer: null };

  if (want === 'offer' || want === 'both') {
    out.offer = await kv.get(`sig:${room}:offer`, 'json');
  }
  if (want === 'answer' || want === 'both') {
    out.answer = await kv.get(`sig:${room}:answer`, 'json');
  }
  return json(out, 200);
}

export async function onRequestPost({ params, request, env }) {
  const room = normalizeRoom(params.room);
  if (!room) return json({ ok: false, error: 'invalid_room' }, 400);
  const kv = env && env.KIYI_SIGNAL;
  if (!kv) return json({ ok: false, error: 'signaling_unavailable' }, 503);

  const text = await request.text();
  if (!text || text.length > MAX_BODY_BYTES) {
    return json({ ok: false, error: 'payload_too_large' }, 413);
  }

  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const role = body && body.role;
  const sdp = body && body.sdp;
  if ((role !== 'host' && role !== 'guest') || !sdp || typeof sdp.sdp !== 'string' || sdp.sdp.length < 20) {
    return json({ ok: false, error: 'invalid_sdp' }, 400);
  }
  const expectedType = role === 'host' ? 'offer' : 'answer';
  if (sdp.type !== expectedType) {
    return json({ ok: false, error: 'type_mismatch' }, 400);
  }

  const record = {
    sdp: { type: sdp.type, sdp: sdp.sdp },
    sid: String(body.sid || '').slice(0, 24),
    hostSid: body.hostSid ? String(body.hostSid).slice(0, 24) : undefined,
    ts: Date.now()
  };

  if (role === 'host') {
    await kv.put(`sig:${room}:offer`, JSON.stringify(record), { expirationTtl: TTL_SECONDS });
    await kv.delete(`sig:${room}:answer`);
  } else {
    await kv.put(`sig:${room}:answer`, JSON.stringify(record), { expirationTtl: TTL_SECONDS });
  }

  return json({ ok: true, room, role, ts: record.ts }, 200);
}

export async function onRequestDelete({ params, env }) {
  const room = normalizeRoom(params.room);
  if (!room) return json({ ok: false, error: 'invalid_room' }, 400);
  const kv = env && env.KIYI_SIGNAL;
  if (!kv) return json({ ok: false, error: 'signaling_unavailable' }, 503);

  await Promise.all([
    kv.delete(`sig:${room}:offer`),
    kv.delete(`sig:${room}:answer`)
  ]);
  return json({ ok: true, room, cleared: true }, 200);
}
