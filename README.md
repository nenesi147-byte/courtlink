# CourtLink

CourtLink helps basketball players find courts and open games in their area. This is a demo: it uses sample data in two made up cities, Harbor City and Pine Valley.

## What works now (milestone 1)

- Phone and desktop layouts
- Light and dark mode, saved on each device
- Explore: choose a city and one or more areas, then filter games or courts
- A map of courts, with free map tiles from OpenFreeMap (no account or key needed)
- Game and court detail pages
- Settings: appearance

## What comes next

| Milestone | What it adds |
| --- | --- |
| 2 | The data moves into a free Supabase database |
| 3 | Sign up, log in, profiles, edit profile, settings |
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
- `src/data/sample.js`: the sample cities, courts and games
- `src/lib/filters.js`: the rules for search and filters
- `src/styles.css`: colors and layout, including dark mode

## For a developer

```sh
npm install
npm run dev     # local preview
npm run build   # production build into dist/
```

Built with React, Vite, React Router and MapLibre GL.
