# UstaTop • 2B.1-bosqich hisoboti

**Sana** 2026-12-29
**Git tayanch nusxasi** `8fd78a6`
**Qamrov** Telegram orqali kirish, telefonni kontakt bilan tasdiqlash, avvalgi hisobni bog‘lash va bitta hisobda mijoz hamda usta rejimlari.

## Natija

Telegram va hisob bilan bog‘liq **34/34** integratsion test, **9/9** ta 2A regressiya testi hamda Chrome brauzeridagi **11 ta holat** o‘tdi. Oldingi 99 ta testdan **92 tasi o‘tdi, 7 tasi xato berdi, 0 tasi bajarilmay qoldi**. 2A hisobotida bu ko‘rsatkich 91/99 edi. O‘zgarish P04 bilan bog‘liq. U04 uchun telefonni tasdiqlash sharti serverda ishlayapti.

2A dagi U01–U03 himoyalari saqlandi. Parallel baholashda profil reytingi hisoblagichi xato qolishi (U28) qayta kuzatildi. Quyida yetti xato alohida keltirilgan. 2B.2 ishlari boshlanmadi.

## Uzilishdan keyin ish qanday davom etdi

Avval `git status --short --untracked-files=all`, `git diff`, indeks va yangi fayllar tarkibi ko‘rib chiqildi. Ish tiklanganda 28 ta Git kuzatayotgan fayl o‘zgargan, yana 13 ta fayl kuzatuvga olinmagan edi. Bu 41 ta yo‘lga oldingi audit va bosqichlarning hisobotlari, sinov vositalari hamda 2A kodi ham kiradi. Faqat 36 ta yo‘lni tanlab olib qolganlarini bekor qilishga asos yo‘q edi. Indeks bo‘sh edi. Eski o‘zgarishlar saqlandi.

- **Bajarilgan qism.** To‘rtinchi migratsiya, webhook, kontakt tekshiruvi, xavfsiz bog‘lash, Mini App kirishi, rejimlar va frontendning asosiy kodi mavjud edi. Oldingi jurnalda Telegram bo‘yicha 28 ta muvaffaqiyatli sinov qayd etilgan.
- **Yarim qolgan qism.** Avvalgi 99 ta test va 2A takrorlari bo‘yicha yakuniy natija tasdiqlanmagan edi. Eski ma’lumotlar sinovi profil va buyurtmani qamragan, yakunlangan buyurtma bilan bog‘liq to‘liq tarixni qamramagan edi.
- **Qo‘shimcha bajarilgan qism.** Eski mijoz va usta, tanlangan taklif, baho va sharh saqlanishi, qayta bog‘lashga urinishlar, parallel rozilik, ikki rejimli ustaning lentasi va taklifi tekshirildi. Brauzer uchun avtomatik sinov qo‘shildi. 768 px da chetga chiqayotgan tugma tuzatildi. Namunaviy sozlamadagi takroriy bot tokeni kaliti bitta bo‘sh kalitga keltirildi.
- **Qayta tekshiruv.** Quyidagi sonlar faqat yakunlangan ishlatishlardan olingan. Avvalgi 28 ta test jami songa qayta qo‘shilmadi.

Tayanch hujjatlar sifatida `USTATOP_FULL_AUDIT.md`, ildizdagi `USTATOP_STAGE_1_TEST_REPORT.md` ko‘rsatgan to‘liq hisobot va `USTATOP_STAGE_2A_REPORT.md` o‘qildi.

## 1. Mavjud tizimdan foydalanish

Express marshrutlari, Zod tekshiruvlari, Prisma tranzaksiyalari, `normalizePhone`, parolni xeshlash va tekshirish, JWT yaratish, refresh tokenni almashtirish, `/auth/me` va `/auth/logout` saqlandi. Frontendda mavjud React Router, `ProtectedRoute`, `RoleGuard`, `AuthContext`, API mijozi, `AppLayout`, `Button`, `Input` va `Card` ishlatildi. 2A ning aloqa ma’lumotlarini yashirish yordamchisi hamda buyurtma satrini qulflash tartibi saqlandi. Yangi paket o‘rnatilmadi.

## 2. Fayllar

Quyidagi ro‘yxat uzilishdan oldingi 2B.1 ishlarini ham o‘z ichiga oladi. Gitda kuzatilmagan oldingi bosqich fayllari alohida ko‘rsatilgan.

### 2B.1 uchun yaratilgan fayllar

