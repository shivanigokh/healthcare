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
    const uni = /[^\n\r -~]/.test(s.content), n = [...s.content].length;
    const parts = uni ? (n <= 70 ? 1 : Math.ceil(n / 67)) : (n <= 160 ? 1 : Math.ceil(n / 153));
    console.log(s.content + `\n   — ${n} chars, ${parts} SMS${uni ? " (Unicode)" : ""}`);
    if ((!uni && parts > 4) || parts > 8 || /\{[a-z]\}/.test(s.content)) warnings++;
  }
}
await sms("Your OTP is 123456", "VM-HDFCBK", "bank OTP from a shortcode (should be ignored)");
await sms("hey are you coming tonight?", "+919811111111", "personal text from a friend (should be ignored)");
await sms("ABHA");
await sms("91-4021-7735-0019");
for (const k of ["1", "2", "B2", "B2C", "3", "4", "5", "6", "S5", "7", "8", "9", "0", "xyz"]) await sms(k);
await sms("0035"); await sms("7");
await sms("L3"); await sms("5"); await sms("S5"); await sms("1");
await sms("L4"); await sms("7");
await sms("L2"); await sms("0027"); await sms("5"); await sms("6"); await sms("B3"); await sms("B3A");
await sms("L5"); await sms("9");
await sms("L1");
await sms("EXIT"); await sms("1", ME, "1 after EXIT (should be ignored)");
console.log(warnings ? `\n⚠ ${warnings} replies too long or with unfilled placeholders` : "\n✅ All replies within limits, no unfilled placeholders.");
