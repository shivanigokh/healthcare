// ABHA Seva — WhatsApp bot (design prototype, demo data only)
//
// Text your ABHA number to the bot. It replies with a "Choose an option" pick-list:
// OPD token, book appointment, medical history, medicines, schemes, ration card, family, helplines.
//
// Runs anywhere that speaks the web Request/Response API:
//   • Val Town  (HTTP val)  — paste this file, set the env vars below
//   • Deno Deploy / Node 18+ (see test.mjs for a local run)
//
// Env vars:
//   WA_TOKEN         Meta access token (WhatsApp > API Setup)
//   WA_PHONE_ID      Phone number ID of the sending number (WhatsApp > API Setup)
//   WA_VERIFY_TOKEN  Any secret word; type the same word into Meta's webhook "Verify token" box
//   WA_APP_SECRET    (optional) App secret, to reject requests that did not come from Meta

const env = (k) => (globalThis.Deno?.env?.get?.(k)) ?? (globalThis.process?.env?.[k]) ?? "";
const GRAPH = "https://graph.facebook.com/v21.0";

/* ------------------------------------------------------------------ demo data */
const FACILITY = {
  sassoon: { name: "Sassoon General Hospital, Pune", short: "Sassoon Hospital", counter: "Registration counter 3", opd: "8:30 AM – 1:30 PM, Mon–Sat" },
  kasba: { name: "PHC Kasba, Pune", short: "PHC Kasba", counter: "OPD desk", opd: "9:00 AM – 4:00 PM, Mon–Sat" },
  solapur: { name: "Civil Hospital, Solapur", short: "Civil Hospital Solapur", counter: "Senior-citizen counter", opd: "8:30 AM – 1:30 PM, Mon–Sat" },
};
const RATION = {
  yellow: { dot: "🟡", label: "Yellow ration card" },
  orange: { dot: "🟠", label: "Orange ration card" },
  white: { dot: "⚪", label: "White ration card" },
};
const PATIENTS = {
  santosh: {
    abha: "91-4021-7735-0019", name: "Santosh Jadhav", first: "Santosh", age: 39, sex: "Male", blood: "B+",
    facility: "sassoon", allergies: "None known",
    ration: { colour: "orange", no: "2720 4417 8835", members: 2, cat: "APL · NFSA priority household", shop: "FPS #114, Bhavani Peth, Pune", grain: "5 kg free grain per person (PMGKAY)" },
    family: [{ name: "Meena Jadhav", rel: "Wife, 26", abha: "…0027" }],
    schemes: [
      { name: "MJPJAY + PM-JAY", status: "active", note: "Cashless hospital care up to ₹5 lakh per family a year. Used for your surgery in Nov 2026." },
      { name: "Free treatment at public hospitals", status: "active", note: "Free tests and treatment at Public Health Dept and civic hospitals in Maharashtra." },
    ],
    visits: [
      { date: "30 Nov 2026", place: "Sassoon General Hospital", what: "Surgery OPD review", upcoming: true },
      { date: "14 Nov 2026", place: "Sassoon General Hospital", what: "Gallbladder removal (keyhole)", note: "Admitted 3 days. Cashless under MJPJAY." },
      { date: "28 Oct 2026", place: "Sassoon General Hospital", what: "Surgery OPD · Ultrasound", note: "Gallstones found." },
      { date: "12 Oct 2026", place: "Urban PHC, Bhavani Peth", what: "Upper stomach pain", note: "Referred for ultrasound." },
    ],
    meds: {
      current: [{ n: "Pantoprazole 40 mg", d: "1 tablet before breakfast · since 16 Nov" }, { n: "Paracetamol 500 mg", d: "Only if pain, up to 3 a day" }],
      past: [{ n: "Antacid gel", d: "12–28 Oct 2026" }],
    },
  },
  meena: {
    abha: "91-4021-7735-0027", name: "Meena Jadhav", first: "Meena", age: 26, sex: "Female", blood: "O+",
    facility: "sassoon", allergies: "None known", pregnancy: "Pregnant · about 24 weeks · due 17 Mar 2027",
    ration: { colour: "orange", no: "2720 4417 8835", members: 2, cat: "APL · NFSA priority household", shop: "FPS #114, Bhavani Peth, Pune", grain: "5 kg free grain per person (PMGKAY)" },
    family: [{ name: "Santosh Jadhav", rel: "Husband, 39", abha: "…0019" }],
    schemes: [
      { name: "JSSK — free delivery & newborn care", status: "active", note: "Free delivery incl. C-section, medicines, tests, blood, food and transport." },
      { name: "PMSMA — free check-up on the 9th", status: "active", note: "Specialist check-up on the 9th of every month. Next: 9 Dec 2026." },
      { name: "PMMVY 2.0 — ₹5,000", status: "needs", note: "₹3,000 now and ₹2,000 after birth.", bring: "Bank or post-office account in your own name, linked to Aadhaar. Apply at the Anganwadi." },
      { name: "JSY — cash for hospital delivery", status: "check", note: "In Maharashtra only for BPL, SC or ST women.", bring: "BPL card or caste certificate, if you have one." },
      { name: "MJPJAY + PM-JAY", status: "active", note: "Covered through your family's orange ration card." },
    ],
    visits: [
      { date: "9 Dec 2026", place: "PHC Kasba", what: "PMSMA antenatal check-up", upcoming: true },
      { date: "9 Nov 2026", place: "PHC Kasba", what: "Antenatal check-up · Hb 10.2", note: "Mild anaemia. Iron tablets increased." },
      { date: "9 Sep 2026", place: "PHC Kasba", what: "PMSMA check-up · Ultrasound", note: "Baby growing normally." },
      { date: "2 Jul 2026", place: "Arogya Mandir, Bhavani Peth", what: "Pregnancy registered", note: "MCP card issued." },
    ],
    meds: {
      current: [{ n: "Iron + folic acid", d: "1 tablet twice a day after food" }, { n: "Calcium 500 mg", d: "1 tablet twice a day" }],
      past: [{ n: "Folic acid 400 mcg", d: "Jun–Jul 2026" }],
    },
  },
  gangadhar: {
    abha: "91-4021-7735-0035", name: "Gangadhar Kulkarni", first: "Gangadhar", age: 74, sex: "Male", blood: "A+",
    facility: "sassoon", allergies: "Sulfa drugs (rash)",
    ration: { colour: "yellow", no: "2721 0093 5562", members: 1, cat: "BPL · Antyodaya (AAY)", shop: "FPS #27, Navi Peth, Solapur", grain: "35 kg free grain for the household (PMGKAY)" },
    family: [], familyNote: "Lives alone. Emergency contact: neighbour Sunanda Patil.",
    schemes: [
      { name: "Ayushman Vay Vandana (70+)", status: "active", note: "Extra ₹5 lakh hospital cover a year, any income." },
      { name: "MJPJAY + PM-JAY", status: "active", note: "Through your yellow ration card." },
      { name: "Elderly care clinic (NPHCE)", status: "active", note: "Free geriatric OPD and support devices at the civil hospital." },
      { name: "Teleconsult at Arogya Mandir", status: "check", note: "See the doctor from your nearby Arogya Mandir instead of travelling." },
    ],
    visits: [
      { date: "10 Dec 2026", place: "Civil Hospital, Solapur", what: "Geriatric OPD review", upcoming: true },
      { date: "10 Nov 2026", place: "Civil Hospital, Solapur", what: "Geriatric OPD · BP 142/88", note: "Same medicines." },
      { date: "22 Aug 2026", place: "Civil Hospital, Solapur", what: "Admitted 3 days · breathless at night", note: "Vay Vandana card used." },
      { date: "18 Mar 2026", place: "Civil Hospital, Solapur", what: "High BP and type 2 diabetes diagnosed" },
    ],
    meds: {
      current: [{ n: "Amlodipine 5 mg", d: "1 tablet every morning" }, { n: "Metformin 500 mg", d: "1 tablet after breakfast and dinner" }],
      past: [{ n: "Telmisartan 40 mg", d: "Mar–Aug 2026 · switched" }],
    },
  },
};
const CATALOG = [
  ["MJPJAY + PM-JAY", "Cashless hospital care up to ₹5 lakh per family a year.", "Families in Maharashtra with a yellow, orange or white ration card."],
  ["Ayushman Vay Vandana", "Extra ₹5 lakh hospital cover a year.", "Everyone aged 70 or older, any income."],
  ["JSSK", "Free delivery incl. C-section, medicines, tests, blood, food and transport.", "All pregnant women delivering in a government hospital."],
  ["PMSMA", "Free specialist check-up on the 9th of every month.", "Pregnant women in the 2nd or 3rd trimester."],
  ["PMMVY 2.0", "₹5,000 for the first child; ₹6,000 if the second child is a girl.", "Pregnant and breastfeeding women with an Aadhaar-linked bank account."],
  ["JSY", "Cash help for giving birth in a hospital.", "In Maharashtra: BPL, SC or ST women."],
  ["NPHCE — elderly care", "Geriatric OPD, check-ups and support devices.", "People aged 60 and above."],
  ["Ni-kshay Poshan", "₹1,000 a month for food during TB treatment.", "Everyone being treated for TB."],
  ["RBSK", "Free screening and treatment for birth defects, illness and growth delays.", "Children from birth to 18 years."],
  ["Tele-MANAS 14416", "Free mental-health counselling by phone, any time.", "Everyone."],
];
const DEPTS = [
  ["GEN", "General medicine"], ["SUR", "Surgery"], ["OBG", "Pregnancy & women"], ["GER", "Elderly care"],
  ["PAE", "Child health"], ["EYE", "Eye"], ["DEN", "Dental"], ["ENT", "Ear, nose, throat"],
];
const MENU = [
  ["token", "Get OPD token", "Skip the paper-slip queue at registration"],
  ["book", "Book appointment", "Pick a department and a time"],
  ["history", "Medical history", "Your past visits and diagnoses"],
  ["meds", "My medicines", "Current and past prescriptions"],
  ["schemes", "My schemes", "What you get, and what to bring"],
  ["allschemes", "All health schemes", "Read about government schemes"],
  ["ration", "Ration card", "Colour, members and monthly grain"],
  ["family", "Family members", "People linked to your ABHA"],
  ["help", "Hospitals & helplines", "Your centre, OPD hours, 108, 104"],
];

