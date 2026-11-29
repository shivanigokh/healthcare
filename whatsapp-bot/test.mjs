// Local test: simulates Meta's webhook calls and prints what the bot would send. No network needed.
//   node whatsapp-bot/test.mjs
import handler from "./bot.js";

process.env.WA_TOKEN = "test"; process.env.WA_PHONE_ID = "123"; process.env.WA_VERIFY_TOKEN = "abha-verify";
const sent = [];
globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); };

const FROM = "919800000000";
const hook = (msg) => ({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messages: [{ from: FROM, id: "wamid." + Math.random(), ...msg }] } }] }] });
const post = async (msg) => { sent.length = 0; const r = await handler(new Request("https://x/", { method: "POST", body: JSON.stringify(hook(msg)) })); if (r.status !== 200) throw new Error("status " + r.status); return [...sent]; };
const say = (t) => post({ type: "text", text: { body: t } });
const pick = (id) => post({ type: "interactive", interactive: { type: "list_reply", list_reply: { id } } });

const errors = [];
function check(m) {
  const i = m.interactive; if (!i) { if (m.text.body.length > 4096) errors.push("text too long"); return; }
  if (i.body.text.length > 1024) errors.push("body > 1024");
  if (i.type === "list") {
    if (i.action.button.length > 20) errors.push("button > 20: " + i.action.button);
    const rows = i.action.sections.flatMap((s) => s.rows);
    if (rows.length > 10) errors.push("rows > 10");
    for (const r of rows) { if (r.title.length > 24) errors.push("row title > 24: " + r.title); if ((r.description || "").length > 72) errors.push("desc > 72: " + r.description); if (r.id.length > 200) errors.push("id > 200"); }
  } else for (const b of i.action.buttons) if (b.reply.title.length > 20) errors.push("button title > 20: " + b.reply.title);
}
const show = (label, msgs) => {
  console.log(`\n══════ ${label}`);
  for (const m of msgs) {
    check(m);
    if (m.type === "text") console.log(m.text.body);
    else if (m.interactive.type === "list") { console.log(m.interactive.body.text, `\n  [▾ ${m.interactive.action.button}]`); for (const r of m.interactive.action.sections[0].rows) console.log(`   • ${r.title}${r.description ? "  — " + r.description : ""}   (${r.id})`); }
    else { console.log(m.interactive.body.text); console.log("  " + m.interactive.action.buttons.map((b) => `[${b.reply.title}]`).join(" ")); }
  }
};

const v = await handler(new Request("https://x/?hub.mode=subscribe&hub.verify_token=abha-verify&hub.challenge=42"));
console.log("webhook verify →", v.status, await v.text());

show("user: hi", await say("hi"));
show("user: 91-4021-7735-0019", await say("91-4021-7735-0019"));
show("pick: Get OPD token", await pick("token|santosh"));
show("pick: Book appointment", await pick("book|santosh"));
show("pick: Surgery", await pick("dept|santosh|SUR"));
const slots = (await pick("dept|santosh|SUR"))[0].interactive.action.sections[0].rows;
show("pick: first slot", await pick(slots[0].id));
show("pick: Medical history", await pick("history|santosh"));
show("pick: My medicines", await pick("meds|santosh"));
show("user: 0027 → My schemes", (await say("0027"), await pick("schemes|meena")));
show("pick: All health schemes", await pick("allschemes|meena"));
show("pick: scheme PMMVY", await pick("scheme|meena|4"));
show("user: 0035 → Ration card", (await say("0035"), await pick("ration|gangadhar")));
show("pick: Family", await pick("family|gangadhar"));
show("pick: Helplines", await pick("help|gangadhar"));
show("user types: 1", await say("1"));
show("user types: menu", await say("menu"));
show("user: random", await say("what is this"));

console.log(errors.length ? "\n❌ WhatsApp limit problems:\n" + errors.join("\n") : "\n✅ All messages within WhatsApp limits.");
if (errors.length) process.exit(1);
