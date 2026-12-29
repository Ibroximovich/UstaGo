# UstaTop — 8-bosqich

## Bajarilgan ishlar

- Tanlangan usta ishni tugatganini bildiradi. Birinchi so‘rov vaqti bazada saqlanadi. Buyurtma `MATCHED` holatida qoladi. Mijoz so‘rovsiz ham ishni tasdiqlashi mumkin.
- Mavjud rejalashtiruvchi 24 soatda bir marta eslatadi. 48 soatda e’tiroz, ochiq shikoyat yoki ish to‘xtashi bo‘lmasa, buyurtmani avtomatik yakunlaydi. Vaqt va yakunlash usuli saqlanadi. Avtomatik baho qo‘yilmaydi. Mijoz darhol yoki keyinroq bir marta 1–5 yulduz va izoh qoldira oladi.
- «Ish bajarilmadi» e’tirozni saqlaydi. Ishni davom ettirish ham, ustaning takroriy so‘rovi ham e’tirozni olib tashlamaydi. Barcha ochiq shikoyatlar hal qilingach, e’tiroz bo‘lmasa dastlabki muddat amal qiladi.
- Usta kelmasa yoki ishlay olmasa kontaktlar, GPS va rasmlarga kirish yopiladi. Mijoz tasdiqlagan qayta qidiruvda eski buyurtma bekor qilinadi. Unga bog‘langan yangi `BROADCAST` buyurtmaga tavsif, xizmat, hudud, GPS va rasmlar ko‘chiriladi. Avvalgi tanlangan ustalar chiqarib tashlanadi. Beshta yangi taklif o‘rni, yangi muddat va alohida roziliklar beriladi.
- Mijoz va tanlangan usta o‘z roliga mos shikoyat yuboradi. Har bir tomonning bitta buyurtmada bir vaqtning o‘zida bittadan ochiq shikoyati bo‘lishi mumkin. Admin buyurtma havolasi, tomonlar, sabab, sana va izohni ko‘radi, qarorini izoh bilan saqlaydi. Avtomatik bloklash yo‘q.

## Sinov natijalari

| Tekshiruv | Natija |
|---|---|
| W01–W11, haqiqiy API va PostgreSQL 18.1 | 11 ta o‘tdi, 0 xato |
| 10-migratsiyadan 11-migratsiyaga o‘tish | Eski sinov buyurtmasi saqlandi |
| Sun’iy vaqt va parallel so‘rovlar | 24/48 soat, e’tiroz, shikoyat, bekor qilish va qayta qidiruv o‘tdi |
| Maxfiylik va yangi tarqatish | Avvalgi usta chetlatildi, 5 ta mos ustaga xabar va 5 ta yangi taklif tekshirildi |
| Brauzer, 360 va 1440 piksel | Yakunlash, kechiktirilgan baho, e’tiroz, shikoyat, qayta qidiruv va admin qarori o‘tdi |
| Backend va frontend typecheck/build, Prisma validate | Har biri bir martadan bajarildi va o‘tdi |

Qayta tekshirish uchun loyiha ildizida `node tests/stage1/run.cjs --stage8` buyrug‘ini bajaring. Testlar `tests/stage8/` ichida. Vaqtinchalik klaster to‘xtatildi va papkasi o‘chirildi. Production, development bazalari va mavjud `.env` fayllariga tegilmadi. Yangi paket o‘rnatilmadi.

## Qolgan tekshiruvlar

Maqsadli sinovlarda ochiq qolgan xato yo‘q. Telegram API va Mini App kirishi taqlid qilindi. Haqiqiy Telegram qurilmalarida xabar yetib borishi va tugmalar ochilishi tekshirilmadi. 48 soatlik jarayon sun’iy vaqt bilan sinaldi. Qayta qidiruvda rasmlarning alohida nusxasi saqlanishi qo‘shimcha disk joyi talab qiladi.
