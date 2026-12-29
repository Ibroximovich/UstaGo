# UstaTop 2B.2 — usta arizasi va moderatsiya

**2026-12-29** · Tayanch hujjat — `USTATOP_STAGE_2B_1_REPORT.md`. Faqat profil, moderatsiya, Telegram va ularga bog‘liq ruxsatlar ko‘rib chiqildi.

## Foydalanuvchi uchun o‘zgarishlar

- Usta rejimi va web ro‘yxatdan o‘tish **DRAFT** yaratadi. Birinchi kirish va profilni tahrirlash bir xil formadan foydalanadi. To‘liqlik yettita maydon bo‘yicha ko‘rsatiladi. Qoralamani qisman saqlash mumkin. **Tasdiqlashga yuborish** tugmasi `POST /api/masters/me/submit` orqali ariza jo‘natadi.
- Server ism va familiya, yuklangan profil rasmi, Telegram tasdig‘i, faol mutaxassislik, aniq kiritilgan 0–70 yil tajriba, xizmat hududi va bio talab qiladi. Mavjud upload xizmati orqali galereyadan tanlash, oldindan ko‘rish, almashtirish va profildan olib tashlash mumkin. Portfolio ixtiyoriy. Pasport, ID karta va selfi talab qilinmaydi.
- Kabinetda holat, ariza vaqti, 24–48 soatlik oraliq, baholar, bajarilgan buyurtmalar va izohlar ko‘rinadi. PENDING davomida profil tahriri yopiq, mijoz rejimi ishlaydi. Admin darhol qaror qabul qilishi mumkin. 48 soat o‘tgach avtomatik tasdiq yo‘q.
- APPROVED dan keyin usta band bo‘ladi. **Bo‘shman** bosilgach taklif berishi mumkin. REJECTED uchun sabab ko‘rinadi va qayta yuborish yangi muddat ochadi. BLOCKED usta taklif bera olmaydi. Admin blokdan chiqarsa PENDING boshlanadi. Faol foydalanuvchi mijoz imkoniyatlarini saqlaydi.
- Tasdiqlangan profilning ismi, rasmi yoki kategoriyalari o‘zgarsa holat DRAFT ga qaytadi. Qayta yuborish uchun foydalanuvchining aniq harakati kerak. Mijoz profilidan ham bu qoidani chetlab o‘tib bo‘lmaydi. Faol MATCHED buyurtma yakunlanguncha muhim o‘zgarishlar kechiktiriladi. Bio, tajriba, hudud, portfolio va bandlikni yangilash qayta moderatsiya talab qilmaydi.
- Raqamni yangilash uchun bog‘langan botga `/phone` yuboriladi. 10 daqiqa ichida shu Telegram foydalanuvchisining yangi kontakti tekshiriladi. Band raqam qabul qilinmaydi. Eski raqam muvaffaqiyatli tasdiqqacha saqlanadi. Profil orqali telefonni bevosita yozish yopiq.

## Baza, admin va xabarlar

5-migratsiya `20261229000000_master_moderation` DRAFT qiymatini qo‘shadi. 2B.1 da usta rejimi o‘zi PENDING yaratgani uchun eski PENDING larni haqiqiy arizadan ajratib bo‘lmaydi. Ularning ma’lumotlari saqlanib, holati DRAFT ga o‘tdi. Eski APPROVED, REJECTED va BLOCKED maqomlari saqlandi. Yuborish vaqti va avval bazaga yozilmagan sabablar to‘qib chiqarilmadi.

- `master_profiles` jadvaliga `submitted_at`, `experience_provided`, `moderation_reason`, `revision` va muddat indeksi qo‘shildi. Tajriba belgisi kiritilmagan qiymatni 0 yildan ajratadi.
- `moderation_decisions` jadvali oldingi va yangi holat, amal, sabab, vaqt, admin va profilni saqlaydi. Panelda oltita filtr, qidiruv, sahifalash, 48 soatdan oshganlar belgisi, profil, portfolio va tarix mavjud. Qoralama navbatga kirmaydi. Qarorlarda tasdiq oynasi, rad etish va bloklashda sabab majburiy. Profil satri qulflanadi. Eskirgan `revision` bilan qaror 409 oladi.
- `moderation_notices` jadvaliga qaror bilan bitta tranzaksiyada xabar yoziladi. Profil, tahrir raqami va hodisa turi yagona. Server 10 soniyada bir navbatni tekshiradi. Yuborish xatosi qayd etiladi, qayta urinish oralig‘i 1 daqiqadan 60 daqiqagacha oshadi. Ariza, qayta ariza, tasdiq, rad, bloklash, blokdan chiqarish va admin eslatmasi qo‘llanadi. Buyurtma va taklif xabarlari qo‘shilmadi.
- Bir xil hodisa va parallel ishchilar tekshirildi. Telegram xabarni qabul qilganidan keyin javob yo‘qolsa yoki jarayon natijani saqlashdan oldin uzilsa, qayta urinishda nusxa kelish xavfi qoladi.

## Tekshiruv

1-bosqichning vaqtinchalik PostgreSQL 18.1 klasteri, `127.0.0.1`, tasodifiy port va rol, bo‘sh `ustatop_test`, alohida yuklash katalogi va Telegram taqlidi ishlatildi. Production va development bazalariga ulanilmadi. Mavjud `.env` fayllari o‘zgarmadi. Haqiqiy foydalanuvchilarga xabar yuborilmadi.

