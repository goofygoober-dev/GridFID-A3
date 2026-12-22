// Tiny document store on D1, shaped like the claude.ai artifact db the vault was built on.
//   GET    /api/docs/ideas            -> { docs: [{ id, data, version }] }
//   GET    /api/docs/goals/north-star -> { id, data, version } or 404
//   PUT    /api/docs/ideas/<id>       -> replace (body = JSON object)
//   PATCH  /api/docs/ideas/<id>       -> shallow merge (body = JSON object)

const COLLECTIONS = new Set(["ideas", "goals"]);
const ID = /^[A-Za-z0-9_\-.~]{1,120}$/;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export async function onRequest({ request, env, params }) {
  const parts = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const [collection, id] = parts;
  if (!COLLECTIONS.has(collection) || parts.length > 2 || (id && !ID.test(id))) return json({ error: "bad path" }, 400);
  const db = env.DB;

  if (request.method === "GET") {
    if (!id) {
      const { results } = await db.prepare("SELECT id, data, version FROM docs WHERE collection = ?").bind(collection).all();
      return json({ docs: results.map(r => ({ id: r.id, data: JSON.parse(r.data), version: r.version })) });
    }
    const row = await db.prepare("SELECT id, data, version FROM docs WHERE collection = ? AND id = ?").bind(collection, id).first();
    return row ? json({ id: row.id, data: JSON.parse(row.data), version: row.version }) : json({ error: "not found" }, 404);
  }

  if (!id) return json({ error: "document id required" }, 400);
  if (request.method !== "PUT" && request.method !== "PATCH") return json({ error: "method" }, 405);

  const raw = await request.text();
  if (raw.length > 200_000) return json({ error: "too large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "body must be an object" }, 400);

  let data = body;
  if (request.method === "PATCH") {
    const cur = await db.prepare("SELECT data FROM docs WHERE collection = ? AND id = ?").bind(collection, id).first();
    if (!cur) return json({ error: "not found" }, 404);
    data = { ...JSON.parse(cur.data), ...body };
    for (const [k, v] of Object.entries(body)) if (v && typeof v === "object" && v.__delete__ === true) delete data[k];
  }

  await db.prepare(
    `INSERT INTO docs (collection, id, data) VALUES (?1, ?2, ?3)
     ON CONFLICT(collection, id) DO UPDATE SET data = ?3, version = version + 1,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
  ).bind(collection, id, JSON.stringify(data)).run();
  return json({ ok: true, id });
}
