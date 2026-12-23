# Calx

A small, personal calorie and protein tracker. Calx is a static React/TypeScript app hosted on GitHub Pages; Supabase provides sign-in and private, cross-device storage.

## What it does

- Save foods with calories and protein per serving, then drag a food name into the diary or use **Eat** and **Plan**.
- Star frequent foods in **My foods**. Drag the handles to reorder foods or diary entries, or focus a handle and use the up and down arrow keys. The food order is shared with the diary's food picker; favorites do not change that order. Diary order is saved separately for each day and card.
- Adjust servings to preview quantity and nutrition immediately; the change saves when you leave the field. On narrow cards, focus the servings field to see the full quantity and nutrition. Simple numeric serving sizes are multiplied; other descriptions show the calculation. Mark planned food as eaten and set daily goals. Entries retain their original nutrition if a saved food is edited or deleted.
- On mobile, use the Diary navigation shortcut to jump to the food picker and diary. Compact diary rows provide plus and minus controls to adjust servings by one; fractional values can still be entered directly.
- Reset a forgotten password from the sign-in screen, or update your first name in Settings. First names are stored in Supabase user metadata.
- Switch instantly between light and dark mode from the sidebar (or mobile header). Calx defaults to light and saves your preference in that browser.
- Daily progress shows a lavender gradient when eaten food reaches both goals; planned food does not count until marked as eaten.
- See goal progress from January to December on the dashboard, starting in 2027 and advancing to the current year thereafter, including leap day. Purple marks days when both calorie and protein goals were met. The streak counts consecutive local-calendar days on which **both** goals were met by eaten food; yesterday's streak remains active while today is incomplete. Tap a day to open its diary.
- View logged days from the last 365 days in History.
- Get simple suggestions from saved foods based on the remaining goals **after** eaten and planned foods. Suggestions are estimates, not dietary advice.
- Export a JSON copy of all foods, entries, and current goals. Keep the file private; the app does not currently import backups.

History is kept in Supabase until you delete it or remove your project. The history screen shows the last 365 days, while the date picker and backup can access older entries. The calendar and streak use your current goals for all past days, so changing a goal can change past results. Reload on another device to see changes made elsewhere; offline edits are not supported.

## 1. Create your Supabase project

1. Create a project at [supabase.com](https://supabase.com/).
2. In its SQL Editor, run the contents of [`supabase/schema.sql`](supabase/schema.sql) **once**, then run [`supabase/ordering-and-favorites.sql`](supabase/ordering-and-favorites.sql). These create the tables, row-level security policies, and ordering features.
3. In Authentication, enable email/password sign-in. Set the Site URL to your eventual GitHub Pages URL (for example `https://USERNAME.github.io/calx/`) and add that exact URL to the allowed redirect URLs. Calx sends sign-up confirmation and password recovery links back to the current app URL. Confirmation signs in when the link returns a session; recovery opens a form to choose a new password. Use Supabase's confirmation and recovery links in the email templates. If developing locally, also add `http://localhost:5173/` to the allowed redirect URLs or temporarily set the Site URL to it.
4. From the project's API settings, copy the **project URL** and **publishable key** (or legacy `anon` key). These are safe for a browser when the included row-level security policies are enabled. **Never use or commit a `service_role`/secret key.**
5. After creating and confirming your own account, disable new sign-ups in Supabase Authentication if you want to prevent others from creating accounts in your project. Existing users can still sign in.

You are responsible for your Supabase project's security, usage limits, and backups. Supabase service availability and free-plan limits can change.

### Updating an existing Calx project

To enable reordering and favorites, run [`supabase/ordering-and-favorites.sql`](supabase/ordering-and-favorites.sql) in your existing project's SQL Editor, then reload Calx. This adds fields and reorder functions without deleting existing data. Do **not** rerun `schema.sql` on an existing project. Reordering reports an error if list membership changed; reload and try again. If two devices reorder the same unchanged list, the last saved order wins.

## 2. Run locally

Install Node.js 22 or later, then:

```sh
npm ci
cp .env.example .env.local
```

Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`, then:

```sh
npm run dev
```

Open the displayed local URL, create an account, and confirm the email if prompted. Changes to `.env.local` require restarting Vite. `.env.local` is not committed.

## 3. Deploy to GitHub Pages

1. Create a GitHub repository and push this project to its `main` branch.
2. In the repository's **Settings → Secrets and variables → Actions**, add repository secrets named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the same project URL and publishable/anon key. These values are embedded in the public frontend build; the database policies, not secrecy of these values, protect your records.
3. Under **Settings → Pages**, set the source to **GitHub Actions**. The included workflow tests, builds, and deploys on pushes to `main`. It can also be started manually from the Actions tab.
4. Visit `https://USERNAME.github.io/REPOSITORY/`, sign in with the same account on your phone and PC, and bookmark it.

The workflow assumes a project site at `/REPOSITORY/`. For a user/organization site such as `USERNAME.github.io`, change `VITE_BASE_PATH` in `.github/workflows/deploy.yml` to `/`. Update the Supabase Site URL if your final address differs.

On a phone or tablet, use your browser's **Add to Home Screen** option to add Calx with its wordmark icon. Calx offers light and dark icons based on the device appearance when adding the shortcut, though browser support varies. Home-screen shortcuts may not update automatically when the device appearance changes; remove and add the shortcut again in the desired mode if needed. Re-add an existing shortcut after deployment to replace its old icon.

## Maintenance

Run `npm test` for focused calculation tests and `npm run build` for type-checking and a production build. Food entries store nutrition snapshots in `entries`; `foods` is the editable library, and `goals` stores current targets. All three tables are scoped to the signed-in user by Supabase row-level security. The app intentionally uses simple rules rather than sending your food history to an AI service.

Keep the interface calm and functional: use the existing SF Pro/system font stack, neutral surfaces, and restrained lavender accents. Preserve clear focus states, touch-friendly controls, responsive layouts, and reduced-motion support; avoid decorative assets or animation that slow down everyday tracking.
