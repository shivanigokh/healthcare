// ABHA Seva — SMS channel (design prototype, demo data only)
//
// An Android phone with an Indian SIM runs the free httpSMS app (httpsms.com). When that phone
// receives an SMS, httpSMS calls this webhook; the bot replies through httpSMS from the same SIM.
// Plain SMS has no drop-down, so the menu is numbered ("Reply 1 for OPD token").
//
// Env vars:
//   HTTPSMS_API_KEY      httpsms.com > Settings > API key
//   HTTPSMS_SIGNING_KEY  the signing key you typed when creating the webhook (optional but recommended)

import { PATIENTS, FACILITY, RATION, CATALOG, DEPTS, MENU, findPatient, hash, istNow, ymd, prettyDay, prettyTime, nextWorkingDays } from "./bot.js";

const env = (k) => (globalThis.Deno?.env?.get?.(k)) ?? (globalThis.process?.env?.[k]) ?? "";
const API = "https://api.httpsms.com/v1";
const session = new Map(); // contact -> patient key (warm instance); falls back to the SMS thread on httpSMS

/* plain GSM text keeps each SMS at 160 characters and avoids Unicode billing */
const gsm = (s) => s.replace(/₹/g, "Rs ").replace(/[—–]/g, "-").replace(/·/g, "-").replace(/…/g, "...").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/ {2,}/g, " ").replace(/Rs (\d)/g, "Rs$1").trim();
const FOOT = "\n0=Menu";
const short = (p) => p.abha.slice(-4);

function menuText(key, greet) {
  const p = PATIENTS[key];
  const up = p.visits.find((v) => v.upcoming);
  return (greet ? `Namaste ${p.first}. ABHA ..${short(p)} linked.\n` : "") +
    (greet && up ? `Next: ${up.what}, ${up.date}.\n` : "") +
    "Reply with a number:\n" + MENU.map(([, t], i) => `${i + 1} ${t}`).join("\n");
}

function token(key) {
  const p = PATIENTS[key], f = FACILITY[p.facility], now = istNow();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const openToday = now.getUTCDay() !== 0 && mins < 13 * 60 + 30;
  const day = openToday ? ymd(now) : nextWorkingDays(1, true)[0];
  const num = 18 + (hash(key + day) % 55);
  const code = `${p.facility === "solapur" ? "S" : "A"}-${String(num).padStart(3, "0")}`;
  let when;
  if (openToday && mins >= 510) {
    const ahead = Math.max(0, num - Math.max(1, Math.floor((mins - 510) / 3)));
    when = ahead ? `Today. About ${ahead} people ahead (~${ahead * 3} min).` : "Today. Your number is being called now.";
  } else {
    const t = 510 + num * 3;
    when = `${openToday ? "Today" : prettyDay(day)}. OPD opens 8:30 AM. Come by ${prettyTime(String(Math.floor(t / 60)).padStart(2, "0") + String(t % 60).padStart(2, "0"))}.`;
  }
  return `OPD TOKEN ${code}\n${p.name}\n${f.name}, ${f.counter}\n${when}\nShow this SMS at the counter.`;
}
const depts = (key) => `Book at ${FACILITY[PATIENTS[key].facility].short}. Reply:\n` + DEPTS.map(([, n], i) => `B${i + 1} ${n}`).join("\n");
function slots(key, d) {
  const dn = DEPTS[d - 1][1], out = [];
  let i = 0;
  for (const day of nextWorkingDays(3, true)) for (const t of ["0930", "1100", "1230"]) out.push(`B${d}${"ABCDEFGHI"[i++]} ${prettyDay(day)} ${prettyTime(t)}`);
  return `${dn}. Pick a time, reply:\n` + out.join("\n");
}
function confirm(key, d, letter) {
  const idx = "ABCDEFGHI".indexOf(letter);
  const days = nextWorkingDays(3, true), day = days[Math.floor(idx / 3)], t = ["0930", "1100", "1230"][idx % 3];
  const p = PATIENTS[key], code = DEPTS[d - 1][0], dn = DEPTS[d - 1][1];
  const ref = "APT-" + (hash(key + code + day + t) % 1e6).toString().padStart(6, "0");
  return `BOOKED ${ref}\n${p.name}\n${dn}, ${FACILITY[p.facility].name}\n${prettyDay(day)} at ${prettyTime(t)}\nBring ABHA and ration card. On the day reply 1 for your OPD token.`;
}
function history(key) {
  const p = PATIENTS[key];
  const up = p.visits.filter((v) => v.upcoming).map((v) => `Next: ${v.date} ${v.what}`).join("\n");
  const past = p.visits.filter((v) => !v.upcoming).map((v) => `${v.date}: ${v.what} (${v.place})`).join("\n");
  return `HISTORY ${p.name}\nBlood ${p.blood}. Allergy: ${p.allergies}${p.pregnancy ? `\n${p.pregnancy}` : ""}\n${up}\n${past}`;
}
const meds = (key) => { const p = PATIENTS[key]; return `MEDICINES\nNow:\n${p.meds.current.map((m) => `- ${m.n}: ${m.d}`).join("\n")}\nStopped:\n${p.meds.past.map((m) => `- ${m.n} (${m.d})`).join("\n")}`; };
function schemes(key) {
  const p = PATIENTS[key], w = { active: "ACTIVE", needs: "NEEDS DOCUMENT", check: "CHECK" };
  return `YOUR SCHEMES (${RATION[p.ration.colour].label})\n` + p.schemes.map((s) => `${w[s.status]}: ${s.name}${s.bring ? `\n Bring: ${s.bring}` : ""}`).join("\n") + "\nReply 6 to read about all schemes.";
}
const allSchemes = () => "ALL SCHEMES. Reply S1-S10 to read one:\n" + CATALOG.map(([n], i) => `S${i + 1} ${n}`).join("\n");
const scheme = (i) => { const s = CATALOG[i - 1]; return s ? `${s[0]}\nYou get: ${s[1]}\nFor: ${s[2]}\nReply 6 for the list.` : allSchemes(); };
const ration = (key) => { const r = PATIENTS[key].ration; return `${RATION[r.colour].label.toUpperCase()}\nNo. ${r.no}\nMembers: ${r.members}\n${r.cat}\nShop: ${r.shop}\nMonthly: ${r.grain}`; };
const family = (key) => { const p = PATIENTS[key]; return "FAMILY\n" + (p.family.length ? p.family.map((f) => `${f.name}, ${f.rel}, ABHA ${f.abha}`).join("\n") : p.familyNote); };
const help = (key) => { const f = FACILITY[PATIENTS[key].facility]; return `YOUR CENTRE\n${f.name}\nOPD ${f.opd}\nFREE HELPLINES\n108 Ambulance\n104 Health helpline\n14416 Tele-MANAS (mental health)`; };

