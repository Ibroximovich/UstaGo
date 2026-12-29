# UstaTop — 7-bosqich. Shaxsiy buyurtma

## Nimalar o‘zgardi

- Katalogdan tanlangan usta va uning xizmatlari mavjud e’lon formasida ochiladi. Band usta yoki hudud mos kelmasligi uchun muqobil tanlovlar bor. Umumiy e’lon avtomatik yaratilmaydi.
- 10-migratsiya eski buyurtmalarni `BROADCAST` holida qoldiradi. `DIRECT` so‘rovni faqat tanlangan faol, tasdiqlangan, bo‘sh va hududga mos usta oladi. Lenta, rasm, taklif va Telegram tarqatishida bir xil moslik qoidasi ishlaydi. Mijoz va admin ruxsatlari saqlangan.
- Usta narx taklif qiladi yoki so‘rovni rad etadi. Mijoz taklifni qabul qiladi yoki rad etadi. Telefon va GPS avvalgi rozilik qoidalariga bo‘ysunadi. Shaxsiy so‘rovlar mijoz tarixi, usta kabineti va admin panelida ajratilgan.
- Mavjud navbat 15 daqiqa javobsiz qolgan so‘rovga bitta eslatma yuboradi. **Kutish** buyurtmani o‘z holida qoldiradi. Qidiruv va bekor qilish tugmalari Mini App ichida tasdiqlash oynasini ochadi.
- Umumiy qidiruvga o‘tish va ustani tanlash bir xil buyurtma satrini qulflaydi. O‘tishda ID, rasmlar, ma’lumotlar va avvalgi usta tarixi saqlanadi. Eski taklif rad etiladi. Avvalgi ustaga takroran tarqatilmaydi. Boshqa mos ustalar uchun 5 ta joy ochiladi.

## Sinov natijalari

| Tekshiruv | Natija |
|---|---|
| D01–D13, ajratilgan PostgreSQL 18.1 va Telegram API taqlidi | 13 ta o‘tdi, 0 xato |
| 9-migratsiyadan 10-migratsiyaga o‘tish | Eski sinov buyurtmasi va tavsifi saqlandi |
| Parallel qabul qilish va umumiyga o‘tish | 4 urinishning har birida faqat 1 qaror bajarildi |
| 15 daqiqalik eslatma, sun’iy vaqt | Muddatdan oldin 0 ta, keyin 1 ta xabar |
| Brauzer, 360 va 1440 piksel | Katalog, shaxsiy so‘rov, kutish, taklif, rad etish va umumiy qidiruv o‘tdi |
| Backend va frontend typecheck hamda build, Prisma validate | O‘tdi |

Yopiq ma’lumotlar, begona usta, band va bloklangan profil, o‘ziga so‘rov, kategoriya va hudud, takroriy yuborish, rozilik, eskirgan amallar va oddiy umumiy e’lon ham tekshirildi. Takroriy so‘rov sinovida noyob kalit cheklovi ishladi va API avvalgi buyurtmani qaytardi.

Qayta bajarish uchun loyiha ildizida `node tests/stage1/run.cjs --stage7` buyrug‘ini ishlating. Sinovlar `tests/stage7/` ichida. Yangi paket o‘rnatilmadi. Vaqtinchalik PostgreSQL to‘xtatildi va papkasi o‘chirildi. Production va development bazalariga ulanish bo‘lmadi. Haqiqiy Telegramda xabar yetkazilishi va Mini App tugmalari alohida tekshirilishi kerak.