/* ------------------------------------------------------------------ helpers */
const lastPatient = new Map(); // phone -> patient key (kept while the server is warm; used for "menu" and "1–9" replies)
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const istNow = () => new Date(Date.now() + 5.5 * 3600e3); // read with getUTC* = IST wall clock
const ymd = (d) => d.toISOString().slice(0, 10);
const prettyDay = (s) => { const d = new Date(s + "T00:00:00Z"); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const prettyTime = (hhmm) => { let h = +hhmm.slice(0, 2); const m = hhmm.slice(2); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
const nextWorkingDays = (n, fromTomorrow) => {
  const out = []; const d = istNow(); d.setUTCHours(0, 0, 0, 0);
  if (fromTomorrow) d.setUTCDate(d.getUTCDate() + 1);
  while (out.length < n) { if (d.getUTCDay() !== 0) out.push(ymd(d)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1) + "…");
const lastFour = (p) => "…" + p.abha.slice(-4);

function findPatient(text) {
  const digits = (text || "").replace(/\D/g, "");
  if (digits.length < 4) return null;
  for (const [key, p] of Object.entries(PATIENTS)) {
    const id = p.abha.replace(/\D/g, "");
    if (digits === id || (digits.length >= 4 && digits.length <= 6 && id.endsWith(digits))) return key;
  }
  return null;
}

/* ------------------------------------------------------------------ WhatsApp message builders */
const text = (body) => ({ type: "text", text: { body: cut(body, 4096), preview_url: false } });
const list = (body, button, sections, header, footer) => ({
  type: "interactive",
  interactive: {
    type: "list",
    ...(header ? { header: { type: "text", text: cut(header, 60) } } : {}),
    body: { text: cut(body, 1024) },
    ...(footer ? { footer: { text: cut(footer, 60) } } : {}),
    action: {
      button: cut(button, 20),
      sections: sections.map((s) => ({
        title: cut(s.title, 24),
        rows: s.rows.slice(0, 10).map((r) => ({ id: r.id, title: cut(r.title, 24), ...(r.desc ? { description: cut(r.desc, 72) } : {}) })),
      })),
    },
  },
});
const buttons = (body, btns) => ({
  type: "interactive",
  interactive: { type: "button", body: { text: cut(body, 1024) }, action: { buttons: btns.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: cut(b.title, 20) } })) } },
});

