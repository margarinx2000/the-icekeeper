"use strict";
/* Penjaga Es — The Ice Keeper.
   You live UNDER the frozen lake. Seal cracks, tune the ice, keep it singing
   for the skaters above. Twelve rounds = the twelve months of 2026.
   No answering knocks. No bells. The keeper's song is the ice itself. */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const ICE_TOP = 64;              // y of the ice surface (skaters live above)
const ICE_BOT = 118;             // y of the ice underside (keeper's ceiling)
const FLOOR = H - 26;

const MONTHS = [
  { name: "January",   dur: 34, spawn: 2.6, growth: 0.55, skaters: 2, skaterSpeed: 55,  thin: 1.0,  tint: "#0a3a57" },
  { name: "February",  dur: 34, spawn: 2.4, growth: 0.60, skaters: 2, skaterSpeed: 62,  thin: 1.0,  tint: "#0a4066" },
  { name: "March",     dur: 36, spawn: 2.2, growth: 0.66, skaters: 3, skaterSpeed: 68,  thin: 1.25, tint: "#0d4a63" },
  { name: "April",     dur: 36, spawn: 2.0, growth: 0.72, skaters: 3, skaterSpeed: 74,  thin: 1.45, tint: "#0f5568" },
  { name: "May",       dur: 38, spawn: 1.9, growth: 0.78, skaters: 3, skaterSpeed: 80,  thin: 1.6,  tint: "#11606b" },
  { name: "June",      dur: 38, spawn: 1.8, growth: 0.84, skaters: 4, skaterSpeed: 86,  thin: 1.75, tint: "#136b6e" },
  { name: "July",      dur: 40, spawn: 1.7, growth: 0.90, skaters: 4, skaterSpeed: 92,  thin: 1.85, tint: "#15706d" },
  { name: "August",    dur: 40, spawn: 1.6, growth: 0.96, skaters: 4, skaterSpeed: 98,  thin: 1.85, tint: "#136b6e" },
  { name: "September", dur: 40, spawn: 1.6, growth: 1.00, skaters: 4, skaterSpeed: 100, thin: 1.6,  tint: "#0f5a68" },
  { name: "October",   dur: 42, spawn: 1.5, growth: 1.05, skaters: 5, skaterSpeed: 106, thin: 1.35, tint: "#0c4863" },
  { name: "November",  dur: 42, spawn: 1.4, growth: 1.10, skaters: 5, skaterSpeed: 112, thin: 1.15, tint: "#0a3d5c" },
  { name: "December",  dur: 48, spawn: 1.3, growth: 1.15, skaters: 6, skaterSpeed: 118, thin: 1.0,  tint: "#082f4d", finale: true },
];

/* Offline fallback briefings (mirror of the function's fallback logbook). */
const FALLBACK_BRIEFINGS = {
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

const SCALE = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25]; // C major

const state = {
  mode: "title",           // title | briefing | playing | monthEnd | gameOver | yearEnd
  monthIdx: 0,
  score: 0,
  songNotes: 0,
  integrity: 100,
  timeLeft: 0,
  spawnTimer: 0,
  cracks: [],
  skaters: [],
  particles: [],
  bubbles: [],
  keys: {},
  touch: { up: false, down: false, left: false, right: false, seal: false },
  sealing: null,
  shake: 0,
  flash: 0,
};

const keeper = {
  x: W / 2, y: (ICE_BOT + FLOOR) / 2, vx: 0, vy: 0, r: 16,
  facing: 1, swimPhase: 0, lanternPhase: 0,
};

let audioCtx = null;
function note(i) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = SCALE[i % SCALE.length];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + 1);
    const o2 = audioCtx.createOscillator(), g2 = audioCtx.createGain();
    o2.type = "triangle"; o2.frequency.value = SCALE[i % SCALE.length] * 2;
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o2.connect(g2).connect(audioCtx.destination);
    o2.start(t); o2.stop(t + 0.6);
  } catch (e) { /* audio is decoration; never break the game */ }
}

/* ---------------- month lifecycle ---------------- */

