# Pagebloom

A free, editorial-style reading platform and blog by Fateemah. Books, chapters and articles are read directly as web pages; there are no PDF or ebook download flows.

## Stack
- React 19 + TypeScript + Vite
- React Router
- Supabase-ready Postgres content model with Row Level Security
- Responsive custom CSS with light/dark themes

## Run locally
```bash
npm install
npm run dev
```

## Supabase setup
1. Create a dedicated Supabase project for Pagebloom when a free project slot is available.
2. Copy `.env.example` to `.env.local` and add the project's URL and anon key.
3. Apply `supabase/migrations/0001_pagebloom_content.sql`.
4. Publish original books, chapters, topics and articles through a trusted owner workflow. Public RLS policies expose published content only.

The current UI uses original sample content in `src/content.ts`, so the site can be previewed before Supabase is connected. Never put a Supabase service-role key in browser environment variables.

## Before launch
- Replace sample covers and sample copy with final editorial assets.
- Complete and review the Privacy Policy and Terms for the actual analytics, advertising, cookie and contact-form providers.
- Configure a verified contact inbox and contact-form delivery.
- Add AdSense publisher/client identifiers only after approval; reserved ad slots are non-obstructive and prevent layout jumps.
- Add canonical metadata, a sitemap, robots.txt and Open Graph images for the production domain.
