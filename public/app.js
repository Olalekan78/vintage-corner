// Vintage Corner — front-end logic (no framework, plain fetch + DOM).
// All user-supplied text is inserted with textContent / escapeHtml so a
// visitor can never inject HTML into the page.

const CATEGORIES = [
  // The five categories the owner asked for come first, so they sit at the
  // top of the filters and the post form.
  'Phones', 'Games', 'Cars', 'TV', 'Clothes',
  'Furniture', 'Vinyl & Music', 'Cameras & Electronics',
  'Jewellery & Watches', 'Toys', 'Books & Paper', 'Home Decor', 'Other',
];
const ERAS = ['1920s', '1930s', '1940s', '1950s', '1960s', '1970s', '1980s', '1990s', '2000s'];

const $ = (s) => document.querySelector(s);
const feedEl = $('#feed');
const feedStatusEl = $('#feedStatus');
const feedSection = $('#feedSection');
const detailSection = $('#detailSection');
const filtersBar = $('#filtersBar');

let currentPostId = null;

// Escape any text before it goes into innerHTML.
function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Bright colour per category, via a CSS class (see .badge.cat-* in style.css).
function catClass(category) {
  return 'cat-' + String(category).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString();
}

function photoHtml(post, cls) {
  const src = post.image_path || post.image_url;
  if (src) {
    return `<img class="${cls}" src="${escapeHtml(src)}" alt="" loading="lazy"
      onerror="this.style.display='none'">`;
  }
  return `<div class="${cls === 'post-photo' ? 'post-photo-placeholder' : ''}">No photo — just the story</div>`;
}

// ---------------------------------------------------------------------------
// Feed
// ---------------------------------------------------------------------------
async function loadFeed() {
  const params = new URLSearchParams();
  const q = $('#searchInput').value.trim();
  const cat = $('#categoryFilter').value;
  const era = $('#eraFilter').value;
  if (q) params.set('q', q);
  if (cat) params.set('category', cat);
  if (era) params.set('era', era);
  feedStatusEl.textContent = 'Loading finds...';
  try {
    const res = await fetch('/api/posts?' + params.toString());
    const posts = await res.json();
    renderFeed(posts);
  } catch {
    feedStatusEl.textContent = 'Could not load the feed. Please refresh the page.';
  }
}

function renderFeed(posts) {
  feedEl.innerHTML = '';
  if (!posts.length) {
    feedStatusEl.textContent = 'Nothing here yet — try clearing the filters, or be the first to post something vintage!';
    return;
  }
  feedStatusEl.textContent = `${posts.length} find${posts.length === 1 ? '' : 's'} — newest first.`;
  for (const p of posts) {
    const card = document.createElement('article');
    card.className = 'card post-card';
    card.innerHTML = `
      ${photoHtml(p, 'post-photo')}
      <div class="post-body">
        <h3 class="post-title">${escapeHtml(p.title)}</h3>
        <div class="badges">
          <span class="badge ${catClass(p.category)}">${escapeHtml(p.category)}</span>
          <span class="badge">${escapeHtml(p.era)}</span>
          <span class="badge">${escapeHtml(p.condition)}</span>
          ${p.is_example ? '<span class="badge example">Example post</span>' : ''}
        </div>
        <p class="post-story">${escapeHtml(p.story)}</p>
        <div class="meta">
          <span>by ${escapeHtml(p.nickname)}</span>
          <span>${timeAgo(p.created_at)}</span>
          ${p.location ? `<span>${escapeHtml(p.location)}</span>` : ''}
          <span class="likes ${p.liked_by_you ? 'liked' : ''}">${p.liked_by_you ? '♥' : '♡'} ${p.like_count}</span>
          <span>💬 ${p.comment_count}</span>
        </div>
      </div>`;
    card.addEventListener('click', () => openDetail(p.id));
    feedEl.appendChild(card);
  }
}

// ---------------------------------------------------------------------------
// Item detail + discussion
// ---------------------------------------------------------------------------
async function openDetail(id) {
  currentPostId = id;
  history.pushState({ post: id }, '', `/post/${id}`);
  feedSection.hidden = true;
  filtersBar.hidden = true;
  $('#postFormSection').hidden = true;
  detailSection.hidden = false;
  window.scrollTo(0, 0);
  try {
    const res = await fetch(`/api/posts/${id}`);
    if (!res.ok) throw new Error();
    const { post, comments } = await res.json();
    renderDetail(post, comments);
  } catch {
    $('#detail').innerHTML = '<p>That post could not be found. It may have been removed.</p>';
  }
}