async function fetchBriefing(monthNum) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 9000);
  try {
    const r = await fetch("/.netlify/functions/briefing?month=" + monthNum,
      { cache: "no-store", signal: controller.signal });
    if (!r.ok) throw new Error("bad status");
    const j = await r.json();
    if (j && j.text) return { text: j.text, source: j.source || "ai-gateway" };
    throw new Error("no text");
  } catch (e) {
    return { text: FALLBACK_BRIEFINGS[monthNum], source: "logbook (offline)" };
  } finally {
    clearTimeout(timer);
  }
}

const overlay = document.getElementById("overlay");
const ovTitle = document.getElementById("ov-title");
const ovBriefing = document.getElementById("ov-briefing");
const ovBody = document.getElementById("ov-body");
const ovControls = document.getElementById("ov-controls");
const ovButton = document.getElementById("ov-button");
const ovNote = document.getElementById("ov-note");

function showOverlay() { overlay.classList.remove("hidden"); }
function hideOverlay() { overlay.classList.add("hidden"); }

async function showMonthIntro() {
  state.mode = "briefing";
  const m = MONTHS[state.monthIdx];
  ovTitle.textContent = m.name + " 2026";
  ovBriefing.textContent = "Reading the ice…";
  ovBody.innerHTML = state.monthIdx === 0
    ? "You are the tiny keeper who lives <strong>under</strong> the frozen lake. Every night you swim the underside of the ice, sealing cracks and tuning the ice so it stays strong — and sings — for the skaters above."
    : "Night falls on the lake again. The ice remembers last month's song: <strong>" + state.songNotes + " notes</strong> tuned so far this year.";
  ovControls.style.display = state.monthIdx === 0 ? "block" : "none";
  ovButton.textContent = "Begin " + m.name;
  ovNote.textContent = "";
  showOverlay();
  const b = await fetchBriefing(state.monthIdx + 1);
  ovBriefing.textContent = "“" + b.text + "”";
  ovNote.textContent = "Briefing source: " + b.source + " · Month " + (state.monthIdx + 1) + " of 12";
}

function startMonth() {
  const m = MONTHS[state.monthIdx];
  state.integrity = 100;
  state.timeLeft = m.dur;
  state.spawnTimer = 0.6;
  state.cracks = [];
  state.particles = [];
  state.sealing = null;
  keeper.x = W / 2; keeper.y = (ICE_BOT + FLOOR) / 2; keeper.vx = 0; keeper.vy = 0;
  state.skaters = [];
  for (let i = 0; i < m.skaters; i++) {
    state.skaters.push({
      x: Math.random() * W,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: m.skaterSpeed * (0.8 + Math.random() * 0.45),
      phase: Math.random() * Math.PI * 2,
      hue: 20 + Math.random() * 300,
    });
  }
  hideOverlay();
  state.mode = "playing";
  updateHud();
}

function endMonth() {
  const bonus = Math.round(state.integrity) * 2;
  state.score += bonus;
  if (state.monthIdx >= MONTHS.length - 1) { showYearEnd(); return; }
  state.mode = "monthEnd";
  ovTitle.textContent = MONTHS[state.monthIdx].name + " — held.";
  ovBriefing.textContent = "The ice survived the month. Integrity bonus: +" + bonus + " points.";
  ovBody.innerHTML = "Score so far: <strong>" + state.score + "</strong> · Notes tuned this year: <strong>" + state.songNotes + "</strong>";
  ovControls.style.display = "none";
  ovButton.textContent = "Continue to " + MONTHS[state.monthIdx + 1].name;
  ovNote.textContent = "";
  showOverlay();
  state.monthIdx++;
}

function showGameOver() {
  state.mode = "gameOver";
  ovTitle.textContent = "The ice gave way in " + MONTHS[state.monthIdx].name + ".";
  ovBriefing.textContent = "A crack ran the length of the lake before you could reach it. The skaters scramble to shore, safe but shaken. The keeper surfaces, takes a breath, and dives back down to try the year again.";
  ovBody.innerHTML = "Final score: <strong>" + state.score + "</strong> · Months held: <strong>" + state.monthIdx + "</strong> of 12 · Notes tuned: <strong>" + state.songNotes + "</strong>";
  ovControls.style.display = "none";
  ovButton.textContent = "Start the year again";
  ovNote.textContent = "";
  showOverlay();
}

