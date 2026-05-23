# Local Groups Directory

A production-ready full-stack Next.js + Supabase web app where users log in using mobile OTP, filter by exact location, find WhatsApp/Telegram group links, submit their own links, report bad links, and let portal admins manage moderation and location master data.

## Included features

### User-facing

- Mobile number + OTP login through Supabase Auth.
- Demo mode when Supabase is not configured.
- Search and filters for:
  - Keyword
  - Platform: WhatsApp / Telegram
  - Category
  - Group type: general, residential, office, both
  - Country
  - State
  - City
  - Residential area name
  - Office area name
  - Residential society name
  - Office building name
- Location-aware matching where broad city/state groups can still appear inside narrower searches.
- Join buttons for approved groups.
- Server-side join tracking route: `/api/join/[id]`.
- Report bad/broken/spam/wrong-location links.
- Terms and Privacy pages.

### Group-owner workflow

- Any logged-in user can click **Add group**.
- The submitter chooses platform, category, group type, invite link, purpose, rules, and exact location visibility.
- Duplicate invite links are blocked.
- In production, submissions are saved as `pending`.
- Submitters can track their own submissions in **My submissions**.
- Submitters can request a missing country/state/city/area/society/building.

### Admin workflow

Portal admins can:

- Approve/reject group submissions.
- Add moderation notes.
- Review user reports.
- Resolve reports or reject the reported group.
- Add preset location master data directly from the portal.
- Mark missing-location requests as completed/rejected.
- Read join analytics tables.

### Database and security

- Supabase Postgres schema included in `supabase/schema.sql`.
- Row Level Security enabled.
- Normal users cannot make themselves admins.
- Users can submit only their own pending links.
- Users can read approved links and their own pending/rejected links.
- Admins can manage links, reports, and location master data.
- Click analytics use a server-only Supabase service role key and hashed IP values.

## Run locally

```bash
npm install
npm run dev
```

Open:

```bash
http://localhost:3000
```

Without `.env.local`, the app runs in demo mode:

```text
Phone: any number, e.g. +919876543210
OTP: 123456
```

Demo data is stored in browser `localStorage`.

## Supabase production setup

1. Create a Supabase project.
2. Open Supabase SQL Editor.
3. Run the complete SQL file:

```sql
-- paste contents of supabase/schema.sql
```

4. Enable Phone Auth:
   - Supabase Dashboard > Authentication > Providers > Phone
   - Configure a production SMS provider.
5. Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

6. Fill the environment variables:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_PUBLIC_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
ANALYTICS_HASH_SALT=replace-with-a-long-random-secret
```

`SUPABASE_SERVICE_ROLE_KEY` must be server-only. Never expose it in frontend code.

## Make the first portal admin

After logging in once with your real phone number, run:

```sql
update public.profiles
set role = 'portal_admin'
where phone = '+919876543210';
```

Replace the phone number with your own number in international format.

## Deploy to Vercel

1. Push the repository to GitHub.
2. Import it into Vercel.
3. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ANALYTICS_HASH_SALT`
4. Build command:

```bash
npm run build
```

5. Deploy.

## Database tables

- `profiles`
- `countries`
- `states`
- `cities`
- `residential_areas`
- `office_areas`
- `residential_societies`
- `office_buildings`
- `group_links`
- `group_reports`
- `location_requests`
- `group_clicks`

## Operational notes

- Keep moderation enabled for a public directory. Automatic publishing can attract spam and scam links.
- Add your real location master data from the Admin Locations tab or through SQL/imports.
- For high traffic, add external rate limiting at the hosting/CDN layer and consider background jobs for expired-link checks.

## Verified

The project currently passes:

```bash
npm run lint
npm run build
```