| Fayl | Vazifasi |
|---|---|
| `back/prisma/migrations/20261228000000_telegram_identity/migration.sql` | Ma’lumotni saqlab, sxemani kengaytirish |
| `back/src/services/telegram.service.ts` | Bot xabari, kontakt, hisob yaratish, bog‘lashni boshlash, takrorlarni ajratish |
| `front/src/services/telegram.ts` | SDK yuklash, initData va bot havolasi |
| `front/src/components/auth/AccountEntry.tsx` | Tasdiq, rozilik, rejim, kutish va xato ekranlari |
| `tests/stage2b/telegram.cjs` | Migratsiya va 2B.1 integratsion sinovlari |
| `tests/stage2b/browser.cjs` | Faqat test serverida imzolangan sun’iy SDK va hisoblar |
| `tests/stage2b/screens.cjs` | Chrome yoki Edge orqali ekranlar va bazadagi yakuniy holatni tekshirish |
| `USTATOP_STAGE_2B_1_REPORT.md` | Ushbu hisobot |

### O‘zgartirilgan fayllar

| Katalog | Fayllar |
|---|---|
| `back/` | `.env.example`, `prisma/schema.prisma` |
| `back/src/` | `config/env.ts`, `controllers/auth.controller.ts`, `middlewares/auth.middleware.ts`, `types/express.d.ts`, `utils/telegram.ts`, `validators/auth.validator.ts` |
| `back/src/routes/` | `auth.routes.ts`, `order.routes.ts`, `telegram.routes.ts` |
| `back/src/services/` | `auth.service.ts`, `user.service.ts`, `order.service.ts`, `offer.service.ts`, `review.service.ts` |
| `front/` | `.env.example` |
| `front/src/` | `App.tsx`, `components/auth/RoleGuard.tsx`, `components/layout/AppLayout.tsx`, `context/AuthContext.tsx`, `services/api.ts`, `types/index.ts`, `vite-env.d.ts` |
| `front/src/pages/` | `LoginPage.tsx`, `RegisterPage.tsx`, `MasterDashboardPage.tsx`, `OrderDetailPage.tsx` |
| `tests/stage1/` | `run.cjs`, `suite.cjs` (avvaldan Git kuzatuviga olinmagan) |

`back/src/utils/orderContact.ts`, `tests/stage2a/regression.cjs` va uchta oldingi hisobot avvaldan mavjud edi. Ular 2B.1 da qayta yozilmadi. Ayrim xizmat fayllarining Git farqida 2A ishlari ham bor. Mavjud haqiqiy `.env` fayllari almashtirilmadi. Gitda commit va push bajarilmadi.

## 3. PostgreSQL va to‘rtinchi migratsiya

`20261228000000_telegram_identity` tranzaksiya ichida ishlaydi. Oldingi uchta migratsiya saqlandi.

| Obyekt | O‘zgarish |
|---|---|
| `users.preferred_mode` | Ixtiyoriy `AccountMode` qiymati. CLIENT yoki MASTER. Eski hisoblarda dastlab bo‘sh |
| `users.phone_verified_at` va `phone_verification_method` | Tasdiqlash vaqti va `TELEGRAM_CONTACT` usuli. Eski hisoblar avtomatik tasdiqlanmadi |
| `phone_verification_complete` | Ikkala maydon birga bo‘sh yoki birga to‘ldiriladi. Tasdiqlangan yozuvda Telegram ID bo‘lishi va rol ADMIN bo‘lmasligi shart |
| `telegram_links` | Telegram ID bo‘yicha bitta vaqtinchalik yozuv. Foydalanuvchi ID si, telefon va amal qilish muddati. Muddati uchun indeks mavjud |
| `telegram_updates` | Takror yuborilgan hodisalarni ajratish uchun yagona `update_id` va vaqt |

`users.phone`, `users.telegram_id` hamda `master_profiles.user_id` uchun mavjud yagonalik cheklovlari saqlandi. Oldingi foydalanuvchi, usta, buyurtma, taklif yoki sharh yozuvlarini o‘chiradigan SQL qo‘shilmadi.

**Amaliy sinov.** Bitta yangi klasterda avval uchta migratsiya qo‘llandi. Faqat vaqtinchalik nusxada to‘rtinchi migratsiya shu paytgacha alohida saqlandi. Uch migratsiyali sxemaga eski mijoz va APPROVED usta, usta profili, kategoriya, ikkita buyurtma, ulardan biriga tanlangan ACCEPTED taklif va 4 ballik sharh kiritildi. Profil reytingi 4, baholar soni 1 edi. So‘ng to‘rtinchi migratsiya qo‘llandi.

