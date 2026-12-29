# UstaTop — 4-bosqich

## Bajarilgan ishlar

- Mini App va web uchun bitta forma tayyorlandi. Faol Santexnik va Elektrik xizmatlari, katalogdan oldindan tanlash, 9 va 8 ta muammo varianti bor. Sarlavha tanlovdan olinadi. Ikkala tomon bir xil ro‘yxatdan foydalanadi. Tavsif 1000 belgigacha, «Boshqa muammo» uchun majburiy.
- Tuman avvalgidek matn bilan kiritiladi. Hozir, Bugun va Ertaga uchun muddatlar avtomatik. Telefon tasdig‘i, OPEN va beshta taklif chegarasi saqlandi. Bir formaning takroriy so‘rovi ikkinchi buyurtmani yaratmaydi.
- Kamera va galereya orqali 0–5 ta JPG, PNG yoki WebP rasm tanlash, oldindan ko‘rish, o‘chirish, yuklanish holati va qayta urinish qo‘shildi. Har biri 5 MB gacha. Server `sharp` bilan rasmni tekshiradi, 1600 px chegarasida EXIF/GPS ma’lumotlarisiz WebP ga aylantiradi.
- 7-migratsiya `orders.request_id`, mijozga bog‘langan noyob indeks va `order_photos` jadvalini qo‘shadi. Fayllar buyurtma bilan bir tranzaksiyada yoziladi. Begona ID yoki URL qabul qilinmaydi. Rasmlar ochiq portfolioga chiqmaydi. Egasi, admin, ochiq e’longa mos faol va bo‘sh tasdiqlangan usta, tanlovdan keyin esa tanlangan tasdiqlangan usta rasmni ko‘ra oladi.
- Usta lentasida to‘liq tavsif va kattalashtiriladigan rasmlar bor. Mijoz telefoni va aniq koordinatalari lentaga uzatilmaydi.

## Tekshiruv

- **11/11** maqsadli tekshiruv o‘tdi. Q01–Q02 eski yozuv va kategoriyalarni, Q03–Q11 telefon tasdig‘i, 0/1/5 rasm, oltinchi rasm, hajm, buzilgan yoki soxta format, muammo va tavsif mosligi, maxfiylik, muddat va parallel yuborishni qamradi. Rasmda EXIF qolmagani tekshirildi.
- **Chrome 360, 768 va 1440 px** — forma, oldindan tanlash, rasm tanlash va olib tashlash, xatodan keyingi qayta urinish, tafsilotlar, usta lentasi va kattalashtirish o‘tdi. Ikki bosishdan keyin bazada bitta e’lon va bitta rasm saqlandi.
- Backend va frontend uchun `typecheck` va `build` bir martadan bajarildi. Ikkalasi hamda `prisma validate` o‘tdi. Dastlab sun’iy hisobda Telegram ID va mijoz rejimi yetishmadi. Test ma’lumotlari to‘ldirilib, qolgan tekshiruvlar qayta build qilmasdan TypeScript va Vite orqali bajarildi. Natijalar bir nechta ishga tushirishdan jamlandi.
- D diskida ajratilgan PostgreSQL 18.1, `ustatop_test` va Telegram taqlidi ishlatildi. Ishchi bazalarga ulanilmadi. Vaqtinchalik klasterlar tozalandi. Qayta bajarish uchun loyiha ildizida `node tests/stage1/run.cjs --stage4` buyrug‘ini ishlating.

## O‘zgargan fayllar

- `back/` — `package.json`, `package-lock.json`, `prisma/schema.prisma`, `prisma/migrations/20261229020000_order_photos/migration.sql`.
- `back/src/` — `config/orderProblems.ts`, `services/{category,order,orderPhoto}.service.ts`, `routes/{order,upload}.routes.ts`, `controllers/order.controller.ts`, `validators/order.validator.ts`, `middlewares/error.middleware.ts`.
- `front/src/` — `pages/{CreateOrderPage,OrderDetailPage,MasterDashboardPage}.tsx`, `components/{OrderPhotos,masters/ImageFilePicker}.tsx`, `services/{api,orders.service,upload.service}.ts`, `types/index.ts`.
- `tests/` — `stage4/{orders,mobile}.cjs`, `stage1/{run,suite}.cjs`, `stage2b/{screens,moderation,telegram}.cjs`, `stage3/targeted.cjs`. Eski testlarda e’lon sarlavhalari yangi ruxsat etilgan tanlovlarga moslandi.

## Cheklovlar

Haqiqiy telefon kamerasi va Telegram ichidagi WebView sinovdan o‘tkazilmadi. HEIC qabul qilinmaydi. Avvalgi tashqi rasm havolalari ko‘chirilmadi. Yangi rasmlar saqlangani sari PostgreSQL hajmi oshadi. Topshiriqqa ko‘ra 99 ta umumiy va oldingi kengaytirilgan testlar qayta bajarilmadi.
