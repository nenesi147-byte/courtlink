# CourtLink

CourtLink helps basketball players find courts and open games in their city, ask to join, and message other players.

Live site: https://courtlink-e49.pages.dev

## Places

89 countries, with their states (or provinces, regions and so on) and main cities: 1,779 states and 3,041 cities. Players pick a country, then a state, then optionally a city and a neighbourhood. On a computer the choices sit in three columns side by side; on a phone they come one list at a time.

- Country, state and city names, outlines and locations come from [Natural Earth](https://www.naturalearthdata.com), which is in the public domain. `scripts/places/build.py` rebuilds the list.
- A first visit opens on the country that the device's time zone belongs to. No location is asked for.
- A court always has a state; the city is optional. Without a city, its spot must be inside the state.
- Abuja and Lagos also have neighbourhood lists. Elsewhere, players type the neighbourhood, and Explore offers the ones that courts are listed in.
- Courts in Abuja and Lagos come from OpenStreetMap contributors (ODbL), public listings and players. Cost, hours and surface are marked "not confirmed" until someone checks in person.

## What works now

- Accounts: sign up, log in, log out, your profile and edit profile
- Age rules enforced by the database: 13 and over only; under 18s get a teen account that stays locked until a parent approves, see only games open to 13 and over, and show a first name and positions only
- Parent approval for teens: a teen gives a parent's email (not their own) at sign up. Once the teen confirms their own email, CourtLink emails the parent a link to `/parent-approval`, which explains what CourtLink is and what it keeps. The parent approves, which unlocks the account, or declines, which deletes it. The link works once and expires after 7 days. The teen can send it again (at most 5 times a day, 2 minutes apart) or change the parent's email from their profile. Only a scrambled copy of the link's code is stored. The `send-email` Edge Function sends it through the Brevo API and needs the secrets `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`
- A private home place (country, state, and optionally city and neighbourhood) that sets your default search
- Explore: choose a country, state or city and any neighbourhoods, then filter games or courts
- Find a court by name: the Courts list has a search box that looks through every court, whatever place is picked. It matches each word typed against the court's name, area and city, ignoring case, accents and punctuation. Courts whose name starts with the words come first, then courts in the picked place. The words stay in the address (`?name=`), so Back keeps the search
- A map for the chosen place. Maps show "Loading map…" until they've drawn, offer Try again if they're slow (8 seconds) or the map style fails to download, refit when their box changes size, and open already framed on the place's courts so the map isn't downloaded twice. On fast connections that aren't saving data, the map code is fetched while the browser is idle. `public/_headers` lets browsers keep the fingerprinted files in `/assets` for a year
- Create a game and cancel your own games. While you fill in the form, a preview shows the card players will see; on a computer it sits beside the form with the Publish button
- Request to join a game with an optional note. Organizers accept or decline, and accepting fills a spot
- Players can cancel a request, or give up their spot so someone else can play
- Inbox: one private chat per pair of players. Every game two players talk about shows inside their chat (asking about it, join requests, answers, cancellations), named once per run of updates. On a computer the list and the open chat sit side by side; on a phone you see one at a time
- Message anyone by username: New message searches adults by the start of their username (`find_players`), and a profile has a Message button. A first message to someone new is a message request (`send_first_message`): it waits under Requests, the sender can't send more until it's accepted, and deleting it (`answer_chat_request`) hides it from the receiver without telling the sender. Replying accepts it, and asking about a public game goes straight through. Blocking someone clears their waiting request
- Message actions: tap a message for its full date; press and hold on a phone, right click, or point at it and use the ⋯ button for Reply, Copy, Edit, Forward, Select and Delete. Edit your own messages in their first 15 minutes (`edit_message`), marked Edited. Delete for everyone in the first 24 hours, or for yourself any time (`delete_messages`, which hides it in `private.hidden_messages` for you only). Forward up to 10 messages to up to 5 accepted chats (30 messages in total), re-encrypted for each chat and sent with `send_encrypted_many`, marked Forwarded. Select several to copy, forward or delete together. Chats show Today, Yesterday and day lines
- Games in chats: the ball button beside the message box opens a picker of upcoming games (yours first: organizing, in, or asked to join) to share with an optional note. A CourtLink game link pasted in a message gets the same card (the browser finds it and puts the game inside the encrypted message). Cards stay current through Supabase Realtime on `games`: open spots, Full, Cancelled, Started, Finished, and whether you're organizing, in, or waiting. A game's page has Send in a chat (up to 5 chats with a note, through `send_encrypted_many`). Forwarding keeps the game. Other web links open in a new tab; CourtLink links open inside CourtLink
- Photos in chats: the photo button beside the message box adds up to 4 photos, shrunk in the browser first (which also strips hidden details such as location). Each is encrypted in the browser with its own key (which travels inside the encrypted message) and goes to the private `chat-photos` bucket as `<chat>/<sender>/<photo>.bin` (photos from before encryption are `.jpg`); storage rules let you upload only into accepted chats you're in (30 a day, 5 in an account's first day, `photos_left_today`), and open only photos shown in your chats, through links that expire after an hour. Tap a photo for a full screen viewer (arrow keys and Escape on a computer). Photos can't be forwarded. Deleting for everyone removes the files straight away, unless a report is holding them. A daily job (`chat-cleanup`) deletes photos after 90 days (marking the message), old private copies, and uploads that were never sent; deleted chats and accounts take their photos with them. `remove-photos` deletes the files. To move chat photos to Cloudflare R2, change `src/lib/chatPhotos.js` and the `remove-photos` function
- End to end encrypted chats (`src/lib/e2ee.js`, `src/lib/keys.jsx`, `src/components/ChatKeys.jsx`, Web Crypto only). Each adult account gets an ECDH P-256 key pair the first time it opens CourtLink: the public half goes to `user_keys` (`set_public_key`), the private half stays in the browser's IndexedDB. Two people derive the same chat key (ECDH, then HKDF tied to the chat's two user ids); each message gets its own AES-GCM key from the chat key and a random salt, bound to the chat and the sender. The server stores `body` (ciphertext) and `enc` (salt, iv, and both people's key ids), checks the key ids are current (`private.check_enc`; the browser looks again and retries once if someone's key changed) and never sees the words, so previews are opened in the browser and push notifications say "New message". A recovery key (120 bits, shown once in the Inbox) locks a copy of the private key in `private.key_backups` (`save_key_backup`, `get_key_backup`). A new device opens chats with the recovery key, or with a 10 character code shown on it and typed on a signed in device under Settings, Private chats (`start_device_link`, `find_device_link`, `complete_device_link`, `collect_device_link`; the code is a fingerprint of the new device's temporary key, and the private key travels locked to it). Starting fresh makes a new key; older messages can't be opened. Settings can remove the key from a shared browser. Notes sent when asking to join a game and game updates stay plain text. Messages from before encryption stay readable, with a line where encryption starts
- Reports on encrypted chats: the reporter's browser sends the keys of the other person's last 5 messages and the reporter's replies between them (`file_report` with `p_evidence`, up to 10). `private.report_evidence` keeps a copy of those encrypted messages and their photo paths, and Admin review opens them in the browser with those keys only. The daily `chat-cleanup` job deletes evidence 30 days after its report closes. Plain messages from before encryption still keep copies in `private.message_history` (only for removals now) for 30 days unless the chat has an open report
- Live messages: new messages and chat changes arrive straight away through Supabase Realtime on `messages` and `conversations`, which checks the same access rules before sending anything. If that connection drops, an open chat checks for new messages every 4 seconds and the list refreshes every minute, and anything sent while it was down loads when it reconnects
- Welcome message for visitors who aren't logged in (`src/components/Welcome.jsx`, `src/lib/welcome.js`): shown once on arrival, worded for the page (a shared game, a court, or the home page), with Create a free account, Log in and Look around first. It never blocks browsing, and it doesn't show on the login, sign up or legal pages, or to anyone who logged in during the visit. Closing it is remembered until the tab closes (sessionStorage), and on later visits too if the person allowed settings to be remembered. The storage notice waits until it's closed
- Hide strong language: a switch in Settings, under Private chats, off by default and saved on the account (`private_profiles.hide_strong_language`). Swear words and slurs in your own chats (messages, reply quotes, link text, Inbox previews and join request notes) show as asterisks. It runs in the browser after messages are opened (`src/lib/language.js`), checks each word on its own so words like "Scunthorpe" are left alone, catches repeated letters and symbols swapped for letters, and changes nothing for the other person
- Teen protections in chats: teens can ask to join games open to 13 and over, but private chats between teens and adults are turned off
- Spam limits: 20 join requests a day; new chats a day: 3 for accounts under a day old and 10 after that by username, 15 through games; 15 messages a minute and 300 a day
- Share a game: a Share button on game pages (the phone's share menu, WhatsApp, or copy the link). Shared links show a preview with only the game's details, made by a small Cloudflare Pages function in `functions/games/[id].js`. Joining still goes through the usual age and safety checks
- Edit a court you added: same form and checks as adding. Photos aren't part of editing; they're added and removed on the court page
- Court photos: a court can have up to 12 photos. Any adult with an active account can add up to 5 to a court (up to 5 at a time, 20 a day) from its page, and the person who added a photo or an admin can remove it. Photos live in the `court_photos` table (`list_court_photos`, `add_court_photos`, `remove_court_photo`); `courts.photo_path` is kept as the first photo by a trigger. When a photo row is deleted, including when its court is removed, a trigger asks the `remove-photos` edge function to delete the file from storage
- Error log: crashes and failed promises in the browser are sent to `log_client_error` (`src/lib/errorLog.js`), at most 10 a visit, leaving out dropped connections and browser add-ons. The database keeps the error, the page path (nothing after ? or #), a short browser name, whether someone was logged in and the site version, hides anything that looks like an email, counts repeats on one row, takes at most 200 new errors an hour and deletes rows 30 days after they were last seen. A page that crashes shows a short note instead of going blank, and a page left open across a new release reloads once to get the new files. Admins read and clear errors under Review → Errors
- Block players from their profile or a chat. Neither of you can message the other or ask to join the other's games; waiting requests between you are closed; their games are hidden from you. Unblock in Settings
- Change your password (asks for the current one first)
- Forgot password: a reset link by email opens `/reset-password`, where a new password can be set without the old one. The answer never says whether an email has an account
- Email confirmation: the link brings people back to finish their profile; the Check your email screen and the log in page can send it again
- Emails go out through Brevo's free plan (SMTP set in Supabase under Authentication, Emails, SMTP Settings)
- Delete your account (asks for your password and the word DELETE): upcoming games you organize are cancelled, spots you held open up, and your profile, requests and chats are removed
- Notifications on phones and browsers, even when CourtLink is closed: new messages, join requests, answers, cancelled games and game reminders, each with an on and off switch. Reminders: a `pg_cron` job (`game-reminders`) runs `private.send_game_reminders()` every 5 minutes and tells the organizer and accepted players about a game starting in the next 15 to 65 minutes, once per game, with its local start time. Anyone who posted the game or was accepted in the last 30 minutes is skipped. A Supabase Edge Function (`send-push`) delivers them; its keys are made on the server and kept in the database vault. On iPhone, CourtLink must be added to the Home Screen first
- Add a court: any adult can add a court. Pick the spot by tapping the map, pasting a Google Maps link (short share links are read by `functions/api/map-link.js`) or coordinates, or using your location while at the court. Court names can't be links. Add the details, up to 5 optional photos (shrunk in the browser, with hidden photo details removed) and an optional contact email that only signed-in adults see. Up to 5 courts a day; the person who added a court can remove it until a game is posted there
- Terms of use (`/terms`) and a privacy notice (`/privacy`), written in plain text in `src/content/` so they're easy to edit. Updated on 5 December 2026 after a lawyer's review: CourtLink is run by Enesi Nathan and Enesi Samson under Esteem Danesi LTD, and Nigerian law applies
- Agreeing again: `TERMS_VERSION` in `src/lib/site.js` is the date of the current terms. Signed in players whose saved version is older see a window asking them to agree before carrying on (the `accept_terms` database function). Change the date whenever the terms or privacy notice change in a way that matters
- Browser storage notice: on a first visit CourtLink asks before remembering anything beyond the login (light or dark mode, last search). The choice can be changed in Settings
- Launch tools: every court page has a share button. Where the court has a pioneer it's "Invite players to this court", and the link (`/courts/<id>?join=1`) opens the court ready to join. A visitor without an account is brought back to the court after signing up. Shared court and game links show a preview in WhatsApp (`functions/courts/[id].js`, `functions/games/[id].js`). Admins see launch numbers in the review screen's Numbers tab (`admin_stats`): totals now and counts for each of the last 8 weeks
- Google sign-in ("Continue with Google" on the log in and sign up pages). Google gives no date of birth or agreement to the terms, so a new Google account starts without a profile and is sent to `/finish-signup` (name, date of birth, home area, terms, and a parent's email for teens) until it calls `complete_signup`. Teens' parents are emailed straight away. Someone who changes their mind can remove the sign-in there. Email accounts that later use Google with the same address keep their profile. Needs the Google provider turned on in Supabase (Authentication, Sign In / Providers) with a Google Cloud OAuth client whose redirect URI is `https://udgaplnomqetrbbrseht.supabase.co/auth/v1/callback`
- Court pioneers: an adult claims to lead a court (`claim_court`), and an admin approves it in the review screen's Pioneer claims tab, which shows the claimant's email so they can confirm. Players ask to join a court (`ask_to_join_court`); the pioneer approves, declines or removes members, and can cancel any game at their court with a reason that the organizer and players see (`pioneer_cancel_game`). A player belongs to one court at a time, and their name shows as "Name · Court" (`profiles.home_court_id` and `home_court_name`, kept up to date by triggers). Teen members are only named to themselves and the pioneer. Declined players wait 30 days to ask again. Admins can remove a pioneer in the Pioneers tab
- Report a player, game, court or chat from its page. Reports go to the `reports` table through `file_report` (10 a day each), and the support inbox gets an email with no personal details. Admins (listed in `private.admins`; an email in `private.admin_emails` becomes an admin as soon as its account's email is confirmed) review them at `/admin/reports`: suspend or unsuspend a player, cancel a game, see every photo of a reported court and remove any of them, rename a court, remove a chat message, close or dismiss. A suspended player can't post games or courts, ask to join, or send messages
- Contact address `courtlink.support@gmail.com`, set once in `src/lib/site.js` (and in the `send-email` function, so parents can reply). Settings lists it with the rules, terms and privacy notice
- When an account is deleted, games it organized show "Former player" instead of its name
- Phone and desktop layouts. Light or dark is set in Settings under Appearance: Match my device (the default, which follows the phone or computer and changes when it does), Light or Dark
- Usernames: new players pick a username (3 to 20 lower case letters, numbers, full stops or underscores, starting and ending with a letter or number) instead of a display name, and it's the name everyone sees. The sign up and Edit profile boxes check it as you type (`username_check`); the database makes the final check in a trigger on `profiles`. Names that pose as CourtLink or admins are reserved, and a short list of slurs and explicit words is refused. Players who had a name before usernames keep it until they change it; the new one must be a username. A username can change once every 30 days, and a name someone gives up (or a deleted account's name) is held for 14 days. `profiles.username` is filled for usernames and for older names that already worked as one
- Getting around: on phones the top bar is just the logo (and Log in when logged out); the Profile tab is the hub, with bars for Edit profile, Settings and, for admins, Admin review. Computers have an account menu in the top bar with the same places and Log out. Log out itself lives in Settings and the desktop menu
- Add to Home Screen: Profile has an Add to Home Screen bar (Install CourtLink on computers) until CourtLink is installed. Where the browser offers it (Chrome and Edge on Android and computers), it's one tap; on iPhone, and on Android before the browser offers it, a sheet shows the steps. Logged-in players also get a one-time suggestion on Explore, but only when the browser may remember that it was closed. Computers get Install CourtLink in the account menu when the browser allows it. Code: `src/lib/install.js`, `src/components/Install.jsx`
- Offline page: the background helper (`public/sw.js`) now starts on every visit. Pages always come from the network first (with navigation preload, so they aren't slowed down); only when that fails does it show `public/offline.html`, which reloads by itself when the connection returns. Browsers also need this helper before they'll offer one-tap Install

## What comes next

| Milestone | What it adds |
| --- | --- |
| 7 | Soft launch with a few players in Abuja |

## How the database protects people

Join requests, chats and messages can't be written directly. Every change goes through a database function that checks who is asking: only the organizer can accept, only the two people in a chat can read or send in it, a deleted message request disappears for the person who deleted it, and teens never get a private chat or show up in search.

## How the website gets online

The code lives on GitHub. Cloudflare Pages watches this repository and rebuilds the website every time the code changes, for free. The settings Cloudflare needs:

- Framework preset: React (Vite)
- Build command: `npm run build`
- Build output directory: `dist`

## Where things are

- `src/pages/`: one file per screen (Explore, Map, Game, Court, Inbox, Chat, NewChat, Settings)
- `src/components/`: pieces shared by screens (cards, filters, map, layout)
- `src/lib/supabase.js`: the database address and public key
- `src/lib/auth.jsx`, `src/lib/data.jsx` and `src/lib/inbox.jsx`: accounts, courts and games, and your chats
- `src/lib/filters.js`: the rules for search and filters
- `src/styles.css`: colors and layout, including dark mode

## The database

Supabase project `courtlink` (London region). Tables: `countries`, `regions` (states), `cities`, `courts`, `games`, `profiles` (public) and `private_profiles` (owner only). Row level security is on for every table. Sign up rules live in the `private.handle_new_user` trigger. The `keep-awake` job makes a small request every 6 hours so the free project isn't paused for inactivity.

## Backups

Supabase's free plan keeps no backups, so a GitHub Actions job (`.github/workflows/backup.yml`) copies the database every night at 02:23 UTC and keeps the last 30 copies under the repository's Actions tab, in the run for each night. It can also be started by hand there ("Nightly database backup", Run workflow).

- Each copy holds four files: the structure of the `public` and `private` schemas, all their data, the accounts (`auth.users` and `auth.identities`), and a list of scheduled jobs.
- This repository is public, so each copy is locked with the `BACKUP_PASSPHRASE` secret before upload. Without it the file can't be opened, and if it's lost, so are the backups. Keep it in a password manager.
- Not included: court photos (Supabase Storage) and the vault secrets (push notification keys and the webhook secret). After a restore into a new project these are made again.
- GitHub pauses scheduled jobs in a public repository after 60 days without any commits, and emails the owner. Re-enable it from the Actions tab.

To open a copy: download it from the run, then `gpg -d courtlink-backup-DATE.tar.gz.gpg | tar -xz` and type the passphrase. To restore into an empty Supabase project, run the files in order with `psql`: `1-structure.sql`, then `3-accounts.sql`, then `2-data.sql`.

## For a developer

```sh
npm install
npm run dev     # local preview
npm run build   # production build into dist/
```

Built with React, Vite, React Router and MapLibre GL.
