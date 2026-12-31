import { wakeModerationWorker } from '../services/moderationNotice.service';
import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { botDecision } from '../services/work.service';
import { AppError } from '../utils/appError';
import { handleTelegramMessage, sendTelegram, webAppUrl } from '../services/telegram.service';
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

  const cb = z.object({
    update_id:z.number().int().safe().nonnegative(),
    callback_query:z.object({
      id:z.string().min(1).max(128), from:z.object({id,is_bot:z.literal(false)}),
      data:z.string().max(64).regex(/^w:[a-f0-9-]{36}:[A-Z]+(?::[a-f0-9]{12})?$/),
      message:z.object({message_id:id,chat:z.object({type:z.literal('private'),id})}),
    }),
  }).safeParse(req.body);
  if (cb.success) {
    const q=cb.data.callback_query;
    let answer='Tugma eskirgan yoki ruxsat yo‘q. Buyurtmani ilovada oching.';
    if (q.message.chat.id===q.from.id && z.string().uuid().safeParse(q.data.split(':')[1]).success) {
      try {
        const result=await botDecision(cb.data.update_id,String(q.from.id),q.message.message_id,q.data);
        if (!result.confirm) wakeModerationWorker();
        answer=result.confirm?'Qaroringizni 2 daqiqa ichida tasdiqlang.':result.text;
        try {
          const url=webAppUrl();
          url.searchParams.set('orderId',result.orderId);
          await sendTelegram(q.from.id,{text:result.text,reply_markup:{inline_keyboard:[
            ...(result.confirm?[[{text:'Tasdiqlash',callback_data:result.confirm}]]:[]),
            [{text:'Buyurtmani ochish',web_app:{url:url.href}}],
          ]}},q.message.message_id);
        } catch { answer='Buyurtmaning joriy holatini ilovada tekshiring.'; }
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
      }
    }
    // Telegram accepts a Bot API method in the webhook response.
    res.json({method:'answerCallbackQuery',callback_query_id:q.id,text:answer,show_alert:true});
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