const INTRO = "ABHA Seva (demo). Send your 14-digit ABHA number to start.\nTry: 91-4021-7735-0019 (Santosh), ..0027 (Meena) or ..0035 (Gangadhar).";

/* Decide the reply. Returns null when the SMS isn't meant for the bot (so personal texts on the phone are left alone). */
export function smsReply(contact, text, known) {
  const t = (text || "").trim(), u = t.toUpperCase();
  const found = findPatient(t);
  if (found && (/^\+?[\d\s-]{4,20}$/.test(t))) { session.set(contact, found); return gsm(menuText(found, true)); }
  if (/^ABHA\b/.test(u) && !known) return gsm(INTRO);
  if (!known) return null;
  if (/^(EXIT|LOGOUT)$/.test(u)) { session.delete(contact); return "Logged out of ABHA Seva. Send your ABHA number any time to start again."; }
  if (/^(0|MENU|HI|HELLO|ABHA|NAMASTE)$/.test(u)) return gsm(menuText(known, false));
  let m;
  if ((m = u.match(/^B([1-8])([A-I])$/))) return gsm(confirm(known, +m[1], m[2]) + FOOT);
  if ((m = u.match(/^B([1-8])$/))) return gsm(slots(known, +m[1]) + FOOT);
  if ((m = u.match(/^S(\d{1,2})$/))) return gsm(scheme(+m[1]) + FOOT);
  const pick = { 1: token, 2: depts, 3: history, 4: meds, 5: schemes, 6: allSchemes, 7: ration, 8: family, 9: help }[u]
    || { TOKEN: token, BOOK: depts, HISTORY: history, MEDICINES: meds, SCHEMES: schemes, RATION: ration, FAMILY: family }[u];
  if (pick) return gsm(pick(known) + FOOT);
  return gsm("Sorry, I didn't get that.\n" + menuText(known, false));
}

/* ------------------------------------------------------------------ httpSMS plumbing */
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function validJwt(req) {
  const key = env("HTTPSMS_SIGNING_KEY"); if (!key) return true;
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [h, p, s] = tok.split("."); if (!h || !p || !s) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64url(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${h}.${p}`)));
  if (sig !== s) return false;
  try { const claims = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))); if (claims.exp && claims.exp * 1000 < Date.now() - 60e3) return false; } catch { return false; }
  return true;
}
async function patientFromThread(owner, contact) {
  // Serverless instances forget; the SMS thread on httpSMS remembers. Find the last ABHA number this person sent.
  try {
    const r = await fetch(`${API}/messages?owner=${encodeURIComponent(owner)}&contact=${encodeURIComponent(contact)}&skip=0&limit=30`, { headers: { "x-api-key": env("HTTPSMS_API_KEY") } });
    if (!r.ok) return null;
    const msgs = ((await r.json()).data || []).filter((m) => m.type === "mobile-originated")
      .sort((a, b) => new Date(b.order_timestamp || b.created_at) - new Date(a.order_timestamp || a.created_at));
    for (const m of msgs) {
      if (/^(EXIT|LOGOUT)$/i.test((m.content || "").trim())) return null;
      const k = findPatient(m.content); if (k && /^\+?[\d\s-]{4,20}$/.test(m.content.trim())) return k;
    }
  } catch {}
  return null;
}
async function sendSms(from, to, content) {
  const r = await fetch(`${API}/messages/send`, { method: "POST", headers: { "x-api-key": env("HTTPSMS_API_KEY"), "Content-Type": "application/json" }, body: JSON.stringify({ from, to, content }) });
  if (!r.ok) console.error("httpSMS send failed", r.status, await r.text());
}

export default async function smsHandler(req) {
  if (req.method === "GET") return new Response("ABHA Seva SMS bot is running.", { status: 200 });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!(await validJwt(req))) return new Response("Bad signature", { status: 401 });
  let ev; try { ev = await req.json(); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (ev.type !== "message.phone.received" || !ev.data) return new Response("ignored", { status: 200 });
  const { owner, contact, content } = ev.data;
  if (!/^\+\d{8,15}$/.test(contact || "")) return new Response("ignored (not a phone number)", { status: 200 }); // bank / shortcode senders
  const known = session.get(contact) || (await patientFromThread(owner, contact));
  if (known) session.set(contact, known);
  const out = smsReply(contact, content, known);
  if (out) await sendSms(owner, contact, out);
  return new Response("ok", { status: 200 });
}