function showYearEnd() {
  state.mode = "yearEnd";
  ovTitle.textContent = "December — the Christmas skate.";
  ovBriefing.textContent = "Above you, the whole village glides over a ceiling of tuned ice, and every seam you sealed all year rings in one long chord. Nobody up there knows your name. The lake does.";
  ovBody.innerHTML = "You held the ice for all twelve months of 2026.<br>Final score: <strong>" + state.score + "</strong> · Notes tuned: <strong>" + state.songNotes + "</strong>";
  ovControls.style.display = "none";
  ovButton.textContent = "Play the year again";
  ovNote.textContent = "High scores will be saved to Netlify Database (scores API stub is wired and ready).";
  showOverlay();
  submitScoreStub(state.score);
}

/* Scores API stub: posts to the function; harmless while storage is unwired. */
function submitScoreStub(score) {
  try {
    fetch("/.netlify/functions/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Keeper", score: score, months: 12 }),
    }).catch(function () { /* offline or local: ignore */ });
  } catch (e) { /* ignore */ }
}

ovButton.addEventListener("click", function () {
  if (state.mode === "title" || state.mode === "briefing") startMonth();
  else if (state.mode === "monthEnd") showMonthIntro();
  else if (state.mode === "gameOver" || state.mode === "yearEnd") {
    state.monthIdx = 0; state.score = 0; state.songNotes = 0;
    showMonthIntro();
  }
});

/* ---------------- input ---------------- */

window.addEventListener("keydown", function (e) {
  state.keys[e.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.code === "Space" && state.mode !== "playing" && !overlay.classList.contains("hidden")) ovButton.click();
});
window.addEventListener("keyup", function (e) { state.keys[e.code] = false; });

function bindTouch() {
  document.querySelectorAll(".tbtn[data-dir]").forEach(function (btn) {
    const dir = btn.getAttribute("data-dir");
    const on = function (e) { e.preventDefault(); state.touch[dir] = true; };
    const off = function (e) { e.preventDefault(); state.touch[dir] = false; };
    btn.addEventListener("touchstart", on, { passive: false });
    btn.addEventListener("touchend", off, { passive: false });
    btn.addEventListener("touchcancel", off, { passive: false });
    btn.addEventListener("mousedown", on);
    btn.addEventListener("mouseup", off);
    btn.addEventListener("mouseleave", off);
  });
  const seal = document.getElementById("seal-btn");
  const son = function (e) { e.preventDefault(); state.touch.seal = true; };
  const soff = function (e) { e.preventDefault(); state.touch.seal = false; };
  seal.addEventListener("touchstart", son, { passive: false });
  seal.addEventListener("touchend", soff, { passive: false });
  seal.addEventListener("touchcancel", soff, { passive: false });
  seal.addEventListener("mousedown", son);
  seal.addEventListener("mouseup", soff);
  seal.addEventListener("mouseleave", soff);

  /* Direct canvas touch: drag to swim toward the finger. */
  let dragging = false, tx = 0, ty = 0;
  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    tx = (t.clientX - r.left) * (W / r.width);
    ty = (t.clientY - r.top) * (H / r.height);
  }
  canvas.addEventListener("touchstart", function (e) { dragging = true; toGame(e); }, { passive: true });
  canvas.addEventListener("touchmove", function (e) { if (dragging) toGame(e); }, { passive: true });
  canvas.addEventListener("touchend", function () { dragging = false; });
  state.dragTarget = function () { return dragging ? { x: tx, y: ty } : null; };
}
bindTouch();

