// Vintage Corner — a small public community site for vintage items.
// Stack: Node.js + Express + node:sqlite (built into Node 24, no native deps).
// Data lives in a single SQLite file (vintage.db). Photos live in ./uploads.
// No accounts: visitors post with a display nickname. The owner moderates
// from /admin.html, protected by the ADMIN_PASSWORD environment variable.

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
// Trust the hosting platform's proxy so req.ip is the real visitor IP
// (matters for likes and rate limiting once the site is live).
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const SITE_NAME = process.env.SITE_NAME || 'Vintage Corner';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || ''; // never hardcode one
const DB_PATH = path.join(__dirname, 'vintage.db');
const UPLOAD_DIR = path.join(__dirname, 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Allowed values (kept in one place so the form and the API agree)
// ---------------------------------------------------------------------------
const CATEGORIES = [
  // The five categories the owner asked for come first, so they sit at the
  // top of the filters and the post form.
  'Phones', 'Games', 'Cars', 'TV', 'Clothes',
  'Furniture', 'Vinyl & Music', 'Cameras & Electronics',
  'Jewellery & Watches', 'Toys', 'Books & Paper', 'Home Decor', 'Other',
];
const ERAS = ['1920s', '1930s', '1940s', '1950s', '1960s', '1970s', '1980s', '1990s', '2000s'];
const CONDITIONS = ['Mint', 'Good', 'Fair', 'For restoration'];

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    story TEXT NOT NULL,
    category TEXT NOT NULL,
    era TEXT NOT NULL,
    condition TEXT NOT NULL,
    location TEXT DEFAULT '',
    nickname TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    image_path TEXT DEFAULT '',
    is_example INTEGER DEFAULT 0,
    hidden INTEGER DEFAULT 0,
    report_count INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id),
    nickname TEXT NOT NULL,
    body TEXT NOT NULL,
    hidden INTEGER DEFAULT 0,
    report_count INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS likes (
    post_id INTEGER NOT NULL,
    ip TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (post_id, ip)
  );
