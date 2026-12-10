/* High-score API for Penjaga Es — STUB, ready to wire to Netlify Database.
 *
 * Intended final shape (Netlify Database, Postgres):
 *   CREATE TABLE IF NOT EXISTS penjaga_es_scores (
 *     id SERIAL PRIMARY KEY,
 *     name TEXT NOT NULL,
 *     score INTEGER NOT NULL,
 *     months INTEGER NOT NULL,
 *     created_at TIMESTAMPTZ DEFAULT now()
 *   );
 * and in this function:
 *   const { getDatabase } = require("@netlify/database");  // or the
 *   connection string Netlify injects as NETLIFY_DATABASE_URL, used with
 *   a Postgres client. GET returns the top 20 rows; POST inserts one row.
 *
 * Until the database is provisioned, GET returns an empty board and POST
 * validates and acknowledges without persisting, so the game client can be
 * finished and tested end to end.
 */

function json(statusCode, obj) {
  return {
    statusCode: statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(obj),
  };
}

exports.handler = async function (event) {
  if (event.httpMethod === "GET") {
    return json(200, { scores: [], storage: "stub", note: "Netlify Database not provisioned yet" });
  }
  if (event.httpMethod === "POST") {
    let entry;
    try { entry = JSON.parse(event.body || "{}"); }
    catch (e) { return json(400, { error: "invalid JSON" }); }
    const name = typeof entry.name === "string" ? entry.name.slice(0, 24) : "";
    const score = Number.isFinite(entry.score) ? Math.floor(entry.score) : NaN;
    const months = Number.isFinite(entry.months) ? Math.floor(entry.months) : NaN;
    if (!name || !Number.isFinite(score) || score < 0) {
      return json(400, { error: "name and a non-negative score are required" });
    }
    // TODO(netlify-database): INSERT the validated entry and return 201.
    return json(202, { accepted: true, persisted: false, storage: "stub", entry: { name: name, score: score, months: months } });
  }
  return json(405, { error: "method not allowed" });
};
