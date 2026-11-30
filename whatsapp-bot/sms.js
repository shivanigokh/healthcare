// ABHA Seva — SMS channel (design prototype, demo data only)
//
// An Android phone with an Indian SIM runs the free httpSMS app (httpsms.com). When that phone
// receives an SMS, httpSMS calls this webhook; the bot replies through httpSMS from the same SIM.
// Plain SMS has no drop-down, so the menu is numbered ("Reply 1 for OPD token").
// Everything is sent in the chosen language. Languages: reply L1 English, L2 Marathi, L3 Hindi, L4 Urdu, L5 Gujarati, at any time.
//
// Env vars:
//   HTTPSMS_API_KEY      httpsms.com > Settings > API key
//   HTTPSMS_SIGNING_KEY  the signing key you typed when creating the webhook (optional but recommended)

import { PATIENTS, FACILITY, RATION, DEPTS, findPatient, hash, istNow, ymd, nextWorkingDays } from "./bot.js";
import { LANGS, UI, WORDS, SCHEMES, MY_SCHEMES, BRING, fmtDay, fmtDate, fmtTime, toNative, toAscii } from "./sms-i18n.js";

const env = (k) => (globalThis.Deno?.env?.get?.(k)) ?? (globalThis.process?.env?.[k]) ?? "";
const API = "https://api.httpsms.com/v1";
const session = new Map(); // contact -> { key, li } (warm instance); falls back to the SMS thread on httpSMS

/* keep SMS plain: no emoji, Rs instead of ₹, simple punctuation */
const clean = (s) => s.replace(/₹/g, "Rs").replace(/[—–]/g, "-").replace(/·/g, "-").replace(/…/g, "...").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/[ \t]{2,}/g, " ").trim();
const ABHA_ONLY = /^\+?[\d\s-]{4,20}$/;

function makeText(li) {
  const T = (k, v) => { const a = UI[k]; let s = a ? (a[li] ?? a[0]) : k; if (v) for (const x in v) s = s.split(`{${x}}`).join(v[x]); return s; };
  const W = (s) => (li ? (WORDS[s]?.[li - 1] ?? s) : s);
  const D = (iso) => fmtDay(li, iso), Dt = (txt) => fmtDate(li, txt), Tm = (hhmm) => fmtTime(li, hhmm);
  return { T, W, D, Dt, Tm };
}