function menuMsg(key, greet) {
  const p = PATIENTS[key];
  const up = p.visits.find((v) => v.upcoming);
  const body = (greet ? `Namaste ${p.first} 🙏\nABHA ${p.abha} is linked.\n\n` : "") +
    (up && greet ? `📅 Coming up: ${up.what}, ${up.date} at ${up.place}.\n\n` : "") +
    "What do you need today? Tap *Choose an option*.";
  return list(body, "Choose an option", [{ title: "ABHA Seva", rows: MENU.map(([id, t, d]) => ({ id: `${id}|${key}`, title: t, desc: d })) }], "ABHA Seva", "Demo · made-up records");
}
const nextSteps = (key, except) => {
  const all = [{ id: `menu|${key}`, title: "Main menu" }, { id: `token|${key}`, title: "Get OPD token" }, { id: `book|${key}`, title: "Book appointment" }, { id: `history|${key}`, title: "Medical history" }];
  return buttons("Anything else?", all.filter((b) => !b.id.startsWith(except + "|")).slice(0, 3));
};

/* ------------------------------------------------------------------ replies */
function tokenReply(key) {
  const p = PATIENTS[key], f = FACILITY[p.facility], now = istNow();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const openToday = now.getUTCDay() !== 0 && mins < 13 * 60 + 30;
  const day = openToday ? ymd(now) : nextWorkingDays(1, true)[0];
  const num = 18 + (hash(key + day) % 55);
  const code = `${p.facility === "solapur" ? "S" : "A"}-${String(num).padStart(3, "0")}`;
  let when;
  if (openToday && mins >= 8 * 60 + 30) {
    const serving = Math.max(1, Math.floor((mins - 510) / 3));
    const ahead = Math.max(0, num - serving);
    when = ahead ? `🕒 Today · about *${ahead} people* ahead of you (≈ ${ahead * 3} min)` : "🕒 Today · your number is being called now — go to the counter";
  } else {
    const t = 510 + num * 3; const hh = String(Math.floor(t / 60)).padStart(2, "0"), mm = String(t % 60).padStart(2, "0");
    when = `🕒 ${openToday ? "Today" : prettyDay(day)} · OPD opens 8:30 AM · be there by about *${prettyTime(hh + mm)}*`;
  }
  return [text(`🎫 *Your OPD token: ${code}*\n${p.name} · ABHA ${lastFour(p)}\n\n📍 ${f.name}\n${f.counter}\n${when}\n\nShow this message at the counter. No need to queue for a paper slip.${p.facility === "solapur" ? "\nSenior citizens (60+) have a separate counter." : ""}`), nextSteps(key, "token")];
}