B00, B06, B27 va B28 tekshiruvlarida eski ID lar, usta tasdig‘i, buyurtma bilan bog‘lanishlar, tanlangan taklif, sharh va reyting saqlandi. Bog‘langach, usta parolining xeshi o‘zgarmadi. Ikkala eski hisobga ham web paroli orqali kirildi. Bog‘langan eski mijoz yangi buyurtma yaratdi, eski usta shu buyurtmaga taklif yubordi. Boshqa sinovlarda bo‘sh klasterga to‘rtta migratsiya ketma-ket qo‘llandi. Haqiqiy mijoz ma’lumotlaridan nusxa olinmadi.

## 4. Bot, telefon va Mini App orqali kirish

1. `POST /api/telegram/webhook` sozlamalar mavjudligini, maxfiy sarlavhani, shaxsiy chatni, jo‘natuvchi va chat ID lari mosligini, vaqtni va xabar boshqa chatdan uzatilmaganini tekshiradi. Noto‘g‘ri maxfiy sarlavha 403, kerakli sozlama yo‘qligi 503 qaytaradi. Mos kelmaydigan xabarlar hisob yaratmaydi.
2. Yangi foydalanuvchi `/start` bosganda so‘ralgan salomlashuv va **📱 Telefon raqamimni ulashish** tugmasi chiqadi. Tugma `request_contact` ishlatadi. Avval tasdiqlangan hisobga ilovani ochish tugmasi beriladi.
3. Kontaktning `user_id` qiymati `from.id` ga teng bo‘lishi kerak. Matn sifatida yozilgan raqam, egasi noma’lum va boshqa shaxsga tegishli kontakt qabul qilinmaydi. Raqam xalqaro ko‘rinishga keltiriladi. Yangi raqam uchun bitta CLIENT yaratiladi. Telegram ID satr ko‘rinishida, tasdiq vaqti va usuli bilan saqlanadi. Web paroli ustuni uchun tasodifiy maxfiy qiymatning xeshi yoziladi. Telegram foydalanuvchisidan parol so‘ralmaydi.
4. Bir xil `update_id` bo‘yicha yozuv va hisob o‘zgarishi bitta tranzaksiyada bajariladi. Takroriy hodisa yana hisob yaratmaydi. Telegramga javob tranzaksiyadan keyin yuboriladi.
5. Mini App ochilganda frontend SDK orqali `ready()` ni chaqirib, `initData` ni `POST /api/auth/telegram` ga yuboradi. Server HMAC-SHA256 imzosini, takroriy maydonlarni, musbat butun Telegram ID va `auth_date` ni tekshiradi. Amal qilish muddati 10 daqiqa, oldinga soat farqi uchun 30 soniyagacha ruxsat berilgan. `initDataUnsafe` asosida huquq berilmaydi.
6. Avvalgi brauzer tokenlari yangi Telegram shaxsini almashtirib qo‘ymasligi uchun Mini App ishga tushganda tozalanadi. Faol, tasdiqlangan, oddiy hisobga JWT va refresh token beriladi. Tasdiq bo‘lmasa botga qaytish, bog‘lash kutilayotgan bo‘lsa rozilik, nofaol hisobda cheklov, xatoda qayta urinish ekrani chiqadi.

**U04 bo‘yicha xulosa.** Kontakt Telegram hisobiga bog‘langan telefonni tasdiqlaydi. Joriy SIM-kartaga egalik mustaqil tekshirilmaydi. SMS OTP qo‘shilmadi. Web orqali tasdiqsiz ro‘yxatdan o‘tish va kirish saqlangan. Tasdiqqacha server yangi e’lon va narx taklifiga `403 PHONE_NOT_VERIFIED` qaytaradi. P04 va B20 bazada yangi yozuv qolmaganini ham tekshirdi. B25 da frontenddan yuborilgan soxta tasdiq maydonlari va muddati o‘tgan bog‘lash yozuvi huquq bermadi. U04 shu bosqich uchun belgilangan Telegram tasdig‘i doirasida yopildi.

## 5. Avvalgi hisobni bog‘lash

