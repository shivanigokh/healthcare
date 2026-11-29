// Vercel serverless endpoint for the ABHA Seva WhatsApp bot: https://<project>.vercel.app/api/whatsapp
import handler from "../whatsapp-bot/bot.js";
export const GET = (request) => handler(request);
export const POST = (request) => handler(request);