function bookDept(key) {
  const p = PATIENTS[key];
  return [list(`Book at *${FACILITY[p.facility].short}*.\nWhich department?`, "Choose department",
    [{ title: "Departments", rows: DEPTS.map(([c, n]) => ({ id: `dept|${key}|${c}`, title: n })) }])];
}
function bookSlot(key, dept) {
  const p = PATIENTS[key], dn = (DEPTS.find((d) => d[0] === dept) || [, "OPD"])[1];
  const rows = [];
  for (const day of nextWorkingDays(3, true)) for (const t of ["0930", "1100", "1230"]) {
    rows.push({ id: `slot|${key}|${dept}|${day}|${t}`, title: `${prettyDay(day)} · ${prettyTime(t)}`, desc: `${dn} · ${FACILITY[p.facility].short}` });
  }
  return [list(`*${dn}* at ${FACILITY[p.facility].short}.\nPick a time that suits you.`, "Choose a time", [{ title: "Next 3 days", rows }])];
}
function bookConfirm(key, dept, day, t) {
  const p = PATIENTS[key], f = FACILITY[p.facility], dn = (DEPTS.find((d) => d[0] === dept) || [, "OPD"])[1];
  const ref = "APT-" + (hash(key + dept + day + t) % 1e6).toString().padStart(6, "0");
  return [text(`✅ *Appointment booked*\n\n👤 ${p.name}\n🏥 ${dn}, ${f.name}\n📅 ${prettyDay(day)} at ${prettyTime(t)}\n🔖 ${ref}\n\nBring your ABHA card and ration card. On the day, send *TOKEN* or tap Get OPD token for your queue number.`), nextSteps(key, "book")];
}

