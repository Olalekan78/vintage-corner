// Vintage Corner — owner admin panel logic.
// Talks only to the /api/admin endpoints, which check the login cookie
// set by POST /api/admin/login.

const $ = (s) => document.querySelector(s);

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function api(path, options = {}) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

async function loadPanel() {
  const [posts, comments] = await Promise.all([
    api('/api/admin/posts'),
    api('/api/admin/comments'),
  ]);

  const postsBody = $('#postsTable tbody');
  postsBody.innerHTML = '';
  for (const p of posts) {
    const tr = document.createElement('tr');
    if (p.report_count > 0) tr.className = 'flagged';
    tr.innerHTML = `
      <td><strong>${escapeHtml(p.title)}</strong><br>
        <span class="hint-inline">${escapeHtml(p.category)} · ${escapeHtml(p.era)}${p.is_example ? ' · Example post' : ''}</span></td>
      <td>${escapeHtml(p.nickname)}</td>
      <td>${p.report_count}</td>
      <td>${p.hidden ? 'Hidden' : 'Visible'}</td>
      <td style="white-space:nowrap">
        <button class="btn btn-ghost btn-small" data-act="${p.hidden ? 'unhide' : 'hide'}" data-id="${p.id}">${p.hidden ? 'Unhide' : 'Hide'}</button>
        <button class="btn btn-ghost btn-small" data-act="delete" data-id="${p.id}">Delete</button>
      </td>`;
    postsBody.appendChild(tr);
  }
  if (!posts.length) postsBody.innerHTML = '<tr><td colspan="5">No posts yet.</td></tr>';

  const commentsBody = $('#commentsTable tbody');
  commentsBody.innerHTML = '';
  for (const c of comments) {
    const tr = document.createElement('tr');
    if (c.report_count > 0) tr.className = 'flagged';
    tr.innerHTML = `
      <td>${escapeHtml(c.body)}</td>
      <td>${escapeHtml(c.nickname)}</td>
      <td>${escapeHtml(c.post_title || '(removed post)')}</td>
      <td>${c.report_count}</td>
      <td>${c.hidden ? 'Hidden' : 'Visible'}</td>
      <td style="white-space:nowrap">
        <button class="btn btn-ghost btn-small" data-act="${c.hidden ? 'unhide' : 'hide'}" data-id="${c.id}">${c.hidden ? 'Unhide' : 'Hide'}</button>
        <button class="btn btn-ghost btn-small" data-act="delete" data-id="${c.id}">Delete</button>
      </td>`;
    commentsBody.appendChild(tr);
  }
  if (!comments.length) commentsBody.innerHTML = '<tr><td colspan="6">No comments yet.</td></tr>';
}

async function adminAction(kind, act, id) {
  if (act === 'delete' && !confirm(`Delete this ${kind} permanently? This cannot be undone.`)) return;
  await api(`/api/admin/${kind}s/${id}/${act}`, { method: 'POST' });
  await loadPanel();
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const table = btn.closest('table').id;
  const kind = table === 'postsTable' ? 'post' : 'comment';
  adminAction(kind, btn.dataset.act, btn.dataset.id).catch((err) => alert(err.message));
});

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = $('#loginError');
  errEl.hidden = true;
  try {
    await api('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: e.target.password.value }),
    });
    $('#loginCard').hidden = true;
    $('#adminPanel').hidden = false;
    await loadPanel();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  try { await api('/api/admin/logout', { method: 'POST' }); } catch {}
  location.reload();
});

// If already logged in (cookie still valid), skip the login form.
(async function init() {
  try {
    await api('/api/admin/posts');
    $('#loginCard').hidden = true;
    $('#adminPanel').hidden = false;
    await loadPanel();
  } catch {
    // Not logged in — show the login form.
  }
})();
