# League Night

A live scoring app for an eight ball pool league. Anyone with the link can start a night and tap in scores from their phone, with no account. Every phone updates live. You keep teams, players, handicaps and the season locked with a PIN.

Built with React, TypeScript, Tailwind, shadcn/ui components and Supabase. Hosted on Vercel.

## How scoring works

This matches the IBL score sheet.

- **Each game:** the winner gets 10 (7 balls plus 3 for the 8). The loser gets 1 point per ball they made. If the loser sinks the 8 early or scratches on it, the winner still gets 10 and the loser keeps the balls made before that.
- **Each round (4 games):** a team's total is its ball points, plus the handicap difference, plus 3 extra balls for each 8 on the break. Each team's handicap is the four players' handicaps in that round added up (3.0 to 8.0 each). The team with the lower total gets the difference, as in "Cue the Chaos giving up 3.7 balls".
- **Points:** winning a round is worth 2 points. Once all 5 rounds are in, the team with the most total balls for the night gets 3 more. A tie splits the points.
- **Standings** add up points for the season. Total balls break ties.
- **Rounds 1 to 4:** each of the 4 players plays all 4 on the other team once, and the break alternates (away team breaks round 1). **Round 5:** the home team flips a coin on screen and the away team calls heads or tails. The winner of the flip picks which team puts up first, then the teams take turns.
- **Dues:** each player pays a $10 season fee to play in the league, then $3 for each game they play, so a full night is $15 a player and $60 a team. The Dues tab shows each night's dues per player and team, and season totals of what each team owes the league and each player owes their team. A sub pays for the games they played. Payments are marked paid only on the Admin page.
- **Admin:** the Admin tab needs the league PIN. It holds team names and home bars, rosters, player handicaps and the weekly handicap review, the rules, the schedule and deleting nights. Starting a night stays open to everyone from the New night button.
- **Ghosts:** a team short a player picks Ghost in its lineup when starting a night. The other team picks which of the short team's players plays the ghost's game, and can pick a different one each round. In round 5, one of the short team's players plays an extra game. Ghost games use that player's handicap. Those games count in that player's stats, and they pay $3 for each one.
- **Subs:** each round has a **Sub** button. Pick the team, who's coming out and who's going in, then choose the rest of the night or just that round. Subs come only from that team's own roster, and the sub's handicap is used. Games already scored stay with the original player. In round 5, the whole roster shows when putting up a player.
- **Timeouts:** 10 per team per night. Mark them when you score a game, and the sheet shows how many each team has left.
- **Player stats** are kept career-long, with a switch for this season only. They include weeks played, W, L, W%, points for and against, game point %, 10/0 wins, break and runs, 8 on the break and MVP nights.
- **Schedule:** in Admin, pick the first league night and tap Make the schedule. Every team plays every other team twice, once at each home bar. With 13 teams that's 26 weeks with 2 byes each. Add each team's home bar under Edit team. The Schedule tab shows each week, the score once a night is played, and a Start night button on the day.
- **MVP:** at the end of the night, each team picks the other team's MVP under Player summary.

You can change the bonus amounts, timeouts and which team gets the handicap in Admin.

## Setup: about 20 minutes, once

You need three free accounts: Supabase (the database), GitHub (holds the code) and Vercel (makes the live link).

### 1. Create the database (Supabase)

1. Go to https://supabase.com, sign up, and click **New project**. Pick any name and set a database password. You won't need the password for this app. Wait a minute or two while it sets up.
2. In the left menu, open **SQL Editor** and click **New query**.
3. Open `supabase/schema.sql` from this folder in any text editor. Copy all of it and paste it into the query box.
4. **Change the PIN.** Near the very bottom, find `'CHANGE-ME-1234'` and replace it with your own PIN, keeping the quote marks. Use at least 6 digits. This PIN unlocks teams, players and the season.
5. Click **Run**. You should see "Success".
6. Open **Project Settings**, then **API** (or click **Connect** at the top). Copy two things:
   - the **Project URL**, which looks like `https://abcdefgh.supabase.co`
   - the **anon public** key, or the **publishable** key. Never use the `service_role` or secret key.

### 2. Put the code on GitHub

1. Go to https://github.com, sign up, then click **+** and choose **New repository**. Name it `league-night`, leave it Public or Private, and click **Create repository**.
2. On the new repository's page, click **uploading an existing file**.
3. Unzip this project, open the `league-night` folder, select everything inside it, and drag it all onto the page. Include the `src`, `supabase` and `public` folders.
4. Click **Commit changes**.

### 3. Make the live link (Vercel)

This copy of the app already points at your league's Supabase project, so you can skip the environment variables in step 3 unless you set up a different project.


1. Go to https://vercel.com and choose **Continue with GitHub**.
2. Click **Add New**, then **Project**, and import `league-night`.
3. Vercel detects **Vite** on its own. Open **Environment Variables** and add two:
   - Name `VITE_SUPABASE_URL`, value: your Project URL
   - Name `VITE_SUPABASE_ANON_KEY`, value: your anon or publishable key
4. Click **Deploy**. After about a minute you get a live link like `league-night.vercel.app`. Share that with the league.

If you change the environment variables later, open the project's **Deployments** tab and choose **Redeploy**.

### 4. First time in the app

1. Open your link and go to **Admin**.
2. Enter your PIN. The device remembers it until you tap Lock admin.
3. Name the season, then add your teams and players with their handicaps.
4. On the Tonight tab, tap **New night** (or **Start a night**), pick the two teams and four players each, and tap Start night. Everyone with the link can now score.

## Running it on your own computer (optional)

You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env      # then put your Supabase URL and key in .env
npm run dev               # opens at http://localhost:5173
```

You can deploy from your computer too, with `npx vercel` in this folder. Add the same two environment variables when it asks, or in the Vercel dashboard.

## Good to know

- **Security:** anyone with the link can enter or fix scores, start nights, and finish or reopen a night. They can't change teams, players, handicaps or the season, and they can't delete anything without the PIN. Keep the PIN to yourself.
- **Handicap changes** apply to games set up after the change. Nights already started keep the handicaps from when they began.
- **Mistakes:** tap any game to fix it. Every save shows an Undo. A night started by mistake can be deleted in Admin (needs the PIN).
- **Free tier:** Supabase pauses free projects after a week with no use. If the app ever says it can't reach the league, open your Supabase dashboard and click **Restore**. Regular weekly use keeps it awake.

## Project layout

```
supabase/schema.sql      database tables, access rules and league actions
src/lib/scoring.ts       points, handicaps, round results, standings, player stats
src/lib/api.ts           every call the app makes to Supabase
src/hooks/useLeague.ts   loads the league and keeps it live
src/features/            Tonight, round 5, score entry, Standings, Players, start night and Admin (Setup.tsx)
src/components/ui/       shadcn/ui components
```