function historyReply(key) {
  const p = PATIENTS[key];
  const past = p.visits.filter((v) => !v.upcoming).map((v) => `• *${v.date}* — ${v.what}\n   ${v.place}${v.note ? `\n   _${v.note}_` : ""}`).join("\n");
  const up = p.visits.filter((v) => v.upcoming).map((v) => `• *${v.date}* — ${v.what}, ${v.place}`).join("\n");
  return [text(`🩺 *Medical history — ${p.name}*\nBlood group ${p.blood} · Allergies: ${p.allergies}${p.pregnancy ? `\n🤰 ${p.pregnancy}` : ""}\n\n*Coming up*\n${up || "Nothing booked"}\n\n*Past visits*\n${past}\n\n🔒 Only you can see this. Doctors see it only when you approve.`), nextSteps(key, "history")];
}
function medsReply(key) {
  const p = PATIENTS[key];
  const cur = p.meds.current.map((m) => `• *${m.n}*\n   ${m.d}`).join("\n");
  const past = p.meds.past.map((m) => `• ${m.n} — ${m.d}`).join("\n");
  return [text(`💊 *Your medicines*\n\n*Taking now*\n${cur}\n\n*Stopped*\n${past}\n\nDon't stop or change a medicine without asking your doctor.`), nextSteps(key, "meds")];
}
function schemesReply(key) {
  const p = PATIENTS[key];
  const icon = { active: "✅", needs: "📄", check: "❓" }, word = { active: "Active", needs: "Needs a document", check: "Check if you qualify" };
  const rows = p.schemes.map((s) => `${icon[s.status]} *${s.name}*\n   ${word[s.status]} · ${s.note}${s.bring ? `\n   👉 Bring: ${s.bring}` : ""}`).join("\n\n");
  return [text(`🏛️ *Your schemes*\n${RATION[p.ration.colour].dot} ${RATION[p.ration.colour].label}\n\n${rows}\n\nThe Arogya Mitra at the hospital helps you use these.`),
    buttons("Want to read about other schemes?", [{ id: `allschemes|${key}`, title: "All health schemes" }, { id: `menu|${key}`, title: "Main menu" }])];
}
function allSchemesReply(key) {
  return [list("Government health schemes.\nPick one to read what it gives and who it's for.", "See schemes",
    [{ title: "Schemes", rows: CATALOG.map(([n, w], i) => ({ id: `scheme|${key}|${i}`, title: n, desc: w })) }])];
}
function schemeDetail(key, i) {
  const s = CATALOG[+i]; if (!s) return allSchemesReply(key);
  const has = PATIENTS[key].schemes.some((x) => x.name.startsWith(s[0].split(" ")[0]) && x.status === "active");
  return [text(`📘 *${s[0]}*\n\n*What you get*\n${s[1]}\n\n*Who it's for*\n${s[2]}${has ? "\n\n✅ You already have this." : "\n\nAsk the Arogya Mitra at any government hospital to check if you qualify."}`),
    buttons("More?", [{ id: `allschemes|${key}`, title: "Other schemes" }, { id: `schemes|${key}`, title: "My schemes" }, { id: `menu|${key}`, title: "Main menu" }])];
}
function rationReply(key) {
  const p = PATIENTS[key], r = p.ration, c = RATION[r.colour];
  return [text(`${c.dot} *${c.label}*\nCard no. ${r.no}\n\n👥 Members: ${r.members}\n🏷️ ${r.cat}\n🏪 ${r.shop}\n🌾 Each month: ${r.grain}\n\nYour ration card colour is shared with the hospital, so schemes are checked for you automatically.`), nextSteps(key, "ration")];
}
function familyReply(key) {
  const p = PATIENTS[key];
  const body = p.family.length ? p.family.map((f) => `• *${f.name}* — ${f.rel}\n   ABHA ${f.abha}`).join("\n") : p.familyNote;
  return [text(`👨‍👩‍👧 *Family linked to your ABHA*\n\n${body}`), nextSteps(key, "family")];
}
function helpReply(key) {
  const f = FACILITY[PATIENTS[key].facility];
  return [text(`🏥 *Your centre*\n${f.name}\nOPD: ${f.opd}\n\n📞 *Free helplines*\n🚑 108 — Ambulance (emergency)\n☎️ 104 — Health helpline & complaints\n🧠 14416 — Tele-MANAS mental health, 24×7\n\nIn an emergency, call 108 straight away.`), nextSteps(key, "help")];
}

const ASK_ID = text("Namaste 🙏 This is *ABHA Seva*.\n\nSend your 14-digit *ABHA number* to begin.\n\nDemo numbers you can try:\n• 91-4021-7735-0019 (Santosh)\n• 91-4021-7735-0027 (Meena)\n• 91-4021-7735-0035 (Gangadhar)");