Telefon mos kelganda hisob darhol qayta biriktirilmaydi. Bot 10 daqiqalik yozuv yaratadi. Mini App `TELEGRAM_LINK_REQUIRED` javobidan so‘ng eski web parolini va alohida rozilik belgisini so‘raydi. `POST /api/auth/telegram/link` imzolangan Telegram shaxsini, muddatni, parolni va `consent=true` shartini tekshiradi.

Tranzaksiya vaqtinchalik yozuvni bir marta ishlatadi va foydalanuvchining ayni vaqtdagi ID si, telefoni, parol xeshi, faolligi, roli va Telegram bog‘lanishini tekshiradi. Shart bajarilmasa o‘zgarishlar bekor qilinadi. Boshqa hisobga bog‘langan Telegram ID yoki boshqa Telegram ID ga bog‘langan telefon ko‘chirilmaydi. ADMIN uchun bu yo‘l yopiq. Eski parolsiz avtomatik tiklash yoki raqamni boshqa hisobga majburan o‘tkazish mexanizmi yo‘q.

## 6. Ikkita rejim va server ruxsatlari

`User.role` saqlanadi. `preferredMode` ekranda qaysi bo‘limni ko‘rsatishni belgilaydi. Web ro‘yxatdan o‘tishda tanlov shaklning o‘zida bor. Telegram orqali yaratilgan yoki rejimi bo‘sh eski hisobda birinchi kirishda **Mijozman** va **Ustaman** tanlovi chiqadi. Kabinetdagi tugmalar `POST /api/auth/mode` orqali chiqmasdan rejimni almashtiradi. MASTER tanlanganda foydalanuvchi satri tranzaksiyada yangilanadi, profil mavjud bo‘lmasa `upsert` orqali PENDING yaratiladi. Kategoriyasiz usta profilni to‘ldirishga, qolganlari kabinetga yo‘naltiriladi.

Server har himoyalangan so‘rovda JWT egasini bazadan topib, haqiqiy rol, faollik, tasdiq va profil holatini oladi.

| Holat | Amaldagi ruxsat |
|---|---|
| Faol oddiy hisob | Mijoz sifatida foydalanadi. E’lon uchun tasdiqlangan telefon talab qilinadi |
| PENDING yoki REJECTED | Mijoz bo‘lib ishlashi va profilni to‘ldirishi mumkin. Usta lentasi va taklif yopiq |
| APPROVED | Lenta ochiq. Telefon tasdiqlangach boshqa mijozga taklif yubora oladi |
| BLOCKED profil | Usta rejimiga o‘tish, profilga yozish, lenta va taklif yopiq. Mijoz imkoniyati saqlanadi. Oldingi takliflar tarixida mijoz telefoni va aniq koordinatalari yashiriladi |
| Nofaol foydalanuvchi | Ikkala rejim, Telegram orqali kirish, himoyalangan amallar va tokenni yangilash rad etiladi |
| ADMIN | Mavjud web login saqlandi. Oddiy ro‘yxatdan o‘tish, Telegram yoki rejim almashinuvi orqali ADMIN bo‘lish mumkin emas |

Lenta o‘z buyurtmalarini chiqarib tashlaydi. API o‘ziga taklif yuborish, o‘z taklifini tanlash va o‘zini baholashni alohida tekshiradi. Hatto bazada avvaldan o‘ziga bog‘langan noto‘g‘ri taklif bo‘lsa ham tanlash va baholash rad etiladi.

## 7. Sinov muhiti va texnik tekshiruv

Windows muhitida Node.js 22.19.0, npm 10.9.3 va PostgreSQL 18.1 ishlatildi. Har bir buyruq 1-bosqichning `tests/stage1/run.cjs` vositasida o‘z vaqtinchalik klasterini yaratdi.

- `NODE_ENV=test`, `127.0.0.1`, 5432 dan boshqa tasodifiy port, yangi katalog, tasodifiy rol va parol, SCRAM, bo‘sh `ustatop_test` bazasi va alohida upload papkasi ishlatildi.
- Muhit, URL ning to‘liq mosligi, host, port, baza, rol, haqiqiy server katalogi va PostgreSQL jarayoniga tegishli ma’lumotlar tekshirildi. Noto‘g‘ri muhit, host, baza, port va qo‘shimcha URL parametri bilan beshta salbiy tekshiruv o‘tdi. Prisma ulanishi ham alohida tekshirildi.
- Loyiha nusxasiga `.env` fayllari ko‘chirilmadi. Vite uchun yig‘ish rejimi ishlatilganida ham API faqat test serveriga yo‘naltirildi. Botning `sendMessage` so‘rovlari xotiradagi taqlid xizmatiga tushdi. Boshqa tashqi backend so‘rovlari bloklandi.
- Yakunda vaqtinchalik PostgreSQL jarayonlari to‘xtadi va sinov papkalari o‘chirildi. Ish tiklangan paytdagi va yakundagi ikkala `.env`, to‘rtta migratsiya SQL fayli, avvalgi uch hisobot va 2A regressiya faylining SHA-256 qiymatlari mos keldi.
- Production va development bazalariga ulanish yoki yozish bajarilmadi. Bu xulosa sinov ulanishlari va izolyatsiya tekshiruvlariga asoslangan. Boshqa bazalardagi yozuvlarni o‘qib, oldin va keyin solishtirish bajarilmadi.

