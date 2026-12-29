# UstaTop — 5-bosqich. GPS va 50 km radius

## Amalga oshirildi

- Mijoz «Lokatsiyamni yuborish» orqali Telegram Mini App’da [LocationManager](https://core.telegram.org/bots/webapps#locationmanager), oddiy webda brauzer geolokatsiyasidan foydalanadi. Ruxsat berilmasa yoki GPS ishlamasa, tuman bilan davom etadi. Ustada GPS bo‘lmagan holat uchun mijoz hamon tumanni kiritadi.
- Usta «Bo‘shman»ni bosgach, «Lokatsiyani yangilash» taklif qilinadi. Ruxsat rad etilsa yoki «Bandman» bosilsa, eski koordinatalar tozalanadi. Lokatsiya faqat foydalanuvchi tugmani bosganda bir marta olinadi.
- Lenta, taklif va ochiq e’lon rasmlari uchun `back/src/utils/orderMatching.ts` bir xil qoida qo‘llaydi. Ikki tomonda GPS bo‘lsa, Haversine bo‘yicha 50 km ham kiradi. Bir tomonda GPS bo‘lmasa, xizmat tumanlari harf registri va ortiqcha bo‘shliqlarsiz solishtiriladi. Natijalar saralangach sanaladi va sahifalanadi.
- Usta kartasida masofa 0,1 km gacha yaxlitlanadi. Lenta mijozning GPS va telefonini, ochiq katalog esa ustaning koordinatalarini qaytarmaydi. 8-migratsiya `master_profiles` jadvaliga ikkita ixtiyoriy koordinata ustuni va ularni tekshiruvchi cheklov qo‘shdi.

## Sinovlar

- **12/12 o‘tdi** — 10, 49,9 va 50 km ko‘rindi. 50,1 km bir tumanda ham ko‘rinmadi, taklif 403 va rasm so‘rovi 404 oldi. Boshqa tumandagi 3,5 km masofali e’lon ko‘rindi. GPSsiz mos va mos bo‘lmagan tumanlar, sahifalash, maxfiylik, kategoriya, profil va muddat shartlari tekshirildi.
- **Chrome, 360 va 1440 px** — Telegram va brauzer lokatsiyasi sun’iy koordinatalar bilan sinovdan o‘tdi. Haqiqiy test API va bazada e’lon koordinatalari saqlanishi va ruxsat rad etilgach usta koordinatalari tozalanishi tasdiqlandi.
- Backend va frontend `typecheck` hamda `build`, Prisma validatsiyasi va 7 → 8 migratsiya o‘tdi. Eski sinov profilining tumanlari va tasdig‘i saqlandi. Ajratilgan PostgreSQL 18.1 klasteri to‘xtatildi va vaqtinchalik papka o‘chirildi. Production va development bazalariga ulanilmadi.

Qayta ishga tushirish uchun loyiha ildizida `node tests/stage1/run.cjs --stage5` buyrug‘ini bajaring. Umumiy 99 ta test qayta bajarilmadi. Eski sinovlarda zarur xizmat tumanlari sun’iy profillarga qo‘shildi.

**Chegara** — haqiqiy telefon yoki Telegram WebView qurilmasi tekshirilmadi. Hisoblash qurilma yuborgan nuqtaga tayanadi. Jonli kuzatuv, xarita va bildirishnomalar qo‘shilmadi.
