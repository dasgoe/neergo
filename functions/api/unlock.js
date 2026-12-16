// Cloudflare Pages Function: POST /api/unlock
// Controleert een code in de KV-namespace CODES en geeft dan de betaalde oefeningen terug.
// KV-sleutel = de code (bv. NEER-7KQ2-M9XD)
// KV-waarde  = vrije notitie of JSON, bv. {"note":"Lucas, 12/03","expires":"2027-07-01"}
// Toestellen worden automatisch bijgehouden in die waarde (max. 2 per code).

import PACK from "../../private/pack.js";

const MAX_DEVICES = 2;
const CODE_RE = /^NEER-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "code" }, 403); }

  const code = String(body.code || "").trim().toUpperCase();
  const device = String(body.device || "").slice(0, 64);
  if (!CODE_RE.test(code) || !device) return json({ error: "code" }, 403);

  const raw = await env.CODES.get(code);
  if (raw === null) return json({ error: "code" }, 403);

  let rec;
  try { rec = JSON.parse(raw); } catch { rec = { note: raw }; }
  if (typeof rec !== "object" || rec === null) rec = { note: String(raw) };
  if (!Array.isArray(rec.devices)) rec.devices = [];

  if (rec.expires && Date.now() > Date.parse(rec.expires)) return json({ error: "expired" }, 403);

  if (!rec.devices.includes(device)) {
    if (rec.devices.length >= MAX_DEVICES) return json({ error: "devices" }, 403);
    rec.devices.push(device);
    await env.CODES.put(code, JSON.stringify(rec));
  }

  return json({ items: PACK }, 200);
}
