import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { handleTelegramMessage, sendTelegram } from '../services/telegram.service';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
const id = z.number().int().positive().safe();
const updateSchema = z.object({
  update_id: z.number().int().nonnegative().safe(),
  message: z.object({
    chat: z.object({ id, type: z.literal('private') }),
    from: z.object({ id, is_bot: z.literal(false), first_name: z.string().optional(), last_name: z.string().optional() }),
    text: z.string().optional(),
    contact: z.object({ user_id: id.optional(), phone_number: z.string() }).optional(),
    forward_origin: z.unknown().optional(),
    date: z.number().int().positive(),
  }),
});

router.post('/webhook', asyncHandler(async (req, res) => {
  const configured = env.TELEGRAM_WEBHOOK_SECRET;
  if (!/^[A-Za-z0-9_-]{16,256}$/.test(configured) || !env.TELEGRAM_BOT_TOKEN ||
      !(env.WEBAPP_URL.startsWith('https://') || env.NODE_ENV === 'test' && env.WEBAPP_URL.startsWith('http://127.0.0.1:'))) {
    res.sendStatus(503);
    return;
  }
  const header = Buffer.from(req.get('X-Telegram-Bot-Api-Secret-Token') ?? '');
  const expected = Buffer.from(configured);
  if (header.length !== expected.length || !timingSafeEqual(header, expected)) {
    res.sendStatus(403);
    return;
  }

  const update = updateSchema.safeParse(req.body);
  if (update.success) {
    const { message, update_id } = update.data;
    const age = Math.floor(Date.now() / 1000) - message.date;
    if (message.chat.id === message.from.id && !message.forward_origin && age >= -30 && age <= 600) {
      const reply = await handleTelegramMessage(update_id, message);
      if (reply) {
        try {
          await sendTelegram(message.chat.id, reply);
        } catch {
          // Never log the request URL, the bot token or contact data.
          console.error('Telegram javobini yuborib bo‘lmadi.');
        }
      }
    }
  }
  res.sendStatus(200);
}));

export default router;