| Tekshiruv | Natija |
|---|---|
| Backend TypeScript tekshiruvi va yig‘ish | Ikkalasi o‘tdi |
| Frontend TypeScript tekshiruvi va Vite orqali yig‘ish | Ikkalasi o‘tdi |
| Prisma validate | O‘tdi |
| Bo‘sh bazada 4 migratsiya va eski ma’lumotlar bilan 3 → 4 | Ikkalasi o‘tdi |
| Telegram, hisob, migratsiya va ruxsatlar | 34 o‘tdi, 0 xato |
| Asosiy to‘plam | 92 o‘tdi, 7 xato |
| 2A regressiyalari | R01–R09 o‘tdi |
| Brauzer | 11 holat, har biri 5 kenglikda. Yakuniy baza tekshiruvlari o‘tdi |

## 8. Telegram va ikki rejim bo‘yicha testlar

Ushbu jadvaldagi har bir ID muvaffaqiyatli yakunlandi. HTTP so‘rovlari yig‘ilgan haqiqiy backendga yuborildi va haqiqiy test PostgreSQL bazasi ishlatildi. Telegram platformasi sun’iy ma’lumotlar bilan almashtirildi.

| ID | Tekshirilgan natija |
|---|---|
| B00 | 3 → 4 migratsiyada eski profil, buyurtma, sharh va reyting saqlandi |
| B01 | Yangi foydalanuvchi uchun /start kontakt tugmasini yubordi, hali hisob yaratilmadi |
| B02 | O‘z kontakti normalizatsiya qilindi va tasdiqlangan CLIENT yaratildi |
| B03 | Begona yoki egasi ko‘rsatilmagan kontakt va matn bilan yozilgan raqam rad etildi |
| B04 | Takroriy Telegram ID hisob yaratmadi va raqam almashtirmadi |
| B05 | Boshqa Telegram ID band telefonni egallay olmadi |
| B06 | Eski parol va rozilik bilan bir marta bog‘landi. Noto‘g‘ri parol, boshqa shaxs va qayta foydalanish rad etildi |
| B07 | Buzilgan imzo va takroriy parametr rad etildi |
| B08 | Eskirgan yoki kelajakdagi vaqt rad etildi |
| B09 | Parolsiz kirish, refresh token almashinuvi, /auth/me va bog‘langan hisobga qayta kirish ishladi |
| B10 | CLIENT rejimi va eski ustaning mijoz sifatida e’lon yaratishi ishladi |
| B11 | MASTER tanlovida PENDING profil yaratildi va o‘qildi |
| B12 | Uchta parallel so‘rovda bitta MasterProfile qoldi |
| B13 | PENDING usta mijoz bo‘lib ishladi |
| B14 | Tasdiqlanmagan usta lenta va taklifga ruxsat olmadi |
| B15 | O‘z e’loniga taklif rad etildi |
| B16 | O‘ziga sharh yozish rad etildi |
| B17 | BLOCKED profil bilan usta amallari yopildi, mijoz sifatida e’lon yaratildi |
| B18 | Nofaol hisobga rejimlar, login, refresh va e’lon yopildi |
| B19 | ADMIN web login ishladi. ADMIN yaratish, Telegramga bog‘lash va rejim berish rad etildi |
| B20 | Tasdiqsiz eski hisobning e’lon va taklif so‘rovlari 403 oldi |
| B21 | Bir xil hodisa ikki marta parallel va yana qayta yuborilganda bitta hisob va bitta bot javobi hosil bo‘ldi |
| B22 | O‘z taklifini tanlash rad etildi, buyurtma OPEN qoldi |
| B23 | REJECTED profil bilan taklif rad etilib, mijoz e’loni qabul qilindi |
| B24 | Noto‘g‘ri webhook siri, guruh, boshqa chat, uzatilgan va eski xabar orqali hisob ochilmadi |
| B25 | Soxta tasdiq maydonlari va eskirgan bog‘lash yozuvi samara bermadi |
| B26 | Tasdiqlangan eski ustaning maqomi saqlandi, o‘z e’loniga taklif rad etildi |
| B27 | Hisob bog‘langach tanlangan taklif, sharh va reyting o‘zgarmadi |
| B28 | Eski mijoz va usta bog‘langach dastlabki ID lar bilan yangi buyurtma va taklif yaratildi |
| B29 | Bog‘langan hisobni boshqa Telegram ID ga o‘tkazish rad etildi |
| B30 | Rejim so‘roviga ADMIN roli qo‘shilganda 400 qaytdi, ortiqcha profil yaratilmadi |
| B31 | Ikki rejimli ustaning lentasida boshqa mijoz e’loni bor, o‘ziniki yo‘q |
| B32 | Asl roli CLIENT bo‘lgan APPROVED usta boshqa mijozga taklif yubordi va tafsilotini o‘qidi |
| B33 | Bitta bog‘lash yozuvi uchun parallel ikkita so‘rovdan bittasi muvaffaqiyatli bo‘ldi, yozuv sarflandi |

