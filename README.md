# خدمة وسائل الإيضاح – كنيسة مار مرقس الرسول بالجيزة

موقع حجز وإدارة أدوات خدمة وسائل الإيضاح (أزياء، ماسكات، خلفيات مسرح، أجهزة…).
A booking & inventory site for the Teaching Aids Ministry of St. Mark the Apostle Church, Giza.

**Free stack:** React + Vite + Tailwind (frontend) · Node.js + Express on Vercel Functions (backend) · Supabase Postgres + Storage (database & photos).

## Who sees what

| | زائر | خادم | أمين خدمة | خدام وسائل الإيضاح (Admin) |
|---|---|---|---|---|
| Browse items & photos | ✅ | ✅ | ✅ | ✅ |
| Prices | ❌ | ❌ | ✅ | ✅ |
| Request (اطلب) | → login | ✅ | ✅ | ✅ |
| Ministry account tab + Excel download | | | ✅ (own ministry) | |
| Item history (سجل الأداة) | | | ✅ | ✅ |
| Add / edit / delete items, Excel upload, returns, payments, users | | | | ✅ |

Prices are removed **on the server** for guests and servants, not just hidden in the page.
Stock is locked atomically in Postgres (`create_order` function), so two people can never book the last unit.

## Project layout

```
api/index.js              Vercel serverless entry (all /api/* routes)
backend/src/app.js        Express API (auth, items, bookings, ledger, admin, Excel import)
backend/sql/schema.sql    Database schema – run once in Supabase SQL editor
shared/text.js            Name normalisation (duplicate check), automatic English names, ministries
frontend/                 React app (Arabic RTL default, English toggle)
scripts/excel_importer/   Command-line Excel/CSV importer with duplicate detection
scripts/migrate_old/      One-time migration of items + photos from the old site
```

## Setup (one time)

1. **Supabase** (free): create a project → *SQL Editor* → paste `backend/sql/schema.sql` → *Run*.
2. **Vercel** (free Hobby): *Add New → Project* → import this GitHub repo → keep the defaults → add these **Environment Variables**, then *Deploy*:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
   | `SUPABASE_SERVICE_KEY` | Supabase → Project Settings → API → `service_role` / secret key |
   | `JWT_SECRET` | any long random text |
   | `ADMIN_PHONES` | your mobile number(s), comma separated – these become admins when they register |

3. Open the site → **دخول / حساب جديد** → register with the admin phone → you get the **لوحة الإدارة** tab.
4. Make coordinators: لوحة الإدارة → المستخدمين → set role to «أمين خدمة» and pick the ministry.

A daily Vercel cron calls `/api/keepalive` so the free Supabase project is never paused for inactivity.

## Adding items from Excel

In the site: **لوحة الإدارة → رفع من Excel → تحميل ملف Excel نموذجي**, fill it in, then upload it together with the photos.
Columns: `اسم الأداة · التصنيف · الكمية · السعر · اسم ملف الصورة (اختياري) · الوصف (اختياري)`.
Names that already exist – even spelled slightly differently (أ/ا، ة/ه، ى/ي، Arabic digits, spaces, case) – are skipped and listed.

Command line alternative:

```bash
cd scripts && npm install
# put SUPABASE_URL and SUPABASE_SERVICE_KEY in a .env file in the project root
node excel_importer/import.js "items.xlsx" "photos-folder" --dry   # report only
node excel_importer/import.js "items.xlsx" "photos-folder"         # import
```

## Local development

```bash
npm install && (cd frontend && npm install)
cp .env.example .env        # fill in the values
npm run dev:api             # http://localhost:5000/api
npm run dev:web             # http://localhost:5173 (proxies /api)
```

## Notes

- Times are always shown in 12-hour Arabic format (صباحاً / ظهراً / مساءً); bookings can be made from tomorrow up to one year ahead.
- Automatic English names use a free built-in word list (`shared/text.js` → `GLOSS`); add words there or edit names in the item form.
- Deleting an item hides it but keeps its booking history.