function renderDetail(post, comments) {
  $('#detail').innerHTML = `
    ${photoHtml(post, 'detail-photo')}
    <h2>${escapeHtml(post.title)}</h2>
    <div class="badges">
      <span class="badge ${catClass(post.category)}">${escapeHtml(post.category)}</span>
      <span class="badge">${escapeHtml(post.era)}</span>
      <span class="badge">${escapeHtml(post.condition)}</span>
      ${post.is_example ? '<span class="badge example">Example post</span>' : ''}
    </div>
    ${post.is_example ? '<p class="example-note">This is an example post added to show how the site works. The site owner can delete it from the admin view.</p>' : ''}
    <p class="story">${escapeHtml(post.story)}</p>
    <ul class="detail-facts">
      <li><strong>Posted by:</strong> ${escapeHtml(post.nickname)}</li>
      <li><strong>When:</strong> ${timeAgo(post.created_at)} (${new Date(post.created_at).toLocaleString()})</li>
      ${post.location ? `<li><strong>Location:</strong> ${escapeHtml(post.location)}</li>` : ''}
    </ul>
    <div class="detail-actions">
      <button class="btn btn-primary" id="likeBtn">${post.liked_by_you ? '♥ Liked' : '♡ Like'} (${post.like_count})</button>
      <button class="report-link" id="reportPostBtn">Report this post</button>
    </div>`;
  $('#commentCount').textContent = `(${comments.length})`;
  renderComments(comments);

  $('#likeBtn').addEventListener('click', async () => {
    const res = await fetch(`/api/posts/${post.id}/like`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      const btn = $('#likeBtn');
      btn.textContent = `♥ Liked (${data.like_count})`;
    }
  });
  $('#reportPostBtn').addEventListener('click', async () => {
    const res = await fetch(`/api/posts/${post.id}/report`, { method: 'POST' });
    if (res.ok) {
      $('#reportPostBtn').textContent = 'Reported — thanks, the owner will take a look.';
      $('#reportPostBtn').disabled = true;
    }
  });
}

function renderComments(comments) {
  const box = $('#comments');
  box.innerHTML = '';
  if (!comments.length) {
    box.innerHTML = '<p class="hint">No comments yet — start the conversation below.</p>';
    return;
  }
  for (const c of comments) {
    const div = document.createElement('div');
    div.className = 'comment';
    div.innerHTML = `
      <div class="comment-head"><strong>${escapeHtml(c.nickname)}</strong> · ${timeAgo(c.created_at)}</div>
      <p>${escapeHtml(c.body)}</p>
      <button class="report-link" data-id="${c.id}">Report</button>`;
    div.querySelector('.report-link').addEventListener('click', async (e) => {
      const res = await fetch(`/api/comments/${c.id}/report`, { method: 'POST' });
      if (res.ok) { e.target.textContent = 'Reported — thanks.'; e.target.disabled = true; }
    });
    box.appendChild(div);
  }
}

function showFeed() {
  currentPostId = null;
  history.pushState({}, '', '/');
  detailSection.hidden = true;
  feedSection.hidden = false;
  filtersBar.hidden = false;
  loadFeed();
}

// ---------------------------------------------------------------------------
// Post form
// ---------------------------------------------------------------------------
function fillSelects() {
  const catSel = $('#categorySelect');
  const eraSel = $('#eraSelect');
  const catFilter = $('#categoryFilter');
  const eraFilter = $('#eraFilter');
  for (const c of CATEGORIES) {
    catSel.add(new Option(c, c));
    catFilter.add(new Option(c, c));
  }
  for (const e of ERAS) {
    eraSel.add(new Option(e, e));
    eraFilter.add(new Option(e, e));
  }
}

$('#openPostFormBtn').addEventListener('click', () => {
  const sec = $('#postFormSection');
  sec.hidden = !sec.hidden;
  if (!sec.hidden) sec.scrollIntoView({ behavior: 'smooth' });
});
$('#cancelPostBtn').addEventListener('click', () => {
  $('#postFormSection').hidden = true;
  $('#postForm').reset();
});

$('#postForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = $('#formError');
  errEl.hidden = true;
  const btn = $('#submitPostBtn');
  btn.disabled = true;
  btn.textContent = 'Posting...';
  try {
    const res = await fetch('/api/posts', { method: 'POST', body: new FormData(e.target) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not post. Please try again.');
    e.target.reset();
    $('#postFormSection').hidden = true;
    showFeed();
    setTimeout(() => openDetail(data.id), 150);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Post it';
  }
});

// ---------------------------------------------------------------------------
// Comment form
// ---------------------------------------------------------------------------
$('#commentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentPostId) return;
  const errEl = $('#commentError');
  errEl.hidden = true;
  const form = e.target;
  const res = await fetch(`/api/posts/${currentPostId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: form.nickname.value, body: form.body.value }),
  });
  const data = await res.json();
  if (!res.ok) {
    errEl.textContent = data.error || 'Could not post the comment.';
    errEl.hidden = false;
    return;
  }
  form.reset();
  openDetail(currentPostId); // reload post + comments
});

// ---------------------------------------------------------------------------
// Filters, search, navigation
// ---------------------------------------------------------------------------
let searchTimer = null;
$('#searchInput').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadFeed, 350);
});
$('#categoryFilter').addEventListener('change', loadFeed);
$('#eraFilter').addEventListener('change', loadFeed);
$('#clearFiltersBtn').addEventListener('click', () => {
  $('#searchInput').value = '';
  $('#categoryFilter').value = '';
  $('#eraFilter').value = '';
  loadFeed();
});
$('#backBtn').addEventListener('click', showFeed);
window.addEventListener('popstate', () => {
  const m = location.pathname.match(/^\/post\/(\d+)$/);
  if (m) openDetail(Number(m[1]));
  else showFeed();
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
(async function init() {
  try {
    const res = await fetch('/api/config');
    const cfg = await res.json();
    if (cfg.siteName) {
      document.title = `${cfg.siteName} — Post & Talk About Vintage Finds`;
      $('#siteName').textContent = cfg.siteName;
      $('#footerSiteName').textContent = cfg.siteName;
    }
  } catch { /* site name stays as the default */ }
  fillSelects();
  const m = location.pathname.match(/^\/post\/(\d+)$/);
  if (m) openDetail(Number(m[1]));
  else loadFeed();
})();
