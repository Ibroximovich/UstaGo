# UstaTop — 2A-bosqich hisoboti

2026-yil 28-dekabr · U01, U02, U03 · Mahalliy PostgreSQL 18.1

**Uchala xato backend kodida tuzatildi.** I05, I06 va I09 avvalgi tekshiruv shartlari bilan o‘tdi. 99 ta testdan 91 tasi o‘tdi, 8 tasi xato berdi, bajarilmagani yo‘q. Birinchi bosqich bilan ID bo‘yicha solishtirganda faqat shu uchta natija o‘zgardi. Avval o‘tgan 88 ta testning barchasi yana o‘tdi.

[To‘liq audit](USTATOP_FULL_AUDIT.md) va [1-bosqichdagi xulosa](USTATOP_STAGE_1_TEST_REPORT.md) ko‘rib chiqildi. Birinchi bosqichning to‘liq matni xulosada ko‘rsatilgan [D diskidagi nusxadan](file:///D:/USTATOP_STAGE_1_TEST_REPORT.md) o‘qildi.

## Asosiy natijalar

| Muammo | Test | 1-bosqich | 2A natijasi | Holat |
|---|---|---|---|---|
| U01 · F194 | I09 | Aniq GPS lentada, taklif kutilayotganda va rad etilgach qaytdi | Uchala javobda ham telefon va koordinatalar yo‘q. Bazada boshqa usta tanlangan | O‘tdi |
| U02 · F216, F242 | I05 | Tanlash va qaytarish 200/200, MATCHED buyurtmada 0 taklif | 200/409, MATCHED, bitta ACCEPTED taklif, selectedOfferId shu yozuvga teng | O‘tdi |
| U03 · F106, F218, F219 | I06 | Bloklangan profilning eski taklifi 200 bilan tanlandi va telefon ochildi | 409, buyurtma OPEN, tanlangan taklif yo‘q, telefon yopiq | O‘tdi |

## Kodda nima o‘zgardi

### U01 — aniq koordinatalar

[order.service.ts](back/src/services/order.service.ts) ichidagi `getOrdersFeed` endi `locationLat` va `locationLng` qiymatlarini bazadan tanlamaydi va javobga qo‘shmaydi. Tuman ko‘rinadi. `getOrderById` ustaga javob tuzishdan oldin telefon va koordinatalarni umumiy maydonlardan ajratadi. Faqat ruxsat tekshiruvi muvaffaqiyatli bo‘lsa, ularni qaytaradi. Mijozning o‘z buyurtmasi va admin uchun avvalgi ko‘rinish saqlandi.

[orderContact.ts](back/src/utils/orderContact.ts) ikkala servis uchun bitta ruxsat qoidasini belgilaydi. Akkaunt faol, profil APPROVED, buyurtma MATCHED, aynan shu ustaning taklifi ACCEPTED va uning ID qiymati buyurtmadagi selectedOfferId bilan teng bo‘lishi kerak.

| Kim va qaysi holatda | Buyurtma tafsilotida telefon va GPS | Ustaning takliflar tarixida telefon |
|---|---|---|
| Egasi yoki admin | Avvalgi ruxsatlar saqlandi | Tegishli emas |
| Taklif bermagan usta | Tafsilot 403, lentada maxfiy maydonlar yo‘q | Taklif yo‘q |
| Kutilayotgan yoki rad etilgan taklif egasi | Yo‘q | Yo‘q |
| Faol, tasdiqlangan g‘olib, ish davom etmoqda | Ha, e’londa koordinata berilgan bo‘lsa | Ha |
| Keyin bloklangan yoki tasdig‘i rad etilgan profil | Yo‘q | Yo‘q |
| Nofaol akkaunt | 403 | 403 |
| Yakunlangan yoki bekor qilingan buyurtmaning g‘olibi | Yo‘q | Yo‘q |

Tarixga GPS maydonlari qo‘shilmadi. Bloklangan profil o‘zining eski taklifiga oid maxfiy bo‘lmagan tafsilotlarni o‘qishi mumkin. Yangi cheklovlar keyingi API javoblariga tatbiq qilinadi. Bloklashdan oldin foydalanuvchi olgan ma’lumotni qurilmasidan qaytarib olish imkoni yo‘q.

### U02 — tanlov va qaytarish yaxlitligi

Avval qaytarish funksiyasi PENDING holatini o‘qib, keyin faqat ID orqali taklifni o‘chirardi. Orada mijoz taklifni tasdiqlasa, tashqi kalitdagi `SetNull` tanlangan ID ni bo‘sh qoldirardi.

- `confirmMatch` mavjud Prisma tranzaksiyasida buyurtma satrini `FOR UPDATE` bilan qulflaydi.
- [offer.service.ts](back/src/services/offer.service.ts) dagi `withdrawOffer` ham tranzaksiya ichida shu buyurtma satrini `FOR UPDATE` bilan qulflaydi. Parametrli `DELETE ... USING` ichida buyurtma, taklif, egasi, PENDING holati va tanlangan ID tekshiriladi. Faqat bitta qator o‘chirilganda muvaffaqiyat qaytadi. Tanlov o‘tib ketgan bo‘lsa, o‘chirish rad etiladi.
- Tanlov oldin tugasa, taklif qoladi va qaytarish 409 oladi. Qaytarish oldin tugasa, mijoz endi mavjud bo‘lmagan taklif uchun 404 oladi. Buyurtma OPEN qoladi.

Sxema, tashqi kalit va tarixni saqlash tartibi o‘zgartirilmadi. Tuzatish shu ikki amal orasidagi yangi to‘qnashuvni bartaraf etadi. Avvaldan buzilgan yozuvlarni qidirish yoki o‘zgartirish bajarilmadi.

### U03 — ustaning amaldagi ruxsati

`confirmMatch` taklifni qabul qilishdan oldin uning profilini foydalanuvchi bilan bog‘lab, APPROVED va faol akkaunt shartlarini tekshiradi. `FOR SHARE OF mp, u` ikkala satrni tranzaksiya yakunigacha himoyalaydi. Profil yoki akkauntni yangilovchi tranzaksiya allaqachon boshlangan bo‘lsa, tanlov uni kutadi. Bloklash yoki faolsizlantirish kuchga kirgach, tanlov `409 MASTER_NOT_ELIGIBLE` bilan rad etiladi, qolgan takliflar o‘z holatida qoladi.

Tafsilot va `listMyOffers` uchun profil hamda akkaunt holati so‘rovda qayta olinadi. Tanlangandan keyin bloklash ham kontaktni yopadi. Akkaunt faolligi bilan ustaning bandligi alohida tushunchalar. Bandlik va mutaxassislik bo‘yicha taklif yuborish qoidalari U05 doirasida qoldi.

## Yangi regressiya sinovlari

[tests/stage1/suite.cjs](tests/stage1/suite.cjs) oxiriga faqat `--stage2a` uchun qo‘shimcha chaqiruv qo‘shildi. Shu qo‘shimchasiz matnning SHA-256 qiymati dastlabki faylga mos. 99 ta tekshiruv, kutilgan javoblar, I05 dagi haqiqiy qulfni kutish sharti va natija hisobi o‘zgarishsiz qoldi. [tests/stage2a/regression.cjs](tests/stage2a/regression.cjs) quyidagi tekshiruvlarni bajaradi.

| ID | Tekshirilgan shart | Natija |
|---|---|---|
| R01 | Egasi va adminda asl qiymatlar saqlanishi, lentada, kutilayotgan tafsilot va tarixda maxfiy maydonlar bo‘lmasligi | O‘tdi |
| R02 | PENDING va REJECTED profilning eski taklifini tanlamaslik, raqib taklifini ham o‘zgartirmaslik | O‘tdi |
| R03 | Nofaol hisobni tanlamaslik, avvalgi token bilan tafsilot, tarix va lentaga 403 | O‘tdi |
| R04 | Profil bloki yoki akkaunt faolsizlanishi boshqa tranzaksiyada tugashini kutib, tanlovni rad etish | O‘tdi |
| R05 | Haqiqiy g‘olibga kontakt ochilishi, raqibga yopilishi, ACCEPTED va REJECTED takliflarni qaytarish rad etilishi | O‘tdi |
| R06 | Tanlovdan keyin BLOCKED va REJECTED holatlarida tafsilot va tarixdan kontakt yo‘qolishi | O‘tdi |
| R07 | G‘olib akkaunti o‘chirilganda 403, qayta yoqilganda tegishli kontakt ko‘rinishi | O‘tdi |
| R08 | COMPLETED hamda CANCELLED holatlarida oldingi g‘olibga kontakt berilmasligi | O‘tdi |
| R09 | Bazadagi barcha MATCHED yozuvlar uchun bitta ACCEPTED taklif va unga teng tanlangan ID | 63 tadan 63 tasi to‘g‘ri |

Admin API profilni PENDING holatiga qaytarmaydi. R02 uchun bu boshlang‘ich holat bevosita test bazasida tayyorlandi. R04 da qulfni boshqarish uchun alohida test tranzaksiyasi profil yoki akkauntni yangiladi. Tanlov va natijani o‘qish real API orqali bajarildi.

## Parallel so‘rovlar va 20 takror

Asosiy 99 ta testdan keyin 20 ta qo‘shimcha davra bajarildi. Har davrada yangi buyurtmalar yaratildi. Qulfga bog‘liq holatlarda PostgreSQL ichidagi kutish `pg_stat_activity` orqali kuzatildi. Teskari ketma-ketlikda qaytarish avval taklif satrida, keyin tanlov buyurtma satrida kutayotgani tekshirildi. Yakuniy holat HTTP javoblari va bazadagi yozuvlar bilan solishtirildi.

| Ssenariy | O‘tdi | Xato | Har davradagi natija |
|---|---:|---:|---|
| I03, bir vaqtda olti usta | 20 | 0 | 5 ta 201, 1 ta 409, bazada 5 ta taklif |
| I04, ikkita tanlov | 20 | 0 | 200 va 409, bitta g‘olib va 4 rad javobi |
| I05, avval tanlov | 20 | 0 | Tanlov 200, qaytarish 409, g‘olib saqlandi |
| I05 teskari tartibda | 20 | 0 | Qaytarish 200, tanlov 404, OPEN, 0 taklif |
| I06, blokdan keyin eski taklif | 20 | 0 | 409, OPEN va kontakt yopiq |
| I09, begona usta va GPS | 20 | 0 | Lenta, kutilayotgan va rad etilgan holatda maxfiy maydonlar yo‘q |
| I10, ikkita parallel baho | 0 | 20 | U28 saqlanib qoldi. Oxirgi davrada bazada 43, profilda 42 ta baho |

I06 va I09 qo‘shimcha ravishda takrorlangan ruxsat sinovlari. I10 natijalari yashirilmadi va muvaffaqiyatli deb hisoblanmadi. 20 davra umumiy 99 ta test hisobiga qo‘shilmadi. Ushbu sonlar boshqarilgan ssenariylarni ifodalaydi, real yuklama ostida xato yuz berish ehtimolini o‘lchamaydi.

## Eski testlar va qolgan xatolar

| To‘plam | Jami | O‘tdi | Xato | Bajarilmadi |
|---|---:|---:|---:|---:|
| 1-bosqich natijasi | 99 | 88 | 11 | 0 |
| 2A, dastlabki 99 ta test | 99 | 91 | 8 | 0 |
| 2A, kengaytirilgan ishga tushirishdagi o‘sha testlar | 99 | 91 | 8 | 0 |

Ikki ishga tushirishda barcha 99 ID natijalari mos keldi. Qolgan sakkizta xato uchun biznes kodiga tegilmadi.

| ID | Audit | Qolgan muammo |
|---|---|---|
| A12 | F012 | Logout dan keyin oldingi access token 200 olmoqda |
| D08 | U20 | To‘liq foydalanuvchilar ro‘yxati uchun GET /admin/users 404 |
| D09 | U19 | Bloklash sababi qayta o‘qilganda yo‘q |
| X01 | U08 | Muddati tugagan e’lon davriy tekshiruvgacha OPEN |
| I10 | U28 | Parallel bahoda profil jamlamasi haqiqiy yozuvlar soniga mos emas |
| P04 | U04 | Telefon egasi tasdiqlanmaydi |
| X04 | U05 | Band usta taklif yubora oladi |
| X05 | U05 | Boshqa mutaxassislikdagi usta taklif yubora oladi |

## Muhit, texnik tekshiruv va qayta bajarish

1-bosqichdagi [run.cjs](tests/stage1/run.cjs) o‘zgartirilmadi. Har safar yangi vaqtinchalik PostgreSQL klasteri, `127.0.0.1` dagi tasodifiy port, alohida rol, `ustatop_test`, sun’iy foydalanuvchilar va Telegram o‘rinbosari ishlatildi. Beshta noto‘g‘ri konfiguratsiya rad etildi. Prisma ulanishi alohida tekshirildi. Faqat yangi bazaga uchta mavjud migratsiya qo‘llandi. Ikkala ishga tushirishdan keyin test serveri to‘xtadi va vaqtinchalik katalog o‘chirildi.

| Tekshiruv | Natija |
|---|---|
| Backend typecheck va build | O‘tdi |
| Frontend typecheck va build | O‘tdi |
| Prisma validate va 3 ta migratsiya | O‘tdi |
| Test skriptlarining sintaksisi | O‘tdi |
| git diff --check | O‘tdi, Windows qator yakunlari haqida ogohlantirish bor |

Loyiha ildizida quyidagi buyruqlardan foydalaniladi.

```powershell
node tests/stage1/run.cjs
node tests/stage1/run.cjs --stage2a
```

Birinchi buyruq asosiy 99 ta testni, ikkinchisi shu 99 ta test bilan birga R01–R09 va 20 davrani ishga tushiradi. Ikkalasi ham backend, frontend va Prisma tekshiruvlarini bajaradi. Hozirgi chiqish kodi 1. Sababi yuqoridagi 8 ta xato. Kengaytirilgan sinovning tugaganini `MATCHED 63 invalid 0`, `REGRESSION PASS R09` va `STAGE2A rounds 20 I10 failures 20` satrlari tasdiqladi.

Production va development bazalariga ulanilmadi. Ikki `.env`, Prisma sxemasi, uchta SQL migratsiyasi, oldingi ikki loyiha hisoboti va test muhiti skriptining nazorat summalari o‘zgarmadi. Frontend, paketlar va boshqa biznes servislariga o‘zgartirish kiritilmadi. Brauzer sinovi bu bosqichda qayta bajarilmadi. Commit, push va keyingi bosqich ishlari bajarilmadi.