function inputVector() {
  let x = 0, y = 0;
  if (state.keys["ArrowLeft"] || state.keys["KeyA"] || state.touch.left) x -= 1;
  if (state.keys["ArrowRight"] || state.keys["KeyD"] || state.touch.right) x += 1;
  if (state.keys["ArrowUp"] || state.keys["KeyW"] || state.touch.up) y -= 1;
  if (state.keys["ArrowDown"] || state.keys["KeyS"] || state.touch.down) y += 1;
  if (x === 0 && y === 0 && state.dragTarget) {
    const t = state.dragTarget();
    if (t) {
      const dx = t.x - keeper.x, dy = t.y - keeper.y;
      if (Math.abs(dx) > 8) x = Math.sign(dx);
      if (Math.abs(dy) > 8) y = Math.sign(dy);
    }
  }
  return { x: x, y: y };
}
function sealHeld() {
  return !!(state.keys["Space"] || state.touch.seal);
}

/* ---------------- simulation ---------------- */

function spawnCrack(m) {
  const margin = 46;
  const x = margin + Math.random() * (W - margin * 2);
  if (state.cracks.some(c => Math.abs(c.x - x) < 54)) return;
  state.cracks.push({ x: x, size: 0.12, seal: 0, wobble: Math.random() * 10 });
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: x, y: y,
      vx: (Math.random() - 0.5) * 130, vy: (Math.random() - 0.7) * 130,
      life: 0.55 + Math.random() * 0.4, max: 0.9, color: color, r: 1.6 + Math.random() * 2.4,
    });
  }
}

function update(dt) {
  const m = MONTHS[state.monthIdx];
  keeper.swimPhase += dt * (2 + Math.hypot(keeper.vx, keeper.vy) / 60);
  keeper.lanternPhase += dt * 2.2;

  /* ambient bubbles */
  if (Math.random() < dt * 6) {
    state.bubbles.push({ x: Math.random() * W, y: FLOOR + 10, r: 1 + Math.random() * 3, vy: 14 + Math.random() * 22 });
  }
  state.bubbles = state.bubbles.filter(function (b) { b.y -= b.vy * dt; return b.y > ICE_BOT + 4; });
  state.particles = state.particles.filter(function (p) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; return p.life > 0;
  });
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.4);

  if (state.mode !== "playing") return;

  state.timeLeft -= dt;
  if (state.timeLeft <= 0) { endMonth(); return; }

  /* keeper movement: buoyant swimmer with inertia */
  const iv = inputVector();
  const ACC = 620, MAXV = 235;
  keeper.vx += iv.x * ACC * dt;
  keeper.vy += iv.y * ACC * dt;
  keeper.vx -= keeper.vx * 2.6 * dt;
  keeper.vy -= keeper.vy * 2.6 * dt;
  const sp = Math.hypot(keeper.vx, keeper.vy);
  if (sp > MAXV) { keeper.vx = keeper.vx / sp * MAXV; keeper.vy = keeper.vy / sp * MAXV; }
  keeper.x += keeper.vx * dt;
  keeper.y += keeper.vy * dt;
  if (iv.x !== 0) keeper.facing = iv.x > 0 ? 1 : -1;
  keeper.x = Math.max(keeper.r + 4, Math.min(W - keeper.r - 4, keeper.x));
  keeper.y = Math.max(ICE_BOT + keeper.r - 2, Math.min(FLOOR - keeper.r + 6, keeper.y));

  /* skaters glide above */
  for (const s of state.skaters) {
    s.x += s.dir * s.speed * dt;
    s.phase += dt * 3.2;
    if (s.x < -30) { s.x = -28; s.dir = 1; }
    if (s.x > W + 30) { s.x = W + 28; s.dir = -1; }
  }

  /* cracks */
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) { spawnCrack(m); state.spawnTimer = m.spawn * (0.65 + Math.random() * 0.7); }

  let nearest = null, nearestDist = 1e9;
  for (const c of state.cracks) {
    c.size += dt * 0.055 * m.growth;
    const d = Math.hypot(c.x - keeper.x, ICE_BOT - keeper.y);
    if (d < nearestDist) { nearestDist = d; nearest = c; }
    if (c.size >= 1) {
      state.integrity -= dt * 7.5 * m.thin;
      state.shake = Math.max(state.shake, 3.2);
    }
    /* a skater crossing an open crack strains the ice */
    for (const s of state.skaters) {
      if (Math.abs(s.x - c.x) < 7 && c.size > 0.45 && !c.hitCooldown) {
        state.integrity -= 2.6 * m.thin;
        c.hitCooldown = 0.9;
        state.flash = Math.max(state.flash, 0.5);
        burst(c.x, ICE_BOT + 4, "#ffd873", 8);
      }
    }
    if (c.hitCooldown) c.hitCooldown -= dt;
  }

  /* sealing */
  state.sealing = null;
  if (sealHeld() && nearest && nearestDist < 64) {
    state.sealing = nearest;
    nearest.seal += dt / 0.85;
    if (Math.random() < dt * 22) burst(nearest.x + (Math.random() - 0.5) * 26, ICE_BOT + 3, "#bfeaff", 1);
    if (nearest.seal >= 1) {
      state.cracks.splice(state.cracks.indexOf(nearest), 1);
      const idx = state.songNotes % SCALE.length;
      note(idx);
      state.songNotes++;
      state.score += 100 + Math.round((1 - nearest.size) * 60);
      burst(nearest.x, ICE_BOT + 6, "#ffd873", 16);
      state.sealing = null;
    }
  } else {
    for (const c of state.cracks) c.seal = Math.max(0, c.seal - dt * 1.6);
  }

  state.integrity = Math.max(0, Math.min(100, state.integrity));
  if (state.integrity <= 0) { showGameOver(); return; }
  updateHud();
}

