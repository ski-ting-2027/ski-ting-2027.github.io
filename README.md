# Ski Ting 2027

A private web app for the Saalbach trip, 13 to 20 March 2027. Plain files, no build step: GitHub Pages serves them, Supabase holds the shared data.

## Setting it up

1. Make a **new** Supabase project, separate from anything else. Pick an EU region.
2. Authentication > Sign In / Providers: switch on **Allow anonymous sign-ins**.
3. SQL Editor: paste all of `schema.sql` and run it once.
4. SQL Editor, in a new query: `select set_passcode('your passcode here');` Use at least 8 characters. Never save the passcode in this repository, because the files are public.
5. Project Settings > API: copy the project URL and the publishable (anon) key into `config.js`. Never use the secret or service_role key.
6. Put the files in a new GitHub repository and switch on Pages for the main branch.

With `url` and `key` empty, the app runs as a demo with made-up people.

## Good to know

- Free Supabase projects pause after a week with little activity. Open the app in the days before the trip, or restore it from the dashboard.
- Before 13 March the leaderboard is in practice mode. Practice days are outside the trip dates, so they never count.
- To change the passcode, run step 4 again. People already in stay in.
- To remove someone: `delete from members where name = 'Name';`
- After the trip, delete the Supabase project to delete everyone's data.
- After changing any file, raise the number in `sw.js` (`skiting-1` to `skiting-2`) so phones pick it up.
- Map: © OpenStreetMap contributors. Pistes: OpenSnowMap.
