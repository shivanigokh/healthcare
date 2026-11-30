// Local test for the SMS channel: simulates httpSMS webhooks, prints replies, checks SMS length.
//   node whatsapp-bot/test-sms.mjs
import handler from "./sms.js";
process.env.HTTPSMS_API_KEY = "test";
const sent = [], thread = []; let clock = Date.parse("2026-11-30T07:00:00Z"); const ts = () => new Date(clock += 1000).toISOString();
globalThis.fetch = async (url, init) => {
  if (String(url).includes("/messages/send")) { const b = JSON.parse(init.body); sent.push(b); thread.push({ type: "mobile-terminated", content: b.content, created_at: ts() }); return new Response("{}", { status: 200 }); }
  return new Response(JSON.stringify({ data: [...thread] }), { status: 200 }); // GET /messages (thread)
};
const OWNER = "+919800000001", ME = "+919800000002";
let warnings = 0;
async function sms(text, from = ME, label) {
  sent.length = 0; thread.push({ type: "mobile-originated", content: text, created_at: ts() });
  const r = await handler(new Request("https://x/api/sms", { method: "POST", body: JSON.stringify({ type: "message.phone.received", data: { owner: OWNER, contact: from, content: text } }) }));
  console.log(`\n>>> ${label || text}   [${r.status}]`);
  if (!sent.length) console.log("(no reply)");
  for (const s of sent) {
    const nonGsm = s.content.match(/[^\n\r -~]/g);
    const parts = Math.ceil(s.content.length / 153);
    console.log(s.content + `\n   — ${s.content.length} chars, ${parts} SMS${nonGsm ? " ⚠ non-GSM: " + [...new Set(nonGsm)].join("") : ""}`);
    if (nonGsm || parts > 4) warnings++;
  }
}
await sms("Your OTP is 123456", "VM-HDFCBK", "bank OTP from a shortcode (should be ignored)");
await sms("hey are you coming tonight?", "+919811111111", "personal text from a friend (should be ignored)");
await sms("ABHA");
await sms("91-4021-7735-0019");
for (const k of ["1", "2", "B2", "B2C", "3", "4", "5", "6", "S5", "7", "8", "9", "0", "xyz"]) await sms(k);
await sms("0035"); await sms("7");
await sms("EXIT"); await sms("1", ME, "1 after EXIT (should be ignored)");
console.log(warnings ? `\n⚠ ${warnings} replies use non-GSM characters or more than 4 SMS` : "\n✅ All replies plain GSM text, 4 SMS or fewer.");