/* ------------------------------------------------------------------ replies */
function menuText(li, key, greet) {
  const { T, W, Dt } = makeText(li), p = PATIENTS[key], up = p.visits.find((v) => v.upcoming);
  return (greet ? T("namaste", { n: W(p.first), d: p.abha.slice(-4) }) + "\n" : "") +
    (greet && up ? T("next", { v: `${W(up.what)}, ${Dt(up.date)}` }) + "\n" : "") +
    T("replyNum") + "\n" + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `${i} ${T("m" + i)}`).join("\n") + `\nL ${T("mL")}`;
}
function token(li, key) {
  const { T, W, D, Tm } = makeText(li), p = PATIENTS[key], f = FACILITY[p.facility], now = istNow();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const openToday = now.getUTCDay() !== 0 && mins < 13 * 60 + 30;
  const day = openToday ? ymd(now) : nextWorkingDays(1, true)[0];
  const num = 18 + (hash(key + day) % 55);
  const code = `${p.facility === "solapur" ? "S" : "A"}-${String(num).padStart(3, "0")}`;
  let when;
  if (openToday && mins >= 510) {
    const ahead = Math.max(0, num - Math.max(1, Math.floor((mins - 510) / 3)));
    when = ahead ? T("ahead", { n: ahead, m: ahead * 3 }) : T("calledNow");
  } else {
    const t = 510 + num * 3;
    when = T("comeBy", { d: openToday ? T("today") : D(day), t: Tm(String(Math.floor(t / 60)).padStart(2, "0") + String(t % 60).padStart(2, "0")) });
  }
  return `${T("tokenH", { c: code })}\n${W(p.name)}\n${W(f.name)}, ${W(f.counter)}\n${when}\n${T("showSms")}`;
}
const depts = (li, key) => { const { T, W } = makeText(li); return T("bookAt", { f: W(FACILITY[PATIENTS[key].facility].short) }) + "\n" + DEPTS.map(([, n], i) => `B${i + 1} ${W(n)}`).join("\n"); };
// Same-day OPD slots at the patient's hospital, 9:00 AM to 1:00 PM (codes A-I).
const SLOT_TIMES = ["0900", "0930", "1000", "1030", "1100", "1130", "1200", "1230", "1300"];
function slots(li, key, d) {
  const { T, W, Tm } = makeText(li);
  const out = SLOT_TIMES.map((t, i) => `B${d}${"ABCDEFGHI"[i]} ${Tm(t)}`);
  return T("pickTime", { d: `${W(DEPTS[d - 1][1])}, ${T("today")}` }) + "\n" + out.join("\n");
}
function confirm(li, key, d, letter) {
  const { T, W, Tm } = makeText(li), t = SLOT_TIMES["ABCDEFGHI".indexOf(letter)], day = ymd(istNow());
  const p = PATIENTS[key], code = DEPTS[d - 1][0];
  const ref = "APT-" + (hash(key + code + day + t) % 1e6).toString().padStart(6, "0");
  return `${T("booked", { r: ref })}\n${W(p.name)}\n${W(DEPTS[d - 1][1])}, ${W(FACILITY[p.facility].name)}\n${T("today")} ${T("at")} ${Tm(t)}\n${T("bring")}`;
}
function history(li, key) {
  const { T, W, Dt } = makeText(li), p = PATIENTS[key];
  const up = p.visits.filter((v) => v.upcoming).map((v) => T("next", { v: `${Dt(v.date)} ${W(v.what)}` })).join("\n");
  const past = p.visits.filter((v) => !v.upcoming).map((v) => `${Dt(v.date)}: ${W(v.what)} (${W(v.place)})`).join("\n");
  return [T("historyH", { n: W(p.name) }), T("bloodAllergy", { b: p.blood, a: W(p.allergies) }), p.pregnancy ? W(p.pregnancy) : "", up, past, T("clinical")].filter(Boolean).join("\n");
}
const meds = (li, key) => { const { T, W } = makeText(li), p = PATIENTS[key]; return [T("medsH"), T("now"), ...p.meds.current.map((m) => `- ${W(m.n)}: ${W(m.d)}`), T("stopped"), ...p.meds.past.map((m) => `- ${W(m.n)} (${W(m.d)})`)].join("\n"); };
const sch = (id) => SCHEMES.find((s) => s.id === id);
function mySchemes(li, key) {
  const { T, W } = makeText(li), p = PATIENTS[key];
  const rows = MY_SCHEMES[key].map(([id, st, b]) => { const s = sch(id); return `${T(st)}: ${s.n[li]}\n ${s.d[li]}${b ? `\n ${T("bringL")}: ${BRING[b][li]}` : ""}`; });
  return [T("schemesH", { r: W(RATION[p.ration.colour].label) }), ...rows, T("reply6")].join("\n");
}
const allSchemes = (li) => { const { T } = makeText(li); return T("allH") + "\n" + SCHEMES.map((s, i) => `S${i + 1} ${s.n[li]}: ${s.t[li]}`).join("\n"); };
function schemeInfo(li, key, i) {
  const { T } = makeText(li), s = SCHEMES[i - 1]; if (!s) return allSchemes(li);
  const has = MY_SCHEMES[key].some(([id, st]) => id === s.id && st === "active");
  return `${s.n[li]}\n${T("youGet")}: ${s.d[li]}\n${T("forWho")}: ${s.f[li]}${has ? "\n" + T("youHave") : ""}\n${T("reply6b")}`;
}
const ration = (li, key) => { const { T, W } = makeText(li), r = PATIENTS[key].ration; return `${W(RATION[r.colour].label).toUpperCase()}\n${T("no")} ${r.no}\n${T("members")}: ${r.members}\n${W(r.cat)}\n${T("shop")}: ${W(r.shop)}\n${T("monthly")}: ${W(r.grain)}`; };
const family = (li, key) => { const { T, W } = makeText(li), p = PATIENTS[key]; return T("familyH") + "\n" + (p.family.length ? p.family.map((f) => `${W(f.name)}, ${W(f.rel)}, ABHA ${f.abha}`).join("\n") : W(p.familyNote)); };
const help = (li, key) => { const { T, W } = makeText(li), f = FACILITY[PATIENTS[key].facility]; return `${T("centreH")}\n${W(f.name)}\nOPD ${W(f.opd)}\n${T("helpH")}\n${T("h108")}\n${T("h104")}\n${T("h14416")}`; };