/* ------------------------------------------------------------------ router */
export function reply(from, msg) {
  let id = null, body = "";
  if (msg.type === "interactive") id = msg.interactive?.list_reply?.id || msg.interactive?.button_reply?.id || null;
  else if (msg.type === "button") body = msg.button?.text || "";
  else if (msg.type === "text") body = msg.text?.body || "";
  else return [text("I can read text messages only. Send your ABHA number, or type MENU.")];

  if (id) {
    const [act, key, a, b, c] = id.split("|");
    if (!PATIENTS[key]) return [ASK_ID];
    lastPatient.set(from, key);
    switch (act) {
      case "menu": return [menuMsg(key, false)];
      case "token": return tokenReply(key);
      case "book": return bookDept(key);
      case "dept": return bookSlot(key, a);
      case "slot": return bookConfirm(key, a, b, c);
      case "history": return historyReply(key);
      case "meds": return medsReply(key);
      case "schemes": return schemesReply(key);
      case "allschemes": return allSchemesReply(key);
      case "scheme": return schemeDetail(key, a);
      case "ration": return rationReply(key);
      case "family": return familyReply(key);
      case "help": return helpReply(key);
    }
    return [menuMsg(key, false)];
  }

  const t = body.trim().toLowerCase();
  const found = findPatient(t);
  if (found) { lastPatient.set(from, found); return [menuMsg(found, true)]; }
  const known = lastPatient.get(from);
  if (/^\d$/.test(t) && known) { const m = MENU[+t - 1]; if (m) return reply(from, { type: "interactive", interactive: { list_reply: { id: `${m[0]}|${known}` } } }); }
  const word = { token: "token", book: "book", appointment: "book", history: "history", medicine: "meds", medicines: "meds", schemes: "schemes", scheme: "schemes", ration: "ration", family: "family", help: "help" }[t];
  if (word && known) return reply(from, { type: "interactive", interactive: { list_reply: { id: `${word}|${known}` } } });
  if (known && /^(hi|hello|menu|namaste|start|hey|helo|namaskar)\b/.test(t)) return [menuMsg(known, false)];
  if (/^(stop|logout|exit|bye)$/.test(t)) { lastPatient.delete(from); return [text("Logged out. Send your ABHA number any time to start again. 🙏")]; }
  return [ASK_ID];
}

/* ------------------------------------------------------------------ WhatsApp Cloud API plumbing */
async function send(to, m) {
  const res = await fetch(`${GRAPH}/${env("WA_PHONE_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WA_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, ...m }),
  });
  if (!res.ok) console.error("WhatsApp send failed", res.status, await res.text());
  return res.ok;
}
async function validSignature(req, raw) {
  const secret = env("WA_APP_SECRET"); if (!secret) return true;
  const sig = req.headers.get("x-hub-signature-256") || "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sig === "sha256=" + hex;
}

export default async function handler(req) {
  const url = new URL(req.url);
  if (req.method === "GET") {
    // Meta webhook verification
    if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === env("WA_VERIFY_TOKEN"))
      return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
    // One-time setup helper: links the WhatsApp account to this app's webhook (idempotent, uses the server's own token).
    const waba = env("WA_WABA_ID") || "2281182462462212";
    if (url.searchParams.has("subscribe") || url.searchParams.has("status")) {
      const r = await fetch(`${GRAPH}/${waba}/subscribed_apps`, { method: url.searchParams.has("subscribe") ? "POST" : "GET", headers: { Authorization: `Bearer ${env("WA_TOKEN")}` } });
      return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json" } });
    }
    return new Response("ABHA Seva bot is running.", { status: 200 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();
  if (!(await validSignature(req, raw))) return new Response("Bad signature", { status: 401 });
  let data; try { data = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  for (const entry of data.entry || []) for (const ch of entry.changes || []) {
    for (const msg of ch.value?.messages || []) {
      const out = reply(msg.from, msg);
      for (const m of out) await send(msg.from, m);
    }
  }
  return new Response("ok", { status: 200 });
}

// shared with the SMS channel (sms.js)
export { PATIENTS, FACILITY, RATION, CATALOG, DEPTS, MENU, findPatient, hash, istNow, ymd, prettyDay, prettyTime, nextWorkingDays };
