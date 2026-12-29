# UstaTop · To‘liq texnik, biznes va interfeys auditi

**28-dekabr 2026 · UstaGo · Git 8fd78a6**  
**Qaror — ommaviy ishga tushirishni kechiktirish.** Eng xavfli uchta joy — tanlovgacha aniq manzil koordinatalarining tarqalishi, tanlash bilan taklifni qaytarish bir vaqtda bajarilganda kelishuv buzilishi va tasdiqdan chiqarilgan ustaning eski taklifini tanlash mumkinligi. Telegram bilan kirish va katalogdan bevosita chaqirish oqimlari ham uzilgan.

**Tekshiruv chegarasi.** Loyiha ildizi, ikkala paket, 54 ta backend va 50 ta frontend manba fayli, konfiguratsiyalar, schema va uchta SQL migratsiya tekshirildi. Dastur kodi, Git indeksi va bazaga yozilmadi. Backend ishga tushirilmadi. U ishga tushganda har daqiqada bazani yangilaydi, hatto ayrim GET so‘rovlari yozadi. Ajratilgan test bazasi ko‘rsatilmagan. Tashqi bazaga so‘rov, migratsiya, seed, haqiqiy login, fayl uzatish yoki Telegram xabari bo‘lmadi. Baza tarkibi va ishlab turgan server haqida taxmin qilinmadi. Paketlar o‘rnatilmadi. Vaqtinchalik nusxada kompilyatsiya, schema tekshiruvi va haqiqiy API dan uzilgan brauzer sinovi bajarildi. Hisobotdan boshqa loyiha fayli yaratilmagan.

**O‘qish kaliti.** ✅ tayyor va ko‘rsatilgan chegarada amalda sinalgan. 🟡 qisman tayyor. 🔴 mavjud emas. 🟠 yozilgan qismda xato yoki aniqlangan mantiqiy zidlik bor. ⚪ kod bor, amaliy natija tekshirilmagan. ➖ ushbu qatlamga tegishli emas. Koddagi shartning tavsifi haqiqiy tranzaksiya o‘tganini anglatmaydi. Bir vaqtdagi so‘rovlar bo‘yicha topilmalar statik xavf tahlilidir.

**Dalil manzillari.** B = `back/src/`, F = `front/src/`, S = `back/prisma/schema.prisma`. Masalan, B/order:208 = `back/src/services/order.service.ts:208`, V/order = `back/src/validators/order.validator.ts`, R/order = `back/src/routes/order.routes.ts`, C/order = `back/src/controllers/order.controller.ts`. F/orders = `front/src/services/orders.service.ts`, P/OrderDetail = `front/src/pages/OrderDetailPage.tsx`, UI/Button = `front/src/components/ui/Button.tsx`. B va F dan keyin kengaytmali yo‘l berilsa u bevosita src ga nisbatan olinadi. E01–E33 3-bo‘limdagi API, T01–T19 10-bo‘limdagi xabarlar, H raqamlari 17-bo‘limdagi kuzatuvlar. 19-bo‘lim funksiyalarni, 21-bo‘lim muammolarni, 22-bo‘lim hisob va ish rejasini beradi.

## 1. Umumiy arxitektura

### 1.1. Tuzilishi va axborot yo‘li

~~~text
Brauzer ──────────────────────────┐
Telegram → botdagi web_app tugma ─┴→ front/index.html → main.tsx → App.tsx
                                        ├─ ochiq katalog va profil
                                        ├─ CLIENT, MASTER, ADMIN sahifalari
                                        └─ AuthContext, services/api.ts yoki upload.service.ts
                                             │ HTTP, JSON yoki multipart, Bearer
                                             ▼