/* ---------------- drawing ---------------- */

function drawCrack(c) {
  const len = 14 + c.size * 120;
  const danger = c.size >= 1;
  ctx.save();
  ctx.strokeStyle = danger ? "rgba(255,90,90,0.95)" : "rgba(230,250,255,0.92)";
  ctx.lineWidth = danger ? 3 : 2;
  ctx.shadowColor = danger ? "#ff5252" : "#bfeaff";
  ctx.shadowBlur = 6;
  ctx.beginPath();
  let x = c.x - len / 2, y = ICE_BOT - 2;
  ctx.moveTo(x, y);
  const segs = 6;
  for (let i = 1; i <= segs; i++) {
    x = c.x - len / 2 + (len / segs) * i;
    y = ICE_BOT - 2 + Math.sin(c.wobble + i * 1.7) * (2 + c.size * 5) + (i % 2 ? 3 : -1);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  if (c.size > 0.35) { /* branch */
    ctx.beginPath();
    ctx.moveTo(c.x, ICE_BOT + 1);
    ctx.lineTo(c.x + 14 * Math.sin(c.wobble), ICE_BOT + 8 + c.size * 16);
    ctx.stroke();
  }
  ctx.restore();
  if (c.seal > 0) {
    ctx.fillStyle = "rgba(255,216,115,0.9)";
    ctx.fillRect(c.x - 26, ICE_BOT + 10, 52 * c.seal, 5);
    ctx.strokeStyle = "rgba(255,216,115,0.5)";
    ctx.strokeRect(c.x - 26, ICE_BOT + 10, 52, 5);
  }
  if (c.size >= 0.75 && c.size < 1) { /* warning pulse */
    ctx.fillStyle = "rgba(255,107,107," + (0.5 + 0.4 * Math.sin(performance.now() / 130)) + ")";
    ctx.beginPath(); ctx.arc(c.x, ICE_BOT - 12, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSkater(s, finale) {
  const y = ICE_TOP - 6 + Math.sin(s.phase) * 1.6;
  ctx.save();
  ctx.translate(s.x, y);
  ctx.scale(s.dir, 1);
  ctx.fillStyle = "rgba(8,30,46,0.88)";
  /* legs in a glide pose */
  ctx.fillRect(-2, -14, 4, 12);
  ctx.fillRect(3, -12, 10, 3.4);
  /* body */
  ctx.beginPath(); ctx.ellipse(0, -22, 6.5, 9, 0, 0, Math.PI * 2); ctx.fill();
  /* head + hat */
  ctx.beginPath(); ctx.arc(1.5, -34, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "hsl(" + s.hue + ",75%,55%)";
  ctx.fillRect(-3.4, -39.5, 10, 3.6);
  /* scarf trailing */
  ctx.fillRect(-12, -30, 9, 3);
  /* skate sparkle */
  ctx.fillStyle = "rgba(220,245,255,0.8)";
  ctx.fillRect(-3, -1.6, 12, 1.4);
  ctx.restore();
  if (finale) { /* string lights along the shore in December */
    ctx.fillStyle = "hsla(" + s.hue + ",90%,70%,0.9)";
    ctx.beginPath(); ctx.arc(s.x, 12 + (Math.floor(s.x / 60) % 3) * 3, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawKeeper() {
  const k = keeper;
  const bob = Math.sin(k.swimPhase) * 2.2;
  const glow = 30 + Math.sin(k.lanternPhase) * 6;
  const grad = ctx.createRadialGradient(k.x + 18 * k.facing, k.y - 6 + bob, 2, k.x + 18 * k.facing, k.y - 6 + bob, glow + 26);
  grad.addColorStop(0, "rgba(255,216,115,0.5)");
  grad.addColorStop(1, "rgba(255,216,115,0)");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(k.x + 18 * k.facing, k.y - 6 + bob, glow + 26, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(k.x, k.y + bob);
  ctx.scale(k.facing, 1);
  /* tail fin, wiggling */
  const wag = Math.sin(k.swimPhase * 2.4) * 6;
  ctx.fillStyle = "#2e86ab";
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-24, -7 + wag * 0.4);
  ctx.lineTo(-23, 6 + wag * 0.4);
  ctx.closePath(); ctx.fill();
  /* body: a small round keeper in a teal diving coat */
  ctx.fillStyle = "#35a7c9";
  ctx.beginPath(); ctx.ellipse(0, 0, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd873";
  ctx.fillRect(-15, 3, 30, 3.4); /* belt */
  /* head with cap */
  ctx.fillStyle = "#f2c79b";
  ctx.beginPath(); ctx.arc(9, -8, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c0392b";
  ctx.beginPath(); ctx.arc(9, -11.5, 7.8, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(2, -12.4, 15, 2.6);
  /* eye */
  ctx.fillStyle = "#12242e";
  ctx.beginPath(); ctx.arc(12, -8, 1.5, 0, Math.PI * 2); ctx.fill();
  /* arm reaching up when sealing */
  ctx.strokeStyle = "#35a7c9"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath();
  if (state.sealing) { ctx.moveTo(6, 2); ctx.lineTo(14, -13); }
  else { ctx.moveTo(6, 3); ctx.lineTo(13, 7 + Math.sin(k.swimPhase * 2) * 2); }
  ctx.stroke();
  /* lantern in front hand */
  ctx.fillStyle = "#ffd873";
  ctx.fillRect(17, -11, 5.5, 7);
  ctx.strokeStyle = "#8a6d1f"; ctx.lineWidth = 1.2;
  ctx.strokeRect(17, -11, 5.5, 7);
  ctx.restore();
}

function draw() {
  const m = MONTHS[state.monthIdx];
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);

  /* water */
  const wg = ctx.createLinearGradient(0, ICE_BOT, 0, H);
  wg.addColorStop(0, m.tint); wg.addColorStop(1, "#03141f");
  ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);

  /* sky strip above the ice */
  ctx.fillStyle = m.finale ? "#0b2440" : "#0d3350";
  ctx.fillRect(0, 0, W, ICE_TOP);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 40; i++) {
    const sx = (i * 173) % W, sy = (i * 37) % (ICE_TOP - 14);
    ctx.globalAlpha = 0.25 + ((i * 29) % 10) / 16;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  if (m.finale) { /* shoreline tree with lights */
    ctx.fillStyle = "#0a2e1c";
    ctx.beginPath();
    ctx.moveTo(W - 70, ICE_TOP); ctx.lineTo(W - 46, 8); ctx.lineTo(W - 22, ICE_TOP); ctx.closePath(); ctx.fill();
    const cols = ["#ff6b6b", "#ffd873", "#7fd4ff", "#9dff8a"];
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = cols[i % 4];
      ctx.beginPath(); ctx.arc(W - 62 + (i % 3) * 16, 26 + Math.floor(i / 3) * 14, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* the ice slab */
  const ig = ctx.createLinearGradient(0, ICE_TOP, 0, ICE_BOT);
  ig.addColorStop(0, "rgba(210,242,255,0.95)");
  ig.addColorStop(1, "rgba(127,212,255,0.55)");
  ctx.fillStyle = ig; ctx.fillRect(0, ICE_TOP, W, ICE_BOT - ICE_TOP);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 26; i++) ctx.fillRect((i * 389) % W, ICE_TOP + 6 + ((i * 53) % 40), 22, 2);

  /* skaters (seen through the ice, on top of it) */
  for (const s of state.skaters) drawSkater(s, !!m.finale);

  /* lake floor */
  ctx.fillStyle = "#04202f";
  ctx.fillRect(0, FLOOR + 8, W, H - FLOOR);
  ctx.fillStyle = "#0a3a4a";
  for (let i = 0; i < 12; i++) {
    const rx = (i * 211) % W;
    ctx.beginPath(); ctx.ellipse(rx, FLOOR + 16, 16 + (i % 4) * 5, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  /* weeds */
  ctx.strokeStyle = "rgba(38,120,90,0.7)"; ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const wx = (i * 149 + 30) % W;
    ctx.beginPath(); ctx.moveTo(wx, FLOOR + 10);
    ctx.quadraticCurveTo(wx + Math.sin(performance.now() / 900 + i) * 5, FLOOR - 12, wx + 3, FLOOR - 22 - (i % 3) * 7);
    ctx.stroke();
  }

  /* bubbles */
  ctx.fillStyle = "rgba(190,240,255,0.5)";
  for (const b of state.bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }

  /* cracks on the underside */
  for (const c of state.cracks) drawCrack(c);

  /* seal target hint */
  if (state.mode === "playing") {
    let best = null, bd = 1e9;
    for (const c of state.cracks) { const d = Math.hypot(c.x - keeper.x, ICE_BOT - keeper.y); if (d < bd) { bd = d; best = c; } }
    if (best && bd < 64 && !sealHeld()) {
      ctx.fillStyle = "rgba(255,216,115,0.9)";
      ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("HOLD SPACE / SEAL", best.x, ICE_BOT + 30);
    }
  }

  drawKeeper();

  /* particles */
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (state.flash > 0) {
    ctx.fillStyle = "rgba(255,80,80," + state.flash * 0.16 + ")";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/* ---------------- HUD + loop ---------------- */

const hudMonth = document.getElementById("hud-month");
const hudTime = document.getElementById("hud-time");
const hudScore = document.getElementById("hud-score");
const hudSong = document.getElementById("hud-song");
const integrityFill = document.getElementById("integrity-fill");

function updateHud() {
  hudMonth.textContent = MONTHS[state.monthIdx].name;
  const t = Math.max(0, Math.ceil(state.timeLeft));
  hudTime.textContent = Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  hudScore.textContent = state.score;
  let song = "♪ ";
  for (let i = 0; i < 8; i++) song += (i < state.songNotes % 9 && state.songNotes > 0 ? "♫ " : "– ");
  hudSong.textContent = song.trim();
  integrityFill.style.width = state.integrity + "%";
  integrityFill.classList.toggle("low", state.integrity < 35);
}

let lastTs = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
updateHud();
requestAnimationFrame(loop);
/* Title screen shows January's briefing; fetch it now so the panel does
 * not sit on "Loading the keeper's log…" forever. Guard: only write if
 * the player is still on the title screen when it returns. */
fetchBriefing(1).then(function (b) {
  if (state.mode !== "title") return;
  ovBriefing.textContent = "\u201c" + b.text + "\u201d";
  ovNote.textContent = "Briefing source: " + b.source + " \u00b7 Month 1 of 12";
});
