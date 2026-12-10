/* Month briefing for Penjaga Es.
 *
 * Calls Netlify AI Gateway (OpenAI-compatible chat completions endpoint) to
 * write the keeper's ice-condition briefing for the requested month.
 * If the gateway is not configured or anything fails, it returns the
 * keeper's handwritten logbook text instead, so the game never blocks.
 *
 * Environment on Netlify: AI Gateway auto-injects OPENAI_BASE_URL and
 * OPENAI_API_KEY into functions after the site's first production deploy
 * (modern Functions API required, legacy exports.handler never receives injection; NETLIFY_AI_GATEWAY_BASE_URL /
 * NETLIFY_AI_GATEWAY_KEY are also always injected). Do not set these vars
 * manually or injection is disabled. AI_GATEWAY_MODEL optional override.
 */

const LOGBOOK = {
  1:  "January. The ice is young and honest. Learn its voice, keeper, and it will carry you all year.",
  2:  "February. Deep cold, deep quiet. The cracks come slow but they bite hard.",
  3:  "March. The sun is remembering the lake. The ice thins from above now; work faster.",
  4:  "April. Meltwater sings in the seams. Every seal you make is a note held against the thaw.",
  5:  "May. The surface softens at noon. The skaters still trust you. Do not give them a reason not to.",
  6:  "June. The longest days. The ice is at its thinnest and the lake dreams of being water again.",
  7:  "July. Heat presses down like a hand. Hold the ceiling of your world together, little keeper.",
  8:  "August. The cracks race now. Stay calm; a tuned seam is stronger than untested ice.",
  9:  "September. The air cools at night. The lake begins to believe in winter again.",
  10: "October. First frost returns to help you. The ice thickens; the skaters grow bold.",
  11: "November. The dark comes early. Your lantern is the only warm thing under this lake.",
  12: "December. The Christmas skate. The whole village is above you tonight, keeper. Make the ice sing.",
};

const MONTH_NAMES = ["January","February","March","April","May","June","July",
  "August","September","October","November","December"];

const THINNESS = { 1: "thick and strong", 2: "thick", 3: "thinning from above",
  4: "thin at noon", 5: "thin", 6: "at its thinnest", 7: "at its thinnest and straining",
  8: "thin but holding", 9: "slowly thickening", 10: "thickening fast",
  11: "strong again", 12: "thick, polished by a thousand skates" };

/* Diagnostic only: booleans/status, never values. Lets us tell "gateway
 * env not injected" apart from "gateway call failed" from the live site. */
const diag = { configured: false, status: null };

async function askGateway(month) {
  const base = process.env.OPENAI_BASE_URL ||
    process.env.NETLIFY_AI_GATEWAY_URL || process.env.NETLIFY_AI_GATEWAY_BASE_URL || process.env.AI_GATEWAY_BASE_URL;
  const key = process.env.OPENAI_API_KEY ||
    process.env.NETLIFY_AI_GATEWAY_KEY || process.env.AI_GATEWAY_API_KEY;
  diag.configured = Boolean(base && key);
  if (!base || !key) return null;
  const model = process.env.AI_GATEWAY_MODEL || "gpt-4o-mini";
  const url = base.replace(/\/$/, "") + "/chat/completions";
  const prompt =
    "You are the logbook of the tiny ice keeper who lives under a frozen lake. " +
    "Write a two-sentence ice-condition briefing for " + MONTH_NAMES[month - 1] +
    " 2026. The ice is " + THINNESS[month] + ". Cracks spread " +
    (month < 4 ? "slowly" : month < 9 ? "faster as the year warms" : "quickly in the busy season") +
    " and skaters glide above. Warm, plain, a little poetic. No bells. No knocking. " +
    "Address the keeper directly. Maximum 45 words.";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + key,
      },
      body: JSON.stringify({
        model: model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 90,
        temperature: 0.8,
      }),
    });
    diag.status = res.status;
    if (!res.ok) return null;
    const data = await res.json();
    const text = data && data.choices && data.choices[0] &&
      data.choices[0].message && data.choices[0].message.content;
    return typeof text === "string" && text.trim().length > 10 ? text.trim() : null;
  } catch (e) {
    diag.status = (e && e.name) || "error";
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async (req, context) => {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  let month = parseInt(new URL(req.url).searchParams.get("month"), 10);
  if (!month || month < 1 || month > 12) month = 1;

  const aiText = await askGateway(month);
  if (aiText) {
    return new Response(JSON.stringify({ month: month, text: aiText, source: "ai-gateway", gateway: diag }), { status: 200, headers });
  }
  return new Response(JSON.stringify({ month: month, text: LOGBOOK[month], source: "logbook (offline)", gateway: diag }), { status: 200, headers });
};
