# CourtLink

CourtLink helps basketball players find courts and open games in their area. This is a demo: it uses sample data in two made up cities, Harbor City and Pine Valley.

Live site: https://courtlink-e49.pages.dev

## What works now (milestones 1 to 3)

- Accounts: sign up, log in, log out, your profile and edit profile
- Age rules enforced by the database: 13 and over only; under 18s get a teen account that stays locked until a parent approves, see only games open to 13 and over, and show a first name and positions only
- A private home area that sets your default search
- Courts and games load from a free Supabase database

- Phone and desktop layouts
- Light and dark mode, saved on each device
- Explore: choose a city and one or more areas, then filter games or courts
- A map of courts, with free map tiles from OpenFreeMap (no account or key needed)
- Game and court detail pages
- Settings: appearance

## What comes next

| Milestone | What it adds |
| --- | --- |
| 4 | Create a game, request to join, accept or decline |
| 5 | Private chats tied to a game or court, one inbox |
| 6 | Block, report, the admin review screen, teen protections |

## How the website gets online

The code lives on GitHub. Cloudflare Pages watches this repository and rebuilds the website every time the code changes, for free. The settings Cloudflare needs:

- Framework preset: React (Vite)
- Build command: `npm run build`
- Build output directory: `dist`

## Where things are

- `src/pages/`: one file per screen (Explore, Map, Game, Court, Settings)
- `src/components/`: pieces shared by screens (cards, filters, map, layout)
- `src/lib/supabase.js`: the database address and public key
- `src/lib/auth.jsx` and `src/lib/data.jsx`: accounts, and loading courts and games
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
