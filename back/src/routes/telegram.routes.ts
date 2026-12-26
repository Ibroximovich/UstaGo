import { Router, Request, Response } from 'express';

const router = Router();

router.post('/webhook', async (_req: Request, res: Response): Promise<void> => {
  try {
    const message = _req.body?.message;
    if (typeof message?.text === 'string' && message.text.startsWith('/start')) {
      const chatId = message.chat?.id;
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const webAppUrl = process.env.WEBAPP_URL;

      if (!botToken || !webAppUrl) {
        console.error('Telegram webhook cannot send the start message: required environment is missing.');
      } else if (typeof chatId !== 'number' && typeof chatId !== 'string') {
        console.error('Telegram webhook received a /start message without a valid chat ID.');
      } else {
        const telegramResponse = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: 'Assalomu alaykum! UstaGo ilovasini ochish uchun quyidagi tugmani bosing:',
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: '🛠 Ilovani ochish',
                      web_app: { url: webAppUrl },
                    },
                  ],
                ],
              },
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );

        if (!telegramResponse.ok) {
          console.error(`Telegram sendMessage failed with HTTP ${telegramResponse.status}.`);
        }
      }
    }
  } catch (error) {
    console.error(
      'Telegram webhook processing failed:',
      error instanceof Error ? error.name : 'Unknown error',
    );
  } finally {
    res.sendStatus(200);
  }
});

export default router;
