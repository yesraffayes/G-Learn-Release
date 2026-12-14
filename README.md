# G-Learn — LMS starter

A responsive Next.js + TypeScript learning management system starter. The current build uses demo data and local UI state so it can run before Supabase is configured.

## Included routes

- `/login` — student/admin login UI (demo only)
- `/dashboard` — student overview
- `/courses` and `/courses/[id]` — course catalogue and lesson overview
- `/quiz/[id]` — multiple-choice quiz, score, incorrect question numbers, correct answers, and explanations
- `/performance` — daily / weekly / monthly activity chart and monthly completion table
- `/assignments` — assignment list
- `/admin` — admin overview
- `/admin/materials` — demo material form and upload area
- `/admin/questions` — question bank preview
- `/admin/students` — student directory preview

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Supabase browser client helper is at `src/lib/supabase/client.ts`.

The Supabase client helper is intentionally not used for authentication yet. Before production, implement:
- Supabase Auth sign-in / sign-out and server-side session handling.
- A `profiles` table with a constrained `role` (`admin`, `teacher`, `student`).
- RLS policies for all tables; never trust a role supplied by the browser.
- Tables for courses, sections, lessons, materials, questions, quiz attempts, answers, essay submissions, grades, and assignment deadlines.
- Supabase Storage buckets with access policies for video and document uploads.
- Server-side validation and grading logic. Do not expose answer keys to students before submission.

## Deploy to Vercel

Import the repository into Vercel, add the two Supabase environment variables in Project Settings → Environment Variables, then deploy.

## Important

This is a frontend starter, not a production-ready LMS. Login form currently routes to the student dashboard as a demo; the role selector is visual only. The admin area is accessible by URL for preview and is not protected. Do not use with real student data until authentication, authorization, database persistence, upload handling, and RLS policies are implemented.