Telegram yangilanishi → POST /telegram/webhook → Express → sendMessage (/start javobi)
                                     back/src/app.ts va routes/index.ts
                                             ├─ middleware → controller → service
                                             │                            └→ Prisma → PostgreSQL
                                             ├─ multer → lokal disk → /uploads/*
                                             └─ server.ts → orderExpiry.ts → Prisma
Buyurtma yoki taklif hodisasi ── uzilgan ──→ Telegram xabarlari
~~~

- Ildizda .git, back va front. Har birida package.json, package-lock.json, node_modules, dist, .gitignore, mahalliy .env va .env.example bor. Ildizda umumiy ishga tushirish paketi topilmadi. dist avvalgi yig‘ma, ishlab turgan versiyaning dalili emas.
- **Frontend** — F/main.tsx:6–10 StrictMode, F/App.tsx:21–124 BrowserRouter, ToastProvider, AuthProvider va AppLayout. Admin alohida ilova emas. Mini App uchun ham bitta web manzil ko‘zlangan. Alohida Telegram frontend to‘plami yo‘q. F/config/env.ts:1–23 API bazasi va media manzilini ajratadi. F/services/api.ts:138–244 JSON, F/upload:20–79 FormData. Proxy yozilmagan. API manzili mahalliy kompyuterga yo‘naltirilgan. Telefon uchun joylangan yig‘mada haqiqiy HTTPS API va mos CORS kerak. Joylangan qiymatlar tekshirilmadi.
- **Backend** — B/server.ts:7–63 HTTP, davriy ish, SIGINT/SIGTERM, uzish va 10 soniyali majburiy to‘xtash. B/app.ts:10–43 himoya sarlavhalari, CORS, so‘rov jurnali, 2 MB JSON va formalar, statik rasmlar, API, 404 va xato. B/routes/index.ts:15–25 11 yo‘nalish guruhi. Alohida modules, jobs, bot jarayoni, navbat serveri yo‘q. B/utils/orderExpiry.ts:9–55 har 60 s va talabga ko‘ra OPEN yozuvlarini yangilaydi. Bir jarayon ichida ustma-ust ishga tushmaydi. Bir necha server o‘rtasida umumiy qulf yo‘q.
- **Baza** — S:1–8 PostgreSQL, DATABASE_URL, prisma-client-js. B/config/prisma.ts:4–16 ishlab chiqishda global mijozni qayta ishlatadi. B/prisma/seed.ts:8 alohida PrismaClient oladi. Frontend va admin faqat API orqali bir xil manbaga murojaat qiladi. Bot webhooki DB ishlatmaydi. Telegram orqali autentifikatsiya shu User jadvalini o‘qiydi. Haqiqiy serverlar bir bazaga qarashi tekshirilmagan.
- **Tashqi bog‘lanishlar** — R/telegram:18–38 Telegram Bot API, front/index.html:10–15 Google Fonts, foydalanuvchi bergan tashqi rasm URLlari, PostgreSQL. Cloudinary va Supabase F/upload:16–19 izohida tilga olingan. Ular ulanmagan. Brauzer localStorage sessiyalar uchun, server diski rasmlar uchun.
- **Muhit va joylash** — B/config/env.ts:6–36 development, test, production rejimlari, majburiy baza va JWT sozlamasi, ixtiyoriy bot tokeni. WEBAPP_URL bevosita process.env orqali o‘qiladi. B/app.ts:27–29 va B/middlewares/error.middleware.ts:110–112 jurnal va xato tafsilotlarini rejimga qarab farqlaydi. front/vite.config.ts:5–15 React, @ taxallusi, 5173, port band bo‘lsa o‘zgarishi mumkin. Alohida production manifesti, Docker, CI/CD, reverse proxy, SPA qayta yo‘naltirish qoidasi yoki barqaror disk sozlamasi topilmadi. Paketdagi build, start, preview va prisma:deploy faqat buyruqlar. Frontend tsbuildinfo fayllari Git kuzatuvida. .env Git ro‘yxatida yo‘q.

### 1.2. Texnologiyalar

Ikkala asosiy paket 1.0.0. Quyida o‘rnatilgan nusxa versiyasi berilgan. Manifestlarda ko‘p versiyalar ^ bilan ko‘rsatilgan. Barcha to‘g‘ridan-to‘g‘ri bog‘liqliklar tegishli paket manifesti va node_modules ichidagi paket tavsifi bilan solishtirildi.

| Paket va versiya | Modul va vazifa | Foydalanish dalili |
|---|---|---|
| Node 22.19.0, npm 10.9.3 | Ikkala paketning ish muhiti | Buyruq versiyalari tekshirildi |
| TypeScript 5.9.3 | Ikkalasida strict tur tekshiruvi | back/tsconfig.json va front/tsconfig.*.json, ikkala build |
| Express 4.22.3 | B HTTP server va router | B/app.ts:11, B/routes/index.ts |
| Prisma CLI va @prisma/client 6.19.3 | B schema va ORM, ya’ni jadval bilan obyekt orqali ishlash | S:1–8, B/config/prisma.ts, validate bajarildi |
| PostgreSQL | B ma’lumotlar ombori | Provider aniq, server versiyasi noma’lum |
| Zod 3.25.76, dotenv 16.6.1 | B kirish va muhit tekshiruvi | B/config/env.ts, B/middlewares/validate.middleware.ts |
| bcryptjs 3.0.3, jsonwebtoken 9.0.3 | B parol va JWT | B/utils/password.ts, B/utils/jwt.ts |
| cors 2.8.6, helmet 8.3.1, morgan 1.12.1 | B origin, sarlavha va jurnal | B/app.ts:13–29 |
| express-rate-limit 7.5.1 | B auth so‘rovlarini cheklash | R/auth:16–34 |
| multer 1.4.5-lts.2 | B diskka rasm yozish | R/upload:31–68 |
| ts-node 10.9.2, ts-node-dev 2.0.0 | B seed va dev | back/package.json scripts va prisma.seed, ishga tushirilmadi |
| React va react-dom 18.3.1 | F komponent va DOM | F/main.tsx, F/context |
| react-router-dom 6.30.6 | F yo‘llar | F/App.tsx:23–117 |
| lucide-react 0.468.0 | F ikonlar | F/utils/categoryIcon.tsx:13–27 |
| Vite 6.4.6, @vitejs/plugin-react 4.7.0 | F yig‘ish va ko‘rib chiqish | front/vite.config.ts va build |
| Tailwind CSS 3.4.19, PostCSS 8.5.35, autoprefixer 10.7.1 | F uslublar | front/postcss.config.js, front/tailwind.config.js, F/index.css |
| @types/node 22.20.8 | Ikkalasida Node turlari | TS sozlamalari, runtime funksiyasi yo‘q |
| @types/react 18.3.33, @types/react-dom 18.3.7 | F JSX va DOM turlari | F/main.tsx, UI komponentlar |
| @types/express 4.17.25, cors 2.8.19, jsonwebtoken 9.0.10, morgan 1.9.10, multer 1.4.13, bcryptjs 2.4.6 | B dagi @types paketlari | Kompilyatsiya uchun o‘rnatilgan. Har bir deklaratsiyaning alohida zarurligi sinovdan o‘tkazilmadi |

Telegram uchun alohida framework yoki SDK paketi yo‘q. B/utils/telegram.ts Node crypto, R/telegram global fetch ishlatadi. React holati useState, useMemo, useCallback, useEffect, useRef va Context orqali boshqariladi. Alohida hooks papkasi yo‘q. useAuth va useToast o‘z kontekstlarida.

## 2. Database va Prisma

### 2.1. Migratsiyalar va lug‘at

`back/prisma/migrations/20261226184641_init/migration.sql` — 5 enum, dastlabki 7 jadval, unique va oddiy indekslar, tashqi kalitlar. `20261227000000_add_user_avatar_url/migration.sql` — users.avatar_url. `20261227120000_add_refresh_tokens/migration.sql` — refresh_tokens, token_hash noyobligi, user_id va expires_at indekslari va foydalanuvchiga Cascade. Oxirgi tashqi kalit buyrug‘ida IF NOT EXISTS yo‘q. SQLni qo‘lda takrorlash xavfsiz deb olinmadi. migration_lock.toml PostgreSQL. O‘rnatilgan Prisma Client schema nusxasining fayl xeshi manbadagi bilan teng. Bu migratsiyalar haqiqiy bazada qo‘llanganini bildirmaydi.

**Enum** — cheklangan qiymatlar ro‘yxati. S:12–43 va F/types/index.ts:1–5 bir xil.

| Tur | Qiymatlar | Mazmun |
|---|---|---|
| UserRole | CLIENT, MASTER, ADMIN | Mijoz, usta, administrator |
| VerificationStatus | PENDING, APPROVED, REJECTED, BLOCKED | Tekshiruvda, tasdiqlangan, rad, blok |
| PreferredTime | NOW, TODAY, TOMORROW | Hozir, bugun, ertaga |
| OrderStatus | OPEN, MATCHED, COMPLETED, EXPIRED, CANCELLED | Ochiq, tanlangan, tugallangan, muddati o‘tgan, bekor |
| OfferStatus | PENDING, ACCEPTED, REJECTED | Kutilmoqda, qabul, rad |

**Jadvallarni o‘qish.** `?` bo‘sh bo‘lishi mumkin, `[]` ro‘yxat. Aloqa satri Prisma orqali bog‘langan obyektni bildiradi, alohida ustun emas. `@map` SQL nomini, `@id` asosiy kalitni, `@unique` takrorlanmaslikni, `@default` boshlang‘ich qiymatni bildiradi. Default ko‘rsatilmagan majburiy ustunni yozuvchi ta’minlaydi. uuid() va @updatedAt ni Prisma boshqaradi. Dastlabki SQLdagi TEXT[] massivlarda bo‘sh massiv defaulti bor, lekin alohida NOT NULL yo‘q. Cascade bog‘liq qatorlarni ham o‘chiradi, Restrict o‘chirishga to‘sqinlik qiladi, SetNull havolani bo‘shatadi.

### 2.2. User · S:47–67

Akkaunt, rol va faollik. B/auth:98–163,220–263, B/user:46–76, B/admin:240–277.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 48 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 49 | `fullName` | `String` | majburiy | `@map("full_name") @db.VarChar(120)` |
| 50 | `phone` | `String` | majburiy | `@unique @db.VarChar(20)` |
| 51 | `passwordHash` | `String` | majburiy | `@map("password_hash")` |
| 52 | `avatarUrl` | `String?` | ixtiyoriy | `@map("avatar_url") @db.VarChar(500)` |
| 53 | `role` | `UserRole` | majburiy | `@default(CLIENT)` |
| 54 | `telegramId` | `String?` | ixtiyoriy | `@unique @map("telegram_id") @db.VarChar(64)` |
| 55 | `isActive` | `Boolean` | majburiy | `@default(true) @map("is_active")` |
| 56 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 57 | `updatedAt` | `DateTime` | majburiy | `@updatedAt @map("updated_at")` |
| 59 | `masterProfile` | `MasterProfile?` | aloqa, ixtiyoriy | — |
| 60 | `orders` | `Order[]` | aloqa, 0 yoki ko‘p | `@relation("ClientOrders")` |
| 61 | `reviews` | `Review[]` | aloqa, 0 yoki ko‘p | `@relation("ClientReviews")` |
| 62 | `refreshTokens` | `RefreshToken[]` | aloqa, 0 yoki ko‘p | — |

**Jadval va indekslar** — `@@index([role])`, `@@index([isActive])`, `@@map("users")`.

Bitta telefon va bitta to‘ldirilgan Telegram ID faqat bitta akkauntga. Bir nechta null mumkin. Buyurtmasi bor mijozni Restrict to‘xtatadi. Aks holda profil, sessiya va mijoz sharhlari Cascade. Tasdiqlangan telefon vaqti, blok sababi, til, chat ID va Telegram bog‘lash tarixi yo‘q.

### 2.3. RefreshToken · S:69–82

Kirishni yangilash yozuvi. B/auth:70–96,165–218.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 70 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 71 | `userId` | `String` | majburiy | `@map("user_id") @db.Uuid` |
| 72 | `tokenHash` | `String` | majburiy | `@unique @map("token_hash") @db.VarChar(128)` |
| 73 | `expiresAt` | `DateTime` | majburiy | `@map("expires_at")` |
| 74 | `revokedAt` | `DateTime?` | ixtiyoriy | `@map("revoked_at")` |
| 75 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 77 | `user` | `User` | aloqa, majburiy | `@relation(fields: [userId], references: [id], onDelete: Cascade)` |

**Jadval va indekslar** — `@@index([userId])`, `@@index([expiresAt])`, `@@map("refresh_tokens")`.

User o‘chsa tokenlar ham ketadi. Faqat xesh saqlanadi. Sessiya oilasi, qurilma, oldingi token bilan aloqa va tozalash ishi yo‘q.

### 2.4. Category · S:84–98

Xizmatlar lug‘ati. B/category:15–45, B/order:101–116, B/prisma/seed.ts:10–36.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 85 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 86 | `name` | `String` | majburiy | `@db.VarChar(100)` |
| 87 | `slug` | `String` | majburiy | `@unique @db.VarChar(100)` |
| 88 | `icon` | `String?` | ixtiyoriy | `@db.VarChar(255)` |
| 89 | `isActive` | `Boolean` | majburiy | `@default(true) @map("is_active")` |
| 90 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 91 | `updatedAt` | `DateTime` | majburiy | `@updatedAt @map("updated_at")` |
| 93 | `masters` | `MasterCategory[]` | aloqa, 0 yoki ko‘p | — |
| 94 | `orders` | `Order[]` | aloqa, 0 yoki ko‘p | — |

**Jadval va indekslar** — `@@index([isActive])`, `@@map("categories")`.

Nomi emas, slug noyob. Buyurtma Restrict, usta bog‘lanishlari Cascade. Ota kategoriya, muammo turi, tartib va hudud cheklovi yo‘q.

### 2.5. MasterProfile · S:100–122

Ustaning ochiq va tekshiriladigan profili. B/master:118–354, B/admin:97–146, B/review:73–88.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 101 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 102 | `userId` | `String` | majburiy | `@unique @map("user_id") @db.Uuid` |
| 103 | `bio` | `String?` | ixtiyoriy | `@db.Text` |
| 104 | `experienceYears` | `Int` | majburiy | `@default(0) @map("experience_years")` |
| 105 | `districts` | `String[]` | 0 yoki ko‘p | `@default([])` |
| 106 | `portfolioImages` | `String[]` | 0 yoki ko‘p | `@default([]) @map("portfolio_images")` |
| 107 | `isAvailable` | `Boolean` | majburiy | `@default(true) @map("is_available")` |
| 108 | `verificationStatus` | `VerificationStatus` | majburiy | `@default(PENDING) @map("verification_status")` |
| 109 | `ratingAvg` | `Decimal` | majburiy | `@default(0) @map("rating_avg") @db.Decimal(3, 2)` |
| 110 | `ratingCount` | `Int` | majburiy | `@default(0) @map("rating_count")` |
| 111 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 112 | `updatedAt` | `DateTime` | majburiy | `@updatedAt @map("updated_at")` |
| 114 | `user` | `User` | aloqa, majburiy | `@relation(fields: [userId], references: [id], onDelete: Cascade)` |
| 115 | `categories` | `MasterCategory[]` | aloqa, 0 yoki ko‘p | — |
| 116 | `offers` | `Offer[]` | aloqa, 0 yoki ko‘p | — |
| 117 | `reviews` | `Review[]` | aloqa, 0 yoki ko‘p | `@relation("MasterReviews")` |

**Jadval va indekslar** — `@@index([verificationStatus, isAvailable])`, `@@index([ratingAvg])`, `@@map("master_profiles")`.

userId noyobligi ko‘pi bilan bitta profilga ruxsat beradi. User o‘chsa profil, uning kategoriyaga aloqalari, takliflari va baholari ketadi. Xizmat tumanlari erkin matn. Joriy koordinata, vaqt, hudud ID, hujjat, selfie, tekshiruvchi va sabab yo‘q. 0 bahoni ratingCount orqali yangi ustadan ajratish mumkin.

### 2.6. MasterCategory · S:124–134

Ko‘pga ko‘p mutaxassislik bog‘lanishi. B/master:246–281, B/order:216–244.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 125 | `masterProfileId` | `String` | majburiy | `@map("master_profile_id") @db.Uuid` |
| 126 | `categoryId` | `String` | majburiy | `@map("category_id") @db.Uuid` |
| 128 | `masterProfile` | `MasterProfile` | aloqa, majburiy | `@relation(fields: [masterProfileId], references: [id], onDelete: Cascade)` |
| 129 | `category` | `Category` | aloqa, majburiy | `@relation(fields: [categoryId], references: [id], onDelete: Cascade)` |

**Jadval va indekslar** — `@@id([masterProfileId, categoryId])`, `@@index([categoryId])`, `@@map("master_categories")`.

Juft asosiy kalit bir kategoriyani bir profilga ikki marta ulashni to‘sadi. Ikkala ota tomonda Cascade. Alohida yo‘nalish bo‘yicha tekshiruv, narx va xizmat hududi yo‘q.

### 2.7. Order · S:136–166

Mijoz e’loni. B/order:101–637, B/utils/orderExpiry.ts:9–23.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 137 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 138 | `clientId` | `String` | majburiy | `@map("client_id") @db.Uuid` |
| 139 | `categoryId` | `String` | majburiy | `@map("category_id") @db.Uuid` |
| 140 | `title` | `String` | majburiy | `@db.VarChar(180)` |
| 141 | `description` | `String` | majburiy | `@db.Text` |
| 142 | `images` | `String[]` | 0 yoki ko‘p | `@default([])` |
| 143 | `district` | `String` | majburiy | `@db.VarChar(100)` |
| 144 | `locationLat` | `Float?` | ixtiyoriy | `@map("location_lat")` |
| 145 | `locationLng` | `Float?` | ixtiyoriy | `@map("location_lng")` |
| 146 | `preferredTime` | `PreferredTime` | majburiy | `@default(TODAY) @map("preferred_time")` |
| 147 | `status` | `OrderStatus` | majburiy | `@default(OPEN)` |
| 148 | `maxOffers` | `Int` | majburiy | `@default(5) @map("max_offers")` |
| 149 | `selectedOfferId` | `String?` | ixtiyoriy | `@unique @map("selected_offer_id") @db.Uuid` |
| 150 | `expiresAt` | `DateTime` | majburiy | `@map("expires_at")` |
| 151 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 152 | `updatedAt` | `DateTime` | majburiy | `@updatedAt @map("updated_at")` |
| 154 | `client` | `User` | aloqa, majburiy | `@relation("ClientOrders", fields: [clientId], references: [id], onDelete: Restrict)` |
| 155 | `category` | `Category` | aloqa, majburiy | `@relation(fields: [categoryId], references: [id], onDelete: Restrict)` |
| 156 | `offers` | `Offer[]` | aloqa, 0 yoki ko‘p | `@relation("OrderOffers")` |
| 157 | `selectedOffer` | `Offer?` | aloqa, ixtiyoriy | `@relation("SelectedOffer", fields: [selectedOfferId], references: [id], onDelete: SetNull)` |
| 158 | `review` | `Review?` | aloqa, ixtiyoriy | — |

**Jadval va indekslar** — `@@index([clientId])`, `@@index([categoryId, status])`, `@@index([district, status])`, `@@index([status, expiresAt])`, `@@index([createdAt])`, `@@map("orders")`.

Mijoz va kategoriya Restrict. Order o‘chsa offers va review Cascade. Tanlangan offer o‘chsa selectedOfferId null, status o‘zgarmaydi. Unique bitta offerni ikki buyurtmaga tanlashga yo‘l bermaydi. Offer shu orderga tegishliligi B/order:562–566 da tekshiriladi. Alohida manzil, rozilik, aniq vaqt, muammo turi, targetMasterId, qayta qidirish tarixi va yakun vaqti yo‘q.

### 2.8. Offer · S:168–186

Ustaning shartlari. B/offer:36–270, B/order:527–636.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 169 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 170 | `orderId` | `String` | majburiy | `@map("order_id") @db.Uuid` |
| 171 | `masterId` | `String` | majburiy | `@map("master_id") @db.Uuid` |
| 172 | `proposedPrice` | `Decimal` | majburiy | `@map("proposed_price") @db.Decimal(12, 2)` |
| 173 | `estimatedArrival` | `String` | majburiy | `@map("estimated_arrival") @db.VarChar(120)` |
| 174 | `comment` | `String?` | ixtiyoriy | `@db.Text` |
| 175 | `status` | `OfferStatus` | majburiy | `@default(PENDING)` |
| 176 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 178 | `order` | `Order` | aloqa, majburiy | `@relation("OrderOffers", fields: [orderId], references: [id], onDelete: Cascade)` |
| 179 | `master` | `MasterProfile` | aloqa, majburiy | `@relation(fields: [masterId], references: [id], onDelete: Cascade)` |
| 180 | `selectedForOrder` | `Order?` | aloqa, ixtiyoriy | `@relation("SelectedOffer")` |

**Jadval va indekslar** — `@@unique([orderId, masterId])`, `@@index([orderId, status])`, `@@index([masterId])`, `@@map("offers")`.

Order yoki profil o‘chsa Cascade. MasterId profil ID si. Juft unique saqlanib turgan takliflar uchun. Decimal(12,2) pul miqdori, valyuta UI da so‘m. Vaqt erkin satr. WITHDRAWN, tahrir vaqti, joyida baholash va rad sababi yo‘q. Bitta ACCEPTED uchun shartli noyob indeks yo‘q.

### 2.9. Review · S:188–204

Yakunlangan ish bahosi. B/review:6–174.

| Qator | Maydon | Tur | Shart | Standart qiymat, cheklov yoki aloqa |
|---|---|---|---|---|
| 189 | `id` | `String` | majburiy | `@id @default(uuid()) @db.Uuid` |
| 190 | `orderId` | `String` | majburiy | `@unique @map("order_id") @db.Uuid` |
| 191 | `clientId` | `String` | majburiy | `@map("client_id") @db.Uuid` |
| 192 | `masterId` | `String` | majburiy | `@map("master_id") @db.Uuid` |
| 193 | `rating` | `Int` | majburiy | — |
| 194 | `comment` | `String?` | ixtiyoriy | `@db.Text` |
| 195 | `createdAt` | `DateTime` | majburiy | `@default(now()) @map("created_at")` |
| 197 | `order` | `Order` | aloqa, majburiy | `@relation(fields: [orderId], references: [id], onDelete: Cascade)` |
| 198 | `client` | `User` | aloqa, majburiy | `@relation("ClientReviews", fields: [clientId], references: [id], onDelete: Cascade)` |
| 199 | `master` | `MasterProfile` | aloqa, majburiy | `@relation("MasterReviews", fields: [masterId], references: [id], onDelete: Cascade)` |

**Jadval va indekslar** — `@@index([masterId])`, `@@index([clientId])`, `@@map("reviews")`.

Order, mijoz yoki profil o‘chsa Cascade. orderId unique. Rating Int, V/review:5–9 1–5 butun sonni tekshiradi. SQL CHECK yo‘q. Muallif va tanlangan ustaga moslik servisda. Moderatsiya, yashirish, usta javobi yo‘q.

### 2.10. Talab bilan farq

Notification, Complaint, Verification, TelegramUser va Location nomli modellar yo‘q. VerificationStatus faqat oxirgi holatni, User.telegramId bitta identifikatorni, Order.locationLat/Lng bitta ixtiyoriy nuqtani saqlaydi. Profil updatedAt koordinata olingan vaqtni bildirmaydi. Rasm manzillari massivda, fayl egasi, o‘lchami, saqlash muddati va kirish siyosati uchun jadval yo‘q. Admin qarori, bildirishnoma yetkazilishi, saqlangan ustalar, shikoyat, bevosita so‘rov javobi va ish boshlangan vaqtni hozirgi yozuvlardan ishonchli tiklab bo‘lmaydi.

S:136–186 da beshlik default bor, SQL hisob cheklovi yo‘q. Musbat narx, xizmat yili chegarasi, koordinata juftligi, muddat va rolga bog‘liq ko‘p talablar ham validator yoki servisga tayanadi. Mavjud public API dan tashqarida yozilganda bu kafolatlar avtomatik qo‘llanmaydi.

## 3. Backend va to‘liq API ro‘yxati

### 3.1. So‘rov yo‘li

B/app.ts:35–40 va B/routes/index.ts:15–25. Jadvaldagi yo‘llardan oldin API_PREFIX keladi, standart /api. E33 ham shu prefiksda. Alohida GET/HEAD /uploads/* — B/app.ts:35 dagi ommaviy statik fayl xizmati, JSON API hisobiga kirmaydi. CORS preflight va Express avtomatik usullari alohida biznes yo‘li sifatida sanalmadi.

**R/C** — tegishli router va controller qatori. **J** — Bearer JWT va DBdagi faol akkaunt. K = J + CLIENT, M = J + MASTER, A = J + ADMIN. Ochiq yo‘llarda JWT yo‘q. O‘zi yoki egasi deyilmaganda global rol yoxud ochiq ma’lumot siyosati qo‘llanadi. ID — UUID. L12 — items va pagination (page, limit, total, totalPages), standart limit 12. Barcha L da page ≥1, limit 1–50. + yaratish, ~ yangilash. DB ustuni har bir J uchun qo‘shimcha User tekshiruvini takrorlamaydi. F ustunida xizmat nomi va qator, AuthContext = F/context/AuthContext.tsx. Telegram ustunidagi chiziq bevosita Telegram chaqirig‘i yo‘qligini bildiradi.

| № | Usul | Yo‘l | R/C | Vazifa va data | Ruxsat | Tekshiruv | DB | F | Telegram | Holat va cheklov |
|---|---|---|---|---|---|---|---|---|---|---|
| E01 | GET | /health | health 7/4 | Holat, data.status, uptimeSeconds, timestamp, database | ochiq | — | SELECT 1 | — | — | 🟠 503 da asl DB xatosi chiqadi, oddiy error konverti yo‘q |
| E02 | POST | /auth/register | auth 30/13 | 201 sessiya | ochiq | ism 2–120, tel, parol 6–128, CLIENT yoki MASTER | User, MasterProfile?, RefreshToken + | AuthContext:138 | — | ⚪ 409 telefon band, OTP yo‘q |
| E03 | POST | /auth/login | auth 31/23 | Sessiya | ochiq | tel, bo‘sh bo‘lmagan parol | User o‘qish, RefreshToken + | AuthContext:128 | — | ⚪ 401 noto‘g‘ri juft, 403 nofaol |
| E04 | POST | /auth/refresh | auth 32/33 | Sessiyani almashtirish | token egasi | refreshToken ≥10 | RefreshToken ~ va +, User | api.ts:92 | — | 🟠 401/403, parallel yangilash shartli emas |
| E05 | POST | /auth/logout | auth 33/44 | Chiqish, faqat message | token ixtiyoriy | berilsa ≥10 | RefreshToken ~ | AuthContext:41 | — | 🟡 tokensiz ham 200, access saqlanadi |
| E06 | POST | /auth/telegram | auth 34/54 | Telegram orqali sessiya | initData egasi | bo‘sh emas, imzo, sana | User.telegramId, RefreshToken + | AuthContext:100 | Mini App | 🟡 503 sozlama, 401 imzo, 404 bog‘lanmagan, 403 nofaol |
| E07 | GET | /auth/me | auth 35/65 | Joriy user | J o‘zi | — | User, profil, kategoriyalar | AuthContext:64 | — | ⚪ 404 topilmadi, tarmoq xatosida ham UI tokenni tozalaydi |
| E08 | PATCH | /users/me | user 11/7 | user yangilash | J o‘zi | ism 2–120 yoki avatar ≤500, null mumkin | User ~ | users:9 | — | ⚪ 404, telefon o‘zgarmaydi |
| E09 | POST | /uploads | upload 68/8 | 201 urls ro‘yxati | J hamma rol | files 1–10, image/*, hajm | disk +, media jadvali yo‘q | upload:20 | — | 🟡 400 fayl/tur/hajm, egasi va mazmun tekshirilmaydi |
| E10 | GET | /categories | category 10/6 | categories faol, nom tartibida | ochiq | — | Category | categories:4 | — | ⚪ faol emaslarini admin ham ko‘rmaydi |
| E11 | POST | /categories | category 11/15 | 201 category | A | nom va slug 2–100, slug shakli, icon ≤255 | Category + | categories:11 | — | ⚪ 409 slug band, faqat faol yaratadi |
| E12 | GET | /masters/me/profile | master 16/29 | profile, telefon, toifalar | M o‘zi | — | MasterProfile, User, MasterCategory | masters:46 | — | ⚪ 404 profil yo‘q |
| E13 | PATCH | /masters/me/profile | master 17/42 | profile tahriri | M o‘zi | kamida 1 maydon, V/master:39–81 | profil, User ~, MasterCategory almashtiriladi | masters:51 | — | 🟡 400 nofaol kategoriya, tasdiq yangilanmaydi |
| E14 | PATCH | /masters/me/availability | master 24/59 | profile bandligi | M o‘zi APPROVED | isAvailable boolean | MasterProfile ~ | masters:58 | — | 🟡 403 tasdiqsiz, feedga ta’siri yo‘q |
| E15 | GET | /masters | master 33/11 | L12 katalog | ochiq | categoryId, slug, district, bo‘shlik, reyting 0–5, search ≤120 | profil, User, toifa | masters:29 | — | ⚪ faqat faol tasdiqlanganlar, narx va masofa yo‘q |
| E16 | GET | /masters/:id | master 34/20 | master va 10 so‘nggi baho | ochiq | ID | profil, User, toifa, Review | masters:39 | — | ⚪ 404 yopiq yoki yo‘q, baholar yana olinadi |
| E17 | POST | /orders | order 22/13 | 201 order | K o‘zi | V/order:19–71, faol toifa | Category, Order + | orders:9 | — | 🟡 400 toifa, faqat umumiy so‘rov |
| E18 | GET | /orders/my | order 28/27 | L12 o‘z buyurtmalari | K o‘zi | status, L | Order ~ muddat, Offer, toifa | orders:14 | — | 🟡 selectedOffer da createdAt yo‘q |
| E19 | GET | /orders/feed | order 34/43 | L12 mos e’lonlar, myOffer | M APPROVED | district ≤100, categoryId, L | Order ~ muddat, profil, User, Offer | orders:30 | — | 🟠 403/404, koordinata ochiq, to‘lganlari qoladi |
| E20 | POST | /orders/:orderId/offers | order 42, C/offer:7 | 201 offer | M APPROVED o‘zi | ID, narx, vaqt, izoh | profil, Order qulf, Offer + | offers:10 | — | 🟠 403/404/409, mutaxassislik va bandlik sharti yo‘q |
| E21 | GET | /orders/:id | order 50/59 | order va ruxsatli takliflar | J egasi, A, qatnashgan M | ID | Order ~ muddat, User, Offer, profil | orders:48 | — | 🟠 403/404, koordinata niqoblanmagan, review belgisi yo‘q |
| E22 | PATCH | /orders/:id/close | order 51/72 | order yopish | K egasi | ID, CANCELLED yoki COMPLETED | Order ~ | orders:53 | — | 🟠 403/404/409, offersCount yo‘q, offer holati qoladi |
| E23 | PATCH | /orders/:id/confirm-match | order 57/87 | order va selectedOffer | K egasi | ID va offerId UUID | Order qulf va ~, Offer ~ | orders:61 | — | 🟠 403/404/409, usta holati qayta tekshirilmaydi |
| E24 | GET | /offers/my | offer 12/25 | L12 o‘z takliflari | M o‘zi | status, L | profil, Offer, Order, User | offers:18 | — | ⚪ 404, tasdiqdan chiqarilgan profil uchun ham ochiq |
| E25 | PATCH | /offers/:id/withdraw | offer 18/41 | id, taklifni qaytarish | M egasi | ID, PENDING | Offer o‘chadi | offers:34 | — | 🟠 403/404/409, buyurtma qulfi va tarix yo‘q |
| E26 | POST | /reviews | review 14/7 | 201 review, masterRating | K egasi | orderId, butun 1–5, izoh ≤1000 | Order, Review +, MasterProfile ~ | reviews:20 | — | 🟡 403/404/409, review.client yo‘q |
| E27 | GET | /reviews/master/:masterId | review 22/21 | L10 va master reytingi | ochiq | ID, L | profil, Review, User, Order | reviews:4 | — | 🟡 404 faol tasdiqlangan profil yo‘q, ortiqcha mijoz va order ma’lumoti |
| E28 | GET | /admin/masters | admin 18/12 | L20 ustalar va hisoblar | A | status, search 1–120, L | profil, User, toifa, Offer, Review | admin:17 | — | 🟡 user.avatarUrl yo‘q, UI 50 bilan tugaydi |
| E29 | PATCH | /admin/masters/:id/verify | admin 23/21 | master, previousStatus, reason? | A | ID, APPROVED/REJECTED/BLOCKED, sabab ≤500 ixtiyoriy | MasterProfile ~ | admin:35 | — | 🟠 404, sabab javobdagina |
| E30 | GET | /admin/orders | admin 28/31 | L20 buyurtmalar | A | status, categoryId, district, unansweredOnly, L | Order, Offer, profil, User | admin:57 | — | 🟡 sana yo‘q, muddatni yangilamaydi |
| E31 | PATCH | /admin/users/:id/status | admin 33/40 | user faolligi | A, o‘zini o‘chira olmaydi | ID, isActive boolean | User ~ | admin:81 | — | ⚪ 400 o‘zi, 404 yo‘q, sabab yo‘q |
| E32 | GET | /admin/stats | admin 38/55 | stats guruhlar | A | — | User, MasterProfile, Order, Review | admin:12 | — | ⚪ davr va mijozlar alohida yo‘q |
| E33 | POST | /telegram/webhook | telegram 5, C yo‘q | Update, 200 OK matn | ochiq | message.text va chat.id sodda tekshiruv | — | — | Bot | 🟡 jo‘natuvchi tekshirilmaydi, xatoda ham 200 |

### 3.2. Natijalar va xatolar

- Standart muvaffaqiyat HTTP 200, jadvalda qayd etilgan yaratishlar 201. Konvert success=true, data va ayrim hollarda message. Sessiya = accessToken, refreshToken, user. E05 da data yo‘q. E01 va E33 mustasno. Ro‘yxatlar bo‘sh bo‘lsa ham odatda 200 va totalPages=0. C/auth:13–76, C/order:13–100, C/admin:12–62, F/types/index.ts:44–92.
- B/middlewares/validate.middleware.ts:22–92 body, query va params ni Zod orqali ajratib, tekshirilgan qiymatni requestga qayta yozadi. Xatoda 400 va path/message. V nomlari R bilan bir xil, E20 uchun V/offer. E02–04 va E06 bitta cheklagichni bo‘lishadi, 15 daqiqada 30, oshsa 429. E05 va E07 bundan tashqarida.
- B/types/express.d.ts:3–17 req.user ga id, rol va telefon qo‘shadi. B/middlewares/auth.middleware.ts:19–75 yo‘q yoki yaroqsiz token uchun 401, nofaol foydalanuvchi yoki noto‘g‘ri rol uchun 403. Obyekt egasi service qatlamida tekshiriladi.
- B/utils/asyncHandler.ts:9–13 xatoni next ga beradi. B/utils/appError.ts:1–52 va B/middlewares/error.middleware.ts:9–115 success=false, error.code/message, zarur bo‘lsa details. Prisma P2002 → 409, P2025 → 404, P2003 → 400. JWT muddati yoki imzo → 401. Multer hajm/son → 400. Noto‘g‘ri JSON → 400. Noma’lum xato → 500. 2 MB dan katta JSON uchun maxsus 413 moslamasi ko‘rinmadi. Ishlab chiqishda 500 stack bor. F/services/api.ts:202–232 faqat massiv shaklidagi tafsilotlarni oladi, barcha 2xx javoblarini turga majburan keltiradi.
- E01 uchun UI yo‘q. E33 tashqi webhook. Qolgan 31 yo‘lga frontend kodi murojaat qiladi, E06 global Telegram obyektiga bog‘liq. Trafik soni tekshirilmagan. Endpointlar bo‘yicha aniq biznes shartlari 4, 6–13, javob farqlari 16-bo‘limda.

## 4. Autentifikatsiya va akkauntlar

### 4.1. Har bir rolning yo‘li

1. **CLIENT.** P/Register:17–66 da mijoz avvaldan tanlangan. Ism, telefon, parol → F/context/AuthContext.tsx:138–146 → E02 → V/auth:4–26 → B/auth:98–136. Telefon normallashtiriladi, bor bo‘lsa 409, parol xeshlanadi. User va RefreshToken bitta tranzaksiyada yaratiladi. Frontend tokenlarni saqlaydi, bosh sahifaga olib boradi. Mijoz /orders/new va /orders/my ga kiradi.
2. **MASTER.** Xuddi shu forma P/Register:103–139 dagi ikkinchi tanlov bilan. B/auth:119–129 User bilan birga PENDING va isAvailable=true profil yaratadi. P/Register:61–63 → /master/onboarding → saqlash yoki tashlab ketish → /master/dashboard. To‘ldirish tasdiqlash bilan teng emas. Tasdiqqacha lenta, taklif va bandlikni almashtirish yopiq.
3. **ADMIN.** V/auth:23–25 orqali ro‘yxatdan o‘ta olmaydi. B/prisma/seed.ts:39–65 muhitdan rekvizitlarni oladi, berilmasa koddagi zaxira qiymatlarni ishlatadi. Telefon band bo‘lsa foydalanuvchini admin qilmaydi, yaratishni o‘tkazib yuboradi. Aks holda ADMIN va isActive=true. Bu buyruq bajarilmadi. Mavjud admin ham P/Login:39–59 orqali E03 ga kiradi, avvalgi pathname yoki / ga qaytadi, so‘ng /admin. Admin borligi tekshirilmagan.

### 4.2. Kirish va sessiya tafsilotlari

| Qism | Koddagi yo‘l va dalil | Natija |
|---|---|---|
| Telefon | B/utils/phone.ts:6–13, V/auth:4–10 | Belgilarni tozalab + qo‘shadi, birinchi raqam noldan farqli, jami 9–15 raqam. Mahalliy 9 raqamga 998 o‘zi qo‘shilmaydi. Telefon egasi tekshirilmaydi |
| Parol | P/Login:26–58, B/auth:138–163, B/utils/password.ts:4–13 | bcrypt.compare, noto‘g‘ri juft uchun umumiy 401, faol emas 403. passwordHash javobdan chiqariladi |
| JWT | B/utils/jwt.ts:12–37, B/config/env.ts:11–16 | sub, role, phone va amal muddati. Standart 7 kun. Imzo va muddat verify orqali, rol va faollik qayta User dan |
| Yangilash | B/utils/jwt.ts:39–49, B/auth:70–96,165–201 | 48 tasodifiy baytdan refresh, DBda SHA-256 xesh, standart 30 kun. Eski tokenni bekor qilib yangisini beradi. Bir vaqtda ikki so‘rov uchun oldingi holat yozish shartida yo‘q |
| Brauzer sessiyasi | F/services/api.ts:21–64,90–128,185–229 | localStorage. Bitta sahifa ichida parallel 401 uchun umumiy Promise va bir marta qaytarish. Tashqi upload boshqa koddan foydalanadi |
| Qayta ochish | F/context/AuthContext.tsx:64–126 | Avval /me va zaruratda refresh. Tarmoq xatosida ham tokenlar ketadi. Mahalliy sessiya muvaffaqiyatli bo‘lsa Telegram identifikatori solishtirilmaydi |
| Chiqish | F/context/AuthContext.tsx:41–53, B/auth:203–218 | Lokal tokenlar darhol tozalanadi. E05 muvaffaqiyatsiz bo‘lsa ko‘rsatilmaydi. Mavjud access token maxsus bekor qilinmaydi |
| Telegram | B/utils/telegram.ts:16–73, B/auth:220–250 | Server imzo, sana va user.id tekshiradi, faqat oldindan bog‘langan faol hisob. Yangi bog‘lash yoki avtomatik yaratish yo‘q |
| Profil | P/ClientProfile:50–80, E08, B/user:46–76 | Ism va avatar. P/MasterProfileEdit:166–214 usta ma’lumotlari uchun E13. Telefon o‘zgarmaydi |
| Himoyalangan sahifa | F/components/auth/ProtectedRoute.tsx:6–24 | Boshlanishda skelet, mehmon uchun login va from. Login faqat pathname oladi, oddiy query yo‘qolishi mumkin |
| Rol cheklovi | F/components/auth/RoleGuard.tsx:14–35, B/middlewares/auth.middleware.ts:57–75 | UI da ruxsat cheklangan oynasi, serverda alohida 403. /profile va /orders/:id da umumiy auth, detail egaligi B/order:398–445 |
| Blok | E29 va E31, B/admin:111–145,240–277 | Profil BLOCKED bo‘lsa isAvailable=false. User.isActive=false bo‘lsa login va barcha J yopiladi. Profil blokining o‘zi akkauntni yopmaydi |

**Topilmadi.** Telefon orqali parolsiz kirish, SMS OTP, Telegram kontaktini olish va telefon tasdig‘i, parolni unutish so‘rovi, tiklash, almashtirish, o‘z akkauntini o‘chirish, barcha qurilmalardan chiqish. Dalil — R/auth:30–35 va R/user:9–11 to‘liq ro‘yxati, S:47–82. Profilga telegramId chiqarilishi uni saqlash formasi borligini anglatmaydi.

## 5. Frontend, sahifalar va boshqaruv elementlari

F/App.tsx:28–117 da 13 sahifa, 1 eski yo‘l va 1 umumiy qaytarish bor. Barcha sahifalarda AppLayout va ToastProvider mavjud. Quyida **Y/B/X/Q** ketma-ketligi yuklanish, bo‘sh holat, xatolik, qayta urinishni bildiradi. + bor, − yo‘q, ~ qisman, · tegishli emas. Formani qayta yuborish alohida qayta yuklash tugmasidan farqlanadi. H — brauzer kuzatuvi. Boshqa tugmalar bo‘yicha bajarilish manba orqali tahlil qilindi.

| Sahifa, URL va fayl | Kim, ma’lumot va komponentlar | API | Amallar va tekshiruv | Y/B/X/Q | Mobil va Mini App bahosi |
|---|---|---|---|---|---|
| Bosh / P/Home:67–269 | Hamma, Badge, Card, Skeleton, EmptyState, faol toifalar | E10 | So‘rov → login yoki yangi e’lon, katalog va barchasi → /masters, toifa → categorySlug, qayta yuklash | +/+/+/+ | H01–02, ustunlar 1/2/3, Telegramga maxsus moslama yo‘q |
| Kirish /login P/Login:13–138 | Hamma, Card, Input, Button | E03 | Ko‘z parolni ochadi, Kirish 9–15 raqam va parolni tekshiradi, ro‘yxat havolasi | +/·/+/− | H03, tel va autocomplete, 36 px ko‘z |
| Ro‘yxat /register P/Register:12–216 | Hamma, ikkita radio, Input | E02 | Mijoz yoki usta, ko‘z, yuborish va kirish. Ism ≥2, tel 9–15, parol ≥6 | +/·/+/− | H04, tor ekranda pastga siljitish |
| Katalog /masters P/Masters:42–366 | Hamma, MasterCard, Input, Select, Modal | E10 E15 | Qidirish, filtrni ochish, qo‘llash, tozalash, oldingi/keyingi, profil, qayta urinish. Matn trim, reyting variantlari | +/+/~/+ | H05–06, mobil pastki oyna, desktop yon panel |
| Usta /masters/:id P/MasterDetail:43–374 | Hamma, Badge, Skeleton, Modal, rasm va baholar | E16 E27 | Katalog, qayta yuklash, umumiy so‘rov, rasmni kattalashtirish/yopish, yana 5 baho. ID serverda | +/+/~/~ | 2/3/4 rasm ustuni, 70vh rasm, sharh xatosi jim |
| E’lon /orders/new P/CreateOrder:31–317 | K, Select, Input, Textarea, vaqt kartalari | E10 E17 | Tarixga qaytish, toifa, vaqt, havola qo‘shish/Enter/o‘chirish, joylash. 6.2 dagi minimumlar | ~/−/~/− | Uzun vertikal forma, klaviatura va GPS boshqaruvi yo‘q |
| Tarix /orders/my P/MyOrders:26–214 | K, Card, Badge, taklif hisobi, muddat | E18 | Yangi so‘rov, barcha va 5 status, qayta urinish, bo‘shda yaratish, tafsilot, oldingi/keyingi | +/+/+/+ | Tugmalar o‘raladi, kartalar sm da qator |
| Profil /profile P/ClientProfile:16–146 | J, AvatarFilePicker, Input, rol va telefon | E09 E08 E07 | Tanlash/almashtirish/o‘chirish, saqlash, ism ≥2, telefon disabled | +/·/+/− | Bir ustun, tizim fayl tanlagichi. MASTER ham kirsa Mijoz yoziladi |
| Buyurtma /orders/:id P/OrderDetail:44–581 | J va server egalik nazorati, Card, Modal, Badge, Textarea | E21 E22 E23 E20 E26 | Qaytish, qayta urinish, rasm, tel, bekor/yakunlash, tanlash va tasdiq, yulduz, izoh, yuborish. Taklif formasi amalda yetib bo‘lmaydigan tarmoq | +/+/+/+ | Modal va 5 yulduz, kichik kenglikda siqilish ehtimoli |
| Dastlabki sozlash /master/onboarding P/MasterOnboarding:27–366 | M, xizmat tugmalari, Input, Textarea, ikkala picker | E10 E09 E13 E07 | Toifani qo‘shish/olish, tajriba 1–70, rasm tanlash/o‘chirish, saqlash, keyinroq, qayta yuklash | +/~/+/+ | 44 px toifa, son klaviaturasi, tuman boshqa sahifada |
| Usta kabineti /master/dashboard P/MasterDashboard:49–601 | M, Badge, Card, Select, Modal, feed va takliflar | E12 E10 E14 E19 E20 E24 E25 | Holatni almashtirish, profil, ikki tab, toifa/tuman, yangilash, qayta urinish, taklif yuborish/ortga, tafsilot, qo‘ng‘iroq, qaytarish/tasdiq | +/+/+/~ | Modal pastdan, profil xatosida alohida qayta olish yo‘q |
| Usta profili /master/profile P/MasterProfileEdit:42–429 | M, Badge, rasm tanlagichlar, Input, Textarea | E12 E10 E09 E13 E07 | Kabinet, takrorlash, avatar, yo‘nalishlar, tuman Enter yoki qo‘shish, ×, portfolio qo‘shish/olish, saqlash. Yil 0–70 | +/~/+/+ | Uzun ro‘yxat, kichik o‘chirish tugmalari |
| Admin /admin P/AdminDashboard:91–875 | A, 4 ko‘rsatkich kartasi, 4 tab, modallar | E28–32 E10 E11 va detail havolasi | Yangilash, qidiruv, filtrlar, tekshiruv, profil va user bloklari, ko‘rish, toifa yaratish. 8-bo‘limda to‘liq | +/+/+/+ | Kartalar moslashadi, 50 dan keyin yurish yo‘q |
| /master/feed F/App.tsx:95 | Hamma → M himoyasi | · | replace bilan dashboard | ·/·/·/· | H07 mehmon login |
| * F/App.tsx:117 | Hamma | · | Noma’lum yo‘lni / ga almashtiradi | ·/·/−/− | 404 izohi yo‘q |

### 5.1. Navigatsiya va ishlashi cheklangan joylar

F/components/layout/AppLayout.tsx:28–75,79–304 da kalit rasmi va UstaTop → /, Ustalar → katalog. Mijoz uchun Kabinetim va Profilim, usta uchun Kabinet va Profilim, admin uchun Admin panel. Desktopda ism/rasm rolga qarab profilga. Kirish va ro‘yxat mehmon uchun. Chiqish tokenlarni tozalab / ga olib boradi. Mobil menyu hamburger bilan ochiladi, ×, fon yoki pathname o‘zgarishi bilan yopiladi. Joriy manzilning o‘ziga bosilganda pathname o‘zgarmasligi mumkin. Footer yil va brenddan iborat. Pastki navigatsiya, qo‘ng‘iroqcha va yordam havolasi yo‘q.

- P/Home:112–125 va P/MasterDetail:203–216 faqat isAuthenticated ni tekshiradi. Usta va admin ham mijoz tugmasini ko‘radi, keyingi RoleGuard to‘xtatadi. P/OrderDetail:200 xatoda adminni ham mijoz yo‘liga yuboradi, 222–223 normal holatda admin manzilini tanlaydi.
- P/OrderDetail:451–508 dagi yangi taklif formasi uchun usta hali taklif bermagan bo‘lishi kerak. E21 esa bunday ustani o‘tkazmaydi. P/MasterDashboard:408–427,525–571 dagi modal boshqa yo‘l bilan E20 ga bevosita yuboradi.
- P/CreateOrder:50–67 da kategoriya xatosi jim yutiladi, bo‘sh select bilan qolish mumkin. P/Masters:77–86 da ham ikkilamchi so‘rov xatosi jim. P/MasterDetail:71–84,300–304 sharhlar xatosini baho yo‘q ko‘rinishiga aylantirishi mumkin.
- P/Home:19–65 qadamlar va ishonch matni statik. F/components/masters/MasterCard.tsx:82–84 bio bo‘lmasa tajribali mutaxassis deb yozadi. Bu tekshirilgan tajriba emas. P/AdminDashboard:215–247 foydalanuvchilarni xotirada yig‘adi. Seed namunalari 8.5 da. Raqamlar, ism, tuman, narx, vaqt va URL uchun input placeholderlari ko‘rsatma, saqlangan ma’lumot emas. Skeleton nusxalari yuklanish tasviri.
- Manbalarda mustaqil mock xizmat, bo‘sh sahifa yoki TODO/FIXME belgisi topilmadi. F/upload:16–19,53–58 dagi eski izoh va 404 matni backend umuman yo‘q degan noto‘g‘ri taassurot beradi. Har bir UI elementi jonli bosib tekshirilgan degan xulosa chiqarilmaydi.

## 6. Mijoz paneli

### 6.1. Bosh sahifa

Mehmon uchun ikkita asosiy yo‘l bor. H02 da «Usta chaqirish» login sahifasini ochdi. Mijoz uchun kod bevosita /orders/new ni beradi. «Ustalarni ko‘rish» va «Barchasini ko‘rish» bir katalogga olib boradi. Toifa kartasi kategoriya slugini URL ga yozadi. Qidirish katalogda. «Qanday ishlaydi» uchta izohli karta, maxfiylik, 5 taklif va muddat haqidagi matnlar bosilmaydi. Profil, tarix va chiqish yuqori menyuda. Xabar tarixi yo‘q. Dalil — P/Home:19–88,107–266 va AppLayout:28–34.

### 6.2. E’lon yaratish

| Bosqich | Interfeys → API → saqlash | Cheklov |
|---|---|---|
| Xizmat | P/CreateOrder:37,50–67,171–178 E10 dan tanlaydi, E17 B/order:102–116 faol ID talab qiladi | Santexnik va Elektrik uchun tayyor nosozliklar yoki muammo tugmalari yo‘q |
| Tavsif | P/CreateOrder:94–109,180–195 sarlavha ≥3, tavsif ≥10. V/order:22–31 eng ko‘pi 180 va 3000 | UI yuqori chegarani oldindan tekshirmaydi |
| Rasm | P/CreateOrder:69–92,258–307 http/https satrini Enter yoki Qo‘shish bilan ro‘yxatga oladi. Bir xil URL qaytarilmaydi. Trash ro‘yxatdan chiqaradi. V/order:4–11,32 max 10 × 500. S:142 | Tayyorlashda matn, detailda rasm. Qo‘shilmagan draft yuborilmaydi. Kamera, galereya, fayl va video yo‘q |
| Hudud | P/CreateOrder:201–208 tuman matni, V/order:33–39 2–100. E17 ixtiyoriy koordinata juftini saqlaydi | Viloyat, shahar, mahalla, ko‘cha, uy, GPS tanlash va rozilik yo‘q |
| Telefon | B/order:118–132 clientId, B/order:359–364 User.phone | Alohida buyurtma telefoni yoki tasdiqlash yo‘q |
| Vaqt | P/CreateOrder:20–28,211–252 NOW 4, TODAY 12, TOMORROW 24 soat. Ixtiyoriy 1–168. B/order:50–56 da expiresAt ustun, so‘ng soatlar, so‘ng standart | Bu xizmatning aniq boshlanish vaqti emas. ISO muddat API dagina. «Ertaga» uchun e’lon xizmatgacha tugashi mumkin |
| Joylash | P/CreateOrder:112–138,311–313 → F/orders:9 → E17 → Order OPEN, maxOffers 5, /orders/:id | Oraliq ko‘rib tasdiqlash oynasi, keyinchalik PATCH tahrir va DELETE yo‘q. E22 bekor qilish yozuvni saqlaydi |

### 6.3. Katalog

B/master:118–198 APPROVED va user.isActive=true so‘raydi. Kategoriya berilganda faol bog‘lanishni, district bo‘lsa districts massivida aynan shu matnni qidiradi. isAvailable, ratingAvg ≥ minRating, ism yoki bio ichidan harf registriga bog‘liq bo‘lmagan qidiruv bor. Bo‘shlik, o‘rtacha reyting, baholar soni va profil yaratilgan vaqt bo‘yicha kamayish tartibi. Filtr berilmasa faol kategoriyasiz tasdiqlangan profil ham chiqishi mumkin.

P/Masters:35–56,91–147 URL dan draft oladi. Reyting 3, 4, 4.5 yoki cheklanmagan. Sahifada 12 ta. Narx yoki masofa bo‘yicha filtr yo‘q. MasterCard:16–105 avatar yoki bosh harf, tasdiq belgisi, tajriba, reyting, 3 toifa, 2 tuman va qolganlar soni, qisqa bio. P/MasterDetail:130–355 barcha tuman, yo‘nalish, kattalashtiriladigan portfolio, baholarni 5 tadan ko‘rsatadi.

**Bevosita chaqirish yo‘q.** P/MasterDetail:130–133,203–216 birinchi kategoriya ID sini /orders/new ga qo‘shadi. Bir nechta xizmatli ustada u qidirilgan xizmatdan farq qilishi mumkin. P/CreateOrder:119–127 va F/types/index.ts:230–240 da usta ID si yo‘q. B/order:118–137 umumiy OPEN yaratadi. Profil egasiga alohida xabar, qabul, rad yoki javob muddati yo‘q.

### 6.4. Buyurtma, taklif va baho

1. P/MyOrders:26–62,84–210 E18 orqali 10 tadan, eng yangisi oldinda. Sarlavha, status, toifa, tuman, kelgan son / limit va muddat chiqadi. Taklif paydo bo‘lishi uchun avtomatik obuna ko‘rinmadi.
2. P/OrderDetail:70–90,233–314 E21 bilan tavsif, holat, muddat, rasmni ko‘rsatadi. 339–404 barcha takliflarni ism, reyting va son, narx, vaqt, izoh va holat bilan ketma-ket chiqaradi. Maxsus taqqoslash jadvali, narx sortlash yoki profilga o‘tish yo‘q.
3. Egasi OPEN va PENDING bo‘lsa «Shu ustani tanlash» → narx va vaqtli modal → tasdiq yoki qaytish. E23 qolgan PENDING larni REJECTED qiladi, Order MATCHED. Besh taklifni kutish shart emas. Klient tafsilotni qayta oladi. B/order:34–48 da usta telefoni tanlanmagan, E23 dagi telefon mijozning o‘ziniki. Aloqa bir tomonlama.
4. E22 OPEN yoki MATCHED ni bekor qiladi, faqat MATCHED ni yakunlaydi. P/OrderDetail:316–336,549–579 modal bor. Usta kelmasa o‘sha buyurtmani ochish yoki boshqasini tayinlash yo‘q. Yangi e’lonni boshidan yozish mumkin.
5. P/OrderDetail:64–68,158–180,406–448 yakunlangach standart 5, tanlov 1–5, izoh ixtiyoriy. E26 buyurtma egasi va tanlangan profilni tekshiradi. Qayta ochilganda sharh mavjudligi E21 da yo‘q. Forma yana chiqishi mumkin. Server ikkinchisini rad etadi. Mijoz uchun shikoyat, rozilikli koordinata yoki Telegramdan natija yo‘q.

### 6.5. Kabinet

P/ClientProfile:16–146 ism, avatar, faqat o‘qiladigan telefon va rol. E09 → E08 → E07 ketma-ket. Tarix alohida /orders/my. Telegramni ko‘rish/bog‘lash, sevimli ustalar, til, yordam, bildirishnomalar, maxsus sozlamalar yo‘q. Chiqish AppLayout orqali.

## 7. Usta paneli

### 7.1. Ro‘yxat va tekshiruv

P/Register ism va telefon oladi. P/MasterOnboarding:77–187,217–361 toifalar, yil, bio, bitta avatar va 10 tagacha portfolio. Saqlashda avval fayllar, keyin E13, E07. Keyinroq tugmasi hech narsani to‘ldirmay kabinetga o‘tkazadi. P/MasterProfileEdit:78–117,166–214,298–425 da bir nechta tuman matnini Enter yoki Qo‘shish bilan kiritish, belgini olib tashlash mumkin. V/master:39–81 yil butun 0–70, bio ≤2000, tuman 2–100 dan 30 tagacha, toifa UUID 20 tagacha, portfolio 20 tagacha. Tuman va toifa takrori tozalanadi. Boshlang‘ich sahifa 1–70 talab qiladi. Ikkalasida yil Math.floor bilan tushiriladi.

B/master:232–311 toifalarni faol ekaniga tekshiradi, aloqalarni tranzaksiyada yangidan tuzadi. Profilni o‘zgartirish statusni PENDING ga qaytarmaydi. Admin profil ma’lumotsiz bo‘lsa ham tasdiqlashi mumkin. Keyin ustaning yangi mutaxassisligi ham eski tasdiqdan foydalanadi. Hujjat, selfie, alohida tekshiruvga yuborish, rad sababini olish va qayta topshirish yo‘q.

### 7.2. Kabinet

P/MasterDashboard:80–150 profil va toifalarni Promise.all bilan yuklaydi. Bittasi xato bo‘lsa ikkala qiymat o‘rnatilmaydi, toast ortidan yopiq lenta ko‘rinishi mumkin. 216–265 status va tasdiqlanmaganlar uchun ogohlantirish. «Bo‘shman/Bandman» hozirgi holatni yozadi, bosish teskarisini E14 ga yuboradi. Lokatsiya ochilmaydi. Profilni tahrirlash alohida. 267–292 faqat ikkita tab. Qabul qilingan, yakunlangan va bekor qilinganlar taklif kartalaridagi ikkita badge orqali bilvosita ko‘rinadi. Alohida tarix, statistik ko‘rsatkich, o‘z sharhlari, xabarlar markazi yo‘q. Reyting va baholarni ochiq profilda ko‘rish mumkin.

### 7.3. E’lonlar lentasi

E19 faqat tasdiqlangan usta, faol mutaxassislik, ochiq va muddati kelmagan buyurtma. Tuman foydalanuvchi kiritgandagina. Vaqt ustuvorligi enum tartibida, keyin eng yangi. 20 talik birinchi sahifa. Avval taklif berilgan va limiti to‘lganlar saqlanadi. UI taklifni to‘lganda yashiradi. P/MasterDashboard:299–305 «Barcha kategoriyalarim» ostida E10 ning hamma xizmatini ko‘rsatadi, E19 begona toifa uchun bo‘sh ro‘yxat beradi. 373–427 tavsif ikki qator, rasm yo‘q. Batafsil tugmasi faqat o‘z taklifi borida. Usta rasm va to‘liq izohni ko‘rmay narx aytishga majbur bo‘lishi mumkin. API ism, mijoz ID si va koordinatalarni ham beradi. Telefon yo‘q.

### 7.4. Taklif

P/MasterDashboard:154–199,525–598 narx >0, kelish satri ≥2, izoh. Modal yopilganda tanlangan order null bo‘ladi, kiritilgan qiymatlar muvaffaqiyatdan keyingina tozalanadi. Keyingi e’longa avvalgi draft o‘tishi mumkin. V/offer:12–28 narx ≤999 999 999.99, vaqt 2–120, izoh ≤1000. B/offer:109–116 ikki kasrga yaxlitlaydi. Juda kichik musbat qiymat 0.00 bo‘lishi mumkin. UI min=1, F/utils/format.ts:3–5 butun so‘m ko‘rsatadi. Joyida ko‘rib baholash, narxni tahrirlash, maxsus bevosita so‘rovni qabul/rad qilish yo‘q. E25 tasdiqlanganda PENDING yozuvni butunlay o‘chiradi.

### 7.5. Ish jarayoni

P/MasterDashboard:439–519 E24 orqali status, narx, vaqt, buyurtma va ruxsat bo‘lsa tel havola beradi. P/OrderDetail:276–294 ham qo‘ng‘iroq qiladi. ACCEPTED va REJECTED natijasi sahifa qayta yuklanganda bilinadi. Xaritada ochish, aniq koordinatani rozilik bilan olish, yo‘lga chiqish, ishni boshlash, yakunlash, tasdiq kutish, tanlovdan keyin voz kechish va shikoyat yo‘q. Ish tugashini mijoz E22 bilan belgilaydi.

## 8. Admin panel

**Chegara.** F/App.tsx:106–115, R/admin:16–38 va R/category:11–17 ikki qatlamda rolni tekshiradi. P/AdminDashboard:323–357 to‘rtta tab va barcha manbalarni qayta so‘rash tugmasi. Tablarga alohida URL yo‘q. Asosiy useEffect:208–213 har bir filtr o‘zgarganda to‘rttala so‘rovni boshlaydi. Qidirish tugmasi ham qo‘shimcha so‘rov beradi. Javoblar tartibini himoya qiluvchi bekor qilish yo‘q.

### 8.1. Statistika

E32 → B/admin:279–322 to‘rtta haqiqiy Prisma so‘rovini parallel bajaradi. P/AdminDashboard:360–419 ko‘rsatadi. Nol qiymatlar enumda natija bo‘lmagan guruhlarni to‘ldiradi. Bu jonli sonlarni auditda o‘lchash emas.

| Ko‘rsatkich | Manba | UI va izoh |
|---|---|---|
| Barcha foydalanuvchilar | user.count | Barcha rol va bloklanganlar ham kiradi |
| Mijozlar | role bo‘yicha count yo‘q | Jami foydalanuvchidan bilib bo‘lmaydi |
| Jami ustalar | masterProfile.groupBy | 4 status yig‘indisi hisoblanishi mumkin, alohida karta yo‘q |
| Tasdiqlangan | mastersByStatus.APPROVED | Tasdiq, User faolligidan mustaqil |
| Tasdiq kutayotgan | PENDING | Tekshiruvda, barcha tasdiqlanmaganlar yig‘indisi emas |
| Rad etilgan | REJECTED | Rad belgisi |
| Bloklangan | BLOCKED | Faqat profil, nofaol User soni alohida emas |
| Faol va bo‘sh ustalar | Birgalikdagi shart yo‘q | isActive va isAvailable soni chiqmaydi |
| Jami buyurtma | order.groupBy | Beshta holat yig‘indisi, alohida jami yo‘q |
| Ochiq, tanlangan | OPEN, MATCHED | Ikki badge |
| Yakunlangan, bekor, muddat | COMPLETED, CANCELLED, EXPIRED | Uchta badge. E32 muddatni o‘zi yangilamaydi |
| Javobsiz | E30 unansweredOnly | Filtr bor, alohida KPI yo‘q |
| Sharhlar | review.count | Jami |
| Shikoyatlar | Model yo‘q | Hisob yo‘q |
| Kun, hafta, oy | Sana oralig‘i parametri yo‘q | Faqat umumiy holat |

### 8.2. Ustalar

P/AdminDashboard:170–186,442–558. E28 status hamda ism/telefon bo‘yicha qidiradi. Ro‘yxat 1-sahifa, 50 ta. Faqat ism, holat, bandlik, telefon, tajriba, taklif/sharh soni va toifalar. B/admin:26–85 bio, tuman, portfolio va telegramId ham tanlaydi, karta ularni chiqarmaydi. Profil ochish, hujjat va selfie ko‘rish yo‘q.

Tasdiqlash, rad etish va bloklash joriy holatdan boshqa qiymatlar uchun ko‘rinadi. 249–272,511–551,786–835 modal sababni oladi. Blokda UI sabab talab qiladi, V/admin:20–30 uni ixtiyoriy qabul qiladi. B/admin:111–145 faqat verificationStatus va bloklashda isAvailable=false yozadi. Sabab javobda aks etib yo‘qoladi. Tasdiqlash bilan blokdan chiqish mumkin, bandlik avtomatik qaytmaydi. User.isActive alohida qoladi. Ustaga xabar ketmaydi.

### 8.3. Foydalanuvchilar

P/AdminDashboard:215–247,650–706. Map avval joriy adminni, keyin yuklangan ustalarni, keyin takrorlanmagan buyurtma mijozlarini oladi. Filtrlar bu ro‘yxatni ham o‘zgartiradi. Buyurtmasiz mijoz, boshqa admin yoki navbatdagi sahifa yo‘qoladi. Alohida barcha userlar API si, role filtri, umumiy telefon qidiruvi, foydalanuvchi tafsiloti va tarixi yo‘q. 274–290,837–872 bloklash/faollashtirishni tasdiqlatadi. E31 serverda ham o‘zini nofaol qilishni 400 bilan rad etadi. Boshqa admin uchun alohida himoya sharti yo‘q. Bloklash amaldagi takliflarni avtomatik yopmaydi.

### 8.4. Buyurtmalar

P/AdminDashboard:188–206,561–648 status, kategoriya, tuman va faqat javobsizlar. E30 B/admin:152–158 offers.none bo‘yicha tekshiradi. OPEN bilan birga tanlanmasa bekor qilingan yoki eskirgan nol taklifli e’lon ham kiradi. Barcha takliflari o‘chirilgan e’lon ham javobsiz hisoblanadi. Sana filtri yo‘q. 50 ta yozuvdan keyin sahifalash tugmasi yo‘q. Kartada hisob, sarlavha, telefon, tuman, muddat, ko‘rish. selectedOffer API da keladi, karta tanlangan ustani alohida yozmaydi. E21 tafsilotda P/OrderDetail:340–404 admin barcha takliflar va ACCEPTED belgisini ko‘radi. E22/E23 mijozga tegishli. Admin yopish, qayta yo‘naltirish yoki nizoni belgilash vakolatiga ega emas.

### 8.5. Kategoriyalar

P/AdminDashboard:64–72,292–320,709–784. Nomdan slug taklif qiladi, qo‘lda o‘zgartirish mumkin. Icon matnini oladi. F/utils/categoryIcon.tsx:13–26 zap, droplet, hammer, wrench, tool, wind, paintbrush, sparkles, qolganiga Wrench. E11 faol kategoriya yaratadi. E10 faqat faollarni beradi. Tahrir, nom almashtirish, yashirish, faollashtirish, o‘chirish, subcategory va muammo katalogi yo‘q.

**Hozirgi DB soni va faollari noma’lum.** B/prisma/seed.ts:10–36 da beshta — Elektrik, Santexnik, Duradgor, Maishiy texnika, Mayda ta’mirlash. Seed qayta ishlasa beshalasini faol qiladi. Faqat ikki toifa faol bo‘lgan bazada ro‘yxat ikki toifani ko‘rsata oladi. Standart seed va mavjud admin paneli shu rejimni mustaqil ta’minlamaydi. Avval faol toifalar ro‘yxatini faqat o‘qiladigan nazorat bilan aniqlash, so‘ng boshqaruvni qo‘shish kerak.

### 8.6. Shikoyatlar

R/admin, B/routes/index.ts, S:47–204 va P/AdminDashboard:323–328 da yo‘q. Murojaatchi, javobgar, order, sabab, ilova, ko‘rib chiqish, qaror, mas’ul va vaqtni bog‘lash mumkin emas. E31 orqali akkauntni cheklash mavjud bo‘lsa ham u shikoyatga ulanmaydi.

## 9. Telegram Mini App

### 9.1. Oddiy brauzerdan farqi

R/telegram:23–35 da web_app.url ochilishi ko‘zlangan. front/index.html:1–20 da Google Fonts va main.tsx bor, Telegram WebApp SDK skripti yo‘q. front/package.json da ham SDK yo‘q. F/vite-env.d.ts:11–19 Window.Telegram uchun ixtiyoriy tip, u obyekt yaratmaydi. F/context/AuthContext.tsx:26–33,85–126 mavjud WebApp.initData ni o‘qishga urinadi. Boshqa sahifalar oddiy SPA bilan bir xil.

1. Lokal sessiya tiklansa, Telegram orqali yangi tekshiruvga o‘tmaydi.
2. Sessiya bo‘lmasa va initData topilsa E06. V/auth:46–51 bo‘sh bo‘lmagan satr talab qiladi.
3. B/utils/telegram.ts:16–73 hashdan boshqa parametrlar tartiblanadi, HMAC-SHA256 va timingSafeEqual ishlatiladi. auth_date 24 soatdan eski bo‘lsa rad, user.id raqam bo‘lishi kerak. Kelajak sanasi uchun alohida yuqori chegara va qayta foydalanishni qayd etish yo‘q. Haqiqiy Telegram imzosi sinovdan o‘tmadi.
4. B/auth:220–250 faqat telegramId bilan topilgan faol User ga sessiya yaratadi. ID yozadigan ro‘yxat, bog‘lash yoki uzish yo‘li topilmadi. Ism turi mavjud, bazaga import yo‘q. Surat va telefon olinmaydi. Xato bo‘lsa frontend jim qoladi.

| Imkoniyat | Joriy baho | Chegara |
|---|---|---|
| Telefon so‘rash va kontakt | 🔴 | SDK chaqirig‘i hamda bot contact handleri yo‘q |
| LocationManager, brauzer GPS | 🔴 | Ruxsat rad etilishini ushlash yo‘q. Tuman qo‘lda |
| BackButton va MainButton | 🔴 | Sahifa ichidagi Link va Button ishlatilgan |
| ready, expand, fullscreen | 🔴 | Birinchi ikkitasi faqat tipda. Chaqiriq topilmadi |
| Rang mavzusi | 🔴 | F/styles/tokens.css:1–32 statik, Telegram ranglari yo‘q |
| Safe area va klaviatura | 🟡 | viewport meta bor. UI/Modal:71 90vh, ichki scroll. Telegram inset va viewport hodisasi yo‘q |
| Android, iPhone, Desktop | ⚪ | Web layout bor, uchala Telegram mijozida ham tekshirilmagan |
| Qayta ochilish | 🟡 | localStorage mavjudligiga bog‘liq. WebView xotirasi, akkaunt almashuvi va tarmoq xatosi sinovsiz |
| Aniq sahifaga havola | 🔴 | Bot bitta sozlangan URL beradi. start_param yoki order yo‘li qurilmaydi |
| Galereya | 🟡 | Profil va portfolio HTML fayl tanlagichi. Telegram ichida sinovsiz. E’lon faqat URL |

Haqiqiy Telegram qurilmasi ishlatilmadi. Standart web sahifani ochish, Telegramdan shaxsni tanish va botdan bildirishnoma olish uch xil jarayon.

## 10. Telegram bot

### 10.1. Handlerlar va tugmalar

B/server.ts → B/app.ts → B/routes/index.ts:25 → R/telegram:5–56 E33. Bot Express ichida webhook orqali kiruvchi POST kutadi. Polling, alohida framework, setWebhook kodi, callback_query, reply klaviaturasi, alohida bot foydalanuvchisi yoki chatId jadvali yo‘q. Token va WEBAPP_URL kalitlari mahalliy muhitda bo‘sh emas. Haqiqiyligi, webhook ro‘yxatdan o‘tishi, domen va yetkazilishi noma’lum.

| Element | Hodisa va natija | Chegara |
|---|---|---|
| /start | message.text startsWith('/start') bo‘lsa chat.id olinadi, sendMessage salom beradi | Prefiks bo‘yicha tekshiradi, qo‘shimcha parametrni tahlil qilmaydi. Matnda UstaGo, saytda UstaTop |
| 🛠 Ilovani ochish | inline_keyboard ichidagi bitta web_app tugmasi | Doim bir URL, callback bo‘lmaydi |
| Boshqa command va update | Maxsus ishlov yo‘q | finally 200, saqlanmaydi |

Botning Telegramga yagona yuborish joyi R/telegram:18–43. Vaqt chegarasi 10 soniya. Token, URL yoki chat ID bo‘lmasa jurnal, HTTP muvaffaqiyatsiz bo‘lsa status, istisnoda xato nomi. finally 200. Navbat, qayta yuborish, update_id orqali takrorni bartaraf qilish yo‘q. Xabar yuborish muvaffaqiyatsiz bo‘lsa ham webhook qabul qilingan deb javob beradi.

### 10.2. So‘ralgan 19 hodisa

Quyidagi manzil va mazmun ustuni kelajakda kutilgan natijani ko‘rsatadi. **Har bir qator uchun amaldagi natija bir xil** — hodisadan botga chaqiriq yo‘q, qabul qiluvchi topilmaydi, matn va tugma yaratilmaydi, aniq sahifa ochilmaydi. Yuborish urinishi bo‘lmagani sababli yetkazmaslikni qayd etish, qayta urinish va takrorni to‘sish ham mavjud emas. Bu /start javobidan mustaqil.

| ID | Hodisa | Kutilgan manzil va mazmun | Eng yaqin dalil | Bot |
|---|---|---|---|---|
| T01 | Usta ro‘yxatdan o‘tdi | Admin, yangi profil | E02 B/auth:113–135 | 🔴 |
| T02 | Tasdiqlandi | Usta, tasdiq natijasi | E29 APPROVED | 🔴 |
| T03 | Rad etildi | Usta, rad sababi | E29 REJECTED, sabab saqlanmaydi | 🔴 |
| T04 | Bloklandi | Usta, cheklov va sabab | E29 BLOCKED yoki E31 | 🔴 |
| T05 | Yangi e’lon | Mijoz, joylash tasdig‘i | E17 B/order:118–142 | 🔴 |
| T06 | Mos ustalarga e’lon | Ustalar, toifa, tuman va muddat | E19 faqat so‘rovda | 🔴 |
| T07 | Yangi taklif | Mijoz, narx va vaqt | E20 B/offer:109–134 | 🔴 |
| T08 | Takliflar soni | Mijoz, joriy son va limit | E18/E21 hisob qaytaradi | 🔴 |
| T09 | Mijoz ustani tanladi | Mijoz, kelishuv | E23 MATCHED | 🔴 |
| T10 | Tanlangan ustaga natija | Usta, qabul | E23 ACCEPTED | 🔴 |
| T11 | Qolgan ustalarga natija | Boshqa ustalar, rad | E23 REJECTED | 🔴 |
| T12 | Telefon yuborildi | Tanlangan tomonlar, aloqa | E21/E24 da faqat usta oladi | 🔴 |
| T13 | Aniq lokatsiya | Tanlangan usta, rozilikli nuqta | E19/E21 himoyasi yetarli emas | 🔴 |
| T14 | Bekor qilindi | Qatnashchilar, bekor holati | E22 CANCELLED | 🔴 |
| T15 | Muddat tugadi | Mijoz va qatnashganlar | B/utils/orderExpiry.ts:9–23 | 🔴 |
| T16 | Usta topdingizmi | Mijoz, eslatma | Eslatma ishi yo‘q | 🔴 |
| T17 | Ish yakunlandi | Tomonlar, yakun | E22 COMPLETED | 🔴 |
| T18 | Baholash so‘rovi | Mijoz, baho formasi | P/OrderDetail:407–448 | 🔴 |
| T19 | Bevosita buyurtma | Aynan tanlangan usta | S:136–166 da target yo‘q | 🔴 |

## 11. Geolokatsiya va tarqatish

### 11.1. Amaldagi 15 savol

| № | Savol | Javob va dalil |
|---|---|---|
| 1 | Yaratishda nima bo‘ladi | E17 faol toifani tekshiradi, vaqtni hisoblaydi, Order yaratadi va qaytaradi. Ustalarni qidirmaydi. B/order:101–143 |
| 2 | Hammaga ko‘rinadimi | Yo‘q, E19 uchun faol User, MASTER, profil va APPROVED zarur. B/order:208–227 |
| 3 | Mutaxassislik | Lentada faol toifalar kesishmasi shart. E20 da moslik qayta tekshirilmaydi. B/order:229–253, B/offer:37–59 |
| 4 | Tuman avtomatikmi | Yo‘q. F/orders:30–45 parametrni yuborsa backend aniq tenglik bilan filtrlaydi. Bu faqat ekrandagi filtr ham emas |
| 5 | Xizmat tumanlari | E19 profil tanlovida districts yo‘q. B/master:140–142 faqat katalogda ishlatadi |
| 6 | Bandlik | E14 saqlaydi. Katalogda filtrlash mumkin. E19 va E20 e’tibor bermaydi |
| 7 | Usta nuqtasi | S:100–122 da yo‘q. E14 faqat boolean |
| 8 | Mijoz nuqtasi | P/CreateOrder:119–127 yubormaydi. E17 qo‘lda berilgan juftlikni qabul qiladi |
| 9 | Saqlash | V/order:38–59 kenglik −90…90, uzunlik −180…180, birga. B/order:126–127 Float yoki null. Vaqt va rozilik yo‘q |
| 10 | Masofa | B/order:247–299 va B/master:118–186 da geografik hisob yo‘q |
| 11 | Radius | 50 km yoki boshqa radius sharti yo‘q |
| 12 | Aniq nuqta erta qaytadimi | Ha, qiymat bo‘lsa B/order:266–267,308–309 lenta, 349–350,429–442 detail. Tanlanmagan yoki rad etilgan qatnashchi ham olishi mumkin |
| 13 | Bot avtomatik yuboradimi | Yo‘q. T06. Webhook faqat kiruvchi /start |
| 14 | Ko‘rish va yuborish bir xilmi | Yo‘q. Lenta kategoriya va ixtiyoriy tuman, E21 avval qatnashishni, E20 tasdiq, order, vaqt, takror va sonni tekshiradi |
| 15 | Limitda tarqatish | Push umuman yo‘q. Beshinchi taklifdan keyin OPEN qoladi, E19 ko‘rsatadi, P/MasterDashboard:358,408 tugmani yashiradi, E20 409 |

### 11.2. Variantlar

| Mezon | A · faqat tuman | B · doimiy 50 km | C · 50 km va tuman zaxirasi |
|---|---|---|---|
| Bor | Order.district, profil districts, matn filtri | Mijozning ixtiyoriy Float jufti | Ikkala boshlang‘ich qism |
| Kerak | Hudud lug‘ati, bir xil ID va majburiy moslik | Ikki tomon bir martalik nuqtasi, yangilik muddati va masofa | B va A, koordinata yetarliligini aniqlovchi bitta qoida |
| Modullar | CreateOrder, MasterProfileEdit, E19, E20 va bot | Bular hamda E14, E17, geo hisob va ruxsat | Bular hamda zaxira qarori, maxfiy E21, admin nazorati |
| DB | Matn bilan sinovga shart emas, ishonchli ID uchun kerak | Usta nuqtasi, olingan vaqt, rozilik uchun kerak | Nuqta, vaqt, hudud kalitlari, rozilik uchun kerak |
| Murakkablik | Past–o‘rta | O‘rta | Yuqoriroq |
| Afzallik | Ruxsat so‘ramaydi, tushunarli | Tuman chegarasidagi yaqin ustani topadi | GPS rad etilganda ham qidiruv davom etadi |
| Kamchilik | Bir xil nom, imlo, uzoq chekka | Nuqta yo‘q yoki eskirgan bo‘lsa natija yo‘q | Zaxira tuman 50 km ni geometrik kafolatlamaydi |
| MVP | Kichik hududdagi ilk ichki test | Faqat ikki nuqta ishonchli bo‘lsa | Berilgan maqsad uchun tavsiya |

**Taklif etiladigan qaror.** Faol akkaunt + tasdiqlangan profil + bo‘shlik + faol xizmatga moslik hamma yo‘lga umumiy bo‘lsin. Usta bo‘sh holatga o‘tganda nuqtani bir marta oladi. Jonli kuzatuv kerak emas. Ikkita ishonchli nuqta bo‘lsa masofa ≤50 km, undan uzoqni tuman zaxirasi bilan qayta kiritmaslik kerak. Bitta nuqta yetishmasa yoki eskirsa tuman ID bo‘yicha xizmat hududini tekshirish kerak. Masofa ma’lum bo‘lmagan holatni foydalanuvchiga tushuntirish zarur. Agar 50 km mutlaq kafolat bo‘lsa, nuqtasiz natijani alohida tasdiqlatish kerak. Usta tanlagan tumanlar radius ichida ham qat’iy chegara bo‘ladimi, biznes qarori zarur. Tavsiya — ustaning xizmat hududi cheklovini hurmat qilish. Lenta, bot jo‘natmasidan oldingi tekshiruv va taklifni yozish bir xil qoidaga tayanishi kerak. Koordinata server ichida qoladi. Mijoz alohida rozi bo‘lganda faqat amaldagi tanlangan ustaga ochiladi.

## 12. Buyurtma va takliflar biznes mantiqi

### 12.1. Holatlarning o‘tishi

~~~text
Yaratish → OPEN ── mijoz tanlaydi ──→ MATCHED ── mijoz yakunlaydi → COMPLETED
             │                           └── mijoz bekor qiladi → CANCELLED
             ├── mijoz bekor qiladi → CANCELLED
             └── muddat o‘tadi → EXPIRED

Taklif → PENDING ── egasi tanlaydi → ACCEPTED
             ├── boshqasi tanlanadi → REJECTED
             └── usta qaytaradi → yozuv o‘chadi
~~~

Dalil — S:31–43, B/order:118–131,448–517,527–637, B/offer:109–129,229–270 va B/utils/orderExpiry.ts:9–23. WITHDRAWN, IN_PROGRESS, qayta ochish, kutish yoki alohida FULL holati yo‘q. E22 va scheduler offerlarni o‘zgartirmaydi. ACCEPTED va CANCELLED birga, PENDING va EXPIRED birga ko‘rinishi mumkin. Terminal holatdan qaytish yozilmagan.

### 12.2. Yigirmata ssenariy

Bularning hammasi statik yo‘l tahlili. Sinov bazasida parallel so‘rov yuborilmadi.

| № | Vaziyat va kutilgan natija | Koddagi natija | Hukm va ta’sir |
|---|---|---|---|
| 1 | Yangi e’lon → ochish | E17 B/order:101–143 faol toifa, OPEN, 5, TTL | ⚪ yozish sinalmadi, xabar yo‘q |
| 2 | Birinchi usta → PENDING | E20 B/offer:36–129 profil tasdiq va bo‘sh o‘rin | 🟡 mutaxassislik va bandlik kafolati yo‘q |
| 3 | Beshinchi → boshqa joy qolmasin | 4 < 5 bo‘lsa yozadi, hisob 5. B/offer:98–129 | 🟡 qabul to‘xtaydi, to‘lgan karta qoladi |
| 4 | Oltinchi → rad | Yangi usta uchun 409 MAX_OFFERS_REACHED | ⚪ status OPEN qoladi, UI sababni aniq ko‘rsatmaydi |
| 5 | Ikki usta oxirgi joy → bitta muvaffaqiyat | B/offer:51–107 FOR UPDATE ketma-ket tekshiradi | ⚪ birinchi commitdan keyin ikkinchiga limit, yuklama sinovi yo‘q |
| 6 | Bir usta ikki marta → bitta qator | B/offer:81–96 409 OFFER_ALREADY_EXISTS va S:Offer juft unique | ⚪ birinchi qator turibdi deb olingan |
| 7 | Qaytarish → tarix bilan yopish | E25 egasi va PENDING, delete | 🟠 tarix yo‘q, tanlov bilan to‘qnashadi |
| 8 | Qaytarilgach yangi joy | Qator kamayadi, E20 qayta sanaydi | ⚪ yangi va avvalgi usta ham yana bera oladi |
| 9 | Birinchi taklifni darhol qabul | E23 son kutmaydi, egasi va PENDING tekshiriladi | ⚪ MATCHED, keyingi takliflar yopiq |
| 10 | Ikki taklif bir vaqtda tanlansa faqat bitta | B/order:528–560 order qulf, ikkinchisi status tekshiruviga tushadi | ⚪ ikkinchi 409 kutiladi, alohida withdraw xavfi bor |
| 11 | Muddat → EXPIRED | B/utils/orderExpiry.ts va E18/E19/E21 yangilaydi | 🟡 oraliqda eskirgan status, PENDING qoladi |
| 12 | Kech taklif → rad | B/offer:66–78 status o‘zgartirish va throw yoki ORDER_NOT_OPEN | 🟠 rad bor, tranzaksiyadagi EXPIRED yozuvi qaytadi |
| 13 | Bekor qilish → qatnashchilarga yakun | E22 OPEN yoki MATCHED → CANCELLED | 🟡 offerlar yangilanmaydi, xabar yo‘q |
| 14 | Tanlangan usta kelmadi → qayta qidiruv | B/order:480–489 faqat bekor yoki yakun | 🔴 kelmadi belgisi yo‘q, mijoz qaytadan yozadi |
| 15 | Usta voz kechdi → mijozga qaytish | E25 faqat PENDING, E22 K | 🔴 ACCEPTED uchun yo‘l yo‘q |
| 16 | Mijoz qayta ochadi → yangi takliflar | R/order:22–62 da qayta ochish yo‘q | 🔴 avvalgi ma’lumot va takliflardan foydalana olmaydi |
| 17 | Usta ishni tugatdi → tasdiq kutish | R/order:51–62 usta uchun bunday o‘tish bermaydi | 🔴 mijozga signal yo‘q |
| 18 | Mijoz tasdiqladi → COMPLETED | E22 faqat MATCHED dan, P/OrderDetail:326–335 | 🟡 bir tomonlama, ish bajarilganini usta belgilamaydi |
| 19 | Bitta baho → reyting | B/review:6–98 egasi, COMPLETED, selectedOffer, create va aggregate | ⚪ bir xil ustaga parallel bahoda jamlama eskirishi mumkin |
| 20 | Ikkinchi baho → rad | B/review:47–49 409 va S:Review.orderId unique | 🟡 bazada himoya, UI qayta ochilganda yana so‘raydi |

### 12.3. Atomiklik va bir vaqtdagi amallar

**Tranzaksiya** amallarni birgalikda saqlaydi yoki xatoda qaytaradi. **Qator qulfi** parallel yozuvchilarni kutdiradi. Ularning qamrovi muhim.

- E20 va E23 bir xil orders qatorini FOR UPDATE bilan oladi. Tanlashda taklif orderga tegishliligi tekshiriladi, tanlangan ACCEPTED, qolgan PENDING lar REJECTED, selectedOfferId va MATCHED bir tranzaksiyada. E22 oldingi holatni updateMany shartiga qo‘shib, o‘zgargan bo‘lsa 409 qaytaradi. Shu qarorlarni saqlash zarur.
- **Tanlov va qaytarish.** B/offer:239–266 PENDING ni o‘qib keyin faqat id bilan o‘chiradi. O‘qish va o‘chirish orasida E23 yakunlansa, avval o‘qilgan holat kuchini yo‘qotadi. S:Order.selectedOffer onDelete SetNull tufayli MATCHED va selectedOfferId=null qolishi mumkin. Teskari tartibda E23 offerni topmasligi mumkin. Taklifni qaytarish ham ayni buyurtma qulfida, yakuniy status sharti bilan bajarilishi kerak.
- **Muddati o‘tgan yozuv.** B/offer:66–71, B/order:472–477,547–552 ichki yangilashdan keyin xato tashlaydi. Tranzaksiya bekor bo‘ladi. Noto‘g‘ri biznes amali rad etiladi, lekin EXPIRED keyingi mustaqil yangilashgacha saqlanmasligi mumkin. E18/E19 butun bazadagi muddati o‘tganlarni, E21 bitta qatorni ruxsatdan avval yangilaydi.
- **Tasdiqni qayta tekshirish.** E20 profilni tranzaksiyadan oldin tekshiradi. E23 faqat taklif holatini oladi. Taklifdan keyin bloklangan profil tanlanishi, akkaunt nofaol bo‘lsa mijoz aloqasiz qolishi mumkin. Profil hali User sifatida faol bo‘lsa E21/E24 eski kelishuvdan telefonni ham qaytarishi mumkin.
- **Parallel baholash.** B/review:73–88 ikki turli buyurtmadan bir ustaga berilgan baholarni alohida hisoblab, bir-birining jamlamasini bosishi mumkin. Bir buyurtma noyobligi bu masalani hal qilmaydi. Profil bo‘yicha ketma-ket hisob yoki qayta hisoblash tekshiruvi kerak.
- **Sessiya.** B/auth:168–200 avval revokedAt ni o‘qiydi, keyin faqat ID bilan yangilaydi. Parallel holatda ikkita yangi sessiya ehtimoli bor. Nofaol akkauntga revoke yozib throw qilish ham qaytadi. Hozirgi isActive tekshiruvi kirishni baribir to‘xtatadi.

## 13. Rasm, video va saqlash

| Obyekt | Tanlash va oldindan ko‘rish | Saqlash | Limit va cheklov |
|---|---|---|---|
| Mijoz avatari | P/ClientProfile:34–75,108–113 AvatarFilePicker, blob preview | E09 avatars → E08 User.avatarUrl | 1, almashtirish yoki null |
| Usta avatari | P/MasterOnboarding:86–93 yoki P/MasterProfileEdit:120–134 | E09 avatars → E13 User.avatarUrl | 1, tahrirda olib tashlash |
| Usta portfoliosi | F/components/masters/ImageFilePicker.tsx:112–187 multiple, eskiz va × | E09 portfolio → E13 MasterProfile.portfolioImages | Boshlanishda 10, tahrirda jami 20, API bitta jo‘natmada 10 |
| E’lon | P/CreateOrder:258–307 URL matni, P/OrderDetail:296–314 rasmlar | E17 Order.images, fayl ko‘chirilmaydi | 10 havola. /uploads/ bilan boshlanuvchi nisbiy yo‘l V/order:4–11 dan o‘tmaydi |
| Hujjat, selfie, video | Maxsus tanlash yo‘q | Maxfiy ombor yo‘q | Oddiy avatar yoki portfolio hujjat uchun yaramaydi |

- **Haqiqiy yuklash yo‘li.** F/upload:4–14,20–79 image/* va 5 MiB ni tekshiradi. Avval folder, keyin files maydonlari FormData bilan yuboriladi. R/upload:11–68 avatars yoki portfolio, UUID fayl nomi, diskStorage, standart uploads. C/upload:8–23 data.urls qaytaradi. B/app.ts:35 statik beradi. F/config/env.ts:14–23 nisbiy manzilni API kelib chiqish manziliga bog‘laydi. Bu implementatsiya diskka yozib sinalmadi.
- **Cheklov farqi.** B/config/env.ts:17–18 hajm sozlamasi 1–20 MiB, standart 5. P/MasterProfileEdit:136–154,185–190 bir urinishda 11–20 yangi faylni ham birga jo‘natishi mumkin, R/upload:48–50,68 10 ta bilan cheklaydi. Eski 10 + yangi 10 boshqa holat. Mavjud 20 tasini saqlash bilan bir so‘rovda 20 ta yuborishni aralashtirmaslik kerak.
- **Format.** UI yozuvi JPG, PNG, WebP. Kod image/*, kengaytma ro‘yxatida GIF, AVIF ham bor. Noma’lum turga .jpg nomi berilishi uni JPEGga aylantirmaydi. Fayl ichki formati, o‘lchamlari, siqish, qayta kodlash, EXIF yoki lokatsiya metama’lumotini olib tashlash topilmadi.
- **Kamera.** ImageFilePicker:51–56,130–136 oddiy file input. Galereya qurilmaga bog‘liq. Camera ikonkasi maxsus kamera oqimi emas, capture yoki kamera API yo‘q. Yangi faylga URL.createObjectURL va qisman revoke bor. Fayl diskdan o‘chirilmaydi, profil havolasi yo‘qoladi. Upload muvaffaqiyatli, keyingi PATCH muvaffaqiyatsiz bo‘lsa bog‘lanmagan rasm qoladi.
- **Ommaviylik.** Statik yo‘l autentifikatsiyasiz. Profil yopilgach ham oldingi fayl URL si uchun ruxsat tekshiruvi yo‘q. Tashqi URL mazmunini sayt boshqarmaydi. Shaxsiy hujjat uchun alohida kirish siyosati, muddat va saqlash talabi zarur.

## 14. UI/UX va moslashuvchan dizayn

### 14.1. Amalda o‘lchangan maydonlar

Izolyatsiyalangan yig‘ma va tarmoqdan ajratilgan API bilan bosh sahifa, kirishdagi validatsiya, usta ro‘yxatidagi validatsiya va katalogning xato holati tekshirildi. Har bir kenglikda 800 px balandlikda DOM o‘lchandi. Jadvalda body.scrollWidth pikselda. Vertikal aylantirish yo‘lagi 15 px joy olgan holatlar bor. Alohida rasmlarda balandliklar farq qilgan. F/index.css:8–16 va AppLayout:78 overflow-x ni yashiradi. O‘lchov barcha matnlar sig‘ishiga kafolat bermaydi.

| Kenglik | Bosh | Kirish | Ro‘yxat | Katalog | Kuzatuv |
|---|---|---|---|---|---|
| 320 | 305 | 305 | 305 | 320 | Bosh tugmasi ikki qator, kichik badge juda xira, qidiruv namunasi kesiladi. Filtr oynasi ochildi |
| 360 | 345 | 360 | 345 | 360 | Ro‘yxatning ikki rol kartasi yonma-yon, pastki qismi aylantiriladi |
| 375 | 360 | 375 | 360 | 375 | Mobil menyu ochildi, katalogga o‘tganda yopildi |
| 390 | 375 | 390 | 375 | 390 | O‘lchangan havola, input, select va tugmalar oyna chetidan chiqmagan |
| 414 | 399 | 414 | 399 | 414 | Mobil navigatsiya, tashqi kenglik oshmadi |
| 768 | 753 | 768 | 753 | 768 | md navigatsiya, katalog filtri hali mobil usulda |
| 1024 | 1009 | 1024 | 1009 | 1024 | Bosh sarlavha yirik, ikkita tugma yonma-yon. Xira badge bu yerda ham ko‘rindi |
| 1440 | 1425 | 1440 | 1425 | 1440 | Katalogda chap filtr, o‘ngda xatolik, yuqorida noto‘g‘ri nol natija |

Ekran tasviri asosida alohida ko‘rilganlari — 320 bosh, login, katalog va filtr, 360 ro‘yxat, 1024 bosh, 1440 katalog. Qolganlari o‘lchov yoki sahifa elementlari orqali. Real ma’lumotli karta, mobil klaviatura, yopiq panellar, Telegram qurilmalari va sensor bilan foydalanish uchun amaliy baho berilmadi.

### 14.2. Dizayn tizimi va qulaylik

- F/styles/tokens.css:1–32, front/tailwind.config.js. Indigo asosiy rang, sariq asosiy chaqiriq, oq va och fon, qizil xavf. 16 px karta, 10 px boshqaruv radiusi, yengil soya. Inter 400–800, tizim shriftlariga zaxira bor. UI/Card:9–31 16–32 px ichki joy. Interaktiv variant faqat soyani o‘zgartiradi, butun kartaning bosilishini kafolatlamaydi.
- P/Home:99–101 va UI/Badge:18–24,36–49 da standart va qo‘shimcha rang klasslari birga. Boshdagi «Tez • Ishonchli • Tasdiqlangan» qorong‘i fonda deyarli o‘qilmaydi. UI/Badge:58–104 da rang bilan birga o‘zbekcha status matni berilishi foydali. Lucide bir xil ikon uslubini beradi.
- UI/Button:30–33 kichik va o‘rta minimum 44, katta 48. UI/Input:42 va UI/Select:43 44, UI/Textarea:34 104 px. Fokus chizig‘i, aria-invalid va aria-describedby bor. H03 ko‘z 36×36, logo 40 baland. Kodda P/CreateOrder:301 o‘chirish 32, ImageFilePicker:174 va P/MasterProfileEdit:399 36, tuman ×:364–366 taxminan 18, UI/Toast:55 28, P/Masters:245 tozalash minimum 36 px. 44 px mezoni barcha joyda bajarilmagan.
- UI/Modal:35–101 Escape, fon, ×, ichki scroll va 90vh. Kichik ekranda pastdan, sm dan markazda. Fokusni ichkarida ushlash va oldingi joyga qaytarish ko‘rinmadi. AppLayout drawerda fon va × bor, Escape uchun alohida tinglovchi yo‘q. Bir qator Link ichida Button joylashgan, klaviatura semantikasi uchun yagona bosiladigan element ma’qul.
- UI/Skeleton, UI/EmptyState, UI/Toast va F/context/ToastContext.tsx:22–48 yuklanish, bo‘shlik, qayta urinish va 4/5 soniyalik xabarlar beradi. Toast aria-live polite, xabarlar doimiy saqlanmaydi. Katalog tarmoq xatosida natija soni yashirilmagan. P/Masters:198–200. Usta sharhlarida «yo‘q» va «yuklanmadi»ni ajratish kerak.
- MasterCard:39,82,89 truncate va line-clamp ishlatadi. UI/Badge:46 whitespace-nowrap. P/OrderDetail:247–258 va P/MasterDetail:164–165 da uzluksiz uzun so‘zlarni sindirish qoidasi ko‘rinmadi. Uzun nom, matn, 5 yulduz qatori va modal pastki tugmalari real qurilmada tekshirilishi kerak. Mobil klaviatura uchun viewport hodisalari yo‘q.

### 14.3. Rol kesimida

**Mijoz.** Bosh sahifa tushunarli, katalogga ikkita bir xil yo‘l bor. Asosiy qiyinchilik rasmni avval boshqa joyga yuklab URL topish va tanlangan ustaning yo‘qolishi. «So‘rov qoldirish» umumiy e’lon ekanini aniq tushuntirish kerak. Narx va vaqt birga ko‘rsatilishi qulay.

**Usta.** Onboardingni o‘tkazish qulay, lekin xizmat tumani keyingi sahifada qoladi. Bo‘sh yoki band holati nimani o‘zgartirishi aniq emas. To‘liq tavsif va rasmni narx aytishdan oldin ko‘rsatish zarur. «Feed» o‘rniga «Yangi buyurtmalar», «Bio» o‘rniga «O‘zingiz haqingizda» yetarli.

**Admin.** Karta telefonda jadvalga nisbatan ixcham joylashadi, ko‘p yozuv uchun qidiruv bilan sahifalash birga kerak. «Reviewlar», «TTL», «Match» va xom enumlar operatorga ortiqcha yuk. «Baholar», «Muddati tugagan», «Usta tanlangan» tushunarliroq. Alohida profil blokini akkaunt blokidan farqlash, qaror oldidan dalillarni ko‘rsatish zarur.

## 15. Maxfiylik va ruxsatlar

Faqat mavjud himoya va javob tanlovi ko‘rildi. Faol hujum, parol yoki token sinovi, tarmoq skani bo‘lmadi.

| Nazorat | Bor himoya | Qolgan xavf va dalil |
|---|---|---|
| Parol | bcrypt hash va compare, cost sozlamasi 8–15, standart 12 | V/auth:19–22 minimum 6. B/prisma/seed.ts:39–65 zaxira rekvizit va telefon jurnali |
| JWT | verify va qayta User nazorati | B/utils/jwt.ts:6–37 phone ham payload ichida. E05 access ni bekor qilmaydi |
| Sessiya | Refresh xeshi va aylantirish | F/services/api.ts:21–64 ikkala token JS uchun ochiq. B/auth:165–200 parallel xavf |
| Mini App | Imzo, vaqt va raqamli ID | B/utils/telegram.ts:43–71, qayta foydalanish va bog‘lash boshqaruvi yo‘q |
| Webhook | Chat ID turi va 10 s chegara | R/telegram:5–53 jo‘natuvchi siri, takror nazorati, maxsus limit yo‘q |
| Rol va egalik | JWT, J, rol, order egasi, o‘z offeri, tanlangan profil | E20 va E23 da yangi holat va moslik yetarli emas |
| CORS va sarlavha | B/app.ts:13–25 Helmet, origin ro‘yxati | Wildcard tanlansa origin kengayadi, credentials=true. Mahalliy tekshiruvda wildcard yo‘q. Production noma’lum |
| Trafik | R/auth:16–34 30/15 daqiqa | Upload, webhook, e’lon va taklif uchun shunday maxsus middleware topilmadi |
| Validatsiya | Zod, Multer, parametrli Prisma so‘rovlari | Rasm mazmuni va ayrim DB CHECK yo‘q |
| Xatolar | Markaziy errorHandler productionda stackni yashiradi | C/health:14–29 database.error asl xabarni ommaga beradi |
| Jurnal | B/app.ts:27–29 Morgan, testda o‘chiq | URL query ichida admin telefon qidiruvi bo‘lishi mumkin. B/middlewares/error.middleware.ts:86–88 butun xato, B/server.ts:52–60 sababni yozadi. Haqiqiy log fayllari olinmadi |
| Konfiguratsiya | .gitignore .env ni chiqaradi, B/config/env.ts talablarni tekshiradi | Token ixtiyoriy, WEBAPP_URL alohida. Haqiqiy qiymatlar hisobotda berilmadi |

### 15.1. Kim nimani oladi

| Tomon | API da bor | Kamaytirish kerak bo‘lgan ma’lumot |
|---|---|---|
| Mehmon | E15/E16 usta ismi, avatar, hudud, bio, portfolio va reyting, telefon yo‘q | B/master:46–64 sharhlarda mijoz ID va to‘liq ism |
| Ochiq sharh | E27 B/review:127–151 mijoz ismi, id, orderId, sarlavha va toifa | P/MasterDetail:308–335 sarlavha va ID larni ko‘rsatmaydi. Sarlavhada shaxsiy manzil bo‘lishi mumkin |
| Tasdiqlangan usta | E19 mijoz ID, ism, tavsif, rasmlar, aniq GPS, telefon yo‘q | E19 uchun faqat tuman va taxminiy masofa yetarli |
| Qatnashgan usta | E21 o‘z taklifi, tanlanmagan bo‘lsa ham order tarqatmasida koordinata va selectedOfferId | E21/E24 uchun tanlovga begona ID va nuqtani qisqartirish |
| Tanlangan usta | E21 MATCHED va tanlangan, E24 qo‘shimcha ACCEPTED sharti bilan telefon | Profil blok holati qayta tekshirilmaydi. COMPLETED dan so‘ng telefon qaytmaydi |
| Mijoz | E21 o‘z buyurtmasi va takliflar, usta telefoni yo‘q | Ikki tomonlama aloqa uchun alohida ruxsat va muddat kerak |
| Admin | E28 telegramId, telefon va portfolio, E30 ikki tomon telefoni, E21 to‘liq tafsilot | Ro‘yxatdagi keraksiz maydonni faqat zarur tafsilotda berish va ko‘rishni qayd qilish |
| Fayl havolasini bilgan shaxs | B/app.ts:35 statik | Profil holati va egalik tekshirilmaydi, EXIF saqlanishi mumkin |

## 16. Frontend va backend mosligi

3-bo‘limdagi F ustuni so‘rov manzillari bilan taqqoslandi. Ishlatilgan HTTP usuli, asosiy nisbiy yo‘l, enum yozilishi yoki pagination kalitlarida bevosita farq topilmadi. Bu joylangan URL ishlashiga kafolat emas. Standart API prefiksi o‘zgarsa F/config/env.ts:1–2 faqat yakuniy /api ni olib tashlaydi, media noto‘g‘ri manzilga borishi mumkin.

| Frontend manbasi | Server | Moslik va muammo |
|---|---|---|
| F/context/AuthContext.tsx:41–145, F/services/api.ts:92–128 | E02–07 | Sessiya va user mos. E05 data qaytarmaydi, F/types/index.ts:44–48 majburiy deydi. Natijasi o‘qilmaydi. E06 boshidan oxirigacha ulanmagan |
| F/users:9–12 | E08 | user mos. /profile sahifasi J, lekin P/ClientProfile:93 ADMIN bo‘lmaganlarni Mijoz deydi |
| F/upload:20–79 | E09 | folder, files, urls mos. 401 da umumiy refresh yo‘q. E’lon nisbiy yo‘lni qabul qilmaydi. 20/10 tafovuti |
| F/categories:4–14 | E10–11 | categories va category mos. UI bir belgili slugni regexdan o‘tkazadi, V/category:9–17 kamida ikki talab qiladi. Faqat faollar ko‘rinadi |
| F/masters:11–63 | E12–16 | profile, items, master mos. E15 categoryId va isAvailable=false qo‘llaydi, katalog slug va faqat true ishlatadi. E16 reviews yana E27 orqali olinadi |
| P/MasterProfileEdit:82–88,193–200 | B/master:90–102,246–264 | O‘z profilida nofaol toifa ham keladi, tanlovda faqat faol toifalar chiqadi. Ko‘rinmayotgan ID qayta yuborilsa tahrir 400 bilan to‘xtashi mumkin |
| F/orders:9–45, F/types/index.ts:230–240 | E17–19 | expiresAt API da, UI faqat expiresInHours. Tipda koordinata bor, forma bermaydi. E18 selectedOffer da createdAt yo‘q, F/types/index.ts:166–176 uni majburiy qiladi |
| F/orders:48–66, F/types/index.ts:184–207 | E21–23 | closeOrder natijasida B/order:510–516 _count bor, offersCount yo‘q. UI qayta o‘qigani uchun hozir yashirin. E21 review holati yo‘q. E23 usta telefonini bermaydi |
| F/offers:10–37 | E20 E24 E25 | offer, items, id mos. E21 ichki forma sharti bilan ruxsat zid. E24 status filtri kabinetda ishlatilmaydi. V/offer:12–28 limitlari frontendda to‘liq takrorlanmagan |
| F/reviews:4–29 | E26–27 | E26 review.clientId beradi, F/types/index.ts:116–129 majburiy client obyektini kutadi. Hozir P/OrderDetail:163–169 natijani ishlatmaydi. GET da client bor |
| F/admin:12–90 | E28–32 | F/types/index.ts:263–272,288–291 AdminMasterItem.user.avatarUrl majburiy, B/admin:42–51 tanlamaydi. E29 reason javobi tarix emas. E30 selectedOffer kartada ishlatilmaydi |
| P/MasterDashboard:98–117, P/AdminDashboard:174–200 | E19 E24 E28 E30 | Meta mos, lekin UI doim page=1 va 20/50, keyingi sahifa yo‘q |
| P/Register:30–44, P/CreateOrder:94–110 | V/auth:4–26, V/order:19–71 | Login/ro‘yxat raqam sanaydi, server birinchi raqamni ham tekshiradi. Ism, parol, tavsif va manzil yuqori chegaralari kech aniqlanadi |
| F/services/api.ts:73–86 | B/master:259–264 | invalidCategoryIds obyektini massivga moslashtirmaydi, foydalanuvchi muammoli toifani bilmaydi |
| F/App.tsx:28–117 va B/routes/index.ts | E01 E33 | UI servisiga ulanmagan. Sog‘liq tekshiruvi va tashqi webhook uchun bu tabiiy |

**Mavjud, lekin qisman ishlatilgan ma’lumotlar.** User.telegramId qidiriladi, yozuvchi topilmadi. Order.locationLat/Lng qabul qilinadi, frontenddan berilmaydi. Category.isActive tekshiriladi, admin o‘zgartira olmaydi. districts tahrir va katalogda bor, feed avtomatik olmaydi. isAvailable katalogga ta’sir qiladi, taklifga yo‘q. Avatar va portfolio fayllari uchun storage mavjud, e’lon u bilan ulanmagan. Maxsus Notification modeli bo‘lmagani sababli Toast tarix yoki bot xabari vazifasini bajarmaydi.

## 17. Texnik testlar

**Usul.** back/package.json va front/package.json, TypeScript, PostCSS, Tailwind, Vite konfiguratsiyalari avval o‘qildi. pre/post build hook aniqlanmadi. Oldingi dist, .env, uploads va tsbuildinfo siz, mavjud node_modules bilan vaqtinchalik nusxa olindi. npm offline, Prisma uchun vaqtinchalik ulanish qiymati, browser uchun ishlamaydigan lokal API berildi. Baza so‘rovi yuborilmadi. Asl loyihadagi dev, start, generate, migrate, deploy, studio, db push, reset, seed ishlatilmadi. Vaqtinchalik yig‘ma katalogi loyiha tashqarisida qoldi, hech narsa o‘chirilmadi. Preview to‘xtatildi.

| Test | Natija | Xato soni | Sabab yoki dalil | Muhimlik |
|---|---|---|---|---|
| Backend npm run typecheck | ✅ exit 0 | 0 | tsc --noEmit | Yuqori |
| Backend npm run build | ✅ exit 0 | 0 | tsc vaqtinchalik dist | Yuqori |
| Backend npm run prisma:validate | ✅ exit 0 | 0 | Schema valid, package.json#prisma bo‘yicha 1 eskirish ogohlantirishi | Yuqori |
| Backend npm run lint | ⚪ bajarilmadi | — | Script yo‘q | O‘rta |
| Unit testlar | ⚪ bajarilmadi | — | Manba testlari va test scripti topilmadi | Yuqori |
| Integration va parallel test | ⚪ bajarilmadi | — | Izolyatsiyalangan DB va tayyor test to‘plami yo‘q | Kritik |
| Frontend npm run typecheck | ✅ exit 0 | 0 | tsc -b --noEmit | Yuqori |
| Frontend npm run build birinchi | 🟠 exit 1 | 2 diagnostika | Sandbox ota katalogni o‘qishni chekladi, esbuild konfiguratsiyani topolmadi | Muhit |
| Frontend npm run build qayta | ✅ exit 0 | 0 | Ruxsatli vaqtinchalik nusxa, 1625 modul, JS 322.72 kB, CSS 33.82 kB | Yuqori |
| Frontend lint va mavjud avtomatik UI testlari | ⚪ bajarilmadi | — | Script va test fayllari topilmadi | Yuqori |
| Vite qo‘shimcha runner rejimi | 🟠 ishga tushmadi | 1 | vite.config.ts dagi __dirname bu sinov rejimida aniqlanmadi. Asosiy build o‘tgan | Past |
| Yig‘ilgan dist ni lokal ko‘rish | ✅ ochildi | 0 to‘xtatuvchi | Vite preview faqat tayyor nusxa, root va outDir birligi haqida ogohlantirish. API uzilishi ataylab | Yuqori |
| Bot typecheck va build | ✅ backend tarkibida | 0 | R/telegram ham kompilyatsiyada. Alohida paket yo‘q | Yuqori |
| Bot konfiguratsiyasi va ulanishi | 🟡 statik | — | Muhit kalitlari bor, R/telegram:5 routerga ulangan, tashqi webhook noma’lum | Yuqori |
| Bot testlari, real Telegram | ⚪ bajarilmadi | — | Tayyor test yo‘q, real jo‘natma qilinmadi | Yuqori |

### 17.1. Brauzer kuzatuvlari

| ID | Amal | Natija va qabul chegarasi |
|---|---|---|
| H01 | / bosh sahifani ochish | ✅ brend, qadamlar va kategoriya xatosi, qayta urinish chiqdi. 🟠 yuqoridagi kichik matn xira |
| H02 | Mehmon «Usta chaqirish» | ✅ login formasi ko‘rindi. Kirgandan keyingi davom tekshirilmagan |
| H03 | Login bo‘sh yuborish | ✅ telefon va parol bo‘yicha ikkita mahalliy ogohlantirish. Ko‘z 36 px |
| H04 | Login → ro‘yxat, Mijozdan Ustaga, parol ko‘rinishi, bo‘sh yuborish | ✅ rol tanlandi, tugma va ko‘z yozuvi o‘zgardi, uchta maydon xatosi. Akkaunt yaratilmadi |
| H05 | 375 px da menyu ochish va Ustalarni tanlash | ✅ katalog ochildi, menyu yopildi. 🟠 so‘rov xatosi bilan birga 0 ta natija ko‘rsatildi |
| H06 | 320 px da filtr ochish, faqat bo‘shlar, qo‘llash va tozalash | ✅ URL da isAvailable=true va hisob 1, tozalanganda /masters. Haqiqiy saralash sinalmagan |
| H07 | Mehmon /orders/new, /orders/my, /profile, /master/onboarding, /master/feed, /master/profile, /master/dashboard, /admin | ✅ 8/8 da /login va kirish sarlavhasi. Haqiqiy rol yoki server ruxsatiga dalil emas |
| H08 | 4 sahifa × 8 kenglik | 32 DOM o‘lchovi, balandlik va kontrast cheklovlari 14-bo‘limda. Bu 32 ta tayyor funksiya degani emas |

## 18. Real foydalanuvchi ssenariylari

Quyida → navbatdagi qadam. **To‘siq**dan keyingi harakatlar oldingi shart tashqi usulda bajarilgan deb olingan kod tahlili. Yakunigacha amalda o‘tgan oqimlar 0/5.

### 18.1. Mijoz

1. Bot → /start → E33 tugma → web manzil. Telegramda ⚪. SDK va akkauntni bog‘lash yo‘li yo‘qligi sabab avtomatik kirish tasdiqlanmaydi.
2. Oddiy forma → CLIENT → E02 → bosh sahifa. H04 faqat bo‘sh forma. E10 da faol bo‘lsa Santexnik tanlanadi. Boshdagi kategoriya avval katalogga olib boradi.
3. **Birinchi majburiy funksional to‘siq** — P/CreateOrder:258–307 telefon faylini yuklamaydi. Keyingi GPS bosqichi ham yo‘q.
4. Rasm va GPS siz, tuman bilan E17 → E19 → E20 → E21 da takliflar. Telegram xabari yo‘q. E23 tanlaydi.
5. Mijoz usta telefonini ololmaydi. Usta E24 orqali qo‘ng‘iroq qilishi mumkin. Mijoz E22, so‘ng E26. Bular real DB da tasdiqlanmagan.

### 18.2. Usta

1. **To‘siq** — avval bog‘lanmagan usta uchun E06 404 shoxiga ega. Oddiy ro‘yxat E02 → PENDING.
2. Onboarding → E09 rasmlar → E13 yo‘nalishlar → /master/profile da tuman. Admin E29 orqali tasdiqlaydi, hujjat va natija xabari yo‘q.
3. E14 holat almashadi, joy olinmaydi. E19 kabinet ochilganda buyurtmalar keladi. Avtomatik bot xabari yo‘q.
4. E20 taklif → mijoz E23 → E24 telefon. Xarita, rozilikli GPS va usta yakunlashi yo‘q. Mijoz E22/E26 bajarsa baho E27 orqali ochiq profilda ko‘rinishi mumkin.

### 18.3. Admin

1. Oldindan mavjud ADMIN → E03 → /admin → E32, E28 va E30. H07 faqat mehmonni tekshirdi.
2. PENDING filtri → ism va telefon. **To‘siq** — hujjat va selfie tekshirilmaydi, portfolio ma’lumoti ham kartaga ulanmagan.
3. E29 tasdiqlash → E30 javobsizlar → E21 tafsilot. Shikoyat ko‘rish bosqichi yo‘q.
4. Faqat yig‘ma ro‘yxatdagi user uchun E31 orqali bloklash mumkin. Sababli qaror tarixi qolmaydi.

### 18.4. Katalog

1. /masters → Elektrik filtri E15 → profil E16 va E27. H05/H06 UI qismini tekshirdi.
2. **To‘siq** — P/MasterDetail:130–133 birinchi toifani yuboradi. Tanlangan elektrik uchun alohida order yaratilmaydi.
3. E17 oddiy e’lon bo‘lib qoladi. Faqat shu usta qabul/rad qilishi va mijozga natija kelishi uchun API, DB va T19 yo‘q.

### 18.5. Bir nechta taklif

1. E17 umumiy e’lon → mos ustalar E19 ni ochadi → E20 1–5 ta taklif. Oltinchi 409 bo‘lishi koddan kutiladi.
2. **To‘siq** — T07 va T08 ulanmagan. Mijoz Telegramda yangi taklif va sonni olmaydi.
3. Qo‘lda qayta ochsa E21 da solishtiradi. E23 bitta qabul, qolgan PENDING larni rad qiladi. MATCHED yangi taklifni yopadi. E24 natijani ko‘rsatadi, T10 va T11 yo‘q. Parallel qaytarish xavfi 12.3 da.

## 19. Funksiyalar reyestri va baholash

Har bir F raqami mustaqil tekshiriladigan natija. Masalan, filtrni URL ga qo‘llash bilan DB dan mos ustalarni olish ikki har xil natija. Umumiy holat eng muhim qolgan cheklovga qarab qo‘yildi. 🔴 ustundagi amal yo‘q, unga yordam beruvchi ustun mavjud bo‘lishi mumkin. ⚪ uchun ko‘rsatilgan chegara amaliy bajarilish tasdig‘i emas. 🟠 holatga mantiqan isbotlanadigan nomuvofiqlik va parallel so‘rovda yuzaga kelishi mumkin bo‘lgan nuqson ham kiritildi. 12 va 21-bo‘limlarda qaysi biri kuzatilgani ajratilgan.

**Belgilar** — ✅ TAYYOR, 🟡 QISMAN TAYYOR, 🔴 MAVJUD EMAS, 🟠 XATOLIK BOR, ⚪ TEKSHIRILMAGAN, ➖ TEGISHLI EMAS. M1–M4 keyingi bo‘limda izohlangan. ImageFilePicker va AppLayout F/components/masters va F/components/layout ichida. R/index bu yerda B/routes/index.ts.

### 19.1. Authentication

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F001 | CLIENT akkaunt yaratish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E02 P/Register:54 | DBga yozish sinalmadi | M1 |
| F002 | MASTER akkaunt yaratish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E02 B/auth:119 | Haqiqiy profil yaratilishi sinalmadi | M1 |
| F003 | ADMIN boshlang‘ich hisob | ➖ | 🟡 | ⚪ | ➖ | 🟡 | B/prisma/seed.ts:39 | Zaxira rekvizit, band raqam o‘tkaziladi | M1 |
| F004 | Telefon bilan identifikatsiya | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E03 V/auth:4 | Haqiqiy raqam sinalmadi | M1 |
| F005 | Parol bilan kirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E03 B/auth:151 | Amaliy login yo‘q | M1 |
| F006 | Parolni xeshlash | ➖ | ⚪ | ➖ | ➖ | ⚪ | B/utils/password.ts:4 | Funksional sinov yo‘q | M1 |
| F007 | Telefon egaligini tasdiqlash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | V/auth:4 E02 | Raqam shakligina | M1 |
| F008 | SMS OTP | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/auth | Kod va provayder yo‘q | M3 |
| F009 | JWT berish va tekshirish | ⚪ | ⚪ | ➖ | ➖ | ⚪ | B/utils/jwt.ts:12 | Real token sinalmadi | M1 |
| F010 | Refresh aylantirish | ⚪ | 🟠 | ⚪ | ➖ | 🟠 | E04 | Bir vaqtli ishlov xavfi | M1 |
| F011 | Sessiyani tiklash | 🟠 | ⚪ | ⚪ | ➖ | 🟠 | F/context/AuthContext.tsx:78 | Tarmoq uzilsa ham tozalanadi | M1 |
| F012 | Chiqish | ⚪ | 🟡 | ⚪ | ➖ | 🟡 | E05 | Access bekor bo‘lmaydi | M1 |
| F013 | Parolni unutish so‘rovi | 🔴 | 🔴 | ➖ | ➖ | 🔴 | R/auth | Forma va yo‘l yo‘q | M2 |
| F014 | Parolni tiklash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/auth | Tasdiq mexanizmi yo‘q | M2 |
| F015 | Parolni almashtirish | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/user | Hash bor, amal yo‘q | M2 |
| F016 | Akkauntni o‘chirish | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | R/user S:154 | Tarix siyosati yo‘q | M3 |
| F017 | Himoyalangan statik yo‘llarda mehmonni qaytarish | ✅ | ➖ | ➖ | ➖ | ✅ | H07 | Sakkizta statik yo‘l doirasida | M1 |
| F018 | RoleGuard va rol nazorati | ⚪ | ⚪ | ➖ | ➖ | ⚪ | F/App.tsx:40 B/middlewares/auth.middleware.ts:57 | Rol bilan sinalmadi | M1 |
| F019 | Nofaol akkauntga kirishni cheklash | ➖ | ⚪ | ⚪ | ➖ | ⚪ | E03 E07 | Amaliy hisob sinalmadi | M1 |
| F020 | Joriy profilni olish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E07 | Tiklash amalda yo‘q | M1 |

### 19.2. Mijoz paneli

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F021 | Mehmonni tezkor so‘rovdan loginga olib borish | ✅ | ➖ | ➖ | ➖ | ✅ | H02 | Keyingi kirish boshqa funksiya | M1 |
| F022 | Tezkor tugmani rolga mos ko‘rsatish | 🟠 | ➖ | ➖ | ➖ | 🟠 | P/Home:113 | Barcha kirganlarga ko‘rinadi | M1 |
| F023 | Faol xizmatlarni boshda chiqarish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E10 P/Home:77 | Muvaffaqiyatli javob sinalmadi | M1 |
| F024 | Toifa kartasidan katalogga o‘tish | ⚪ | ➖ | ➖ | ➖ | ⚪ | P/Home:190 | Jonli toifa bo‘lmadi | M2 |
| F025 | Uch qadamli izohni chiqarish | ✅ | ➖ | ➖ | ➖ | ✅ | H01 | Statik matn | M2 |
| F026 | Bosh sahifadan qidirish | 🔴 | ➖ | ➖ | ➖ | 🔴 | P/Home | Faqat katalogda | M2 |
| F027 | Tasdiqlangan faol ustalar katalogi | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E15 | DB natijasi sinalmadi | M1 |
| F028 | Katalogda xizmat filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E15 P/Masters:97 | Real moslik sinovsiz | M1 |
| F029 | Katalogda tuman filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E15 B/master:141 | Aniq matn | M1 |
| F030 | Katalogda narx filtri | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | V/master:24 | Bazaviy narx yo‘q | M3 |
| F031 | Minimal reyting filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E15 P/Masters:35 | Amaliy natija yo‘q | M2 |
| F032 | Bo‘sh ustalarni DBdan tanlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E15 B/master:144 | H06 faqat URL | M1 |
| F033 | Ism yoki bio qidiruvi | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E15 B/master:152 | Bazali sinov yo‘q | M2 |
| F034 | Masofa bo‘yicha tartib | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | B/master:177 | Nuqta yo‘q | M2 |
| F035 | Katalog sahifalash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/Masters:313 E15 | 12 tadan, ma’lumot yo‘q | M2 |
| F036 | Usta kartasi | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | F/components/masters/MasterCard.tsx:83 | Bio o‘rnida asossiz va’da | M1 |
| F037 | Usta profilini ko‘rish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E16 | Ochiq profil sinalmadi | M1 |
| F038 | Portfolio kattalashtirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/MasterDetail:273 E16 | Rasm yuklanishi sinalmadi | M2 |
| F039 | Tajriba ko‘rsatish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/MasterDetail:187 | Amaliy ma’lumot yo‘q | M1 |
| F040 | Xizmat hududlarini ko‘rsatish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/MasterDetail:235 | Haqiqiy karta yo‘q | M1 |
| F041 | Katalogdan aynan tanlangan ustaga so‘rov | 🟡 | 🔴 | 🔴 | ➖ | 🟡 | P/MasterDetail:130 E17 | Faqat toifa o‘tadi | M1 |
| F042 | Ismni tahrirlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E08 | Saqlash sinalmadi | M2 |
| F043 | O‘z telefonini ko‘rish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/ClientProfile:124 | Faqat o‘qish | M2 |
| F044 | Saqlangan ustalar | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:47 F/App.tsx | Aloqa va sahifa yo‘q | M3 |
| F045 | Tilni almashtirish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | F/App.tsx | Sozlama yo‘q | M3 |
| F046 | Yordam sahifasi | 🔴 | ➖ | ➖ | ➖ | 🔴 | F/App.tsx | Havola yo‘q | M2 |

### 19.3. Usta paneli

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F047 | User uchun yagona MasterProfile | ➖ | ⚪ | ⚪ | ➖ | ⚪ | S:102 E02 | DB unique sinovsiz | M1 |
| F048 | Yo‘nalishlarni tanlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E13 | Faol toifaga bog‘liq | M1 |
| F049 | Tajriba kiritish | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | P/MasterOnboarding:133 E13 | 0 va 1 minimumi farqli | M1 |
| F050 | Bio yozish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E13 | 2000 chegarasi UI da yo‘q | M2 |
| F051 | Bir nechta xizmat tumanini saqlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/MasterProfileEdit:111 E13 | Qo‘lda yoziladi | M1 |
| F052 | Admin tekshiruviga topshirish | 🟡 | 🟡 | 🟡 | ➖ | 🟡 | E02 E29 | Avtomatik PENDING, to‘liqlik yo‘q | M1 |
| F053 | Tasdiq statusini ko‘rish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/MasterDashboard:247 E12 | Yangilash kerak | M1 |
| F054 | Rad sababini ko‘rish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E29 | Saqlanmaydi | M2 |
| F055 | Qayta topshirish | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | E13 | PENDING ga o‘tmaydi | M2 |
| F056 | Bo‘shman yoki Bandman holatini yozish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E14 | Yozish sinalmadi | M1 |
| F057 | Mutaxassislikka mos yangi e’lon | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E19 | Bazali sinov yo‘q | M1 |
| F058 | O‘z toifalarim tanlovi | 🟠 | ⚪ | ⚪ | ➖ | 🟠 | P/MasterDashboard:305 | Barcha xizmatlar ko‘rinadi | M1 |
| F059 | Narxdan avval to‘liq tavsif va rasmlar | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | P/MasterDashboard:375 E19 | Ikki qator va rasmsiz | M1 |
| F060 | Lenta sahifalash | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | P/MasterDashboard:101 E19 | 20 ta bilan tugaydi | M1 |
| F061 | Tasdiqlanmaganga lentani yopish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E19 | Rol sinalmadi | M1 |
| F062 | Qabul qilingan ishlarni topish | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | E24 | Umumiy ro‘yxat ichida | M1 |
| F063 | Yakunlangan ishlar tarixi | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | P/MasterDashboard:474 | Alohida filtr yo‘q | M2 |
| F064 | Bekor qilingan ishlar tarixi | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | P/MasterDashboard:474 | Alohida filtr yo‘q | M2 |
| F065 | Kabinetda o‘z reytingi | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | E12 | Qiymat bor, kabinetda ko‘rinmaydi | M2 |
| F066 | Kabinetda sharhlar | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | E27 | Ochiq profil orqali | M2 |
| F067 | Shaxsiy statistika | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | P/MasterDashboard:47 | Jamlama yo‘q | M3 |
| F068 | Bevosita buyurtmani qabul qilish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/order | Alohida yo‘l yo‘q | M1 |
| F069 | Bevosita buyurtmani rad etish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/order | Alohida yo‘l yo‘q | M1 |
| F070 | Mijozga tel orqali qo‘ng‘iroq | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E24 P/MasterDashboard:494 | Telefon muhitida sinalmadi | M1 |
| F071 | Ishni boshlash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:31 | Status yo‘q | M2 |
| F072 | Usta tugatganini belgilash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E22 | Faqat mijoz | M2 |
| F073 | Mijoz tasdig‘ini kutish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:31 | Bosqich yo‘q | M2 |
| F074 | Qabul qilingan ishdan voz kechish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E25 | Faqat PENDING qaytariladi | M1 |
| F075 | Ustaning shikoyati | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/order | Murojaat yo‘q | M2 |

### 19.4. Admin panel

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F076 | Jami userlar | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | Haqiqiy son noma’lum | M1 |
| F077 | Jami mijozlar | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E32 | Role hisobi yo‘q | M2 |
| F078 | Jami ustalar | 🟡 | 🟡 | ⚪ | ➖ | 🟡 | E32 | Guruhlarni qo‘shish zarur | M2 |
| F079 | Tasdiqlangan ustalar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | APPROVED | M1 |
| F080 | Kutayotgan ustalar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | PENDING | M1 |
| F081 | Rad etilgan ustalar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | REJECTED | M2 |
| F082 | Bloklangan profil soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | User bloki alohida | M1 |
| F083 | Faol ustalar soni | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E32 | Faollik guruhlanmaydi | M2 |
| F084 | Jami buyurtmalar soni | 🟡 | 🟡 | ⚪ | ➖ | 🟡 | E32 | Faqat guruhlar | M2 |
| F085 | Ochiq buyurtmalar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | Vaqtga bog‘liq | M1 |
| F086 | Usta tanlanganlar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | MATCHED | M1 |
| F087 | Yakunlanganlar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | COMPLETED | M1 |
| F088 | Bekor qilinganlar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | CANCELLED | M1 |
| F089 | Muddati tugaganlar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | Schedulerga bog‘liq | M1 |
| F090 | Javobsizlar soni | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | E30 | pagination.total kartada yo‘q | M2 |
| F091 | Sharhlar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E32 | Jonli son noma’lum | M2 |
| F092 | Shikoyatlar soni | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E32 | Model yo‘q | M2 |
| F093 | Kunlik statistika | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E32 | Vaqt kesimi yo‘q | M3 |
| F094 | Haftalik statistika | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E32 | Vaqt kesimi yo‘q | M3 |
| F095 | Oylik statistika | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E32 | Vaqt kesimi yo‘q | M3 |
| F096 | Ustalar ro‘yxati | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | E28 | Faqat 50 ta | M1 |
| F097 | Ustani ism va telefon orqali qidirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E28 | Jonli sinov yo‘q | M1 |
| F098 | Usta status filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E28 | Jonli sinov yo‘q | M1 |
| F099 | Usta profilini tekshirish | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | P/AdminDashboard:480 | To‘liq detail yo‘q | M1 |
| F100 | Admin portfolio ko‘rishi | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | E28 | UI ga chiqarilmagan | M1 |
| F101 | Usta telefonini ko‘rish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E28 | Rol bilan sinalmadi | M1 |
| F102 | Hujjat ko‘rish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E28 | Saqlash yo‘q | M2 |
| F103 | Selfie ko‘rish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E28 | Saqlash yo‘q | M2 |
| F104 | Ustani tasdiqlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E29 | To‘liqlik sharti yo‘q | M1 |
| F105 | Ustani rad etish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E29 | Sinalmadi | M1 |
| F106 | Profilni bloklash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E29 | User faol qoladi | M1 |
| F107 | Profilni blokdan chiqarish | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | E29 | Tasdiqlash orqali | M1 |
| F108 | Qaror sababini saqlash | ⚪ | 🟠 | 🔴 | ➖ | 🟠 | E29 | Faqat javobda | M1 |
| F109 | Barcha foydalanuvchilar ro‘yxati | 🟡 | 🔴 | ⚪ | ➖ | 🟡 | P/AdminDashboard:215 | Manbalar cheklangan | M1 |
| F110 | Userlarni rol bo‘yicha ajratish | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/admin | Umumiy yo‘l yo‘q | M2 |
| F111 | Istalgan userni telefon orqali topish | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/admin | Faqat usta | M2 |
| F112 | Foydalanuvchi profili | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/admin | Alohida tafsilot yo‘q | M2 |
| F113 | User bo‘yicha buyurtma tarixi | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E30 | clientId filtri yo‘q | M2 |
| F114 | Akkauntni bloklash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E31 | Yig‘ma ro‘yxatdan | M1 |
| F115 | Akkauntni faollashtirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E31 | Yig‘ma ro‘yxatdan | M1 |
| F116 | O‘zini bloklashdan himoya | ⚪ | ⚪ | ➖ | ➖ | ⚪ | E31 | Sinalmadi | M1 |
| F117 | Barcha buyurtmalar | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | E30 | Faqat 50 ta | M1 |
| F118 | Kategoriya filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E30 | Sinovsiz | M1 |
| F119 | Hudud filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E30 | Aniq matn | M1 |
| F120 | Sana filtri | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | V/admin:32 | Parametr yo‘q | M2 |
| F121 | Buyurtma status filtri | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E30 | Sinovsiz | M1 |
| F122 | Javobsizlarni topish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E30 | Ochiqni alohida tanlash kerak | M1 |
| F123 | Buyurtma tafsiloti va takliflar | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E21 | Admin bilan sinalmadi | M1 |
| F124 | G‘olib ustani ko‘rish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/OrderDetail:340 E21 | ACCEPTED orqali | M1 |
| F125 | Admin yopishi | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | E22 | Faqat mijoz | M2 |
| F126 | Boshqa ustaga yo‘naltirish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/admin | Yo‘l yo‘q | M3 |
| F127 | Kategoriya yaratish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E11 | Sinalmadi | M2 |
| F128 | Icon nomini biriktirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E11 | Cheklangan xarita | M2 |
| F129 | Kategoriya nomini o‘zgartirish | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/category | PATCH yo‘q | M2 |
| F130 | Kategoriyani faollashtirish | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/category | isActive boshqarilmaydi | M1 |
| F131 | Kategoriyani yashirish | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/category | Paneldan imkonsiz | M1 |
| F132 | Kategoriya o‘chirish | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | S:155 | Restrict va yo‘l yo‘q | M3 |
| F133 | Subkategoriya | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:84 | Ota aloqa yo‘q | M3 |
| F134 | Muammo turlarini boshqarish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/category | Lug‘at yo‘q | M2 |
| F135 | Shikoyatlar ro‘yxati | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/admin | Model yo‘q | M2 |
| F136 | Shikoyat tomonlari va sababi | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/admin | Tafsilot yo‘q | M2 |
| F137 | Ko‘rib chiqish va natija | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/admin | Ish jarayoni yo‘q | M2 |
| F138 | Qarorni choraga bog‘lash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E31 | Blokdan aloqa yo‘q | M2 |

### 19.5. Telegram Mini App

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F139 | WebApp SDKni yuklash | 🔴 | ➖ | ➖ | 🔴 | 🔴 | front/index.html | Skript va paket yo‘q | M1 |
| F140 | initData ni olish va yuborish | 🟡 | ⚪ | ➖ | ⚪ | 🟡 | F/context/AuthContext.tsx:100 E06 | Global obyektga bog‘liq | M1 |
| F141 | Serverda initData ni tekshirish | ➖ | ⚪ | ➖ | ⚪ | ⚪ | B/utils/telegram.ts:16 | Real imzo sinalmadi | M1 |
| F142 | Telegram orqali avtomatik kirish | 🟡 | 🟡 | 🟡 | ⚪ | 🟡 | E06 | Faqat bog‘langan akkaunt | M1 |
| F143 | Telegram ID ni profilga bog‘lash | 🔴 | 🔴 | ⚪ | 🔴 | 🔴 | B/auth:233 | ID maydoni bor, yozish yo‘q | M1 |
| F144 | Ismni import qilish | 🔴 | 🔴 | ⚪ | 🔴 | 🔴 | B/utils/telegram.ts:3 | Faqat tip | M2 |
| F145 | Suratni import qilish | 🔴 | 🔴 | ⚪ | 🔴 | 🔴 | E06 | Import ishlovi yo‘q | M3 |
| F146 | Telegramdan telefon olish | 🔴 | 🔴 | ⚪ | 🔴 | 🔴 | R/telegram | Kontakt yo‘q | M2 |
| F147 | BackButton | 🔴 | ➖ | ➖ | 🔴 | 🔴 | F/vite-env.d.ts | Chaqiriq yo‘q | M2 |
| F148 | MainButton | 🔴 | ➖ | ➖ | 🔴 | 🔴 | F/vite-env.d.ts | Chaqiriq yo‘q | M3 |
| F149 | Telegram mavzusi | 🔴 | ➖ | ➖ | 🔴 | 🔴 | F/styles/tokens.css | Statik ranglar | M2 |
| F150 | expand yoki fullscreen | 🔴 | ➖ | ➖ | 🔴 | 🔴 | F/vite-env.d.ts:16 | Faqat tip | M2 |
| F151 | Safe area | 🔴 | ➖ | ➖ | 🔴 | 🔴 | F/index.css | Inset yo‘q | M1 |
| F152 | WebView qayta ochilishida sessiya | 🟡 | ⚪ | ⚪ | ⚪ | 🟡 | E07 | Qurilma sinovsiz | M1 |
| F153 | Botdan aniq sahifaga o‘tish | 🔴 | 🔴 | ➖ | 🔴 | 🔴 | R/telegram:31 | Faqat asosiy URL | M2 |
| F154 | WebView profil fayl tanlovi | 🟡 | ⚪ | ⚪ | ⚪ | 🟡 | E09 | Oddiy file, Telegram sinovsiz | M2 |

### 19.6. Telegram Bot

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F155 | Webhook qabul qilish | ➖ | ⚪ | ➖ | ⚪ | ⚪ | E33 | Ro‘yxatdan o‘tishi noma’lum | M1 |
| F156 | /start javobi | ➖ | ⚪ | ➖ | ⚪ | ⚪ | R/telegram:8 | Haqiqiy jo‘natma yo‘q | M1 |
| F157 | Ilovani ochish tugmasi | ⚪ | ⚪ | ➖ | ⚪ | ⚪ | R/telegram:30 | Haqiqiy ochilish yo‘q | M1 |
| F158 | chatId saqlash | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | R/telegram:9 | Faqat update ichida | M1 |
| F159 | Webhook manbasini tasdiqlash | ➖ | 🔴 | ➖ | 🔴 | 🔴 | E33 | Tekshiruv yo‘q | M1 |
| F160 | Takroriy update himoyasi | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | E33 | update_id qayd etilmaydi | M2 |
| F161 | Yuborishni qayta urinish | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | R/telegram:41 | Faqat jurnal | M2 |
| F162 | Callback tugmalari | ➖ | 🔴 | ➖ | 🔴 | 🔴 | E33 | Handler yo‘q | M3 |

### 19.7. Bildirishnomalar

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F163 | Usta ro‘yxatdan o‘tdi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T01 | Hodisadan botga ulanish yo‘q | M2 |
| F164 | Tasdiqlandi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T02 | Hodisadan botga ulanish yo‘q | M1 |
| F165 | Rad etildi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T03 | Hodisadan botga ulanish yo‘q | M1 |
| F166 | Bloklandi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T04 | Hodisadan botga ulanish yo‘q | M1 |
| F167 | Yangi e’lon haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T05 | Hodisadan botga ulanish yo‘q | M2 |
| F168 | Mos ustalarga e’lon haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T06 | Hodisadan botga ulanish yo‘q | M1 |
| F169 | Yangi taklif haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T07 | Hodisadan botga ulanish yo‘q | M1 |
| F170 | Takliflar soni haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T08 | Hodisadan botga ulanish yo‘q | M2 |
| F171 | Mijoz ustani tanladi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T09 | Hodisadan botga ulanish yo‘q | M2 |
| F172 | Tanlangan ustaga natija haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T10 | Hodisadan botga ulanish yo‘q | M1 |
| F173 | Qolgan ustalarga natija haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T11 | Hodisadan botga ulanish yo‘q | M1 |
| F174 | Telefon yuborildi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T12 | Hodisadan botga ulanish yo‘q | M2 |
| F175 | Aniq lokatsiya haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T13 | Hodisadan botga ulanish yo‘q | M2 |
| F176 | Bekor qilindi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T14 | Hodisadan botga ulanish yo‘q | M1 |
| F177 | Muddat tugadi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T15 | Hodisadan botga ulanish yo‘q | M2 |
| F178 | Usta topdingizmi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T16 | Hodisadan botga ulanish yo‘q | M2 |
| F179 | Ish yakunlandi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T17 | Hodisadan botga ulanish yo‘q | M2 |
| F180 | Baholash so‘rovi haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T18 | Hodisadan botga ulanish yo‘q | M2 |
| F181 | Bevosita buyurtma haqida bot xabari | ➖ | 🔴 | 🔴 | 🔴 | 🔴 | T19 | Hodisadan botga ulanish yo‘q | M1 |
| F182 | Ilovadagi xabarlar tarixi | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:47–204 | Toast vaqtinchalik | M2 |

### 19.8. Geolokatsiya

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F183 | Mijoz koordinatasini qabul va saqlash | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | E17 | Forma bermaydi | M1 |
| F184 | Mijoz GPS olish | 🔴 | ➖ | ➖ | ➖ | 🔴 | P/CreateOrder | Geolokatsiya chaqirilmagan | M1 |
| F185 | Telegram LocationManager | 🔴 | ➖ | ➖ | 🔴 | 🔴 | F/vite-env.d.ts | SDK yo‘q | M2 |
| F186 | Ustaning bir martalik koordinatasi | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E14 | Faqat bandlik | M1 |
| F187 | Lokatsiya vaqti va eskirish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:100 | Maydon yo‘q | M1 |
| F188 | Tuman uchun yagona ID | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:100 S:136 | Faqat matn | M1 |
| F189 | Xizmat tumanlari bilan avtomatik moslik | ➖ | 🔴 | ⚪ | ➖ | 🔴 | E19 | Qo‘lda filtr | M1 |
| F190 | Band ustani chetlatish | ➖ | 🔴 | ⚪ | ➖ | 🔴 | E19 E20 | isAvailable ishlatilmaydi | M1 |
| F191 | Nuqtalar orasidagi masofa | ➖ | 🔴 | 🔴 | ➖ | 🔴 | B/order:247 | Hisob yo‘q | M1 |
| F192 | 50 km chegarasi | ➖ | 🔴 | 🔴 | ➖ | 🔴 | E19 E20 | Chegara yo‘q | M1 |
| F193 | Ruxsat radida tuman zaxirasi | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | E19 | Qo‘lda yozish bor, avtomatik emas | M1 |
| F194 | Tanlovdan oldin nuqtani yashirish | ➖ | 🟠 | ⚪ | ➖ | 🟠 | E19 E21 | Aniq qiymat qaytadi | M1 |
| F195 | Rozilik bilan nuqta ochish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E21 | Rozilik yo‘q | M1 |
| F196 | Xaritada ochish | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | P/OrderDetail | Havola yo‘q | M2 |

### 19.9. Buyurtmalar

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F197 | Faol kategoriya tanlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E10 E17 | Yozish sinovsiz | M1 |
| F198 | Santexnik tayyor muammolari | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | P/CreateOrder | Lug‘at yo‘q | M2 |
| F199 | Elektrik tayyor muammolari | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | P/CreateOrder | Lug‘at yo‘q | M2 |
| F200 | Sarlavha berish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E17 | 3–180 | M1 |
| F201 | Muammoni yozish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E17 | 10–3000 | M1 |
| F202 | Viloyat tanlash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:136 | Maydon yo‘q | M2 |
| F203 | Shahar tanlash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:136 | Maydon yo‘q | M2 |
| F204 | Tuman kiritish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E17 | 2–100 erkin matn | M1 |
| F205 | Mahalla yoki manzil | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:136 | Maxsus maydon yo‘q | M2 |
| F206 | Hozir, bugun, ertaga | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E17 | Rejalangan vaqt emas | M1 |
| F207 | Aniq soat tanlash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | V/order:40 | Faqat muddat | M3 |
| F208 | E’lon muddatini belgilash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | B/order:50 | Standart yoki 1–168 soat | M1 |
| F209 | E’lonni joylash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E17 | Jonli yozuv yo‘q | M1 |
| F210 | E’lonni tahrirlash | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/order | Endpoint yo‘q | M2 |
| F211 | E’lonni o‘chirish | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | R/order | Bekor qilish boshqa amal | M3 |
| F212 | Mening buyurtmalarim | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E18 | Haqiqiy tarix sinalmadi | M1 |
| F213 | Status bo‘yicha tarix | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/MyOrders:86 E18 | 10 tadan | M1 |
| F214 | Buyurtma egasi tafsilotlari | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E21 | Sinovsiz | M1 |
| F215 | Begona mijozdan himoya | ➖ | ⚪ | ⚪ | ➖ | ⚪ | B/order:398 | Real rollar sinovsiz | M1 |
| F216 | Usta tanlashni tasdiqlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E23 | Modal sinalmadi | M1 |
| F217 | Tanlanganda yangi taklifni yopish | ➖ | ⚪ | ⚪ | ➖ | ⚪ | E20 E23 | MATCHED, DB sinovsiz | M1 |
| F218 | Faol va tasdiqlangan g‘olibni tekshirish | ➖ | 🟠 | ⚪ | ➖ | 🟠 | B/order:562 | Faqat offer statusi | M1 |
| F219 | G‘olibga mijoz telefoni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E21 E24 | Tanlangan MATCHED uchun | M1 |
| F220 | Mijozga g‘olib telefoni | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | B/order:34 | Projectionda yo‘q | M1 |
| F221 | Mijoz bekor qilishi | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E22 | Yozish sinalmadi | M1 |
| F222 | Muddatdan o‘tgan holatni saqlash | ➖ | 🟠 | ⚪ | ➖ | 🟠 | B/order:472 B/offer:66 | Throw yozuvni qaytaradi | M1 |
| F223 | Davriy yopish | ➖ | ⚪ | ⚪ | ➖ | ⚪ | B/utils/orderExpiry.ts:29 | Ishga tushirilmadi | M1 |
| F224 | Usta kelmaganda qayta qidirish | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/order | Qayta ochish yo‘q | M1 |
| F225 | Mijoz ishni yakunlashi | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E22 | MATCHED dan | M1 |
| F226 | Mijoz shikoyati | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/order | Model va UI yo‘q | M2 |

### 19.10. Takliflar

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F227 | Taklifda mutaxassislik sharti | 🟡 | 🟠 | ⚪ | ➖ | 🟠 | E20 | Feedga teng emas | M1 |
| F228 | Narx va kelish bilan taklif | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E20 | Sinalmadi | M1 |
| F229 | Narx aniqligini saqlash | 🟡 | 🟠 | ⚪ | ➖ | 🟠 | V/offer:13 B/offer:113 | Kasr nolga yaxlitlanishi mumkin | M1 |
| F230 | Kelish vaqtini ko‘rsatish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/OrderDetail:381 | Matn | M1 |
| F231 | Usta izohi | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E20 | 1000 belgi | M2 |
| F232 | Ko‘rib baholayman | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | V/offer:13 | Narx majburiy | M2 |
| F233 | Taklif tahriri | 🔴 | 🔴 | ⚪ | ➖ | 🔴 | R/offer | O‘zgartirish yo‘q | M2 |
| F234 | Juft takrorni to‘sish | ➖ | ⚪ | ⚪ | ➖ | ⚪ | B/offer:81 S:182 | Qator saqlanib turganda | M1 |
| F235 | Takliflar soni | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E18 E19 E21 | Yangilash talab etadi | M1 |
| F236 | Oltinchi taklifni to‘sish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E20 | Parallel test yo‘q | M1 |
| F237 | Oxirgi o‘rinni qulflash | ➖ | ⚪ | ⚪ | ➖ | ⚪ | B/offer:53 | Statik dalil | M1 |
| F238 | Bir paytda ikki tanlovni to‘sish | ➖ | ⚪ | ⚪ | ➖ | ⚪ | B/order:530 | Statik dalil | M1 |
| F239 | Qolgan takliflarni rad etish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | B/order:589 | Tanlovda | M1 |
| F240 | Takliflarni narx va vaqt bilan solishtirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | P/OrderDetail:354 | Qo‘lda | M1 |
| F241 | Tafsilotdan ilk taklif | 🟠 | ⚪ | ⚪ | ➖ | 🟠 | P/OrderDetail:473 E21 | Kirish rad etiladi | M1 |
| F242 | Taklifni qaytarish | ⚪ | 🟠 | ⚪ | ➖ | 🟠 | E25 | Tanlov bilan ziddiyat | M1 |
| F243 | WITHDRAWN tarixi | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:39 | Qator o‘chadi | M2 |
| F244 | To‘lgan e’lonlarni yashirish | 🟡 | 🔴 | ⚪ | ➖ | 🟡 | E19 | Faqat tugma yo‘qoladi | M1 |
| F245 | Takliflar tarixini sahifalash | 🔴 | ⚪ | ⚪ | ➖ | 🟡 | E24 | 20 tadan keyin yo‘q | M1 |
| F246 | Qabul yoki rad holatini ko‘rish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E24 | Yangilash kerak | M1 |
| F247 | Bekor yoki muddatda taklif holatini moslash | ➖ | 🟠 | ⚪ | ➖ | 🟠 | E22 B/utils/orderExpiry.ts | PENDING yoki ACCEPTED qoladi | M1 |

### 19.11. Reviews

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F248 | Yakunlangan ishga baho | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E26 | Egasi tekshiriladi | M1 |
| F249 | 1–5 diapazoni | ⚪ | ⚪ | 🟡 | ➖ | 🟡 | V/review:5 | SQL CHECK yo‘q | M1 |
| F250 | Mijoz izohi | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E26 | Sinalmadi | M1 |
| F251 | Takroriy bahoni to‘sish | ➖ | ⚪ | ⚪ | ➖ | ⚪ | S:190 B/review:47 | Unique sinovsiz | M1 |
| F252 | Oldingi bahoni taniydigan forma | 🟠 | 🟠 | 🟡 | ➖ | 🟠 | P/OrderDetail:68 E21 | Lokal flag yo‘qoladi | M1 |
| F253 | Parallel reyting jamlamasi | ➖ | 🟠 | ⚪ | ➖ | 🟠 | B/review:73 | Profil qulfi yo‘q | M1 |
| F254 | Sharhlarni yana yuklash | 🟡 | ⚪ | ⚪ | ➖ | 🟡 | E27 | Xato jim qoladi | M2 |
| F255 | Sharhda ma’lumotni minimallashtirish | ➖ | 🟠 | ⚪ | ➖ | 🟠 | B/review:127 | Ochiq ID va sarlavha | M1 |

### 19.12. File Upload

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F256 | Diskka multipart yozish | ⚪ | ⚪ | ➖ | ➖ | ⚪ | E09 | Haqiqiy upload sinalmadi | M1 |
| F257 | Mijoz avatarini biriktirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E09 E08 | Profil saqlash sinalmadi | M2 |
| F258 | Usta avatarini biriktirish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E09 E13 | Profil saqlash sinalmadi | M2 |
| F259 | Portfolio fayllarini qo‘shish | 🟠 | ⚪ | ⚪ | ➖ | 🟠 | P/MasterProfileEdit:186 E09 | 20/10 farqi | M2 |
| F260 | Mahalliy preview | ⚪ | ➖ | ➖ | ➖ | ⚪ | ImageFilePicker:13 | Tanlash sinalmadi | M2 |
| F261 | Profil rasm havolasini olib tashlash | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E08 E13 | Fayl qoladi | M2 |
| F262 | Serverdan eski faylni tozalash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/upload | O‘chirish yo‘q | M2 |
| F263 | E’lon rasmini URL bilan berish | ⚪ | ⚪ | ⚪ | ➖ | ⚪ | E17 | Preview faqat detailda | M2 |
| F264 | E’lon uchun haqiqiy fayl | 🔴 | 🟡 | 🟡 | ➖ | 🟡 | E09 E17 | Yo‘llar mos emas | M1 |
| F265 | E’lon kamerasini ochish | 🔴 | ➖ | ➖ | ➖ | 🔴 | P/CreateOrder | File input yo‘q | M1 |
| F266 | E’lon galereyasidan tanlash | 🔴 | ➖ | ➖ | ➖ | 🔴 | P/CreateOrder | File input yo‘q | M1 |
| F267 | E’lonni yuborishdan avval rasm preview | 🔴 | ➖ | ➖ | ➖ | 🔴 | P/CreateOrder:296 | Faqat satr | M2 |
| F268 | Video yuklash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/upload | image/* | M3 |
| F269 | Maxfiy hujjat yuklash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/upload | Ommaviy disk | M2 |
| F270 | Selfie yuklash | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | E09 | Maxsus oqim yo‘q | M2 |
| F271 | Hajm va format tekshirish | ⚪ | 🟡 | ➖ | ➖ | 🟡 | R/upload:45 | MIME, haqiqiy tarkib yo‘q | M1 |
| F272 | Rasmni siqish | 🔴 | 🔴 | ➖ | ➖ | 🔴 | R/upload | Diskka asl fayl | M2 |
| F273 | EXIF lokatsiyasini tozalash | ➖ | 🔴 | ➖ | ➖ | 🔴 | R/upload | Ishlov yo‘q | M1 |

### 19.13. UI/UX

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F274 | Mobil menyudan katalogga kirish | ✅ | ➖ | ➖ | ➖ | ✅ | H05 | 375 px da sinaldi | M1 |
| F275 | Bo‘sh loginni to‘sish | ✅ | ➖ | ➖ | ➖ | ✅ | H03 | Mahalliy forma | M1 |
| F276 | Bo‘sh usta ro‘yxatini to‘sish | ✅ | ➖ | ➖ | ➖ | ✅ | H04 | Uchta ogohlantirish | M1 |
| F277 | Ro‘yxatda rol tanlash | ✅ | ➖ | ➖ | ➖ | ✅ | H04 | Tugma matni ham o‘zgardi | M1 |
| F278 | Ro‘yxatda parol ko‘rinishini almashtirish | ✅ | ➖ | ➖ | ➖ | ✅ | H04 | Ko‘z holati | M2 |
| F279 | Mobil filtrni URL ga qo‘llash va tozalash | ✅ | ➖ | ➖ | ➖ | ✅ | H06 | DB natijasi kirmaydi | M1 |
| F280 | Bosh sahifada kategoriya xatosini ko‘rsatish | ✅ | ➖ | ➖ | ➖ | ✅ | H01 | Qayta urinish tugmasi ko‘rindi | M1 |
| F281 | Katalog xatosi va natija soni | 🟠 | ➖ | ➖ | ➖ | 🟠 | H05 | Xatoda 0 deb ko‘rsatadi | M1 |
| F282 | Bosh sahifa kichik matni kontrasti | 🟠 | ➖ | ➖ | ➖ | 🟠 | H01 | Xira | M2 |
| F283 | 44 px bosish maydoni | 🟠 | ➖ | ➖ | ➖ | 🟠 | H03 UI/Toast:55 | Kichik tugmalar bor | M1 |
| F284 | Modal va fokus | 🟡 | ➖ | ➖ | ➖ | 🟡 | UI/Modal:35 | Fokusni ushlab turish yo‘q | M2 |
| F285 | Yuklanish skeleti | ⚪ | ➖ | ➖ | ➖ | ⚪ | UI/Skeleton:4 | Barcha holatlar sinalmadi | M2 |
| F286 | Holat belgilari | ⚪ | ➖ | ➖ | ➖ | ⚪ | UI/Badge:58 | Jonli javob yo‘q | M1 |
| F287 | Vaqtinchalik xabarlar | ⚪ | ➖ | ➖ | ➖ | ⚪ | F/context/ToastContext.tsx:22 | Rol bilan sinalmadi | M2 |
| F288 | Pastki navigatsiya | 🔴 | ➖ | ➖ | ➖ | 🔴 | AppLayout:185 | Faqat drawer | M2 |
| F289 | Uzun matn va tor maydon | 🟡 | ➖ | ➖ | ➖ | 🟡 | H08 P/Masters:209 | Qidiruv matni kesiladi | M1 |
| F290 | Mobil klaviatura bilan forma | 🟡 | ➖ | ➖ | ➖ | 🟡 | UI/Input:42 | Qurilma sinovsiz | M2 |

### 19.14. Umumiy infratuzilma

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F291 | DB holati xatosini yashirish | ➖ | 🟠 | ⚪ | ➖ | 🟠 | E01 | Asl xabar ochiq | M1 |
| F292 | CORS origin ro‘yxati | ➖ | ⚪ | ➖ | ➖ | ⚪ | B/app.ts:20 | Joylash tekshirilmagan | M1 |
| F293 | Auth so‘rov limiti | ➖ | ⚪ | ➖ | ➖ | ⚪ | R/auth:16 | Yuklama sinalmadi | M1 |
| F294 | So‘rov validatsiyasi | ⚪ | ⚪ | ➖ | ➖ | ⚪ | B/middlewares/validate.middleware.ts:22 | Turli shakllar sinovsiz | M1 |
| F295 | API xato matnini foydalanuvchiga moslash | 🟡 | 🟡 | ➖ | ➖ | 🟡 | F/services/api.ts:212 | Inglizcha xabarlar | M1 |
| F296 | Shaxsiy ma’lumotni jurnaldan chiqarish | ➖ | 🟡 | ➖ | ➖ | 🟡 | B/app.ts:28 | Query va xatolar | M1 |
| F297 | Ishlab chiqarish uchun API ulanishi | 🟡 | 🔴 | ➖ | ➖ | 🟡 | F/config/env.ts B/config/env.ts | Joylangan muhit noma’lum | M1 |

### 19.15. Kelajak

| № | Funksiya | Frontend | Backend | Database | Telegram | Umumiy holat | Dalil | Kamchilik yoki chegara | MVP |
|---|---|---|---|---|---|---|---|---|---|
| F298 | Click yoki Payme | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | R/index S:47–204 | To‘lov oqimi yo‘q | M3 |
| F299 | Escrow | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:47–204 | Hisob-kitob yo‘q | M4 |
| F300 | Murakkab ichki chat | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | F/App.tsx | Suhbat modeli yo‘q | M4 |
| F301 | Jonli GPS kuzatuvi | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:100 | Talab qilinmaydi | M4 |
| F302 | Keshbek | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:47–204 | Balans yo‘q | M4 |
| F303 | Kuponlar | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:47–204 | Kupon modeli yo‘q | M4 |
| F304 | Pullik obuna | 🔴 | 🔴 | 🔴 | ➖ | 🔴 | S:47–204 | Tarif yo‘q | M3 |
| F305 | Sun’iy intellekt | 🔴 | 🔴 | ➖ | ➖ | 🔴 | back/package.json | Integratsiya yo‘q | M4 |
| F306 | Alohida Android va iOS ilovasi | 🔴 | ➖ | ➖ | ➖ | 🔴 | front/package.json | Web ilova | M4 |
| F307 | Murakkab analitika | 🔴 | 🔴 | 🟡 | ➖ | 🔴 | E32 | Faqat oddiy hisoblar | M3 |

## 20. MVP va kelajak rejasi

**Baholash qarori.** M1 uchun so‘ralgan gibrid marketplace, ikkita faol xizmat, bir martalik geolokatsiya, Telegramdan asosiy natijani olish va ikki tomonlama aloqa mezon qilib olindi. Majburiy va ixtiyoriy qatorlar mahsulot bo‘yicha tavsiya. Bu mijoz tomonidan tasdiqlangan alohida texnik shartnoma emas. M1 ga shaxsiy ma’lumot bilan ishlash va nazoratning zarur qismlari ham kiritildi.

| Guruh | Jami | Tayyor | Qisman | Yo‘q | Xato | Tekshirilmagan | Tayyorlik |
|---|---|---|---|---|---|---|---|
| M1 Majburiy | 178 | 8 | 28 | 35 | 19 | 88 | 4,49% |
| M2 Tavsiya | 101 | 2 | 11 | 66 | 2 | 20 | 1,98% |
| M3 Keyingi | 21 | 0 | 0 | 21 | 0 | 0 | 0,00% |
| M4 Hozir kerak emas | 7 | 0 | 0 | 7 | 0 | 0 | 0,00% |

1. **M1 majburiy.** E’lon, ikkita xizmat, to‘liq ko‘rinadigan muammo, aniq ustaga so‘rov, tavsiya etilgan C usuli, tanlash, bekor qilish, kelmagan ustani almashtirish, aloqa, baho, tasdiqlash, xavfsiz login, asosiy bot hodisalari va operator nazorati. Har bir aniq talab yuqoridagi M1 qatorlarida.
2. **M2 tavsiya.** Qulaylik, sababni ustaga ko‘rsatish, qayta topshirish, portfolio, hujjat, shikoyatlar, qolgan xabarlar, parol tiklash, ma’lumotni qayta olish, admin filtrlari. Hujjat yig‘ish boshlansa maxfiy saqlashni oldin tayyorlash zarur. Panel bo‘lmasa ham sinov uchun yordam kanali kerak.
3. **M3 keyingi versiya.** Aniq vaqt, sevimlilar, til, subkategoriya, narx filtri, murakkab statistika, to‘lov yoki obuna. OTP usuli alohida tanlanadi. M1 talabi telefon egasini ishonchli tasdiqlash, buning uchun faqat SMS shart emas.
4. **M4 hozir kerak emas.** Escrow, murakkab chat, jonli kuzatuv, keshbek, kuponlar, AI va alohida mobil ilova. 19-bo‘limdagi kelajak funksiyalari umumiy inventarda bor, majburiy tayyorlikni pasaytirmaydi.

## 21. Ustuvor muammolar

P0 — shaxsiy ma’lumot yoki kelishuv yaxlitligi uchun kritik. P1 — MVP dan oldin. P2 — qulaylik va nazorat. P3 — keyingi rivojlanish. P0 oqibatlari real foydalanuvchiga zarar yetgani haqidagi da’vo emas. Murakkablik nisbiy, kunlik smeta berilmagan. Bitta texnik sabab bir nechta funksiyaga ta’sir qilganda bitta U yozuvi bilan guruhlandi. M3 va M4 dagi mahsulot istaklari o‘z-o‘zidan nosozlik hisoblanmaydi.

### 21.1. P0 · 4 ta

| ID | Daraja | Muammo | Modul va dalil | Texnik sabab | Ta’sir | Tavsiya | Bog‘liqlik | Murakkablik |
|---|---|---|---|---|---|---|---|---|
| U01 | P0 | Aniq nuqta erta chiqadi | Geo, B/order:266,308,349,429 | Umumiy va ishtirokchi javobida koordinata saqlanadi | Manzil begonalarga ma’lum bo‘lishi mumkin | Rolga mos javob va aniq rozilik, yopilganda ruxsatni tugatish | E19 E21 E24 | O‘rta |
| U02 | P0 | Tanlangan taklif yo‘qolishi | Offer, B/offer:239–266 S:157 | PENDING o‘qilgach shartsiz delete, FK SetNull | MATCHED g‘olibsiz qolishi, baho berilmasligi mumkin | Bir xil order qulfi, shartli qaytarish, tarix va yaxlitlik tekshiruvi | E23 E25 E26 | Yuqori |
| U03 | P0 | Bloklangan ustani tanlash | Order, B/order:562–587,410–441 | Tanlashda profil va User holati qayta olinmaydi | Kelishuv bajarilmaydi yoki cheklangan profil kontakt oladi | Tanlovda va kontakt olishda ruxsatni qayta tekshirish, eski offerga siyosat | E29 E31 E23 | Yuqori |
| U04 | P0 | Telefon egasi noma’lum | Auth, V/auth:4–26 B/auth:98 | Faqat format va noyoblik | Birovning raqami band qilinishi, qo‘ng‘iroq begona kishiga borishi mumkin | Raqam egaligini tasdiqlash va eski hisoblarni moslash | E02 E03 E24 | Yuqori |

### 21.2. P1 · 30 ta

| ID | Daraja | Muammo | Modul va dalil | Texnik sabab | Ta’sir | Tavsiya | Bog‘liqlik | Murakkablik |
|---|---|---|---|---|---|---|---|---|
| U05 | P1 | Lenta va yozish qoidalari boshqa | Offer, B/order:211–253 B/offer:37–59 | E20 toifa, hudud, bo‘shlikni solishtirmaydi | Keraksiz yoki band usta joy egallaydi | Bitta moslik siyosatini o‘qish, yozish va jo‘natishga ulash | E14 E19 E20 T06 | Yuqori |
| U06 | P1 | Rasmni ko‘rmay narx aytiladi | Usta, P/MasterDashboard:375–427 B/order:423 | Tavsif kesilgan, rasm ko‘rsatilmagan, detail yopiq | Narx asossiz, detaildagi birinchi taklif formasi yetib bo‘lmaydi | Mos ustaga maxfiy ma’lumotsiz to‘liq ko‘rinish va yagona taklif formasi | E19 E20 E21 | O‘rta |
| U07 | P1 | To‘lgan e’lonlar navbatni egallaydi | Feed, B/order:248–298 | Hisob olinadi, limit bo‘yicha filtr yo‘q | 20 ta to‘lgan karta boshqalarini yashirishi mumkin | Bo‘sh o‘rinli natijalarni sahifalashdan oldin ajratish | E19 E25 | O‘rta |
| U08 | P1 | Muddat holati qaytadi | Order, B/offer:66 B/order:472,547 | Yangilashdan keyin tranzaksiya xatosi | Rad javobidan keyin OPEN qolishi mumkin | Yopishni mustaqil saqlash va vaqt chegarasini yagona shart qilish | E20 E22 E23 scheduler | O‘rta |
| U09 | P1 | Offerlar eskirgan | Order, B/order:493 B/utils/orderExpiry.ts:10 | Faqat order statusi almashtiriladi | Mijoz bekor qilgan ish ham kutilmoqda yoki qabul qilingan ko‘rinadi | Yopilish sabablarini va ko‘rinishini bir tranzaksiyada muvofiqlashtirish | E22 E24 E25 | O‘rta |
| U10 | P1 | Usta kelmadi | Order, R/order:50–62 | Qayta ochish, voz kechish, boshqa usta yo‘q | Buyurtma boshi berk holatga kiradi | Kelishuv tarixini saqlab yangi qidiruv davri, eski kontaktni yopish | E23 E25 T14 | Yuqori |
| U11 | P1 | Bir tomonlama telefon | Order, B/order:34–48 | masterSummarySelect da telefon yo‘q | Mijoz o‘zi qo‘ng‘iroq qila olmaydi |  faqat tanlovdan keyin ikki tomonli ruxsat va tel tugmasi | E21 E23 | O‘rta |
| U12 | P1 | Bevosita so‘rov yo‘q | Katalog, P/MasterDetail:130 S:136 | MasterId o‘rniga faqat birinchi toifa | Tanlangan usta so‘rovni olmasligi mumkin | Maqsad usta, maxsus ko‘rinish, javob muddati, rad va rozilikli umumiy qidiruv | E16 E17 E19 T19 | Yuqori |
| U13 | P1 | E’lon fayli ulanmagan | Media, P/CreateOrder:69 V/order:4 | Faqat mutlaq URL, E09 nisbiy yo‘l | Telefondagi rasm yuborilmaydi | Buyurtma fayl turi, tanlash, preview, olib tashlash va server ID si | E09 E17 | O‘rta |
| U14 | P1 | Haqiqiy geo qidiruv yo‘q | Geo, S:100 V/order:38 | Usta nuqtasi, vaqt, tuman ID va hisob yo‘q | 50 km yoki tuman bo‘yicha ishonchli taqsimlanmaydi | 11.2 dagi C, bir martalik ruxsat va zaxira | E13 E14 E17 E19 | Yuqori |
| U15 | P1 | Telegram login uzilgan | Mini App, front/index.html B/auth:233 | SDK yuklanmagan, Telegram ID yozilmaydi | Yangi odam avtomatik kirmaydi | SDK, tekshirilgan profilga ongli bog‘lash, qayta kirish va akkaunt mosligi | E02 E06 E07 | Yuqori |
| U16 | P1 | Webhook nazorati kam | Bot, R/telegram:5–53 | Manba va update takrori tekshirilmagan, doim 200 | Keraksiz yoki yo‘qolgan xabarlar xavfi | Manba tasdig‘i, takrorni to‘sish, qabul va yetkazishni ajratish | E33 | O‘rta |
| U17 | P1 | Biznes xabarlari ulanmagan | Bot, R/telegram B/routes/index.ts | Hodisa, chat manzili, tarix va qayta urinish yo‘q | Buyurtma yoki taklif javobsiz qoladi | DB bilan atomik jo‘natma yozuvi, qayta urinish, xabar kaliti va aniq havola | T01–T19, E06 | Yuqori |
| U18 | P1 | Usta tekshiruvi yetarli emas | Admin, B/admin:97 P/AdminDashboard:480 B/master:246 | Bo‘sh profil tasdiqlanishi, keyin yangi yo‘nalishlar nazoratsiz | Ishonch belgisi noto‘g‘ri talqin qilinadi | Minimal to‘liqlik, portfolio tafsiloti va muhim o‘zgarishlarda qayta tekshiruv | E13 E28 E29 | Yuqori |
| U19 | P1 | Sabab yo‘qoladi | Admin, V/admin:24 B/admin:111–145 | Sabab optional va faqat javobda | Usta nimani tuzatishni, admin kim qaror qilganini bilmaydi | Qarorlar tarixi, sabab, muallif, vaqt va xabar | E29 E31 | O‘rta |
| U20 | P1 | Yig‘ma user ro‘yxati | Admin, P/AdminDashboard:215–247 | Yuklangan karta ma’lumotlaridan Map | Buyurtmasiz mijoz nazoratdan qoladi | Ruxsatli sahifalangan user API, rol/telefon filtri va tarix | E31 | O‘rta |
| U21 | P1 | Keyingi sahifalar yopiq | P/MasterDashboard:98–117 P/AdminDashboard:174–200 | Doim birinchi 20 yoki 50 | Eski qabul qilingan buyurtma ham topilmasligi mumkin | Pagination va filtrlarni URL yoki holatda saqlash | E19 E24 E28 E30 | O‘rta |
| U22 | P1 | MVP toifalarini boshqarib bo‘lmaydi | B/prisma/seed.ts:10 R/category | Beshtani faollashtiradi, tahrir yo‘q | Ortiqcha xizmatlar ochilishi mumkin | Ikki faol yo‘nalish siyosati va admin faollik boshqaruvi | E10 E11 E13 | O‘rta |
| U23 | P1 | Sessiya yangilash poygasi | Auth, B/auth:169–199 | Eski holatni yozuvda tekshirmaydi | Ikki yangi sessiya ehtimoli | Bitta shartli yangilash, muvaffaqiyatsizlikni saqlash va sessiya sinovlari | E04 E05 | O‘rta |
| U24 | P1 | Sessiya va aloqa uzilishi | F/context/AuthContext.tsx:73–81 F/upload:38–71 | Har xatoda tozalash, upload refreshsiz | Tarmoq xatosidan keyin forma yo‘qoladi | Tarmoq va auth xatosini ajratish, qayta yuborish siyosati va draft | E04 E07 E09 | O‘rta |
| U25 | P1 | Ochiq sharh ortiqcha maydonlari | B/review:127–151 B/master:48 | ID, ism, sarlavha umumiy javobda | Mijozning shaxsiy tafsilotlari tarqalishi mumkin | Ko‘rsatiladigan qisqa ism va zarur maydonlarni tanlash | E16 E27 | Past |
| U26 | P1 | Media maxfiyligi | R/upload:19–64 B/app.ts:35 | MIMEga ishonch, public disk, EXIF tozalanmaydi | Lokatsiya yoki shaxsiy rasm saqlanib qolishi mumkin | Mazmun tekshiruvi, qayta kodlash, ruxsatli joylash, kvota va saqlash muddati | E09 E17 | Yuqori |
| U27 | P1 | Jurnal va health ortiqcha tafsiloti | C/health:15 B/app.ts:28 B/prisma/seed.ts:49–64 | Xom DB xatosi, query, telefon va zaxira rekvizitlar | Ichki ma’lumotlar ko‘rinishi mumkin | Ommaga qisqa holat, maxfiy maydonlarni niqoblash, seed rekvizitlarini majburiy qilish | E01 E28 | O‘rta |
| U28 | P1 | Reyting jamlamasi eskirishi | B/review:73–88 | Bir profilga parallel aggregate | Noto‘g‘ri reyting va katalog tartibi | Profilni muvofiqlashtirib hisoblash, CHECK va nazorat jamlamasi | E26 E15 | O‘rta |
| U29 | P1 | Yig‘ma va real manzil | F/config/env.ts:1 B/config/env.ts:10 | Mahalliy API, media prefiksi, joylash dalili yo‘q | Telefon backendga yetolmasligi mumkin | Ajratilgan HTTPS sinov muhiti, SPA fallback, CORS va saqlanadigan disk | Barcha yo‘llar | Yuqori |
| U30 | P1 | Regressiya dalili yo‘q | back/package.json front/package.json | Test, lint va ajratilgan DB to‘plami yo‘q | Muhim xatolar qaytishi bilinmaydi | Test bazasi, avtomatik holat, rol va parallel sinovlar, Telegram test muhiti | 17–18-bo‘limlar | Yuqori |
| U31 | P1 | Foydalanuvchi roliga zid navigatsiya | P/Home:113 P/MasterDetail:204 P/ClientProfile:93 P/OrderDetail:200 | Login aniqlanadi, rol to‘liq hisoblanmaydi | Mijozga tegishli ekran yoki yozuv | Rolga qarab tugma, to‘g‘ri qaytish va queryni saqlash | F/App.tsx | Past |
| U32 | P1 | Yashirin forma xatolari | P/CreateOrder:61 P/MasterDashboard:83 P/Masters:83 | Bo‘sh catch yoki umumiy Promise.all | So‘rov yaratish yoki profil ochish to‘xtaydi | Manbalarni ajratish, xato, bo‘shlik va takrorlash | E10 E12 | Past |
| U33 | P1 | Kasr qiymat chegarasi | V/offer:13 B/offer:113 F/utils/format.ts:4 | Musbat son yaxlitlanganda nol bo‘lishi mumkin | Kelishilgan va ko‘rilgan narx farqi | So‘m uchun yagona aniqlik va minimal birlik | E20 | Past |
| U34 | P1 | Nofaol toifa bilan saqlash | P/MasterProfileEdit:87,199 B/master:246 | Yashirin nofaol ID ham yuboriladi | Profilni saqlash 400 bo‘lishi mumkin | Eskirgan aloqani ko‘rsatish va alohida yangilash | E10 E13 | O‘rta |

### 21.3. P2 · 11 ta

| ID | Daraja | Muammo | Modul va dalil | Texnik sabab | Ta’sir | Tavsiya | Bog‘liqlik | Murakkablik |
|---|---|---|---|---|---|---|---|---|
| U35 | P2 | Foydalanilmagan tur farqlari | F/types/index.ts:44,116,166,184,288 | 16-bo‘limdagi besh javob bir xil tipga sig‘maydi | Keyingi UI o‘zgarishida qiymat bo‘sh | Har bir amal uchun aniq javob turi va moslik testi | E05 E18 E22 E26 E28 | O‘rta |
| U36 | P2 | Profil portfolio limiti | P/MasterProfileEdit:40,186 R/upload:68 | Bitta so‘rovga 20 va 10 zid | Ko‘p rasm saqlanmaydi | Partiyalash va aniq limit matni, yarim yuklamani tozalash | E09 E13 | O‘rta |
| U37 | P2 | Baho qayta so‘raladi | P/OrderDetail:68,407 B/order:339 | E21 da review yo‘q | Takroriy urinish va 409 | O‘z bahosi mavjudligini qaytarish | E21 E26 | Past |
| U38 | P2 | Noto‘g‘ri bo‘sh natija | P/Masters:198 P/MasterDetail:79 | Xatoda ham hisob yoki bo‘sh matn | Ustalar yo‘q degan xulosa | Xatoda sonni yashirish, sharh uchun qayta urinish | E15 E27 | Past |
| U39 | P2 | Takroriy so‘rovlar | P/AdminDashboard:208 P/MasterDashboard:110 P/MasterDetail:88 | Har harfda yuklash, ikki marta sharh | Eski javob keyin chiqishi mumkin | Faqat o‘zgargan resurs, kechiktirish va so‘nggi javobni tanlash | E16 E19 E27 E28 | O‘rta |
| U40 | P2 | Filtr va draft | P/MasterDashboard:305,413,528 | Barcha toifa, yopishda draft tozalanmaydi | Mos bo‘lmagan filtr yoki eski narx | Faqat o‘z toifalari va buyurtmaga bog‘langan draft | E12 E20 | Past |
| U41 | P2 | Kontrast va bosish maydoni | P/Home:99 UI/Badge:46 H03 | Xira matn, 18–40 px ayrim tugmalar | Telefonda o‘qish va bosish qiyin | Rang variantini ajratish va 44 px maydon | UI kit | Past |
| U42 | P2 | Fokus va mobil joy | UI/Modal:35 AppLayout:199 F/index.css:11 | Focus trap, safe area yo‘q, overflow yashirin | Klaviaturada boshqaruv berkinishi mumkin | Fokusni qaytarish, uzun matn, klaviatura sinovi | Mini App va barcha formalar | O‘rta |
| U43 | P2 | Parol va yordam | R/auth F/App.tsx | Tiklash, o‘zgartirish va yordam yo‘q | Hisobga qaytish qiyin | Tasdiqlangan kontakt orqali tiklash, yordam kanali | Telefon tasdig‘i | O‘rta |
| U44 | P2 | Nizo va ishonch dalillari | R/admin S:47–204 | Shikoyat va yopiq hujjat jarayoni yo‘q | Qarorni kuzatib bo‘lmaydi | Murojaat, tomonlar, natija, muddat, yopiq saqlash | Admin va media | Yuqori |
| U45 | P2 | Yagona matn va validatsiya | V/auth V/category F/services/api.ts P/MasterOnboarding:133 | Chegaralar va atamalar farqli, UstaGo/UstaTop | Inglizcha xato va chalkash va’da | Bir xil chegaralar, o‘zbekcha xato, neytral bio va bot matni | 16-bo‘lim | O‘rta |

### 21.4. P3 · 2 ta

| ID | Daraja | Muammo | Modul va dalil | Texnik sabab | Ta’sir | Tavsiya | Bog‘liqlik | Murakkablik |
|---|---|---|---|---|---|---|---|---|
| U46 | P3 | Kengaytirish ehtiyoji | R/category E32 F/App.tsx | Toifa daraxti, sana tahlili, sevimlilar va til yo‘q | Keyingi o‘sishni cheklaydi | Talab tasdiqlanganda alohida navbatga olish | Asosiy MVP | O‘rta |
| U47 | P3 | Texnik xizmat | back/package.json front/tsconfig*.tsbuildinfo | Prisma ogohlantirishi va kuzatiluvchi build metama’lumoti | Yangilash va Git shovqini | Kelgusi yangilashda konfiguratsiya va artefakt siyosatini ajratish | CI | Past |

## 22. Yakuniy umumiy hisobot

### 22.1. Loyihaning umumiy holati

**Hisob birligi** — 19-bo‘limdagi bitta F raqami. 307 raqam o‘zaro takrorlanmaydi. Qatorlar vaqt, qiymat yoki ishlab chiqish hajmi bo‘yicha vaznlanmagan. Shuning uchun foiz bajarilgan muhandislik mehnatining ulushi emas. Frontend, Backend va Database qatorlari aynan shu reyestrning tegishli ustunlari bo‘yicha kesimlar, ➖ chiqarib tashlangan. Ularni modullarga yana qo‘shish mumkin emas. Modullar Authentication dan Kelajak gacha umumiy holat bo‘yicha o‘zaro ajratilgan. Telegram Bot va Mini App alohida, biznes xabarlari faqat Bildirishnomalarda.

| Modul yoki kesim | Jami | Tayyor | Qisman | Yo‘q | Xatoli | Tekshirilmagan | Tasdiqlangan tayyorlik |
|---|---|---|---|---|---|---|---|
| Backend | 270 | 0 | 10 | 118 | 13 | 129 | 0,00% |
| Frontend | 254 | 10 | 28 | 108 | 9 | 99 | 3,94% |
| Database | 246 | 0 | 13 | 77 | 0 | 156 | 0,00% |
| Authentication | 20 | 1 | 2 | 6 | 2 | 9 | 5,00% |
| Mijoz paneli | 26 | 2 | 2 | 6 | 1 | 15 | 7,69% |
| Usta paneli | 29 | 0 | 9 | 10 | 1 | 9 | 0,00% |
| Admin panel | 63 | 0 | 9 | 25 | 1 | 28 | 0,00% |
| Telegram Mini App | 16 | 0 | 4 | 11 | 0 | 1 | 0,00% |
| Telegram Bot | 8 | 0 | 0 | 5 | 0 | 3 | 0,00% |
| Bildirishnomalar | 20 | 0 | 0 | 20 | 0 | 0 | 0,00% |
| Geolokatsiya | 14 | 0 | 1 | 12 | 1 | 0 | 0,00% |
| Buyurtmalar | 30 | 0 | 0 | 11 | 2 | 17 | 0,00% |
| Takliflar | 21 | 0 | 2 | 3 | 5 | 11 | 0,00% |
| Reviews | 8 | 0 | 2 | 0 | 3 | 3 | 0,00% |
| File Upload | 18 | 0 | 2 | 9 | 1 | 6 | 0,00% |
| UI/UX | 17 | 7 | 3 | 1 | 3 | 3 | 41,18% |
| Umumiy infratuzilma | 7 | 0 | 3 | 0 | 1 | 3 | 0,00% |
| Kelajak | 10 | 0 | 0 | 10 | 0 | 0 | 0,00% |
| Umumiy | 307 | 10 | 39 | 129 | 21 | 108 | 3,26% |
| MVP majburiy | 178 | 8 | 28 | 35 | 19 | 88 | 4,49% |

- **Kodda to‘liq yo‘li aniqlangan va ma’lum kamchilik holatiga kiritilmagan funksiyalar** = (✅ + ⚪) / jami = (10 + 108) / 307 = **38,44%**. ⚪ qatorda yo‘lning mavjudligi baholangan, real ishga tushishi noma’lum.
- **Kamida bir qismi amalga oshirilgan** = (✅ + ⚪ + 🟡 + 🟠) / jami = 178 / 307 = **57,98%**. Bunda nuqsonli kod ham mavjud ish sifatida hisobga olinadi. Bu ishga tayyorlik emas.
- **Amalda tasdiqlangan** = ✅ / jami = 10 / 307 = **3,26%**. Ma’lumotli yo‘llar amalda sinalmagani sabab backend va bazada 0% chiqdi. Build va schema testlari biznes funksiya sonini oshirmaydi.
- **MVP tayyorligi** = M1 dagi ✅ / barcha M1 = 8 / 178 = **4,49%**. M1 ichida (8 + 88) / 178 = **53,93%** kod yo‘li bor va aniqlangan nuqsonli yoki qisman guruhga kirmagan. M1 umumiy soni va barcha guruhlardagi kamida bir qismi yozilganlar soni tasodifan teng. Foizlar ikki kasrgacha yaxlitlandi.
- **Boshidan oxirigacha besh oqim** — 0/5 tasdiqlangan. Bitta statik UI amali tasdiqlangani foydalanuvchi buyurtma berganini bildirmaydi.

### 22.2. Amalda to‘liq tasdiqlangan funksiyalar

| ID | Alohida sinov chegarasi | Kuzatuv |
|---|---|---|
| F017 | Himoyalangan statik yo‘llarda mehmonni qaytarish | H07 |
| F021 | Mehmonni tezkor so‘rovdan loginga olib borish | H02 |
| F025 | Uch qadamli izohni chiqarish | H01 |
| F274 | Mobil menyudan katalogga kirish | H05 |
| F275 | Bo‘sh loginni to‘sish | H03 |
| F276 | Bo‘sh usta ro‘yxatini to‘sish | H04 |
| F277 | Ro‘yxatda rol tanlash | H04 |
| F278 | Ro‘yxatda parol ko‘rinishini almashtirish | H04 |
| F279 | Mobil filtrni URL ga qo‘llash va tozalash | H06 |
| F280 | Bosh sahifada kategoriya xatosini ko‘rsatish | H01 |

### 22.3. Qisman tayyor funksiyalar

| ID | Mavjud amal yoki qism | Dalil | To‘liq bo‘lishiga nima yetishmaydi |
|---|---|---|---|
| F003 | ADMIN boshlang‘ich hisob | B/prisma/seed.ts:39 | Zaxira rekvizit, band raqam o‘tkaziladi |
| F012 | Chiqish | E05 | Access bekor bo‘lmaydi |
| F036 | Usta kartasi | F/components/masters/MasterCard.tsx:83 | Bio o‘rnida asossiz va’da |
| F041 | Katalogdan aynan tanlangan ustaga so‘rov | P/MasterDetail:130 E17 | Faqat toifa o‘tadi |
| F049 | Tajriba kiritish | P/MasterOnboarding:133 E13 | 0 va 1 minimumi farqli |
| F052 | Admin tekshiruviga topshirish | E02 E29 | Avtomatik PENDING, to‘liqlik yo‘q |
| F059 | Narxdan avval to‘liq tavsif va rasmlar | P/MasterDashboard:375 E19 | Ikki qator va rasmsiz |
| F060 | Lenta sahifalash | P/MasterDashboard:101 E19 | 20 ta bilan tugaydi |
| F062 | Qabul qilingan ishlarni topish | E24 | Umumiy ro‘yxat ichida |
| F063 | Yakunlangan ishlar tarixi | P/MasterDashboard:474 | Alohida filtr yo‘q |
| F064 | Bekor qilingan ishlar tarixi | P/MasterDashboard:474 | Alohida filtr yo‘q |
| F065 | Kabinetda o‘z reytingi | E12 | Qiymat bor, kabinetda ko‘rinmaydi |
| F066 | Kabinetda sharhlar | E27 | Ochiq profil orqali |
| F078 | Jami ustalar | E32 | Guruhlarni qo‘shish zarur |
| F084 | Jami buyurtmalar soni | E32 | Faqat guruhlar |
| F090 | Javobsizlar soni | E30 | pagination.total kartada yo‘q |
| F096 | Ustalar ro‘yxati | E28 | Faqat 50 ta |
| F099 | Usta profilini tekshirish | P/AdminDashboard:480 | To‘liq detail yo‘q |
| F100 | Admin portfolio ko‘rishi | E28 | UI ga chiqarilmagan |
| F107 | Profilni blokdan chiqarish | E29 | Tasdiqlash orqali |
| F109 | Barcha foydalanuvchilar ro‘yxati | P/AdminDashboard:215 | Manbalar cheklangan |
| F117 | Barcha buyurtmalar | E30 | Faqat 50 ta |
| F140 | initData ni olish va yuborish | F/context/AuthContext.tsx:100 E06 | Global obyektga bog‘liq |
| F142 | Telegram orqali avtomatik kirish | E06 | Faqat bog‘langan akkaunt |
| F152 | WebView qayta ochilishida sessiya | E07 | Qurilma sinovsiz |
| F154 | WebView profil fayl tanlovi | E09 | Oddiy file, Telegram sinovsiz |
| F183 | Mijoz koordinatasini qabul va saqlash | E17 | Forma bermaydi |
| F244 | To‘lgan e’lonlarni yashirish | E19 | Faqat tugma yo‘qoladi |
| F245 | Takliflar tarixini sahifalash | E24 | 20 tadan keyin yo‘q |
| F249 | 1–5 diapazoni | V/review:5 | SQL CHECK yo‘q |
| F254 | Sharhlarni yana yuklash | E27 | Xato jim qoladi |
| F264 | E’lon uchun haqiqiy fayl | E09 E17 | Yo‘llar mos emas |
| F271 | Hajm va format tekshirish | R/upload:45 | MIME, haqiqiy tarkib yo‘q |
| F284 | Modal va fokus | UI/Modal:35 | Fokusni ushlab turish yo‘q |
| F289 | Uzun matn va tor maydon | H08 P/Masters:209 | Qidiruv matni kesiladi |
| F290 | Mobil klaviatura bilan forma | UI/Input:42 | Qurilma sinovsiz |
| F295 | API xato matnini foydalanuvchiga moslash | F/services/api.ts:212 | Inglizcha xabarlar |
| F296 | Shaxsiy ma’lumotni jurnaldan chiqarish | B/app.ts:28 | Query va xatolar |
| F297 | Ishlab chiqarish uchun API ulanishi | F/config/env.ts B/config/env.ts | Joylangan muhit noma’lum |

### 22.4. Amalga oshirilmagan funksiyalar

Bu qatorlarda ayrim tayanch jadval yoki boshqa maqsaddagi endpoint bo‘lishi mumkin. Talab qilingan natija uchun yo‘l yo‘q. T raqamlarida xabar mazmuni va kimga borishi 10.2 da.

| ID | Funksiya | Dalil | Yetishmayotgan qism |
|---|---|---|---|
| F007 | Telefon egaligini tasdiqlash | V/auth:4 E02 | Raqam shakligina |
| F008 | SMS OTP | R/auth | Kod va provayder yo‘q |
| F013 | Parolni unutish so‘rovi | R/auth | Forma va yo‘l yo‘q |
| F014 | Parolni tiklash | R/auth | Tasdiq mexanizmi yo‘q |
| F015 | Parolni almashtirish | R/user | Hash bor, amal yo‘q |
| F016 | Akkauntni o‘chirish | R/user S:154 | Tarix siyosati yo‘q |
| F026 | Bosh sahifadan qidirish | P/Home | Faqat katalogda |
| F030 | Katalogda narx filtri | V/master:24 | Bazaviy narx yo‘q |
| F034 | Masofa bo‘yicha tartib | B/master:177 | Nuqta yo‘q |
| F044 | Saqlangan ustalar | S:47 F/App.tsx | Aloqa va sahifa yo‘q |
| F045 | Tilni almashtirish | F/App.tsx | Sozlama yo‘q |
| F046 | Yordam sahifasi | F/App.tsx | Havola yo‘q |
| F054 | Rad sababini ko‘rish | E29 | Saqlanmaydi |
| F055 | Qayta topshirish | E13 | PENDING ga o‘tmaydi |
| F067 | Shaxsiy statistika | P/MasterDashboard:47 | Jamlama yo‘q |
| F068 | Bevosita buyurtmani qabul qilish | R/order | Alohida yo‘l yo‘q |
| F069 | Bevosita buyurtmani rad etish | R/order | Alohida yo‘l yo‘q |
| F071 | Ishni boshlash | S:31 | Status yo‘q |
| F072 | Usta tugatganini belgilash | E22 | Faqat mijoz |
| F073 | Mijoz tasdig‘ini kutish | S:31 | Bosqich yo‘q |
| F074 | Qabul qilingan ishdan voz kechish | E25 | Faqat PENDING qaytariladi |
| F075 | Ustaning shikoyati | R/order | Murojaat yo‘q |
| F077 | Jami mijozlar | E32 | Role hisobi yo‘q |
| F083 | Faol ustalar soni | E32 | Faollik guruhlanmaydi |
| F092 | Shikoyatlar soni | E32 | Model yo‘q |
| F093 | Kunlik statistika | E32 | Vaqt kesimi yo‘q |
| F094 | Haftalik statistika | E32 | Vaqt kesimi yo‘q |
| F095 | Oylik statistika | E32 | Vaqt kesimi yo‘q |
| F102 | Hujjat ko‘rish | E28 | Saqlash yo‘q |
| F103 | Selfie ko‘rish | E28 | Saqlash yo‘q |
| F110 | Userlarni rol bo‘yicha ajratish | R/admin | Umumiy yo‘l yo‘q |
| F111 | Istalgan userni telefon orqali topish | R/admin | Faqat usta |
| F112 | Foydalanuvchi profili | R/admin | Alohida tafsilot yo‘q |
| F113 | User bo‘yicha buyurtma tarixi | E30 | clientId filtri yo‘q |
| F120 | Sana filtri | V/admin:32 | Parametr yo‘q |
| F125 | Admin yopishi | E22 | Faqat mijoz |
| F126 | Boshqa ustaga yo‘naltirish | R/admin | Yo‘l yo‘q |
| F129 | Kategoriya nomini o‘zgartirish | R/category | PATCH yo‘q |
| F130 | Kategoriyani faollashtirish | R/category | isActive boshqarilmaydi |
| F131 | Kategoriyani yashirish | R/category | Paneldan imkonsiz |
| F132 | Kategoriya o‘chirish | S:155 | Restrict va yo‘l yo‘q |
| F133 | Subkategoriya | S:84 | Ota aloqa yo‘q |
| F134 | Muammo turlarini boshqarish | R/category | Lug‘at yo‘q |
| F135 | Shikoyatlar ro‘yxati | R/admin | Model yo‘q |
| F136 | Shikoyat tomonlari va sababi | R/admin | Tafsilot yo‘q |
| F137 | Ko‘rib chiqish va natija | R/admin | Ish jarayoni yo‘q |
| F138 | Qarorni choraga bog‘lash | E31 | Blokdan aloqa yo‘q |
| F139 | WebApp SDKni yuklash | front/index.html | Skript va paket yo‘q |
| F143 | Telegram ID ni profilga bog‘lash | B/auth:233 | ID maydoni bor, yozish yo‘q |
| F144 | Ismni import qilish | B/utils/telegram.ts:3 | Faqat tip |
| F145 | Suratni import qilish | E06 | Import ishlovi yo‘q |
| F146 | Telegramdan telefon olish | R/telegram | Kontakt yo‘q |
| F147 | BackButton | F/vite-env.d.ts | Chaqiriq yo‘q |
| F148 | MainButton | F/vite-env.d.ts | Chaqiriq yo‘q |
| F149 | Telegram mavzusi | F/styles/tokens.css | Statik ranglar |
| F150 | expand yoki fullscreen | F/vite-env.d.ts:16 | Faqat tip |
| F151 | Safe area | F/index.css | Inset yo‘q |
| F153 | Botdan aniq sahifaga o‘tish | R/telegram:31 | Faqat asosiy URL |
| F158 | chatId saqlash | R/telegram:9 | Faqat update ichida |
| F159 | Webhook manbasini tasdiqlash | E33 | Tekshiruv yo‘q |
| F160 | Takroriy update himoyasi | E33 | update_id qayd etilmaydi |
| F161 | Yuborishni qayta urinish | R/telegram:41 | Faqat jurnal |
| F162 | Callback tugmalari | E33 | Handler yo‘q |
| F163 | Usta ro‘yxatdan o‘tdi haqida bot xabari | T01 | Hodisadan botga ulanish yo‘q |
| F164 | Tasdiqlandi haqida bot xabari | T02 | Hodisadan botga ulanish yo‘q |
| F165 | Rad etildi haqida bot xabari | T03 | Hodisadan botga ulanish yo‘q |
| F166 | Bloklandi haqida bot xabari | T04 | Hodisadan botga ulanish yo‘q |
| F167 | Yangi e’lon haqida bot xabari | T05 | Hodisadan botga ulanish yo‘q |
| F168 | Mos ustalarga e’lon haqida bot xabari | T06 | Hodisadan botga ulanish yo‘q |
| F169 | Yangi taklif haqida bot xabari | T07 | Hodisadan botga ulanish yo‘q |
| F170 | Takliflar soni haqida bot xabari | T08 | Hodisadan botga ulanish yo‘q |
| F171 | Mijoz ustani tanladi haqida bot xabari | T09 | Hodisadan botga ulanish yo‘q |
| F172 | Tanlangan ustaga natija haqida bot xabari | T10 | Hodisadan botga ulanish yo‘q |
| F173 | Qolgan ustalarga natija haqida bot xabari | T11 | Hodisadan botga ulanish yo‘q |
| F174 | Telefon yuborildi haqida bot xabari | T12 | Hodisadan botga ulanish yo‘q |
| F175 | Aniq lokatsiya haqida bot xabari | T13 | Hodisadan botga ulanish yo‘q |
| F176 | Bekor qilindi haqida bot xabari | T14 | Hodisadan botga ulanish yo‘q |
| F177 | Muddat tugadi haqida bot xabari | T15 | Hodisadan botga ulanish yo‘q |
| F178 | Usta topdingizmi haqida bot xabari | T16 | Hodisadan botga ulanish yo‘q |
| F179 | Ish yakunlandi haqida bot xabari | T17 | Hodisadan botga ulanish yo‘q |
| F180 | Baholash so‘rovi haqida bot xabari | T18 | Hodisadan botga ulanish yo‘q |
| F181 | Bevosita buyurtma haqida bot xabari | T19 | Hodisadan botga ulanish yo‘q |
| F182 | Ilovadagi xabarlar tarixi | S:47–204 | Toast vaqtinchalik |
| F184 | Mijoz GPS olish | P/CreateOrder | Geolokatsiya chaqirilmagan |
| F185 | Telegram LocationManager | F/vite-env.d.ts | SDK yo‘q |
| F186 | Ustaning bir martalik koordinatasi | E14 | Faqat bandlik |
| F187 | Lokatsiya vaqti va eskirish | S:100 | Maydon yo‘q |
| F188 | Tuman uchun yagona ID | S:100 S:136 | Faqat matn |
| F189 | Xizmat tumanlari bilan avtomatik moslik | E19 | Qo‘lda filtr |
| F190 | Band ustani chetlatish | E19 E20 | isAvailable ishlatilmaydi |
| F191 | Nuqtalar orasidagi masofa | B/order:247 | Hisob yo‘q |
| F192 | 50 km chegarasi | E19 E20 | Chegara yo‘q |
| F193 | Ruxsat radida tuman zaxirasi | E19 | Qo‘lda yozish bor, avtomatik emas |
| F195 | Rozilik bilan nuqta ochish | E21 | Rozilik yo‘q |
| F196 | Xaritada ochish | P/OrderDetail | Havola yo‘q |
| F198 | Santexnik tayyor muammolari | P/CreateOrder | Lug‘at yo‘q |
| F199 | Elektrik tayyor muammolari | P/CreateOrder | Lug‘at yo‘q |
| F202 | Viloyat tanlash | S:136 | Maydon yo‘q |
| F203 | Shahar tanlash | S:136 | Maydon yo‘q |
| F205 | Mahalla yoki manzil | S:136 | Maxsus maydon yo‘q |
| F207 | Aniq soat tanlash | V/order:40 | Faqat muddat |
| F210 | E’lonni tahrirlash | R/order | Endpoint yo‘q |
| F211 | E’lonni o‘chirish | R/order | Bekor qilish boshqa amal |
| F220 | Mijozga g‘olib telefoni | B/order:34 | Projectionda yo‘q |
| F224 | Usta kelmaganda qayta qidirish | R/order | Qayta ochish yo‘q |
| F226 | Mijoz shikoyati | R/order | Model va UI yo‘q |
| F232 | Ko‘rib baholayman | V/offer:13 | Narx majburiy |
| F233 | Taklif tahriri | R/offer | O‘zgartirish yo‘q |
| F243 | WITHDRAWN tarixi | S:39 | Qator o‘chadi |
| F262 | Serverdan eski faylni tozalash | R/upload | O‘chirish yo‘q |
| F265 | E’lon kamerasini ochish | P/CreateOrder | File input yo‘q |
| F266 | E’lon galereyasidan tanlash | P/CreateOrder | File input yo‘q |
| F267 | E’lonni yuborishdan avval rasm preview | P/CreateOrder:296 | Faqat satr |
| F268 | Video yuklash | R/upload | image/* |
| F269 | Maxfiy hujjat yuklash | R/upload | Ommaviy disk |
| F270 | Selfie yuklash | E09 | Maxsus oqim yo‘q |
| F272 | Rasmni siqish | R/upload | Diskka asl fayl |
| F273 | EXIF lokatsiyasini tozalash | R/upload | Ishlov yo‘q |
| F288 | Pastki navigatsiya | AppLayout:185 | Faqat drawer |
| F298 | Click yoki Payme | R/index S:47–204 | To‘lov oqimi yo‘q |
| F299 | Escrow | S:47–204 | Hisob-kitob yo‘q |
| F300 | Murakkab ichki chat | F/App.tsx | Suhbat modeli yo‘q |
| F301 | Jonli GPS kuzatuvi | S:100 | Talab qilinmaydi |
| F302 | Keshbek | S:47–204 | Balans yo‘q |
| F303 | Kuponlar | S:47–204 | Kupon modeli yo‘q |
| F304 | Pullik obuna | S:47–204 | Tarif yo‘q |
| F305 | Sun’iy intellekt | back/package.json | Integratsiya yo‘q |
| F306 | Alohida Android va iOS ilovasi | front/package.json | Web ilova |
| F307 | Murakkab analitika | E32 | Faqat oddiy hisoblar |

### 22.5. Xatolar va dalillar

| ID | Xatoli funksiya | Aniqlangan joy | Muammo |
|---|---|---|---|
| F010 | Refresh aylantirish | E04 | Bir vaqtli ishlov xavfi |
| F011 | Sessiyani tiklash | F/context/AuthContext.tsx:78 | Tarmoq uzilsa ham tozalanadi |
| F022 | Tezkor tugmani rolga mos ko‘rsatish | P/Home:113 | Barcha kirganlarga ko‘rinadi |
| F058 | O‘z toifalarim tanlovi | P/MasterDashboard:305 | Barcha xizmatlar ko‘rinadi |
| F108 | Qaror sababini saqlash | E29 | Faqat javobda |
| F194 | Tanlovdan oldin nuqtani yashirish | E19 E21 | Aniq qiymat qaytadi |
| F218 | Faol va tasdiqlangan g‘olibni tekshirish | B/order:562 | Faqat offer statusi |
| F222 | Muddatdan o‘tgan holatni saqlash | B/order:472 B/offer:66 | Throw yozuvni qaytaradi |
| F227 | Taklifda mutaxassislik sharti | E20 | Feedga teng emas |
| F229 | Narx aniqligini saqlash | V/offer:13 B/offer:113 | Kasr nolga yaxlitlanishi mumkin |
| F241 | Tafsilotdan ilk taklif | P/OrderDetail:473 E21 | Kirish rad etiladi |
| F242 | Taklifni qaytarish | E25 | Tanlov bilan ziddiyat |
| F247 | Bekor yoki muddatda taklif holatini moslash | E22 B/utils/orderExpiry.ts | PENDING yoki ACCEPTED qoladi |
| F252 | Oldingi bahoni taniydigan forma | P/OrderDetail:68 E21 | Lokal flag yo‘qoladi |
| F253 | Parallel reyting jamlamasi | B/review:73 | Profil qulfi yo‘q |
| F255 | Sharhda ma’lumotni minimallashtirish | B/review:127 | Ochiq ID va sarlavha |
| F259 | Portfolio fayllarini qo‘shish | P/MasterProfileEdit:186 E09 | 20/10 farqi |
| F281 | Katalog xatosi va natija soni | H05 | Xatoda 0 deb ko‘rsatadi |
| F282 | Bosh sahifa kichik matni kontrasti | H01 | Xira |
| F283 | 44 px bosish maydoni | H03 UI/Toast:55 | Kichik tugmalar bor |
| F291 | DB holati xatosini yashirish | E01 | Asl xabar ochiq |

Bu 21 qator foydalanuvchi yoki qatlam natijasida aniq zidlik bor deb tasniflangan. Qo‘shimcha shartli xatarlar, foydalanilmagan tur nomuvofiqliklari, mahsulotdagi bo‘shliqlar va sinov cheklovlari bilan birga 21-bo‘limda 47 ta ishga guruhlangan. H01, H03 va H05 ko‘rinishidagi nuqsonlar brauzerda kuzatildi. Parallel ishlov natijalari koddan aniqlangan ehtimol va maxsus sinov talab qiladi. 108 ta ⚪ qatorning har biri 19-bo‘limda alohida berilgan.

### 22.6. Ishga tushirish to‘siqlari

1. **U01, U03, U04** — koordinatalar, tanlangan odam va telefon egasi ishonchliligi. Lokatsiya olish tugmasini qo‘shishdan avval javoblarni cheklash zarur.
2. **U02** — tanlov va qaytarish to‘qnashuvi. G‘olibsiz MATCHED bo‘lmasligi shart.
3. **U23–U30** — sessiya, ochiq ma’lumot, media, jurnal, reyting yaxlitligi, ajratilgan muhit va sinov dalili.
4. **U05–U11, U33** — faqat tegishli usta, beshta joy, muddat, bekor, qayta qidiruv va ikki tomonlama aloqa.
5. **U12–U17** — gibrid model uchun aynan tanlangan usta, fayl, masofa, Telegram kirishi va avtomatik xabarlar.
6. **U18–U22, U31–U32, U34** — tekshiruv, saqlanadigan qarorlar, barcha foydalanuvchilar, sahifalash, ikki toifa va uzluksiz forma.

### 22.7. Saqlab qolish kerak bo‘lgan yechimlar

- S:47–82,100–135,168–204 — telefon, Telegram ID, yagona profil, toifa juftligi, taklif juftligi va yagona sharh uchun DB noyobliklari. Biznes tekshiruvi bilan birga saqlansin.
- B/offer:51–107 va B/order:527–626 — order qatori qulfi va bitta tranzaksiyadagi tanlov. Qaytarish va qayta qidirish ham shu tamoyilga moslashtirilsin.
- B/order:493–508 — oldingi holat yozishda qayta tekshiriladi. Bu bir vaqtdagi oddiy status o‘zgarishlarini nazorat qilish uchun foydali.
- B/middlewares/auth.middleware.ts:27–50 — har so‘rovda faol user va joriy rolni DBdan olish. UI roli yetarli deb olinmagan.
- B/auth:70–96, B/utils/password.ts, B/utils/telegram.ts — refresh xeshi, parol xeshi va imzoni serverda tekshirishni saqlash, qolgan sessiya masalalarini alohida mustahkamlash.
- B/offer:202–217 — tanlangan offer va MATCHED ga qarab telefon chiqarish. B/master:24–44 katalogda telefon yo‘q. Shu usulni koordinatalarga kengaytirish.
- F/services/api.ts:90–128, UI/Input, UI/Button, UI/Modal hamda P/Masters:117–140 — bir sahifa doirasida refreshni birlashtirish, qayta ishlatiladigan forma, tasdiq va URL orqali filtr. Mavjud tuzilmani saqlab aniq kamchiliklarni bartaraf etish mumkin.

### 22.8. Keyingi ishlar rejasi

Quyidagi ishlarning hech biri ushbu auditda kodga tatbiq qilinmadi. Har bosqich natijasi keyingi bosqichdan oldin test muhitida tasdiqlanishi kerak.

| Bosqich, maqsad va muammolar | DB | Backend | Frontend | Bot | Admin | Bog‘liqlik va murakkablik | Qabul mezoni |
|---|---|---|---|---|---|---|---|
| 1. Ajratilgan sinov va joylash, U29–30 U47 | Alohida test bazasi, ishlab turgan ma’lumotlarsiz | Config, CI, schema, rol testlari | HTTPS API, media, SPA va tur tekshiruvi | Jo‘natmasiz test adapteri | Sun’iy uch rol | Boshlanish, yuqori | Testlar takrorlanadi, real DB hamda chatga yozuv soni 0 |
| 2. Maxfiylik va shaxs, U01 U03 U04 U23–27 | Tasdiq, rozilik va sessiya tarixi kerak | Rol bo‘yicha javob, telefon tasdig‘i, bir martalik refresh, jurnal | Tasdiq, chiqish, tarmoq uzilishi va rozilik | Bog‘langan shaxsni tekshirish | Blokdan keyin vakolat sinovi | 1, yuqori | Tanlanmaganga telefon va nuqta 0, roziliksiz GPS yo‘q, nofaol g‘olib rad, parallel refreshda bitta natija |
| 3. Kelishuv yaxlitligi, U02 U07–11 U28 U33 U37 | Tarix, qaytarish, cheklovlar | Order qulfi, vaqt, narx, reyting, qayta qidirish | Aloqa, takroriy bahoni yashirish, kelmadi amali | Hodisa nomlari va oluvchilar | Muammoli holatlar ko‘rinishi | 1–2, yuqori | 20 ssenariy, parallel taklif ≤5, g‘olib ≤1, MATCHED doim g‘olibli, sharh 1, reyting DBga teng |
| 4. Operator va xizmatlar, U18–22 U34 | Qaror tarixi, toifalar holati | User qidiruv, sahifalash va to‘liqlik sharti | Rad sababini ko‘rish, qayta topshirish | Natija hodisasi | Portfolio, sabab, user tarixi, toifalar | 2–3, o‘rta–yuqori | 51-yozuv va buyurtmasiz mijoz topiladi, faqat ikki toifa faol, sabab qayta ochilganda bor |
| 5. Moslik va media, U05–06 U13–14 U26 U36 | Hudud ID, vaqtli nuqta, media egasi | Umumiy moslik, EXIF tozalash, ruxsat va limit | Kamera, galereya, tuman, bo‘shlik, to‘liq tavsif | Moslikni jo‘natish oldidan qayta tekshirish | Hudud va media nazorati | 2–4, yuqori | 49.9 va 50 km ichkarida, 50.1 tashqarida, GPSsiz tuman, band usta 0, 11 fayl izohli boshqariladi |
| 6. Bevosita chaqirish, U12 | Maqsad profil, javob va vaqt | Maxsus so‘rov, qabul, rad, muddat | Tanlangan usta va xizmatni ko‘rsatish | T19 uchun hodisa | Umumiy va bevositani ajratish | 3–5, yuqori | Faqat bitta usta ko‘radi, javob mijozga qaytadi, roziliksiz umumiyga o‘tmaydi |
| 7. Telegram, U15–17 | Bog‘lanish, chat, jo‘natma tarixi | initData, idempotent hodisa, urinishlar | SDK, sessiya, aniq sahifa, xato izohi | Webhook ishonchi, navbat, tugmalar, test chatlari | Yetkazish xatolari ko‘rinishi | 2–6, yuqori | Yangi va mavjud akkaunt yo‘li, noto‘g‘ri imzo rad, bir hodisa bir xabar, M1 xabarlari testda yetadi, uch Telegram mijozida ochiladi |
| 8. Interfeys va shartnomalar, U24 U31–32 U35 U38–42 U45 | Odatda yo‘q | Aniq response turlari va xatolar | 44 px, fokus, filtr, draft, lokalizatsiya, rol yo‘llari | Brend va til bir xilligi | Filtr so‘rovlari va kichik ekran | 3–7, o‘rta | 8 kenglikda real kartalar, xato nolga aylanmaydi, rol adashmaydi, uzun matn va klaviaturada amal ochiq |
| 9. Qo‘llab-quvvatlash va pilot, U43–44 U46 | Murojaat va zarur bo‘lsa yopiq hujjatlar | Tiklash, shikoyat va saqlash siyosati | Yordam, murojaat, status | Natija va eslatmalar | Mas’ul, qaror va audit | 1–8, yuqori | 5/5 oqim ajratilgan muhitda o‘tadi, P0/P1 yopilgan, yordam mas’uli bor. M3 keyingi navbatda |

### 22.9. Yakuniy xulosa

| Savol | Aniq javob |
|---|---|
| Hozir qanday holatda? | React va Express orqali umumiy buyurtma olish yo‘li yozilgan. Gibrid marketplace, Telegram va lokatsiyali xizmat hali to‘liq emas |
| Nima haqiqatan ishladi? | Ikki typecheck, ikki build, schema validate va 22.2 dagi 10 ta tor brauzer amali |
| Nima interfeys darajasida? | Admin sabab maydoni saqlanmaydi, tafsilotda birinchi offer formasi mavjud bo‘lsa ham ruxsatga mos emas, foydalanuvchilar ro‘yxati cheklangan |
| Nimalar ulanmagan? | Katalog → aniq usta, e’lon → fayl/GPS, yangi hisob → Telegram ID, order hodisalari → bot, admin qarori → tarix |
| Mijoz bugun haqiqiy buyurtma bera oladimi? | Faol kategoriya, ishlayotgan API va DB bo‘lsa oddiy e’lon uchun kod yo‘li bor. Amaliy imkoniyat tasdiqlanmadi |
| Usta haqiqiy buyurtma qabul qila oladimi? | Faol va tasdiqlangan usta taklif beradi, mijoz tanlaydi. Jonli oqim sinovsiz. Bevosita qabul qilish yo‘q |
| Admin boshqara oladimi? | Mavjud admin uchun qisman boshqaruv kodda bor. Haqiqiy kirish sinalmadi, to‘liq userlar va nizolar boshqarilmaydi |
| Mini App mustaqil ishlaydimi? | Web sahifa ko‘zlangan. Telegram shaxsi bilan mustaqil to‘liq ishlashi tasdiqlanmadi, SDK va bog‘lash yetishmaydi |
| Bot avtomatik xabar yuboradimi? | Faqat /start ga javob berish kodi bor. 19 biznes xabari yo‘q |
| Haqiqiy foydalanuvchi sinoviga bo‘ladimi? | Hozir shaxsiy telefon va lokatsiyali ochiq sinov tavsiya etilmaydi. Avval sun’iy foydalanuvchi va ajratilgan muhit |
| Ommaviy ishga tushirishga tayyormi? | Yo‘q. Jiddiy maxfiylik va yaxlitlik xavflari, bevosita buyurtma va Telegram uzilishlari bor |
| Birinchi nima tuzatiladi? | Sinov muhitida U01–U04. Eng avval tanlovgacha koordinata berishni to‘xtatish, tanlangan ustani qayta tekshirish, qaytarish bilan tanlashni muvofiqlashtirish va telefon egasini tasdiqlash |

**Audit yakuni.** Loyiha ichidagi yagona yangi artefakt — ushbu hisobot. Kodni tuzatish, jadvalni o‘zgartirish va jo‘natmalar keyingi topshiriqqa qoldirilgan.
