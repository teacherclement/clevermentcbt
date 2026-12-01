/* CleverMent - Tech Summit (admin dashboard)
   Adds a "Tech Summit" menu to the ADMIN dashboard: everyone who registered, who has paid,
   who attended (this unlocks their certificate), manual registrations, and a CSV download.
   Needs the matching server.js, summit.js and supabase_summit.sql. */
(function () {
  'use strict';
  var API = (typeof BACKEND_URL !== 'undefined' && BACKEND_URL) ? BACKEND_URL : 'https://api.thecleverment.com';
  var PANEL = 'adminSummitSection';
  var data = { rows: [], totals: {} };
  var filter = 'paid';
  var term = '';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function naira(n) { return '\u20A6' + Number(n || 0).toLocaleString('en-NG'); }
  function fmtDate(v) { var d = new Date(v); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function token() { return localStorage.getItem('cleverment_admin_token') || ''; }
  function ic(p) { return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }

  async function call(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Authorization': 'Bearer ' + token() }, opts.headers || {});
    var res = await fetch(API + path, Object.assign({}, opts, { headers: headers }));
    var json = {};
    try { json = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(json.error || ('Request failed (' + res.status + ')'));
    return json;
  }

  function addStyles() {
    if ($('cmSummitStyle')) return;
    var st = document.createElement('style'); st.id = 'cmSummitStyle';
    st.textContent = [
      '.sm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:12px 0}',
      '.sm-stat{border:1px solid var(--p-line,#e2e8f5);border-radius:12px;padding:12px;background:var(--p-surface,#fff)}',
      '.sm-stat b{display:block;font-size:22px;line-height:1.1}',
      '.sm-stat span{font-size:12px;color:var(--p-muted,#5b6b8c)}',
      '.sm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}',
      '.sm-bar input[type=search]{flex:1 1 200px;min-width:0}',
      '.sm-chip{border:1px solid var(--p-line-2,#d3dcee);background:var(--p-surface,#fff);color:inherit;border-radius:999px;padding:7px 13px;font:600 13px inherit;cursor:pointer}',
      '.sm-chip.on{background:var(--p-blue,#2563eb);border-color:var(--p-blue,#2563eb);color:#fff}',
      '.sm-wrap{overflow:auto;max-height:60vh;border:1px solid var(--p-line,#e2e8f5);border-radius:12px}',
      '.sm-wrap table{width:100%;border-collapse:collapse;font-size:13.5px;min-width:760px}',
      '.sm-wrap th{position:sticky;top:0;background:var(--p-surface-2,#f1f5fd);text-align:left;padding:9px 10px;font-size:12px;white-space:nowrap}',
      '.sm-wrap td{padding:9px 10px;border-top:1px solid var(--p-line,#e2e8f5);vertical-align:middle}',
      '.sm-pill{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:700}',
      '.sm-pill.paid{background:rgba(19,147,95,.15);color:#13935f}.sm-pill.pending{background:rgba(214,138,0,.15);color:#b27300}',
      '.sm-ibtn{width:34px;height:34px;border-radius:9px;border:1px solid var(--p-line-2,#d3dcee);background:var(--p-surface-2,#f8faff);color:inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
      '.sm-ibtn:hover{border-color:#e0394b;color:#e0394b}',
      '.sm-add{display:none;gap:8px;flex-wrap:wrap;border:1px dashed var(--p-line-2,#d3dcee);border-radius:12px;padding:12px;margin-bottom:10px}',
      '.sm-add.open{display:flex}.sm-add input,.sm-add select{flex:1 1 150px;min-width:0}',
      '.sm-note{font-size:12.5px;color:var(--p-muted,#5b6b8c);margin-top:8px}'
    ].join('');
    document.head.appendChild(st);
  }

  function build() {
    var nav = document.querySelector('#adminDashboard .dash-sidebar nav');
    var main = document.querySelector('#adminDashboard .dash-main');
    if (!nav || !main || $(PANEL)) return;
    addStyles();
    var btn = document.createElement('button');
    btn.className = 'dash-nav-item'; btn.title = 'Tech Summit'; btn.setAttribute('data-target', PANEL);
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg><span>Tech Summit</span>';
    btn.onclick = function () { window.showAdminSection(PANEL, btn); };
    nav.appendChild(btn);

    var panel = document.createElement('div');
    panel.className = 'dash-panel'; panel.id = PANEL;
    panel.style.cssText = 'margin-top:0;background:#f8fafc;padding:20px;border-radius:12px;border:1.5px solid #eef2f6;';
    panel.innerHTML =
      '<h3 style="margin-bottom:4px">Tech Summit 1.0 registrations</h3>' +
      '<p class="helper-text">People who registered on thecleverment.com/summit.html. Tick <b>Attended</b> for those who came: that releases their certificate.</p>' +
      '<div class="sm-stats" id="smStats"></div>' +
      '<div class="sm-bar"><input type="search" class="form-input" id="smSearch" placeholder="Search name or email" aria-label="Search registrants">' +
      '<button type="button" class="sm-chip on" data-f="paid">Paid</button><button type="button" class="sm-chip" data-f="pending">Not paid</button><button type="button" class="sm-chip" data-f="2days">2-Day</button><button type="button" class="sm-chip" data-f="2weeks">2-Week</button><button type="button" class="sm-chip" data-f="all">All</button></div>' +
      '<div class="sm-bar"><button type="button" class="primary-btn" id="smAddToggle">Add paid attendee</button><button type="button" class="secondary-btn" id="smCsv">Download CSV</button><button type="button" class="secondary-btn" id="smRefresh">Refresh</button></div>' +
      '<div class="sm-add" id="smAdd"><input class="form-input" id="smAName" placeholder="Full name" maxlength="80"><input class="form-input" id="smAEmail" type="email" placeholder="Email" maxlength="160"><select class="form-input" id="smAPkg"><option value="2days">2-Day Package</option><option value="2weeks">2-Week Package</option></select><input class="form-input" id="smANote" placeholder="Note (e.g. paid cash)" maxlength="300"><button type="button" class="primary-btn" id="smASave">Save</button></div>' +
      '<div class="sm-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Package</th><th>Amount</th><th>Status</th><th>Attended</th><th>Date</th><th></th></tr></thead><tbody id="smBody"><tr><td colspan="8">Loading...</td></tr></tbody></table></div>' +
      '<p class="sm-note" id="smNote"></p>';
    main.appendChild(panel);

    $('smSearch').oninput = function () { term = this.value.trim().toLowerCase(); render(); };
    Array.prototype.forEach.call(panel.querySelectorAll('.sm-chip'), function (c) {
      c.onclick = function () {
        filter = c.getAttribute('data-f');
        Array.prototype.forEach.call(panel.querySelectorAll('.sm-chip'), function (x) { x.classList.toggle('on', x === c); });
        render();
      };
    });
    $('smRefresh').onclick = load;
    $('smCsv').onclick = exportCsv;
    $('smAddToggle').onclick = function () { $('smAdd').classList.toggle('open'); };
    $('smASave').onclick = addManual;
  }

  function visible() {
    return data.rows.filter(function (r) {
      if (filter === 'paid' && r.status !== 'paid') return false;
      if (filter === 'pending' && r.status === 'paid') return false;
      if ((filter === '2days' || filter === '2weeks') && (r.package !== filter || r.status !== 'paid')) return false;
      if (term && (String(r.name).toLowerCase().indexOf(term) < 0 && String(r.email).toLowerCase().indexOf(term) < 0)) return false;
      return true;
    });
  }

  function render() {
    var t = data.totals || {};
    $('smStats').innerHTML =
      '<div class="sm-stat"><b>' + (t.paid || 0) + '</b><span>Paid registrations</span></div>' +
      '<div class="sm-stat"><b>' + (t.twoDays || 0) + ' / ' + (t.twoWeeks || 0) + '</b><span>2-Day / 2-Week</span></div>' +
      '<div class="sm-stat"><b>' + naira(t.revenue) + '</b><span>Total paid</span></div>' +
      '<div class="sm-stat"><b>' + (t.attended || 0) + '</b><span>Marked attended</span></div>' +
      '<div class="sm-stat"><b>' + (t.pending || 0) + '</b><span>Started, not paid</span></div>';
    var rows = visible(), body = $('smBody');
    if (!rows.length) { body.innerHTML = '<tr><td colspan="8">No one here yet.</td></tr>'; return; }
    body.innerHTML = rows.map(function (r) {
      return '<tr data-id="' + esc(r.id) + '"><td>' + esc(r.name) + (r.source === 'manual' ? ' <span class="sm-pill pending" title="Added by admin">manual</span>' : '') + '</td><td>' + esc(r.email) + '</td><td>' + (r.package === '2weeks' ? '2-Week' : '2-Day') + '</td><td>' + naira(r.amount) + '</td>' +
        '<td><span class="sm-pill ' + (r.status === 'paid' ? 'paid' : 'pending') + '">' + (r.status === 'paid' ? 'Paid' : 'Not paid') + '</span></td>' +
        '<td>' + (r.status === 'paid' ? '<input type="checkbox" class="sm-att" aria-label="Attended" ' + (r.attended ? 'checked' : '') + '>' : '') + '</td>' +
        '<td>' + fmtDate(r.paid_at || r.created_at) + '</td>' +
        '<td><button type="button" class="sm-ibtn sm-del" title="Delete" aria-label="Delete">' + ic('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>') + '</button></td></tr>';
    }).join('');
    Array.prototype.forEach.call(body.querySelectorAll('tr'), function (tr) {
      var id = tr.getAttribute('data-id'), att = tr.querySelector('.sm-att'), del = tr.querySelector('.sm-del');
      if (att) att.onchange = async function () {
        try { await call('/api/admin/summit/registrations/' + encodeURIComponent(id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attended: att.checked }) }); await load(true); }
        catch (e) { alert(e.message); att.checked = !att.checked; }
      };
      del.onclick = async function () {
        var row = data.rows.filter(function (x) { return String(x.id) === id; })[0];
        if (!confirm('Delete the registration of ' + (row ? row.name : 'this person') + '? This cannot be undone.')) return;
        try { await call('/api/admin/summit/registrations/' + encodeURIComponent(id), { method: 'DELETE' }); await load(true); } catch (e) { alert(e.message); }
      };
    });
  }

  async function load(quiet) {
    var note = $('smNote'); if (!quiet) note.textContent = 'Loading...';
    try { data = await call('/api/admin/summit/registrations'); note.textContent = ''; render(); }
    catch (e) { note.textContent = e.message + ' (Has supabase_summit.sql been run?)'; if ($('smBody')) $('smBody').innerHTML = '<tr><td colspan="8">Could not load.</td></tr>'; }
  }

  async function addManual() {
    var name = $('smAName').value.trim(), email = $('smAEmail').value.trim();
    if (name.length < 2 || email.indexOf('@') < 1) { alert('Type a name and a valid email.'); return; }
    try {
      await call('/api/admin/summit/registrations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name, email: email, package: $('smAPkg').value, note: $('smANote').value }) });
      $('smAName').value = ''; $('smAEmail').value = ''; $('smANote').value = ''; $('smAdd').classList.remove('open');
      await load(true);
    } catch (e) { alert(e.message); }
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var rows = visible();
    if (!rows.length) { alert('Nothing to download.'); return; }
    var lines = [['Name', 'Email', 'Package', 'Amount (NGN)', 'Status', 'Attended', 'Source', 'Date', 'Note'].map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push([r.name, r.email, r.package === '2weeks' ? '2-Week' : '2-Day', r.amount, r.status, r.attended ? 'Yes' : 'No', r.source, fmtDate(r.paid_at || r.created_at), r.note].map(csvCell).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tech-summit-registrations.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function hook() {
    var orig = window.showAdminSection;
    window.showAdminSection = function (panelId) {
      var r = typeof orig === 'function' ? orig.apply(this, arguments) : undefined;
      if (panelId === PANEL) load();
      return r;
    };
  }

  build();
  hook();
})();