## 9. Avvalgi 99 ta test va 2A regressiyalari

| Guruh | O‘tdi | Xato | O‘tgan ID lar |
|---|---:|---:|---|
| Kirish va ruxsatlar | 16 | 1 | A01–A11, A13–A17 |
| Mijoz | 20 | 0 | C01–C20 |
| Usta | 15 | 0 | M01–M15 |
| Admin | 21 | 2 | D01–D07, D10–D23 |
| Integratsiya | 9 | 1 | I01–I09 |
| Telegram | 6 | 0 | T01–T06 |
| Qo‘shimcha | 4 | 3 | X02, X03, X06, X07 |
| Telefon | 1 | 0 | P04 |
| **Jami** | **92** | **7** | **99 tasi bajarildi** |

**Eski ssenariylarga moslashuv.** P04 avval to‘liq yaroqli e’lon bilan tasdiqsiz yozishni tekshiradi. 403 kodi, sabab va bazada yozuv qolmaganligi talab qilinadi. So‘ng boshqa biznes testlari uchun sun’iy hisoblarning tasdiq maydonlari bazada tayyorlanadi. Kontaktning haqiqiy backend yo‘li B01–B06 va B20 da alohida sinaladi. A14 da ustaga mijoz imkoniyatini taqiqlovchi eski talab yangi ikki rejim qoidasiga moslashtirildi. O‘z buyurtmalarini ko‘rishi va ikkita admin yo‘lining rad etilishi tekshirildi. B10 va B28 muvaffaqiyatli yozishni ham tekshiradi.

T03 da tasdiqlangan sun’iy Telegram ID ishlatildi. T05–T06 maxfiy sarlavhali shaxsiy chatda yangi va bog‘langan foydalanuvchiga turli tugmalarni tekshiradi. T04 da buyurtmalar bo‘yicha xabarlar soni 0. A04 da ikkinchi profilni ataylab yaratish urinishida Prisma yagonalik xatosi chiqaradi. Test aynan shu rad javobini kutadi. 2A regressiya fayli va xato berayotgan yetti testning natija talablari saqlandi.

### Xato bergan testlar

| ID | Audit ID | Kutilgan natija | Oxirgi ishga tushirishda olingan natija |
|---|---|---|---|
| A12 | F012 | Chiqishdan so‘ng eski access token 401 oladi | 200 oldi. Refresh token bekor bo‘lishi A11 da o‘tdi |
| D08 | U20 | Admin foydalanuvchilar ro‘yxatini oladi | `GET /admin/users` 404 qaytardi |
| D09 | U19 | Bloklash sababi saqlanadi va qayta ko‘rinadi | Admin javobi, profil va bazada sabab topilmadi |
| X01 | U08 | Muddati o‘tgan e’lon darhol EXPIRED | Rejalashtirilgan tekshiruvgacha OPEN qoldi. X02 da EXPIRED bo‘ldi |
| I10 | U28 | Profildagi son va o‘rtacha qiymat sharhlarga teng | Ikkala javob 201. Bazada 3 ta baho, o‘rtacha 3. Profilda 2 ta, o‘rtacha 4 |
| X04 | U05 | Band usta taklifi 403 oladi | 201 qaytdi |
| X05 | U05 | Boshqa mutaxassislik bo‘yicha taklif 403 oladi | 201 qaytdi |