| Sinov | Natija |
|---|---|
| 4 → 5 migratsiya, eski to‘rtta maqom va ma’lumotlar | O‘tdi. Bo‘sh bazada barcha 5 migratsiya ham o‘tdi |
| Backend va frontend typecheck/build, Prisma validate | O‘tdi |
| 2B.2 integratsiyasi | 32/32. Ikki admin bir vaqtda tasdiqlash va rad etish yuborgan 20 davrada bittadan qaror hamda xabar yozildi |
| 2B.1 Telegram va rejimlar | 34/34 |
| Avvalgi 99 ta test, bitta ishga tushirish | 94 o‘tdi, 5 xato, 0 bajarilmagan |
| 2A R01–R09 | 9/9. MATCHED bo‘lgan 63 buyurtmada 0 nomuvofiqlik |
| Brauzer | Chrome, 360/390/768/1024/1440 px, 19 holat o‘tdi. Rasm tanlash, almashtirish, o‘chirish, portfoliosiz yuborish, admin tasdig‘i va bo‘shlikni yoqish haqiqiy API bilan sinaldi |

**V01–V32.** Eski yozuvlar, qoralama, majburiy maydonlar, takroriy ariza, rad va qayta yuborish, bloklash, mijoz rejimi, faol MATCHED himoyasi, izohlar hamda reyting tekshirildi. Sun’iy vaqtda 47-soatda eslatma yo‘q, 49-soatda ikkita parallel tekshiruvdan bir xabar, 50-soatda takror yo‘q. Telegram 503 berganda tasdiq saqlandi, xato qayd etildi va keyingi urinish muvaffaqiyatli bo‘ldi.

**U19 / D09 tuzatildi.** Sabab admin javobi, usta profili va bazada saqlandi. Bandlik qoidasi sabab X04 ham o‘tdi. Taklif yaratish tranzaksiyasiga bandlik va tasdiqni qulflab tekshirish qo‘shilgani uchun parallel tekshiruvlar bajarildi. I03, I04, I05 ikkala tartibda, I06 va I09 har biri 20/20 o‘tdi.

**Qolgan xatolar** — A12 da chiqishdan keyin access token 200 oladi. D08 da admin foydalanuvchilar ro‘yxati 404 oladi. X01 da eskirgan buyurtma rejalashtirilgan tekshiruvgacha OPEN qoladi. X05 da boshqa mutaxassislik taklifi 201 oladi. I10 / U28 parallel baholash 20/20 xato berdi. Oxirgi davrada 43 ta haqiqiy bahoga profilda 42 ta to‘g‘ri keldi. Shu sababli asosiy buyruqning chiqish kodi 1.

**Moslashtirishlar** — A03 va B11 boshlang‘ich DRAFT ni tekshiradi. Sinov ustalari tasdiqlangan telefon, to‘liq ism va haqiqiy test rasmi bilan ariza yuboradi. Qarorga joriy tahrir raqami uzatiladi. Rad etilgach qayta yuborish, blokdan keyin avval blokni yechish, tasdiqdan keyin bo‘shlikni yoqish bajariladi. D09 va X04 ning kutilgan natijalari saqlandi.

```powershell
node tests/stage1/run.cjs --stage2b2
node tests/stage1/run.cjs --stage2a
node tests/stage1/run.cjs --stage2b
node tests/stage1/run.cjs --ui --mock-sdk --screens
```

## Fayllar

**Yaratildi** — `back/prisma/migrations/20261229000000_master_moderation/migration.sql`, `back/src/services/moderation.service.ts`, `back/src/services/moderationNotice.service.ts`, `front/src/components/masters/ApplicationStatus.tsx`, `front/src/components/masters/ModerationCard.tsx`, `tests/stage2b/moderation.cjs`, `USTATOP_STAGE_2B_2_REPORT.md`.

**O‘zgartirildi** — 2B.1 yakunidagi holatga nisbatan quyidagi fayllar.

| Katalog | Fayllar |
|---|---|
| `back/` | `.env.example` |
| `back/prisma/` | `schema.prisma` |
| `back/src/config/` | `env.ts` |
| `back/src/controllers/` | `admin.controller.ts`, `master.controller.ts` |
| `back/src/routes/` | `master.routes.ts`, `telegram.routes.ts` |
| `back/src/` | `server.ts` |
| `back/src/services/` | `admin.service.ts`, `auth.service.ts`, `master.service.ts`, `offer.service.ts`, `order.service.ts`, `telegram.service.ts`, `user.service.ts` |
| `back/src/validators/` | `admin.validator.ts`, `master.validator.ts`, `user.validator.ts` |
| `front/src/components/auth/` | `AccountEntry.tsx` |
| `front/src/components/masters/` | `ImageFilePicker.tsx` |
| `front/src/components/ui/` | `Badge.tsx` |
| `front/src/pages/` | `AdminDashboardPage.tsx`, `ClientProfilePage.tsx`, `MasterDashboardPage.tsx`, `MasterDetailPage.tsx`, `MasterOnboardingPage.tsx`, `MasterProfileEditPage.tsx`, `OrderDetailPage.tsx` |
| `front/src/services/` | `admin.service.ts`, `masters.service.ts` |
| `front/src/types/` | `index.ts` |
| `tests/stage1/` | `run.cjs`, `suite.cjs` |
| `tests/stage2b/` | `screens.cjs`, `telegram.cjs` |

## Haqiqiy Telegramda tekshirish

Alohida sinov botida serverning `TELEGRAM_ADMIN_CHAT_ID`, bot tokeni, webhook siri va HTTPS Mini App manzili sozlanishi kerak. Android va iOS da kontaktni qayta tasdiqlash, galereya, Mini App tugmalari, yettita hodisaning kerakli chatga borishi va uzilishdan keyingi yetkazishni tekshirish qoladi. Yangi paket o‘rnatilmadi. Commit va push bajarilmadi. Keyingi bosqich boshlanmadi.
