# Red Flag: AML Casefiles

A full-stack dark-noir compliance thriller and AML/KYC training browser game built with **React + Vite + Tailwind CSS**, **Node.js + Express**, and **Supabase (PostgreSQL + Auth)**.

> **Disclaimer:** All customers, companies, watchlists, documents, and transactions in this game are strictly fictional and for educational training purposes only — not legal or regulatory advice.

## Features Implemented
- **Accounts & Guest Mode (`FR-1`–`FR-4`)**: Email/password registration, login, password reset, RBAC (`player`, `moderator`, `administrator`), and local-storage Guest Mode for Level 1.
- **Calibration (`FR-12a`–`FR-12d`, `SP-5`–`SP-9`)**: 10-question Placement Quiz with adaptive timer bands, always-accessible AML Basics primer, and retakable Psychological Decision Profile.
- **Six-Level Thriller (`FR-5`–`FR-12`, `FR-24`–`FR-34`, `SP-1`–`SP-30`)**: End-to-end adaptive cases from Onboarding to STR Filing with procedural case variation, continuous timer with non-failing overtime penalty, hints economy (5 free + purchasable), deferred debrief explanations, bank terminal UI, fictional sanctions screener, interactive evidence board, and original Web Audio tension music with mute/volume controls.
- **Community & Safety (`FR-15`–`FR-20`, `NFR-7`)**: Guided scenario builder with script-injection stripping, PII detection blocking real personal data, direct publishing, reporting with automatic hiding at threshold, and optional display-name credits.
- **Sharing & Privacy (`FR-35`–`FR-37`, `NFR-9`–`NFR-10`)**: Opt-in LinkedIn/social result card (off by default, showing only display name, badge, and level) and full account deletion.
- **Administration (`FR-21`–`FR-23`, `SP-31`, `NFR-15`)**: Moderation queue for reported scenarios, dynamic case creation/retirement without redeploying, user role management, usage stats, and JSON content backup export.

## Prerequisites
- **Node.js 20+** and **npm 10+**
- Optional for production: free-tier accounts on **Supabase**, **Render**, and **Vercel**

## Local Setup (Zero-Config Demo Mode)
Without Supabase credentials, the Express backend runs in `MemoryStore` mode pre-seeded from `supabase/seed/seed_data.json`:

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api`
- Pre-seeded local demo accounts:
  - Admin: `admin@demo.local` / `AdminPass123!`
  - Moderator: `mod@demo.local` / `ModPass123!`

## Running Tests & Production Build
```bash
npm test
npm run build
```

## Supabase Production Setup
1. Create a new Supabase project.
2. In the **SQL Editor**, run [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
3. Copy `server/.env.example` to `server/.env` and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CLIENT_ORIGIN`.
4. Seed levels, official cases, quiz questions, and badges:
   ```bash
   npm run seed --workspace=server
   ```
5. Copy `client/.env.example` to `client/.env` and set `VITE_API_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.

## Deployment (Free Tiers)
- **Backend (Render Web Service):**
  - Root directory: `server`
  - Build command: `npm install`
  - Start command: `npm start`
  - Add env vars from `server/.env.example` (`CLIENT_ORIGIN` set to your Vercel URL).
- **Frontend (Vercel Hobby):**
  - Root directory: project root (uses `vercel.json`)
  - Add env vars from `client/.env.example` (`VITE_API_URL` pointing to `https://<your-render-service>.onrender.com/api`).

## Backups (`NFR-15`)
Sign in as an `administrator`, open **Mod / Admin**, and click **Export Content Backup (JSON)** regularly to save levels, cases, badges, and quiz questions.
