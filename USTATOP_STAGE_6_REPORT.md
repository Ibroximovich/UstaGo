# UstaTop — 6-bosqich

## Telegram bildirishnomalari

- Mavjud Telegram servisi va moderatsiya navbati kengaytirildi. 9-migratsiya buyurtma, oluvchi, chat va xabar identifikatorlarini hamda ikkita rozilik maydonini qo‘shadi. Eski yozuvlarda rozilik yo‘q deb olinadi.
- Buyurtma bilan birga `orderMatching.ts` bo‘yicha barcha mos ustalar navbatga yoziladi. Yuborish oldidan moslik va faol takliflar soni qayta tekshiriladi. 5 ta taklifda tarqatish to‘xtaydi, joy bo‘shasa davom etadi. E’lon ochiq qoladi.
- Mijozga har buyurtma uchun bitta taklif xabari yuboriladi. Taklif qo‘shilganda yoki qaytarilganda son va narxlar bazadan qayta olinadi. Xabar yuborilayotgan vaqtda o‘zgarish bo‘lsa, navbat keyingi urinishda o‘sha xabarni tahrirlaydi.
- Tanlovdan so‘ng ikkala tomon xabar oladi. Tanlangan, bekor qilingan yoki muddati tugagan e’lonning oldingi xabarlari imkon qadar tugmasiz yopiladi. Muddat tugashi haqida mijozga alohida xabar bor.
- Botga rasm, to‘liq tavsif, telefon yoki aniq GPS jo‘natilmaydi. Tugma buyurtmani Mini App ichida ochadi. Server har bir kirishda ruxsatni tekshiradi. Mijoz telefon va GPS uchun tanlov oynasida, usta telefon uchun taklif formasida alohida rozilik beradi. Kataklar dastlab bo‘sh. Kontakt faqat tegishli rozilik bilan ish davomida ochiladi.

## Ishonchlilik

Telegram chaqiruvi tranzaksiyadan tashqarida bajariladi. Noyob kalit va navbat yozuvini vaqtincha band qilish takroriy ishlovni cheklaydi. 429 da [retry_after](https://core.telegram.org/bots/api#responseparameters), vaqtinchalik xatoda ortib boruvchi kutish ishlatiladi. [Tahrirlash](https://core.telegram.org/bots/api#editmessagetext) imkonsiz bo‘lsa, faol takliflar uchun yangi xabar yaratiladi. Telegram xabarni qabul qilganidan keyin uning identifikatori bazaga saqlanguncha jarayon uzilsa, xabar takrorlanishi mumkin.

## Sinov natijalari

| Tekshiruv | Natija |
|---|---|
| Ajratilgan PostgreSQL 18.1, 8-migratsiyadan 9-migratsiyaga o‘tish, eski moderatsiya xabari | O‘tdi |
| N01–N13, haqiqiy API va Telegram taqlidi | 13 tasi o‘tdi, 0 xato |
| Brauzer, 360 va 1440 piksel | Tugmadan kirish, taklif, tanlov, ikkala rozilik va kontakt ko‘rinishi tekshirildi |
| Backend va frontend typecheck hamda build, Prisma validate | O‘tdi |

33 ta mos ustaga ikki navbatda bittadan xabar yetdi. Parallel takliflar, qaytarish, yuborish paytida yopish, beshta taklif chegarasi, muddat tugashi, rasmlarga ruxsat, yopiq kontaktlar, 429, 503 va o‘chirilgan xabar tekshirildi. Dastlab navbat vaqti UTC ga moslandi. Brauzer sinovida sarlavha registriga bog‘liq tekshiruv tuzatildi va Vite orqali qayta sinovdan o‘tdi. Windows’da band qolgan vaqtinchalik papka tozalandi. Sinov muhitini tuzatgandan so‘ng so‘nggi ishga tushirishda PostgreSQL to‘xtadi va papka avtomatik o‘chirildi.

Qayta bajarish uchun loyiha ildizida `node tests/stage1/run.cjs --stage6` buyrug‘ini ishlating. Faqat API uchun `--api-only`, faqat brauzer uchun `--ui-only` qo‘shiladi. Test bazasi tasodifiy mahalliy portda yaratildi. Production va development bazalariga ulanish bo‘lmadi. Haqiqiy foydalanuvchilarga xabar yuborilmadi.

## Haqiqiy Telegramda keyin tekshiriladi

Sinov botida HTTPS `WEBAPP_URL` bilan Android, iOS va Desktop orqali aynan kerakli buyurtma ochilishini, xabar tahririni, yopilganda tugma yo‘qolishini, xabar o‘chirilgandagi tiklanishni va Telegram cheklovlaridagi kutish vaqtini tekshirish kerak.