### U01–U03 va parallel tekshiruvlar

- **I09 / U01.** Lentada, kutilayotgan va tanlanmagan takliflarda aniq GPS qaytmadi. Tanlangan, ruxsatli usta aloqa ma’lumotini oldi.
- **I05 / U02.** Tanlash 200, qaytarib olish 409 oldi. Buyurtma MATCHED va tanlangan bitta taklif bilan qoldi. Teskari tartib ham alohida sinaldi.
- **I06 / U03.** Bloklangan usta tanlovi 409 oldi. Buyurtma OPEN qoldi va telefon yashirildi.
- **R01–R09.** Telefon va koordinatalar, PENDING, REJECTED, BLOCKED, nofaol hisob, tanlash vaqtida admin o‘zgarishi, tanlangandan so‘ng bloklash, yakunlash va bekor qilish tekshirildi. PostgreSQL satr qulfi kutilgan holat ham kuzatildi. 63 ta MATCHED buyurtmadan birortasida tanlangan taklif bilan ACCEPTED holati o‘rtasida nomuvofiqlik topilmadi.
- **20 davra.** I03, I04, I05 ikkala tartibda, I06 va I09 har biri 20/20 o‘tdi. I10 esa 20/20 xato berdi. Oxirgi davrada bazada 43 ta sharh va profilda 42 ta baho qayd etildi. Takrorlar 99 ta test yoki 9 ta regressiyaga qo‘shib sanalmadi.

## 10. Frontend va brauzer natijasi

Chrome alohida vaqtinchalik profil bilan oynasiz ishga tushirildi. Frontendning yig‘ilgan nusxasi, haqiqiy HTTP API va PostgreSQL ishladi. Telegram SDK, imzolangan sinov shaxslari va botning chiquvchi chaqiruvlari sun’iy edi. Brauzerdan tashqi botga o‘tilmadi.

**360, 390, 768, 1024 va 1440 px** kengliklarda 11 ta holat tekshirildi.

| Holatlar | Tekshiruv |
|---|---|
| 1–2 | Telegramdan tashqaridagi web login va ro‘yxatdan o‘tish sahifalari ochildi |
| 3 | Tasdiqlash ekrani ko‘rindi. SDK tayyorligi va kontakt jarayoniga qaytish havolasi tekshirildi |
| 4–5 | Eskirgan initData, qayta urinish va bloklangan hisob holatlari tekshirildi |
| 6–9 | Dastlabki tanlov, mijoz bosh sahifasi, usta profilini to‘ldirish va mijoz rejimiga qaytish ishladi |
| 10–11 | Bog‘lash shakli roziliksiz yuborilmadi. Parol va rozilikdan keyin mijoz sahifasi ochildi |

Birinchi sinovda 768 px da mijoz sahifasidagi tugma ekran chegarasidan chiqdi. Katta navigatsiya 1024 px dan boshlanadigan qilindi. Yakuniy sinovda sahifa gorizontal sig‘imi, ko‘rinadigan tugmalarning yon chegaralari va yangi kirish, tasdiq, bog‘lash hamda rejim tugmalarining kamida 44 px balandligi tekshirildi. Web shakllari ochilishi brauzerda, web login va ro‘yxatdan o‘tishning server natijasi integratsion sinovlarda tekshirildi. Yakunda bazada web hisob bog‘langani va rejimi CLIENT ga qaytgan foydalanuvchida PENDING profil mavjudligi tasdiqlandi. Har bir oraliq piksel va haqiqiy telefon qurilmasi alohida sinalmadi.

## 11. Qayta ishga tushirish

Loyiha ildizida Node.js, ikkala loyihaning mavjud `node_modules` papkalari va PostgreSQL 18 vositalari bilan quyidagi buyruqlar bajariladi. Brauzer tekshiruvi Chrome yoki Edge talab qiladi. Standart PostgreSQL dasturlari boshqa joyda bo‘lsa `STAGE1_PG_BIN`, vaqtinchalik katalog uchun `STAGE1_TEMP` ishlatiladi. Amaldagi baza URL ini berish kerak emas.

```powershell
node tests/stage1/run.cjs --guard-only
node tests/stage1/run.cjs --stage2b
node tests/stage1/run.cjs --stage2a
node tests/stage1/run.cjs --ui --mock-sdk --screens
git diff --check
```

