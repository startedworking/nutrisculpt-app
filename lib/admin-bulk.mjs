// One visible page at a time. The overview only fetches revisions when the
// owner opens a review, keeping the recent-enquiries summary minimal.
const operations = new Set(["review", "close", "trash", "restore", "delete"]);
const open = new Set(["new", "contacted", "consultation_scheduled"]);

function revision(value) {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

export function validBulkRequest(body) {
  if (!body || !operations.has(body.action) || !Array.isArray(body.items)) return false;
  const { action, items } = body;
  if (!items.length || items.length > 20 || new Set(items.map((item) => item?.id)).size !== items.length) return false;
  if (Object.keys(body).some((key) => !["action", "items", "confirm"].includes(key))) return false;
  if (action === "delete" ? body.confirm !== "DELETE " + items.length : Object.hasOwn(body, "confirm")) return false;
  return items.every(item => {
    if (typeof item?.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(item.id)) return false;
    if (action === "review") return Object.keys(item).length === 2 && (open.has(item.status) || item.status === "closed");
    return Object.keys(item).length === 3 && revision(item.revision) &&
      (action === "close" ? open.has(item.status) : item.status === "closed");
  });
}

const requested = `jsonb_to_recordset($1::jsonb) AS r(id text, status text, revision timestamptz)`;

// Lock in stable order and perform no writes if even one selection changed.
// Only the statement templates below enter the SQL. All input is bound.
export async function applyBulk(sql, body) {
  if (!validBulkRequest(body)) throw new Error("Invalid bulk request");
  const { action, items } = body;
  const input = JSON.stringify(items);
  if (action === "review") {
    const rows = await sql.query(`
      SELECT e.id, e.updated_at AS revision FROM public.enquiries e
      JOIN ${requested} ON e.id = r.id AND e.status = r.status
      WHERE e.deleted_at IS NULL`, [input]);
    return rows.length === items.length
      ? { revisions: rows.map(({ id, revision }) => ({ id, revision: new Date(revision).toISOString() })) }
      : null;
  }
  const mutation = action === "delete" ? "DELETE FROM public.enquiries" :
    `UPDATE public.enquiries SET
      ${action === "close" ? "status = 'closed'" : action === "trash" ? "deleted_at = clock_timestamp()" : "deleted_at = NULL"},
      updated_at = GREATEST(clock_timestamp(), updated_at + INTERVAL '1 millisecond')`;
  const rows = await sql.query(`
    WITH eligible AS MATERIALIZED (
      SELECT e.id FROM public.enquiries e
      JOIN ${requested} ON e.id = r.id AND e.status = r.status
      WHERE (e.deleted_at IS NOT NULL) = $2::boolean
        AND date_trunc('milliseconds', e.updated_at) = r.revision
      ORDER BY e.id FOR UPDATE OF e
    )
    ${mutation}
    WHERE (SELECT count(*) FROM eligible) = $3::integer
      AND id IN (SELECT id FROM eligible)
    RETURNING id`, [input, action === "delete" || action === "restore", items.length]);
  return rows.length === items.length ? { action, count: rows.length } : null;
}
