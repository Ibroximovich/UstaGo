# UstaTop — 3-bosqich

**Asosiy testlar** 2B.2 da 94/99, yakunda **99/99**, 0 xato, 0 o‘tkazib yuborilgan test. Asosiy to‘plam barcha tuzatishlardan keyin bir marta bajarildi.

| ID | Avvalgi sabab | Yechim va tekshiruv |
|---|---|---|
| A12 | Chiqishda faqat refresh token bekor bo‘lardi. Eski JWT bilan HTTP 200 qaytardi. | Har kirishga alohida sessiya berildi. Himoyalangan so‘rov sessiyani bazadan tekshiradi. Chiqish va token yangilash bitta satrni qulflaydi. Chiqishdan keyin eski tokenlar bilan 401 qaytdi. Yangi server jarayonida ham boshqa qurilma sessiyasi ishladi. |
| D08 / U20 | API 404 qaytarardi. Yig‘ma ro‘yxat ayrim hisoblarni qamramasdi. | Faqat ADMIN uchun `GET /api/admin/users` va unga ulangan admin ro‘yxati ishladi (HTTP 200). Buyurtmasiz va ikki rejimli hisoblar, ism va telefon qidiruvi, rol, profil, faollik, sahifalash, sana, telefon tasdig‘i va buyurtma soni tekshirildi. Javobda maxfiy maydonlar yo‘q. Admin o‘zini bloklay olmaydi. |
| X01 / U08 | Xato bilan tugagan tranzaksiya EXPIRED yozuvini bekor qilardi. | Muddati o‘tgan OPEN buyurtma holati saqlangach 409 qaytadi. Taklif, tanlash, lenta, mijoz va admin ro‘yxatlari, davriy tekshiruv hamda boshqa holatlar tekshirildi. |
| X05 / U05 | Taklifda kategoriya aloqasi tekshirilmagani uchun mos kelmagan usta 201 olardi. | Server faol hisob, tasdiqlangan va bo‘sh profil, faol mutaxassislik hamda buyurtmani tekshiradi. Mos kelmagan taklif 403 oldi. Lenta va filtr usta mutaxassisliklariga bog‘landi. O‘ziga taklif berish taqiqi va beshta taklif chegarasi saqlandi. |
| I10 / U28 | Parallel tranzaksiyalar eskirgan hisobni yozardi. Avval 20/20 urinishda xato kuzatilgan. | Baho yozilishidan oldin usta satri `FOR NO KEY UPDATE` bilan qulflanadi. Shu tranzaksiyada `COUNT` va `ROUND(AVG(rating), 2)` qayta hisoblanadi. 20 juft parallel yozuvning har biridan so‘ng natijalar bazaga mos keldi. Bitta buyurtmaga parallel ikki urinish 201 va 409 qaytardi. |

## Sinov va migratsiya

- `node tests/stage1/run.cjs --stage3` — 18/18, jumladan beshta maqsadli va 13 ta qo‘shimcha sinov. Web va Telegram sessiyalari, parallel yangilash va chiqish tekshirildi.
- Chrome brauzerida haqiqiy test API bilan 360, 768 va 1440 px kengliklarda admin sahifasi o‘tdi. Dastlab login xabarining 28 px tugmasi tekshiruvga tushdi. Sinov endi xabarni yopib, sahifadagi boshqaruv elementlari uchun 44 px talabini tekshiradi.
- `node tests/stage1/run.cjs` — backend va frontend uchun `typecheck` va `build`, `prisma validate`, toza bazaga oltita migratsiya hamda 99 ta asosiy test o‘tdi. Chiqish kodi 0.
- 6-migratsiya `refresh_tokens.session_id` maydonini mavjud satrlarning ID qiymati bilan to‘ldiradi. Indekslar bir sessiyada faqat bitta bekor qilinmagan tokenni saqlashga imkon beradi. 5 → 6 o‘tishda eski faol token yangilandi, bekor qilingan yozuv holati saqlandi.
- D diskida alohida PostgreSQL 18.1 klasteri, `ustatop_test`, tasodifiy mahalliy port va sun’iy ma’lumotlar ishlatildi. Ulanish himoyasi 5 ta noto‘g‘ri sozlamani rad etdi. Telegram xabarlari taqlid qilindi. Production va development bazalariga ulanish bo‘lmadi. Vaqtinchalik klasterlar to‘xtatildi va papkalar o‘chirildi.

## O‘zgargan fayllar

- `back/prisma/` — `schema.prisma`, `migrations/20261229010000_refresh_sessions/migration.sql`.
- `back/src/` — `controllers/{admin,auth}.controller.ts`, `middlewares/auth.middleware.ts`, `routes/admin.routes.ts`, `validators/admin.validator.ts`, `services/{admin,auth,offer,order,review}.service.ts`, `utils/{jwt,orderExpiry}.ts`.
- `front/src/` — `context/AuthContext.tsx`, `pages/{AdminDashboardPage,MasterDashboardPage}.tsx`, `services/{api,admin.service}.ts`, `types/index.ts`.
- `tests/` — `stage1/{run,suite}.cjs`, `stage2b/{screens,telegram}.cjs`, yangi `stage3/{targeted,admin}.cjs`. I10 ikkala so‘rov ham qulf kutganini tekshiradi. X02 uchun muddati o‘tgan buyurtma alohida OPEN holatiga qaytariladi.

## Cheklovlar

Beshta xatodan ochiq qolgani yo‘q. Eski `sid` maydonisiz JWT yangilanishi kerak. Avvalgi reytinglar ommaviy o‘zgartirilmadi, usta yangi baho olganida barcha baholari hisobga olinadi. Oldingi bosqichlarning kengaytirilgan to‘plamlari vazifa doirasidan tashqarida bo‘lgani uchun to‘liq takrorlanmadi. Haqiqiy Telegram va ishchi bazalar sinovga jalb qilinmadi.