Birinchi buyruq faqat izolyatsiyani tekshirish uchun ixtiyoriy. Xuddi shu himoya to‘liq ishga tushirishlarning har birida bajariladi. `--stage2b` 3 → 4 o‘tishi va 34 ta testni bajaradi. `--stage2a` oldingi 99 ta test, R01–R09 va 20 ta takrorni bajaradi. Uning chiqish kodi **1**, sababi yuqoridagi yetti xato. Yakunda `REGRESSION PASS R09` va `STAGE2A rounds 20 I10 failures 20` olindi. `--stage2b` va `--screens` sinovlarining chiqish kodi **0**. Har bir to‘liq buyruq backend va frontendni tekshiradi, yig‘adi, Prisma sxemasini tekshiradi va vaqtinchalik bazaga migratsiyalarni qo‘llaydi.

Faqat eski 99 ta test uchun `node tests/stage1/run.cjs` yetarli. Mahalliy qo‘lda tekshiruv uchun `node tests/stage1/run.cjs --ui --mock-sdk` ishga tushiriladi. Terminaldagi mahalliy manzilga `/__test/new`, `/__test/verify`, `/__test/link`, `/__test/expired` yoki `/__test/blocked` qo‘shiladi. To‘xtatish uchun terminalda `q` va Enter bosiladi. Bu manzillar faqat sinov serverida mavjud.

## 12. Haqiqiy Telegramda qolgan qo‘lda tekshiruvlar

Haqiqiy bot sozlanmadi, webhook manzili o‘zgartirilmadi va Telegram foydalanuvchilariga xabar yuborilmadi. Haqiqiy integratsiya uchun alohida sinov boti va rozilik bergan sinovchi bilan quyidagilarni tekshirish kerak.

1. Serverda `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, HTTPS manzilli `WEBAPP_URL` va ruxsat etilgan frontend manzilini sozlash. Frontend yig‘ilishida `VITE_API_URL` va `VITE_TELEGRAM_BOT_USERNAME` berish. Bot tokeni faqat serverga tegishli. Webhook siri 16–256 ta lotin harfi, raqam, pastki chiziq yoki chiziqchadan iborat bo‘lishi kerak.
2. Alohida sinov boti uchun [webhook sozlash](https://core.telegram.org/bots/api#setwebhook) paytida manzilni `/api/telegram/webhook` ga, `secret_token` ni server siri bilan bir xil qilib belgilash. Webhook va Mini App uchun HTTPS, domen va CORS mosligini tekshirish.
3. Android, iOS va Desktop ilovalarida shaxsiy chatda /start, [kontakt ulashish tugmasi](https://core.telegram.org/bots/api#keyboardbutton), rad etish, qayta ulashish va botdan ilovaga o‘tishni tekshirish. SDK yuklanishi va Telegram bergan [initData tekshiruvi](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app) haqiqiy platformada hali sinalmagan.
4. Yangi hisobni parolsiz ochish, eski hisobni rozilik va parol bilan bog‘lash, web sahifada qayta tekshirish, qayta kirish, rejim almashtirish va bloklangan hisobni tekshirish. Mini App yopilib qayta ochilganda tanlangan rejim hamda ekrandagi klaviatura bilan tugmalar sig‘ishini ko‘rish.

## 13. Cheklovlar va tavsiyalar

- Bot javobi yuborilmay qolsa hodisa bazada qayd etilgan bo‘ladi. Aynan o‘sha hodisaning takrori yana javob yubormaydi. Foydalanuvchi /start ni qayta yuborishi mumkin. Keyinchalik yetkazib berishni kuzatish va hodisalar tarixini saqlash muddatini belgilash tavsiya etiladi.
- Telefon boshqa Telegram hisobiga biriktirilgan yoki eski parol unutilgan holatlarda avtomatik ko‘chirish yo‘q. Qo‘lda tiklash tartibini alohida kelishish kerak.
- Keyingi ruxsat berilgan ishda avval A12 va U28, so‘ng U05, U08, U19 va U20 uchun mavjud xato berayotgan testlardan foydalanish tavsiya etiladi.
- Ushbu bosqichda yangi moderatsiya, 24–48 soatlik admin tekshiruvi, masofa radiusi, GPS integratsiyasi, buyurtma bildirishnomalari, yuklash tizimi, ichki chat, to‘lov va qolgan mustaqil xatolarga o‘zgartirish kiritilmadi.