/* Decide the reply. `st` is { key, li } remembered for this sender (or null).
   Returns { text, st } — text is null when the SMS isn't meant for the bot (personal texts on the phone are left alone). */
export function smsReply(text, st) {
  st = { key: st?.key || null, li: st?.li || 0 };
  const t = toAscii(text || "").trim(), u = t.toUpperCase(), li = st.li;
  const { T } = makeText(li), foot = "\n" + T("foot");
  const out = (s) => ({ text: toNative(st.li, clean(s)), st });
  let m;
  if ((m = u.match(/^L([1-5])$/))) { st.li = +m[1] - 1; const n = makeText(st.li).T; return out(n("langSet") + "\n" + (st.key ? menuText(st.li, st.key, false) : n("intro"))); }
  if (u === "L" || u === "LANGUAGE" || u === "BHASHA") return out(UI.langList[0]);
  const found = findPatient(t);
  if (found && ABHA_ONLY.test(t)) { st.key = found; return out(menuText(li, found, true)); }
  if (/^ABHA\b/.test(u) && !st.key) return out(T("intro") + "\n" + UI.langList[0]);
  if (!st.key) return { text: null, st };
  const key = st.key;
  if (/^(EXIT|LOGOUT)$/.test(u)) { st.key = null; return out(T("logout")); }
  if (/^(0|MENU|HI|HELLO|ABHA|NAMASTE)$/.test(u)) return out(menuText(li, key, false));
  if ((m = u.match(/^B([1-8])([A-I])$/))) return out(confirm(li, key, +m[1], m[2]) + foot);
  if ((m = u.match(/^B([1-8])$/))) return out(slots(li, key, +m[1]) + foot);
  if ((m = u.match(/^S(\d{1,2})$/))) return out(schemeInfo(li, key, +m[1]) + foot);
  const pick = { 1: token, 2: depts, 3: history, 4: meds, 5: mySchemes, 6: allSchemes, 7: ration, 8: family, 9: help }[u]
    || { TOKEN: token, BOOK: depts, HISTORY: history, MEDICINES: meds, SCHEMES: mySchemes, RATION: ration, FAMILY: family }[u];
  if (pick) return out(pick(li, key) + foot);
  return out(T("sorry") + "\n" + menuText(li, key, false));
}

/* ------------------------------------------------------------------ httpSMS plumbing */
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function validJwt(req) {
  const key = env("HTTPSMS_SIGNING_KEY"); if (!key) return true;
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [h, p, s] = tok.split("."); if (!h || !p || !s) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  if (b64url(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${h}.${p}`))) !== s) return false;
  try { const c = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))); if (c.exp && c.exp * 1000 < Date.now() - 60e3) return false; } catch { return false; }
  return true;
}
async function stateFromThread(owner, contact) {
  // Serverless instances forget; the SMS thread on httpSMS remembers the last ABHA number and language this person sent.
  try {
    const r = await fetch(`${API}/messages?owner=${encodeURIComponent(owner)}&contact=${encodeURIComponent(contact)}&skip=0&limit=40`, { headers: { "x-api-key": env("HTTPSMS_API_KEY") } });
    if (!r.ok) return null;
    const msgs = ((await r.json()).data || []).filter((m) => m.type === "mobile-originated")
      .sort((a, b) => new Date(b.order_timestamp || b.created_at) - new Date(a.order_timestamp || a.created_at));
    const st = { key: null, li: 0 }; let keyDone = false, liDone = false;
    for (const m of msgs.slice(1)) { // skip the message being answered now
      const c = (m.content || "").trim(), cu = c.toUpperCase();
      if (!liDone && /^L[1-5]$/.test(cu)) { st.li = +cu[1] - 1; liDone = true; }
      if (!keyDone && /^(EXIT|LOGOUT)$/.test(cu)) keyDone = true;
      if (!keyDone) { const k = findPatient(c); if (k && ABHA_ONLY.test(c)) { st.key = k; keyDone = true; } }
      if (keyDone && liDone) break;
    }
    return st;
  } catch { return null; }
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
  const prev = session.get(contact) || (await stateFromThread(owner, contact));
  const { text, st } = smsReply(content, prev);
  session.set(contact, st);
  if (text) await sendSms(owner, contact, text);
  return new Response("ok", { status: 200 });
}
export { LANGS };
