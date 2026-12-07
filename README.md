# Vintage Corner

A small public community website where anyone can post vintage items and talk about them — no accounts needed. Visitors pick a display nickname, share a find (photo, story, category, era, condition), and other visitors can like it and join the discussion in the comments.

**Working title:** "Vintage Corner". It is a plain placeholder name — rename it any time (see below). There is no brand, logo, or invented business behind it.

## Features

- **Home feed** — posts newest first, with photo, title, category, era, nickname, time, like count and comment count.
- **Filters** — by category (Phones, Games, Cars, TV, Clothes, Furniture, Vinyl & Music, Cameras & Electronics, Jewellery & Watches, Toys, Books & Paper, Home Decor, Other), by era (1920s–2000s), plus text search.
- **Post an item** — title, story, category, era, condition (Mint / Good / Fair / For restoration), optional location, required nickname, and a photo (upload, image link, or none).
- **Item pages** — full post with details, a like button, and a discussion thread of comments. Shareable links look like `/post/12`.
- **Safety** — Report buttons on posts and comments (they show up flagged for the owner), basic rate limiting on posting/commenting, and an owner admin view at `/admin.html` to hide or delete posts and comments.
- **Example posts** — 10 clearly-labelled example posts (turntable, film camera, rotary phone, typewriter, boombox, TV stand, Atari 2600, 1967 VW Beetle, 1990s TV set, 1950s dress) so the site never opens empty. Every category the owner asked for — Phones, Games, Cars, TV, Clothes — has at least one example post. Delete them from the admin view whenever you like.
- **Privacy** — no emails or personal data are collected. Only the nickname a visitor types is stored, plus their posts, comments and likes.

## Run it locally

Requirements: **Node.js 22 or newer** (the site uses the built-in `node:sqlite` module, so there is no separate database to install).

```bash
cd vintage-community
npm install
npm start
```

Then open <http://localhost:3000>. The server creates `vintage.db` (the database) on first run and seeds the example posts if the database is empty.

To run on a different port:

```bash
PORT=8080 npm start
```

## File layout

```
vintage-community/
├── server.js          # The whole back end: Express routes, SQLite, uploads, admin
├── package.json       # Dependencies: express + multer only
├── public/
│   ├── index.html     # Home feed, post form, item page
│   ├── app.js         # Front-end logic (fetch + render)
│   ├── style.css      # Bright, colourful, playful retro styling
│   ├── admin.html     # Owner moderation view
│   └── admin.js       # Admin panel logic
├── uploads/           # Uploaded photos + the 6 example-post photos
├── vintage.db         # SQLite database (created on first run; not in git)
└── README.md
```

## Change the site name

Set the `SITE_NAME` environment variable when starting the server:

```bash
SITE_NAME="Retro Treasures" npm start
```

The name in the header, page title and footer updates automatically. (The `<title>` in `public/index.html` still says "Vintage Corner" as a fallback — update that line too if you want it exact.)

## Admin password (owner moderation)

The admin view at `/admin.html` is protected by a password you set with the `ADMIN_PASSWORD` environment variable. **No password is hardcoded anywhere in the code.** If it is not set, admin login is disabled and the server says so on startup.

```bash
ADMIN_PASSWORD="pick-something-long-and-secret" npm start
```

Pick something long and random, and never share it or commit it to git. To change it, stop the server, set the new value, and start again — this also logs out any current admin session.

In the admin view you can:

- See every post and comment, including hidden ones, with their report counts (reported items are highlighted).
- **Hide** a post or comment (removed from public view, can be undone) or **Delete** it permanently (its photo file is deleted too).
- Delete the example posts once real posts arrive.

## Putting it live (going public)

The site is built to deploy as a normal Node.js web service. Going live needs a hosting account — this project does not deploy itself, and nothing here creates an account or pays for anything.

Free-tier options that fit this app (all need an account, and free tiers change — check their current terms):

| Host | Notes |
| --- | --- |
| **Render** (render.com) | Free web-service tier. Connect the folder as a Git repo, set build command `npm install`, start command `npm start`, and add `ADMIN_PASSWORD` (and `SITE_NAME`) as environment variables. |
| **Railway** (railway.app) | Free trial credit, then pay-as-you-go. Same idea: deploy the repo, set the same environment variables. |
| **Fly.io** (fly.io) | Free allowance for small apps. Needs a `fly.toml` and the `fly` command-line tool; slightly more setup. |

Things to know before going live:

- **The database file (`vintage.db`) lives on the server.** On free tiers that restart or redeploy, the file can be wiped — posts would be lost. For a hobby site that is acceptable; for anything serious, add a persistent disk (Render offers one on paid plans) or move the data to a hosted database later.
- **Set `ADMIN_PASSWORD` in the host's dashboard** (environment variables), never in the code.
- **Uploads are stored in `./uploads/`** on the server, so the same persistence note applies to photos.
- **No spam protection beyond rate limiting.** If the site gets popular, expect spam and be ready to moderate from `/admin.html`. A CAPTCHA or login requirement can be added later if needed.
- **A domain name is optional.** The host gives you a free address like `vintage-corner.onrender.com`. A custom domain costs a few dollars a year from a registrar.

## Honest limitations

- This is a small single-server community site, not a big platform: one owner moderates, there are no user accounts, no private messages, and no notifications.
- Anyone on the internet can post once it is live, using any nickname. That is the point of the site — but it means moderation is your job.
- Photos are stored as files on the server (max 5 MB each, JPG/PNG/GIF/WebP only).
- Likes are tracked by IP address, which is approximate: people on the same shared Wi-Fi count as one, and a person's IP can change.
