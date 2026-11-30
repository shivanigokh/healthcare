// Vercel endpoint for the ABHA Seva SMS bot (httpSMS webhook): https://<project>.vercel.app/api/sms
import handler from "../whatsapp-bot/sms.js";
export const GET = (request) => handler(request);
export const POST = (request) => handler(request);
