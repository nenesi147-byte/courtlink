# CourtLink

CourtLink helps basketball players find courts and open games in their city, ask to join, and chat with the organizer.

Live site: https://courtlink-e49.pages.dev

## Cities

- **Abuja** and **Lagos** are real. Their courts are real places, with locations from OpenStreetMap contributors (ODbL) and public listings. Cost, hours and surface are marked "not confirmed" until someone checks in person.
- **Harbor City** and **Pine Valley** are sample cities with made up courts and games, so the site never looks empty. They are labelled "sample", listed last, and nobody can post or join games there.

## What works now (milestones 1 to 5)

- Accounts: sign up, log in, log out, your profile and edit profile
- Age rules enforced by the database: 13 and over only; under 18s get a teen account that stays locked until a parent approves, see only games open to 13 and over, and show a first name and positions only
- A private home area that sets your default search
- Explore: choose a city and one or more areas, then filter games or courts
- A map for each city. Real cities show street names; sample cities hide them
- Create a game in a real city, and cancel your own games
- Request to join a game with an optional note. Organizers accept or decline, and accepting fills a spot
- Players can cancel a request, or give up their spot so someone else can play
- Inbox: one private chat per game and player, started by the player. New messages show within a few seconds, with an unread badge
- Teen protections in chats: teens can ask to join games open to 13 and over, but private chats between teens and adults are turned off
- Spam limits: 20 join requests and 15 new chats a day, 15 messages a minute and 300 a day
- Share a game: a Share button on game pages (the phone's share menu, WhatsApp, or copy the link). Shared links show a preview with only the game's details, made by a small Cloudflare Pages function in `functions/games/[id].js`. Joining still goes through the usual age and safety checks
- Edit a court you added: same form and checks as adding; the photo can be replaced or removed
- Block players from their profile or a chat. Neither of you can message the other or ask to join the other's games; waiting requests between you are closed; their games are hidden from you. Unblock in Settings
- Change your password (asks for the current one first)
- Delete your account (asks for your password and the word DELETE): upcoming games you organize are cancelled, spots you held open up, and your profile, requests and chats are removed
- Notifications on phones and browsers, even when CourtLink is closed: new messages, join requests, answers and cancelled games, each with an on and off switch. A Supabase Edge Function (`send-push`) delivers them; its keys are made on the server and kept in the database vault. On iPhone, CourtLink must be added to the Home Screen first
- Add a court: any adult can add a court in a real city. Pick the spot by tapping the map, pasting a Google Maps link or coordinates, or using your location while at the court. Add the details, an optional photo (shrunk in the browser, with hidden photo details removed) and an optional contact email that only signed-in adults see. Up to 5 courts a day; the person who added a court can remove it until a game is posted there
- Phone and desktop layouts, light and dark mode

## What comes next

| Milestone | What it adds |
| --- | --- |
| 6 | Report, the admin review screen, parent approval for teens |
| 7 | Password reset by email, and let court managers claim their court |

## How the database protects people

Join requests, chats and messages can't be written directly. Every change goes through a database function that checks who is asking: only the organizer can accept, only the two people in a chat can read or send in it, and teens never get a private chat with an adult.

## How the website gets online

The code lives on GitHub. Cloudflare Pages watches this repository and rebuilds the website every time the code changes, for free. The settings Cloudflare needs:

- Framework preset: React (Vite)
- Build command: `npm run build`
- Build output directory: `dist`

## Where things are

- `src/pages/`: one file per screen (Explore, Map, Game, Court, Inbox, Chat, Settings)
- `src/components/`: pieces shared by screens (cards, filters, map, layout)
- `src/lib/supabase.js`: the database address and public key
- `src/lib/auth.jsx`, `src/lib/data.jsx` and `src/lib/inbox.jsx`: accounts, courts and games, and your chats
- `src/lib/filters.js`: the rules for search and filters
- `src/styles.css`: colors and layout, including dark mode

## The database

Supabase project `courtlink` (London region). Tables: `cities`, `courts`, `games`, `profiles` (public) and `private_profiles` (owner only). Row level security is on for every table. Sign up rules live in the `private.handle_new_user` trigger. Sample games are moved forward every hour by the `refresh-sample-games` job, so they always sit on today and the next few days.

## For a developer

```sh
npm install
npm run dev     # local preview
npm run build   # production build into dist/
```

Built with React, Vite, React Router and MapLibre GL.