`);

// ---------------------------------------------------------------------------
// Seed data: 10 clearly-marked example posts, only added when the DB is empty.
// Each one is flagged is_example=1 so the site labels it and the owner can
// delete it from the admin view. Photos are real Wikimedia Commons images
// (public domain / freely licensed) saved locally in ./uploads.
// The five categories the owner asked for (Phones, Games, Cars, TV, Clothes)
// each have at least one example post among the seeds.
// ---------------------------------------------------------------------------
function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM posts').get().n;
  if (count > 0) return;
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const seeds = [
    {
      title: "My dad's 1974 turntable, still spinning",
      story: 'This turntable sat in my parents’ living room for as long as I can remember. My dad bought it in 1974 and it has played everything from Motown to Fleetwood Mac. I replaced the belt last year and it sounds as warm as ever. Does anyone else still listen to vinyl on the original gear?',
      category: 'Vinyl & Music', era: '1970s', condition: 'Good',
      location: 'Atlanta, GA', nickname: 'VintageCorner',
      image_path: '/uploads/seed-turntable.jpg', daysAgo: 8,
    },
    {
      title: 'Minolta 16 MG — a spy-sized camera from the 1960s',
      story: 'Found this little Minolta at a flea market for a few dollars. It takes 16mm film and fits in the palm of your hand. The light meter still works! I am hunting for film for it — has anyone here shot with one of these?',
      category: 'Cameras & Electronics', era: '1960s', condition: 'Fair',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-camera.jpg', daysAgo: 6,
    },
    {
      title: 'Grey rotary dial telephone — the sound of patience',
      story: 'You had to wait for the dial to spin all the way back before you could dial the next number. My grandmother had one exactly like this in her hallway. It still rings beautifully. Who else remembers a phone number by heart because of one of these?',
      category: 'Phones', era: '1950s', condition: 'Good',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-telephone.jpg', daysAgo: 5,
    },
    {
      title: 'Typewriter with a story to tell',
      story: 'Every key on this old typewriter still clacks the way it should. I use it for letters now — there is something about the sound and the smell of the ribbon that a laptop will never match. The ribbon is getting faint, so tips on finding a replacement are welcome.',
      category: 'Books & Paper', era: '1960s', condition: 'Fair',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-typewriter.jpg', daysAgo: 4,
    },
    {
      title: 'Sharp GF-999 boombox — the king of the street corner',
      story: 'This beast weighs a ton and eats batteries for breakfast, but nothing beats the sound of a proper 1980s boombox. Twin cassette decks, big speakers, and a handle built for carrying on your shoulder. What was the first tape you ever played on one of these?',
      category: 'Vinyl & Music', era: '1980s', condition: 'Good',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-boombox.jpg', daysAgo: 2,
    },
    {
      title: 'Atari 2600 — the console that started it all',
      story: 'The wood-grain Atari 2600, the "Light Sixer" from 1977. Plug in a cartridge, flip the power switch, and you are playing Space Invaders the way it was meant to be played. Mine still works, though the joystick has seen better days. What was the first game you ever played on one of these?',
      category: 'Games', era: '1970s', condition: 'Fair',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-atari.jpg', daysAgo: 1,
    },
    {
      title: '1967 VW Beetle — the people’s car',
      story: 'This 1967 Beetle has the classic round shape and that unmistakable air-cooled engine sound. It has been lovingly kept on the road for over fifty years. Beetles like this one are getting harder to find in good shape — has anyone here restored one?',
      category: 'Cars', era: '1960s', condition: 'Good',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-beetle.jpg', daysAgo: 3,
    },
    {
      title: '1990s television set — Saturday mornings, the old way',
      story: 'A proper chunky TV from the 1990s, back when changing the channel meant getting up and turning a dial — or hunting for the remote down the side of the sofa. It still fires up and the picture is surprisingly good. Who else grew up watching cartoons on a set like this?',
      category: 'TV', era: '1990s', condition: 'Good',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-tv.jpg', daysAgo: 9,
    },
    {
      title: '1950s vintage dress — timeless style',
      story: 'A beautiful 1950s dress in wonderful condition — the cut, the fabric, the colours, everything about it feels like a different era. Vintage clothing like this was made to last, and it shows. I would love to hear from anyone who collects or wears vintage clothes.',
      category: 'Clothes', era: '1950s', condition: 'Good',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-dress.jpg', daysAgo: 7,
    },
    {
      title: 'Teac record player on a vintage TV stand',
      story: 'Picked up this whole set-up — TV stand and Teac record player — from an estate sale. The stand has that lovely mid-century look and the player just needed a new needle. It is now the centrepiece of my living room. Would love to hear what others have rescued from estate sales.',
      category: 'Home Decor', era: '1970s', condition: 'Good',
      location: '', nickname: 'VintageCorner',
      image_path: '/uploads/seed-teac.jpg', daysAgo: 0,
    },
  ];
  const insert = db.prepare(
    `INSERT INTO posts (title, story, category, era, condition, location, nickname,
       image_url, image_path, is_example, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, 1, ?)`);
  for (const s of seeds) {
    insert.run(s.title, s.story, s.category, s.era, s.condition, s.location,
      s.nickname, s.image_path, now - s.daysAgo * day);
  }
  console.log(`Seeded ${seeds.length} example posts (labelled as examples).`);
}
seedIfEmpty();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.static(path.join(__dirname, 'public')));

// One like / one report-set per IP is enforced by the likes table.
// Rate limiting: simple in-memory buckets, per IP + action.
const buckets = new Map();
function rateLimited(ip, action, max, windowMs) {
  const key = `${ip}:${action}`;
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) return true;
  hits.push(now);
  buckets.set(key, hits);
  return false;
}

function cleanStr(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
function isHttpUrl(v) {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch { return false; }
}
function postWithCounts(row, ip) {
  const likes = db.prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?').get(row.id).n;
  const comments = db.prepare('SELECT COUNT(*) AS n FROM comments WHERE post_id = ? AND hidden = 0').get(row.id).n;
  const liked = ip ? db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND ip = ?').get(row.id, ip) : null;
  return { ...row, like_count: likes, comment_count: comments, liked_by_you: !!liked };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
app.get('/api/config', (req, res) => res.json({ siteName: SITE_NAME }));

// Feed: newest first, with category / era / text-search filters.
app.get('/api/posts', (req, res) => {
  const { category, era, q } = req.query;
  const where = ['hidden = 0'];
  const params = [];
  if (category && CATEGORIES.includes(category)) { where.push('category = ?'); params.push(category); }
  if (era && ERAS.includes(era)) { where.push('era = ?'); params.push(era); }
  if (q && String(q).trim()) {
    where.push('(title LIKE ? OR story LIKE ? OR nickname LIKE ?)');
    const like = `%${String(q).trim()}%`;
    params.push(like, like, like);
  }
  const rows = db.prepare(
    `SELECT * FROM posts WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 200`)
    .all(...params);
  res.json(rows.map((r) => postWithCounts(r, req.ip)));
});

// Single post + its visible comments.
app.get('/api/posts/:id', (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ? AND hidden = 0').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const comments = db.prepare(
    'SELECT * FROM comments WHERE post_id = ? AND hidden = 0 ORDER BY created_at ASC')
    .all(post.id);
  res.json({ post: postWithCounts(post, req.ip), comments });
});

// Photo upload: only real image files, max 5 MB.
const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new Error('Only JPG, PNG, GIF or WebP photos are allowed.'), ok);
  },
});

// Create a post. No account needed — just a nickname.
app.post('/api/posts', upload.single('photo'), (req, res) => {
  if (rateLimited(req.ip, 'post', 5, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many posts — please wait a few minutes and try again.' });
  }
  const b = req.body;
  const title = cleanStr(b.title, 120);
  const story = cleanStr(b.story, 5000);
  const category = cleanStr(b.category, 40);
  const era = cleanStr(b.era, 10);
  const condition = cleanStr(b.condition, 20);
  const location = cleanStr(b.location, 80);
  const nickname = cleanStr(b.nickname, 30);
  const imageUrl = cleanStr(b.image_url, 500);

  // If validation fails after a photo was uploaded, remove the orphan file.
  const dropUpload = () => { if (req.file) { try { fs.unlinkSync(req.file.path); } catch {} } };

  if (!title || !story || !nickname) {
    dropUpload();
    return res.status(400).json({ error: 'Title, story and nickname are all required.' });
  }
  if (!CATEGORIES.includes(category)) { dropUpload(); return res.status(400).json({ error: 'Please pick a category.' }); }
  if (!ERAS.includes(era)) { dropUpload(); return res.status(400).json({ error: 'Please pick an era.' }); }
  if (!CONDITIONS.includes(condition)) { dropUpload(); return res.status(400).json({ error: 'Please pick a condition.' }); }
  if (imageUrl && !isHttpUrl(imageUrl)) { dropUpload(); return res.status(400).json({ error: 'That image link does not look like a valid URL.' }); }

  // Keep the uploaded file's real extension so browsers display it.
  let imagePath = '';
  if (req.file) {
    const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' }[req.file.mimetype] || '';
    const finalName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    fs.renameSync(req.file.path, path.join(UPLOAD_DIR, finalName));
    imagePath = `/uploads/${finalName}`;
  }

  const info = db.prepare(
    `INSERT INTO posts (title, story, category, era, condition, location, nickname,
       image_url, image_path, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(title, story, category, era, condition, location, nickname,
      imageUrl, imagePath, Date.now());
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(postWithCounts(post, req.ip));
});

// Like a post (one like per visitor, tracked by IP — no account needed).
app.post('/api/posts/:id/like', (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ? AND hidden = 0').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  db.prepare('INSERT OR IGNORE INTO likes (post_id, ip, created_at) VALUES (?, ?, ?)')
    .run(post.id, req.ip, Date.now());
  const count = db.prepare('SELECT COUNT(*) AS n FROM likes WHERE post_id = ?').get(post.id).n;
  res.json({ like_count: count, liked_by_you: true });
});

// Comment on a post.
app.post('/api/posts/:id/comments', (req, res) => {
  if (rateLimited(req.ip, 'comment', 10, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many comments — please wait a few minutes and try again.' });
  }
  const post = db.prepare('SELECT id FROM posts WHERE id = ? AND hidden = 0').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const nickname = cleanStr(req.body.nickname, 30);
  const body = cleanStr(req.body.body, 1000);
  if (!nickname || !body) return res.status(400).json({ error: 'Nickname and comment text are both required.' });
  const info = db.prepare(
    'INSERT INTO comments (post_id, nickname, body, created_at) VALUES (?, ?, ?, ?)')
    .run(post.id, nickname, body, Date.now());
  res.status(201).json(db.prepare('SELECT * FROM comments WHERE id = ?').get(info.lastInsertRowid));
});

// Report a post or a comment (flags it for the owner in the admin view).
app.post('/api/posts/:id/report', (req, res) => {
  if (rateLimited(req.ip, 'report', 10, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many reports — please wait a bit.' });
  }
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  db.prepare('UPDATE posts SET report_count = report_count + 1 WHERE id = ?').run(post.id);
  res.json({ ok: true });
});
app.post('/api/comments/:id/report', (req, res) => {
  if (rateLimited(req.ip, 'report', 10, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many reports — please wait a bit.' });
  }
  const c = db.prepare('SELECT id FROM comments WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Comment not found.' });
  db.prepare('UPDATE comments SET report_count = report_count + 1 WHERE id = ?').run(c.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Owner admin (password from the ADMIN_PASSWORD environment variable)
// ---------------------------------------------------------------------------
const adminSessions = new Map(); // token -> expiry timestamp

function adminAuth(req, res, next) {
  const token = req.cookies?.vc_admin || req.headers['x-admin-token'];
  const session = token && adminSessions.get(token);
  if (session && session > Date.now()) return next();
  if (session) adminSessions.delete(token);
  return res.status(401).json({ error: 'Admin login required.' });
}

// Tiny cookie parser (avoids another dependency).
app.use((req, res, next) => {
  req.cookies = {};
  const header = req.headers.cookie;
  if (header) {
    for (const part of header.split(';')) {
      const [k, ...v] = part.trim().split('=');
      req.cookies[k] = decodeURIComponent(v.join('='));
    }
  }
  next();
});

app.post('/api/admin/login', (req, res) => {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Admin is not set up yet. Set the ADMIN_PASSWORD environment variable and restart the server.' });
  }
  const pw = typeof req.body.password === 'string' ? req.body.password : '';
  const a = Buffer.from(pw);
  const b = Buffer.from(ADMIN_PASSWORD);
  const match = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!match) return res.status(401).json({ error: 'Wrong password.' });
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + 24 * 60 * 60 * 1000);
  res.cookie('vc_admin', token, { httpOnly: true, sameSite: 'lax', maxAge: 24 * 60 * 60 * 1000, path: '/' });
  res.json({ ok: true });
});

app.post('/api/admin/logout', adminAuth, (req, res) => {
  const token = req.cookies?.vc_admin;
  if (token) adminSessions.delete(token);
  res.clearCookie('vc_admin', { path: '/' });
  res.json({ ok: true });
});

app.get('/api/admin/posts', adminAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
  res.json(rows.map((r) => postWithCounts(r, null)));
});

app.get('/api/admin/comments', adminAuth, (req, res) => {
  res.json(db.prepare(
    `SELECT c.*, p.title AS post_title FROM comments c
     LEFT JOIN posts p ON p.id = c.post_id ORDER BY c.created_at DESC`).all());
});

function deleteUploadFile(imagePath) {
  // Only ever delete files inside ./uploads, never anything else.
  if (!imagePath || !imagePath.startsWith('/uploads/')) return;
  const file = path.join(UPLOAD_DIR, path.basename(imagePath));
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

app.post('/api/admin/posts/:id/hide', adminAuth, (req, res) => {
  db.prepare('UPDATE posts SET hidden = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/admin/posts/:id/unhide', adminAuth, (req, res) => {
  db.prepare('UPDATE posts SET hidden = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/admin/posts/:id/delete', adminAuth, (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  db.prepare('DELETE FROM comments WHERE post_id = ?').run(post.id);
  db.prepare('DELETE FROM likes WHERE post_id = ?').run(post.id);
  db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
  deleteUploadFile(post.image_path);
  res.json({ ok: true });
});
app.post('/api/admin/comments/:id/hide', adminAuth, (req, res) => {
  db.prepare('UPDATE comments SET hidden = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/admin/comments/:id/unhide', adminAuth, (req, res) => {
  db.prepare('UPDATE comments SET hidden = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/admin/comments/:id/delete', adminAuth, (req, res) => {
  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Shareable item pages: /post/12 serves the app, which opens that item.
app.get('/post/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Multer / validation errors as friendly JSON.
app.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: err.message || 'Something went wrong.' });
  next();
});

app.listen(PORT, () => {
  console.log(`\n  ${SITE_NAME} is running at http://localhost:${PORT}`);
  console.log(`  Admin view: http://localhost:${PORT}/admin.html`);
  if (!ADMIN_PASSWORD) {
    console.log('  NOTE: ADMIN_PASSWORD is not set — admin login is disabled.');
    console.log('        Start with:  ADMIN_PASSWORD=your-secret npm start');
  }
});
