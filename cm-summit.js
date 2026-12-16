/* CleverMent - Tech Summit 1.0 control room (admin dashboard)
   Adds a "Tech Summit" menu to the ADMIN dashboard with four sections:
     Overview      numbers, what needs attention, recent registrations
     Participants  search, filter, open any attendee's own page, add or find phone numbers
     Check-in      tick who attended (this releases their certificate)
     Export        participant list PDF, attendance sheet PDF, CSV
   Needs the matching server.js, summit.js and supabase_summit.sql (including the phone column). */
(function () {
  'use strict';
  var API = (typeof BACKEND_URL !== 'undefined' && BACKEND_URL) ? BACKEND_URL : 'https://api.thecleverment.com';
  var PANEL = 'adminSummitSection';
  var START = new Date('2026-12-14T10:00:00+01:00').getTime();
  var data = { rows: [], totals: {} };
  var tab = 'overview', filter = 'paid', ckFilter = 'todo', term = '', ckTerm = '';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function naira(n) { return '\u20A6' + Number(n || 0).toLocaleString('en-NG'); }
  function fmtDate(v) { var d = new Date(v); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function token() { return localStorage.getItem('cleverment_admin_token') || ''; }
  function pkgName(p, days) { return p === '2weeks' ? '2-Week' : p === 'days' ? ('Days ' + (String(days || '').split(',').filter(Boolean).join(', ') || '?')) : '2-Day'; }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function intlPhone(p) { var d = String(p || '').replace(/[^0-9]/g, ''); if (d.charAt(0) === '0') d = '234' + d.slice(1); return d; }
  function ic(p, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 16) + '" height="' + (s || 16) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }
  var I = {
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    open: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14L21 3"/>',
    del: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    wa: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.2-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
    pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15h6M9 18h4"/>',
    sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'
  };

  async function call(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Authorization': 'Bearer ' + token() }, opts.headers || {});
    var res = await fetch(API + path, Object.assign({}, opts, { headers: headers }));
    var json = {};
    try { json = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(json.error || ('Request failed (' + res.status + ')'));
    return json;
  }
  function post(path, body) { return call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }

  /* ---------------- styles ---------------- */
  function addStyles() {
    if ($('cmSummitStyle')) return;
    var st = document.createElement('style'); st.id = 'cmSummitStyle';
    st.textContent = [
      '#adminSummitSection{--n:#0A1C52;--n2:#102A7A;--v:#7C3AED;--v2:#6D28D9;--b:#1F6BFF;--c:#19C3E6;--ok:#13935F;--warn:#B27300;--bad:#D64545;--ln:#DCE4F7;--mut:#5A6788;--ink:#14204A;background:transparent!important;border:0!important;padding:0!important;color:var(--ink)}',
      '#adminSummitSection *{box-sizing:border-box}',
      /* hero */
      '.sm-hero{position:relative;overflow:hidden;border-radius:22px;padding:22px;color:#fff;background:radial-gradient(420px 260px at 92% -10%,#6D4BEA 0%,rgba(109,75,234,0) 70%),radial-gradient(380px 260px at -5% 110%,#1F5BE0 0%,rgba(31,91,224,0) 70%),linear-gradient(160deg,#071040,#0A1C52 60%,#0B2266);box-shadow:0 14px 34px rgba(10,28,82,.28)}',
      '.sm-hero:after{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(150,170,255,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(150,170,255,.08) 1px,transparent 1px);background-size:34px 34px;-webkit-mask-image:linear-gradient(90deg,transparent,#000 70%);mask-image:linear-gradient(90deg,transparent,#000 70%);pointer-events:none}',
      '.sm-hero-in{position:relative;z-index:1;display:flex;gap:16px;align-items:center;flex-wrap:wrap;justify-content:space-between}',
      '.sm-brand{display:flex;gap:14px;align-items:center;min-width:0}',
      '.sm-logo{width:58px;height:42px;background:#fff;border-radius:11px;padding:4px 7px;display:flex;align-items:center;justify-content:center;flex:none;box-shadow:0 6px 18px rgba(0,0,0,.3)}',
      '.sm-logo img{max-width:100%;max-height:100%;object-fit:contain}',
      '.sm-hero small{display:block;font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;color:#BFA8FF;font-weight:700}',
      '.sm-hero h3{margin:2px 0 2px;font-size:21px;line-height:1.15;color:#fff}',
      '.sm-hero p{margin:0;font-size:12.5px;color:#CFE0FF}',
      '.sm-days{text-align:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);border-radius:16px;padding:8px 18px;backdrop-filter:blur(6px)}',
      '.sm-days b{display:block;font-size:30px;line-height:1;background:linear-gradient(180deg,#fff,#C9B8FF);-webkit-background-clip:text;background-clip:text;color:transparent}',
      '.sm-days span{font-size:11.5px;color:#DCE6FF;letter-spacing:.06em;text-transform:uppercase}',
      /* tabs */
      '.sm-tabs{display:flex;gap:6px;background:#fff;border:1px solid var(--ln);border-radius:16px;padding:5px;margin:14px 0;box-shadow:0 1px 2px rgba(10,28,82,.05);overflow:auto}',
      '.sm-tab{flex:1 0 auto;border:0;background:transparent;color:var(--mut);font:700 13.5px inherit;padding:10px 14px;border-radius:12px;cursor:pointer;display:flex;gap:7px;align-items:center;justify-content:center;white-space:nowrap}',
      '.sm-tab.on{background:linear-gradient(135deg,var(--v),var(--v2));color:#fff;box-shadow:0 6px 16px rgba(124,58,237,.32)}',
      '.sm-tab .sm-n{font-size:11px;background:rgba(124,58,237,.14);color:var(--v2);padding:1px 7px;border-radius:99px}',
      '.sm-tab.on .sm-n{background:rgba(255,255,255,.25);color:#fff}',
      '.sm-sec{display:none}.sm-sec.on{display:block}',
      /* cards */
      '.sm-box{background:#fff;border:1px solid var(--ln);border-radius:18px;padding:16px;margin-bottom:14px;box-shadow:0 1px 2px rgba(10,28,82,.05),0 10px 24px rgba(10,28,82,.05)}',
      '.sm-box h4{margin:0 0 10px;font-size:14px;color:var(--n);display:flex;align-items:center;gap:8px}',
      '.sm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
      '.sm-kpi{position:relative;background:#fff;border:1px solid var(--ln);border-radius:16px;padding:14px;box-shadow:0 1px 2px rgba(10,28,82,.05)}',
      '.sm-kpi .ico{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;margin-bottom:8px;color:#fff}',
      '.sm-kpi b{display:block;font-size:24px;line-height:1.1;color:var(--n)}',
      '.sm-kpi span{font-size:12px;color:var(--mut)}',
      '.i-v{background:linear-gradient(135deg,#8F73FF,#6D28D9)}.i-b{background:linear-gradient(135deg,#47B4FF,#1F6BFF)}.i-g{background:linear-gradient(135deg,#34C48B,#13935F)}.i-o{background:linear-gradient(135deg,#F4B24A,#C27C0E)}.i-r{background:linear-gradient(135deg,#F07B7B,#D64545)}',
      '.sm-split{height:14px;border-radius:99px;background:#EEF2FC;overflow:hidden;display:flex}',
      '.sm-split i{display:block;height:100%}',
      '.sm-legend{display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:12.5px;color:var(--mut)}',
      '.sm-legend b{color:var(--ink)}',
      '.sm-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px}',
      '.sm-todo{display:flex;gap:12px;align-items:center;justify-content:space-between;border:1px solid var(--ln);border-radius:14px;padding:12px 14px;margin-bottom:8px;background:#FBFCFF}',
      '.sm-todo b{display:block;font-size:14px}.sm-todo span{font-size:12.5px;color:var(--mut)}',
      '.sm-recent{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--ln)}.sm-recent:first-of-type{border-top:0}',
      /* buttons */
      '.sm-btn{border:1.5px solid var(--ln);background:#fff;color:var(--ink);border-radius:11px;padding:9px 13px;font:700 13px inherit;cursor:pointer;display:inline-flex;gap:7px;align-items:center;text-decoration:none;min-height:38px}',
      '.sm-btn:hover{border-color:var(--v)}',
      '.sm-btn.pri{background:linear-gradient(135deg,var(--v),var(--v2));border-color:transparent;color:#fff;box-shadow:0 6px 16px rgba(124,58,237,.28)}',
      '.sm-btn.blue{background:var(--b);border-color:transparent;color:#fff}',
      '.sm-btn.wa{color:#0E7A4B;border-color:#BFE8D3;background:#F0FBF5}',
      '.sm-btn.dng:hover{border-color:var(--bad);color:var(--bad)}',
      '.sm-btn[disabled]{opacity:.55;cursor:not-allowed}',
      /* search + chips */
      '.sm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}',
      '.sm-bar input[type=search],.sm-in{flex:1 1 200px;min-width:0;border:1.5px solid var(--ln);border-radius:12px;padding:11px 13px;font:500 14px inherit;background:#fff;color:var(--ink);min-height:44px}',
      '.sm-chips{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px}',
      '.sm-chip{border:1.5px solid var(--ln);background:#fff;color:var(--ink);border-radius:999px;padding:7px 14px;font:700 12.5px inherit;cursor:pointer}',
      '.sm-chip.on{background:var(--n);border-color:var(--n);color:#fff}',
      '.sm-add{display:none;gap:8px;flex-wrap:wrap;border:1.5px dashed #C9B8FF;background:#FAF7FF;border-radius:16px;padding:14px;margin-bottom:12px}',
      '.sm-add.open{display:flex}.sm-add .sm-in{flex:1 1 170px}',
      /* people */
      '.sm-card{display:flex;gap:12px;align-items:flex-start;background:#fff;border:1px solid var(--ln);border-radius:16px;padding:13px;margin-bottom:9px;box-shadow:0 1px 2px rgba(10,28,82,.04)}',
      '.sm-av{width:42px;height:42px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:14px}',
      '.av-2days{background:linear-gradient(135deg,#47B4FF,#1F6BFF)}.av-2weeks{background:linear-gradient(135deg,#8F73FF,#6D28D9)}.av-days{background:linear-gradient(135deg,#34D399,#059669)}',
      '.sm-main{flex:1;min-width:0}',
      '.sm-name{font-weight:800;font-size:14.5px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;color:var(--n)}',
      '.sm-sub{font-size:12.5px;color:var(--mut);overflow-wrap:anywhere;margin-top:2px}',
      '.sm-warn{color:var(--warn);font-weight:700}',
      '.sm-pill{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:800}',
      '.sm-pill.p2days{background:rgba(31,107,255,.12);color:var(--b)}.sm-pill.p2weeks{background:rgba(124,58,237,.14);color:var(--v2)}.sm-pill.pdays{background:rgba(5,150,105,.14);color:#047857}',
      '.sm-pill.paid{background:rgba(19,147,95,.14);color:var(--ok)}.sm-pill.pending{background:rgba(178,115,0,.14);color:var(--warn)}.sm-pill.man{background:#EEF2FC;color:var(--mut)}',
      '.sm-acts{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}',
      /* check-in */
      '.sm-prog{height:16px;border-radius:99px;background:#EEF2FC;overflow:hidden}',
      '.sm-prog i{display:block;height:100%;background:linear-gradient(90deg,var(--v),var(--c));border-radius:99px;transition:width .3s}',
      '.sm-ck{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid var(--ln);border-radius:16px;padding:11px 13px;margin-bottom:8px}',
      '.sm-ck.done{background:#F2FBF7;border-color:#BFE8D3}',
      '.sm-sw{position:relative;width:56px;height:32px;flex:none}',
      '.sm-sw input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:2}',
      '.sm-sw i{position:absolute;inset:0;border-radius:99px;background:#CBD5EC;transition:.2s}',
      '.sm-sw i:after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:.2s}',
      '.sm-sw input:checked+i{background:var(--ok)}.sm-sw input:checked+i:after{left:27px}',
      /* export */
      '.sm-ex{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}',
      '.sm-excard{border:1px solid var(--ln);border-radius:16px;padding:16px;background:linear-gradient(180deg,#fff,#F8FAFF)}',
      '.sm-excard .ico{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff;margin-bottom:10px}',
      '.sm-excard b{display:block;color:var(--n);margin-bottom:3px}.sm-excard p{font-size:12.5px;color:var(--mut);margin:0 0 12px}',
      '.sm-note{font-size:12.5px;color:var(--mut);margin-top:8px;min-height:1.2em}',
      '.sm-empty{text-align:center;color:var(--mut);padding:26px 10px;border:1.5px dashed var(--ln);border-radius:16px}',
      '@media(max-width:520px){.sm-tab{padding:9px 8px;font-size:12.5px;gap:4px}.sm-tab .sm-n{display:none}.sm-hero{padding:18px}.sm-hero h3{font-size:18px}.sm-days b{font-size:26px}}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------------- build ---------------- */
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
    panel.innerHTML =
      '<div class="sm-hero"><div class="sm-hero-in">' +
        '<div class="sm-brand"><div class="sm-logo"><img src="logo.png" alt="CleverMent"></div><div><small>CleverMent presents</small><h3>Tech Summit 1.0 control room</h3><p>Exploring the World of AI &middot; Victory Baptist Church, Agosi, Ifo</p></div></div>' +
        '<div class="sm-days"><b id="smDays">-</b><span id="smDaysLbl">days to go</span></div>' +
      '</div></div>' +
      '<div class="sm-tabs" role="tablist">' +
        '<button type="button" class="sm-tab on" data-tab="overview">Overview</button>' +
        '<button type="button" class="sm-tab" data-tab="people">Participants <span class="sm-n" id="smNPeople">0</span></button>' +
        '<button type="button" class="sm-tab" data-tab="checkin">Check-in <span class="sm-n" id="smNCheck">0</span></button>' +
        '<button type="button" class="sm-tab" data-tab="export">Export</button>' +
      '</div>' +

      '<div class="sm-sec on" data-sec="overview">' +
        '<div class="sm-kpis" id="smKpis"></div>' +
        '<div class="sm-box" style="margin-top:14px"><h4>' + ic(I.users) + 'Package split</h4><div class="sm-split" id="smSplit"></div><div class="sm-legend" id="smLegend"></div></div>' +
        '<div class="sm-box"><h4>' + ic(I.clock) + 'Needs your attention</h4><div id="smTodo"></div></div>' +
        '<div class="sm-box"><h4>' + ic(I.check) + 'Latest registrations</h4><div id="smRecent"></div></div>' +
      '</div>' +

      '<div class="sm-sec" data-sec="people">' +
        '<div class="sm-bar"><input type="search" id="smSearch" placeholder="Search name, email or phone" aria-label="Search participants"><button type="button" class="sm-btn pri" id="smAddToggle">' + ic(I.plus) + 'Add attendee</button><button type="button" class="sm-btn" id="smRefresh" aria-label="Refresh">' + ic(I.refresh) + '</button></div>' +
        '<div class="sm-add" id="smAdd"><input class="sm-in" id="smAName" placeholder="Full name" maxlength="80"><input class="sm-in" id="smAEmail" type="email" placeholder="Email" maxlength="160"><input class="sm-in" id="smAPhone" type="tel" placeholder="Phone number" maxlength="20"><select class="sm-in" id="smAPkg"><option value="2days">2-Day Package</option><option value="2weeks">2-Week Package</option><option value="days">Pick-Your-Days</option></select><input class="sm-in" id="smADays" placeholder="Days if Pick-Your-Days, e.g. 3,4,7" maxlength="20"><input class="sm-in" id="smANote" placeholder="Note (e.g. paid cash)" maxlength="300"><button type="button" class="sm-btn pri" id="smASave">Save paid attendee</button></div>' +
        '<div class="sm-chips" id="smChips">' +
          '<button type="button" class="sm-chip on" data-f="paid">Paid</button><button type="button" class="sm-chip" data-f="nophone">No phone</button><button type="button" class="sm-chip" data-f="coupon">Church code</button><button type="button" class="sm-chip" data-f="2days">2-Day</button><button type="button" class="sm-chip" data-f="2weeks">2-Week</button><button type="button" class="sm-chip" data-f="days">Pick-Your-Days</button><button type="button" class="sm-chip" data-f="pending">Not paid</button><button type="button" class="sm-chip" data-f="all">All</button>' +
        '</div>' +
        '<div id="smList"></div>' +
      '</div>' +

      '<div class="sm-sec" data-sec="checkin">' +
        '<div class="sm-box"><h4>' + ic(I.check) + 'Attendance</h4><div class="sm-prog"><i id="smProg" style="width:0"></i></div><div class="sm-legend" id="smProgTxt"></div><p class="sm-note">Switching someone on releases their certificate.</p></div>' +
        '<div class="sm-bar"><input type="search" id="smCkSearch" placeholder="Find someone to check in" aria-label="Find attendee"></div>' +
        '<div class="sm-chips" id="smCkChips"><button type="button" class="sm-chip on" data-f="todo">Not checked in</button><button type="button" class="sm-chip" data-f="done">Checked in</button><button type="button" class="sm-chip" data-f="all">Everyone paid</button></div>' +
        '<div id="smCkList"></div>' +
      '</div>' +

      '<div class="sm-sec" data-sec="export">' +
        '<div class="sm-box"><h4>' + ic(I.users) + 'Who should be in the file?</h4>' +
          '<select class="sm-in" id="smGroup" style="width:100%"><option value="paid">Everyone who has paid</option><option value="2days">2-Day Package (paid)</option><option value="2weeks">2-Week Package (paid)</option><option value="days">Pick-Your-Days (paid)</option><option value="nophone">Paid, no phone number yet</option><option value="coupon">Used the church discount code</option><option value="pending">Started but not paid</option><option value="all">Everyone (paid and not paid)</option></select>' +
          '<p class="sm-note" id="smGroupCount"></p></div>' +
        '<div class="sm-ex">' +
          '<div class="sm-excard"><div class="ico i-v">' + ic(I.pdf, 20) + '</div><b>Participant list</b><p>Branded PDF with name, email, phone, package, payment and attendance.</p><button type="button" class="sm-btn pri" id="smPdf">Download PDF</button></div>' +
          '<div class="sm-excard"><div class="ico i-b">' + ic(I.pen, 20) + '</div><b>Attendance sheet</b><p>Print on the day: name, phone and a signature box for each person.</p><button type="button" class="sm-btn blue" id="smSheet">Download PDF</button></div>' +
          '<div class="sm-excard"><div class="ico i-g">' + ic(I.sheet, 20) + '</div><b>Spreadsheet</b><p>CSV for Excel or Google Sheets, with every column.</p><button type="button" class="sm-btn" id="smCsv">Download CSV</button></div>' +
        '</div><p class="sm-note" id="smExMsg"></p>' +
      '</div>' +
      '<p class="sm-note" id="smNote"></p>';
    main.appendChild(panel);

    Array.prototype.forEach.call(panel.querySelectorAll('.sm-tab'), function (b) { b.onclick = function () { setTab(b.getAttribute('data-tab')); }; });
    $('smSearch').oninput = function () { term = this.value.trim().toLowerCase(); renderPeople(); };
    $('smCkSearch').oninput = function () { ckTerm = this.value.trim().toLowerCase(); renderCheckin(); };
    Array.prototype.forEach.call($('smChips').querySelectorAll('.sm-chip'), function (c) {
      c.onclick = function () { setFilter(c.getAttribute('data-f')); };
    });
    Array.prototype.forEach.call($('smCkChips').querySelectorAll('.sm-chip'), function (c) {
      c.onclick = function () { ckFilter = c.getAttribute('data-f'); Array.prototype.forEach.call($('smCkChips').querySelectorAll('.sm-chip'), function (x) { x.classList.toggle('on', x === c); }); renderCheckin(); };
    });
    $('smRefresh').onclick = function () { load(); };
    $('smAddToggle').onclick = function () { $('smAdd').classList.toggle('open'); };
    $('smASave').onclick = addManual;
    $('smGroup').onchange = renderExport;
    $('smCsv').onclick = exportCsv;
    $('smPdf').onclick = function () { makePdf('list'); };
    $('smSheet').onclick = function () { makePdf('sheet'); };
    countdown(); setInterval(countdown, 60000);
  }

  function setTab(t) {
    tab = t;
    var p = $(PANEL);
    Array.prototype.forEach.call(p.querySelectorAll('.sm-tab'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    Array.prototype.forEach.call(p.querySelectorAll('.sm-sec'), function (s) { s.classList.toggle('on', s.getAttribute('data-sec') === t); });
  }
  function setFilter(f) {
    filter = f;
    Array.prototype.forEach.call($('smChips').querySelectorAll('.sm-chip'), function (x) { x.classList.toggle('on', x.getAttribute('data-f') === f); });
    renderPeople();
  }
  function countdown() {
    if (!$('smDays')) return;
    var ms = START - Date.now(), d = Math.ceil(ms / 86400000);
    if (ms > 86400000) { $('smDays').textContent = d; $('smDaysLbl').textContent = 'days to go'; }
    else if (ms > 0) { $('smDays').textContent = 'Tomorrow'; $('smDaysLbl').textContent = 'summit starts'; }
    else if (Date.now() < new Date('2026-12-24T12:00:00+01:00').getTime()) { $('smDays').textContent = 'Live'; $('smDaysLbl').textContent = 'summit running'; }
    else { $('smDays').textContent = 'Done'; $('smDaysLbl').textContent = 'summit ended'; }
  }

  /* ---------------- data helpers ---------------- */
  function paidRows() { return data.rows.filter(function (r) { return r.status === 'paid'; }); }
  function group(g) {
    return data.rows.filter(function (r) {
      var paid = r.status === 'paid';
      if (g === 'paid') return paid;
      if (g === '2days' || g === '2weeks' || g === 'days') return paid && r.package === g;
      if (g === 'nophone') return paid && !r.phone;
      if (g === 'coupon') return paid && !!r.coupon;
      if (g === 'pending') return !paid;
      return true;
    }).sort(function (a, b) { return String(a.name).toLowerCase() < String(b.name).toLowerCase() ? -1 : 1; });
  }
  function groupLabel(g) {
    return { paid: 'All paid attendees', '2days': '2-Day Package (paid)', '2weeks': '2-Week Package (paid)', days: 'Pick-Your-Days (paid)', nophone: 'Paid, no phone number yet', coupon: 'Used the church discount code', pending: 'Started but not paid', all: 'Everyone' }[g] || g;
  }
  function matches(r, t) {
    if (!t) return true;
    return (String(r.name) + ' ' + String(r.email) + ' ' + String(r.phone || '')).toLowerCase().indexOf(t) >= 0;
  }

  /* ---------------- render ---------------- */
  function render() { renderOverview(); renderPeople(); renderCheckin(); renderExport(); }

  function renderOverview() {
    var t = data.totals || {}, paid = paidRows();
    var noPhone = paid.filter(function (r) { return !r.phone; }).length;
    $('smKpis').innerHTML = [
      ['i-v', I.users, t.paid || 0, 'Paid registrations'],
      ['i-g', I.cash, naira(t.revenue), 'Total paid'],
      ['i-b', I.check, (t.attended || 0) + ' / ' + (t.paid || 0), 'Checked in'],
      ['i-o', I.clock, t.pending || 0, 'Started, not paid'],
      ['i-r', I.phone, noPhone, 'Missing phone number'],
      ['i-v', I.cash, paid.filter(function (r) { return r.coupon; }).length, 'Used church code']
    ].map(function (k) { return '<div class="sm-kpi"><div class="ico ' + k[0] + '">' + ic(k[1], 18) + '</div><b>' + k[2] + '</b><span>' + k[3] + '</span></div>'; }).join('');

    var a = t.twoDays || 0, b = t.twoWeeks || 0, c = t.dayPass || 0, tot = a + b + c;
    $('smSplit').innerHTML = tot ? '<i style="width:' + (a / tot * 100) + '%;background:linear-gradient(90deg,#47B4FF,#1F6BFF)"></i><i style="width:' + (b / tot * 100) + '%;background:linear-gradient(90deg,#8F73FF,#6D28D9)"></i><i style="width:' + (c / tot * 100) + '%;background:linear-gradient(90deg,#34D399,#059669)"></i>' : '';
    $('smLegend').innerHTML = '<span><span class="sm-dot" style="background:#1F6BFF"></span><b>' + a + '</b> 2-Day (' + naira(a * 1000) + ' if full price)</span><span><span class="sm-dot" style="background:#6D28D9"></span><b>' + b + '</b> 2-Week</span><span><span class="sm-dot" style="background:#059669"></span><b>' + c + '</b> Pick-Your-Days</span>';

    var todo = [];
    if (noPhone) todo.push('<div class="sm-todo"><div><b>' + noPhone + ' paid ' + (noPhone === 1 ? 'person has' : 'people have') + ' no phone number</b><span>Open their page and add it for them, or they can add it when they sign in.</span></div><button type="button" class="sm-btn pri" data-go="nophone">Show them</button></div>');
    if (t.pending) todo.push('<div class="sm-todo"><div><b>' + t.pending + ' started registration but did not pay</b><span>You may want to follow them up on WhatsApp.</span></div><button type="button" class="sm-btn" data-go="pending">Show them</button></div>');
    var tp = t.paid || 0, ta = t.attended || 0;
    if (tp && ta < tp) todo.push('<div class="sm-todo"><div><b>' + (tp - ta) + ' not checked in yet</b><span>Use Check-in on the summit days to release certificates.</span></div><button type="button" class="sm-btn" data-go="__checkin">Open check-in</button></div>');
    $('smTodo').innerHTML = todo.length ? todo.join('') : '<div class="sm-empty">Everything is up to date.</div>';
    Array.prototype.forEach.call($('smTodo').querySelectorAll('[data-go]'), function (bt) {
      bt.onclick = function () { var g = bt.getAttribute('data-go'); if (g === '__checkin') setTab('checkin'); else { setTab('people'); setFilter(g); } };
    });

    var recent = paid.slice().sort(function (x, y) { return new Date(y.paid_at || y.created_at) - new Date(x.paid_at || x.created_at); }).slice(0, 5);
    $('smRecent').innerHTML = recent.length ? recent.map(function (r) {
      return '<div class="sm-recent"><div class="sm-av av-' + esc(r.package) + '" style="width:34px;height:34px;font-size:12px">' + esc(initials(r.name)) + '</div><div class="sm-main"><div class="sm-name">' + esc(r.name) + '</div><div class="sm-sub">' + pkgName(r.package, r.days) + ' &middot; ' + fmtDate(r.paid_at || r.created_at) + '</div></div><span class="sm-pill paid">' + naira(r.amount) + '</span></div>';
    }).join('') : '<div class="sm-empty">No paid registrations yet.</div>';

    $('smNPeople').textContent = t.paid || 0;
    $('smNCheck').textContent = (t.attended || 0) + '/' + (t.paid || 0);
  }

  function visiblePeople() {
    return group(filter === 'all' ? 'all' : filter).filter(function (r) { return matches(r, term); });
  }
  function renderPeople() {
    var rows = visiblePeople(), box = $('smList');
    if (!rows.length) { box.innerHTML = '<div class="sm-empty">No one here yet.</div>'; return; }
    box.innerHTML = '<p class="sm-note" style="margin:0 0 8px">' + rows.length + ' ' + (rows.length === 1 ? 'person' : 'people') + '</p>' + rows.map(function (r) {
      var paid = r.status === 'paid';
      return '<div class="sm-card" data-id="' + esc(r.id) + '"><div class="sm-av av-' + esc(r.package) + '">' + esc(initials(r.name)) + '</div><div class="sm-main">' +
        '<div class="sm-name">' + esc(r.name) + '<span class="sm-pill p' + esc(r.package) + '">' + pkgName(r.package, r.days) + '</span><span class="sm-pill ' + (paid ? 'paid' : 'pending') + '">' + (paid ? 'Paid' : 'Not paid') + '</span>' + (r.source === 'manual' ? '<span class="sm-pill man">added by admin</span>' : '') + (r.coupon ? '<span class="sm-pill p2weeks">' + esc(r.coupon) + '</span>' : '') + (r.attended ? '<span class="sm-pill paid">Attended</span>' : '') + '</div>' +
        '<div class="sm-sub">' + esc(r.email) + '</div>' +
        '<div class="sm-sub">' + (r.phone ? esc(r.phone) : '<span class="sm-warn">No phone number yet</span>') + ' &middot; ' + naira(r.amount) + ' &middot; ' + fmtDate(r.paid_at || r.created_at) + '</div>' +
        '<div class="sm-acts">' +
          (paid ? '<button type="button" class="sm-btn pri sm-open">' + ic(I.open) + 'Open their page</button>' : '') +
          (r.phone ? '<a class="sm-btn wa" target="_blank" rel="noopener" href="https://wa.me/' + intlPhone(r.phone) + '">' + ic(I.wa) + 'WhatsApp</a>' : '') +
          '<button type="button" class="sm-btn dng sm-del" aria-label="Delete">' + ic(I.del) + '</button>' +
        '</div></div></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.sm-card'), function (card) {
      var id = card.getAttribute('data-id'), open = card.querySelector('.sm-open'), del = card.querySelector('.sm-del');
      if (open) open.onclick = function () { openPage(id, open); };
      del.onclick = async function () {
        var row = data.rows.filter(function (x) { return String(x.id) === id; })[0];
        if (!confirm('Delete the registration of ' + (row ? row.name : 'this person') + '? This cannot be undone.')) return;
        try { await call('/api/admin/summit/registrations/' + encodeURIComponent(id), { method: 'DELETE' }); await load(true); } catch (e) { alert(e.message); }
      };
    });
  }

  function renderCheckin() {
    var paid = paidRows(), done = paid.filter(function (r) { return r.attended; }).length, tot = paid.length;
    $('smProg').style.width = (tot ? done / tot * 100 : 0) + '%';
    $('smProgTxt').innerHTML = '<span><b>' + done + '</b> checked in</span><span><b>' + (tot - done) + '</b> still to come</span><span><b>' + tot + '</b> paid in total</span>';
    var rows = group('paid').filter(function (r) {
      if (ckFilter === 'todo' && r.attended) return false;
      if (ckFilter === 'done' && !r.attended) return false;
      return matches(r, ckTerm);
    });
    var box = $('smCkList');
    if (!rows.length) { box.innerHTML = '<div class="sm-empty">' + (ckFilter === 'todo' ? 'Everyone is checked in.' : 'No one here yet.') + '</div>'; return; }
    box.innerHTML = rows.map(function (r) {
      return '<div class="sm-ck' + (r.attended ? ' done' : '') + '" data-id="' + esc(r.id) + '"><div class="sm-av av-' + esc(r.package) + '" style="width:38px;height:38px;font-size:13px">' + esc(initials(r.name)) + '</div>' +
        '<div class="sm-main"><div class="sm-name">' + esc(r.name) + '</div><div class="sm-sub">' + pkgName(r.package, r.days) + (r.phone ? ' &middot; ' + esc(r.phone) : '') + '</div></div>' +
        '<label class="sm-sw" aria-label="Attended"><input type="checkbox" class="sm-att" ' + (r.attended ? 'checked' : '') + '><i></i></label></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.sm-ck'), function (row) {
      var id = row.getAttribute('data-id'), att = row.querySelector('.sm-att');
      att.onchange = async function () {
        try { await call('/api/admin/summit/registrations/' + encodeURIComponent(id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attended: att.checked }) }); await load(true); }
        catch (e) { alert(e.message); att.checked = !att.checked; }
      };
    });
  }

  function renderExport() {
    var g = $('smGroup').value, n = group(g).length;
    $('smGroupCount').textContent = n + ' ' + (n === 1 ? 'person' : 'people') + ' in this list.';
  }

  /* ---------------- actions ---------------- */
  async function load(quiet) {
    var note = $('smNote'); if (!quiet) note.textContent = 'Loading...';
    try { data = await call('/api/admin/summit/registrations'); note.textContent = ''; render(); }
    catch (e) { note.textContent = e.message + ' (Has the phone column been added in Supabase?)'; }
  }

  /* open an attendee's own page in a new tab (organiser view, one hour) */
  async function openPage(id, btn) {
    var w = window.open('', '_blank');
    var label = btn.innerHTML; btn.disabled = true; btn.textContent = 'Opening...';
    try {
      var r = await post('/api/admin/summit/act-as', { id: id });
      var url = '/member.html#as=' + encodeURIComponent(r.token);
      if (w) w.location.href = url; else window.location.href = url;
    } catch (e) { if (w) w.close(); alert(e.message); }
    btn.disabled = false; btn.innerHTML = label;
  }

  async function addManual() {
    var name = $('smAName').value.trim(), email = $('smAEmail').value.trim();
    if (name.length < 2 || email.indexOf('@') < 1) { alert('Type a name and a valid email.'); return; }
    try {
      await post('/api/admin/summit/registrations', { name: name, email: email, phone: $('smAPhone').value, package: $('smAPkg').value, days: $('smADays').value, note: $('smANote').value });
      $('smAName').value = ''; $('smAEmail').value = ''; $('smAPhone').value = ''; $('smANote').value = ''; $('smADays').value = ''; $('smAdd').classList.remove('open');
      await load(true);
    } catch (e) { alert(e.message); }
  }

  /* ---------------- CSV ---------------- */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var rows = group($('smGroup').value);
    if (!rows.length) { $('smExMsg').textContent = 'Nothing to download for this list.'; return; }
    var lines = [['Name', 'Email', 'Phone', 'Package', 'Amount (NGN)', 'Status', 'Attended', 'Source', 'Discount code', 'Date', 'Note'].map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push([r.name, r.email, r.phone || '', pkgName(r.package, r.days), r.amount, r.status, r.attended ? 'Yes' : 'No', r.source, r.coupon || '', fmtDate(r.paid_at || r.created_at), r.note].map(csvCell).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tech-summit-participants.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    $('smExMsg').textContent = 'CSV downloaded.';
  }

  /* ---------------- PDF (drawn on this device with jsPDF, nothing is uploaded) ---------------- */
  function loadScript(src) {
    return new Promise(function (ok, bad) {
      if (window.jspdf) { ok(); return; }
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('Could not load the PDF maker. Check your internet and try again.')); };
      document.head.appendChild(s);
    });
  }
  function loadLogo() {
    return new Promise(function (ok) {
      var img = new Image(); img.onload = function () {
        try { var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); ok({ data: c.toDataURL('image/png'), w: img.naturalWidth, h: img.naturalHeight }); } catch (e) { ok(null); }
      };
      img.onerror = function () { ok(null); }; img.src = 'logo.png';
    });
  }

  async function makePdf(kind) {
    var g = $('smGroup').value, rows = group(g), msg = $('smExMsg'), btn = kind === 'list' ? $('smPdf') : $('smSheet');
    if (!rows.length) { msg.textContent = 'Nothing to put in this list.'; return; }
    var label = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing...'; msg.textContent = '';
    try {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      var logo = await loadLogo();
      var jsPDF = window.jspdf.jsPDF, doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      var W = 297, H = 210, M = 12, NAVY = [10, 28, 82], VIO = [124, 58, 237], ZEBRA = [243, 246, 255], LINE = [216, 226, 248];
      var sheet = kind === 'sheet';
      var cols = sheet
        ? [['#', 10], ['Name', 78], ['Phone', 40], ['Package', 28], ['Signature', 117]]
        : [['#', 10], ['Name', 56], ['Email', 74], ['Phone', 32], ['Package', 22], ['Status', 20], ['In', 14], ['Date', 36]];
      var RH = sheet ? 11 : 9;
      function fit(t, w) {
        t = String(t == null ? '' : t); if (doc.getTextWidth(t) <= w - 3) return t;
        while (t.length > 1 && doc.getTextWidth(t + '...') > w - 3) t = t.slice(0, -1);
        return t + '...';
      }
      function band(first) {
        doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]); doc.rect(0, 0, W, first ? 30 : 14, 'F');
        doc.setFillColor(VIO[0], VIO[1], VIO[2]); doc.rect(0, first ? 30 : 14, W, 1.6, 'F');
        if (first) {
          var x = M;
          if (logo) { var lh = 17, lw = lh * logo.w / logo.h; doc.setFillColor(255, 255, 255); doc.roundedRect(M, 6.5, lw + 6, lh + 2, 2.5, 2.5, 'F'); doc.addImage(logo.data, 'PNG', M + 3, 7.5, lw, lh); x = M + lw + 12; }
          doc.setTextColor(191, 168, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text('CLEVERMENT TECH SUMMIT 1.0  |  EXPLORING THE WORLD OF AI', x, 12);
          doc.setTextColor(255, 255, 255); doc.setFontSize(18); doc.text(sheet ? 'Attendance Sheet' : 'Participant List', x, 20.5);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(207, 224, 255);
          doc.text('Victory Baptist Church, Agosi, Ifo  |  Starts Monday 14 December 2026, 10:00am', x, 26);
        } else {
          doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('CleverMent Tech Summit 1.0  |  ' + (sheet ? 'Attendance Sheet' : 'Participant List'), M, 9);
        }
      }
      function head(y) {
        doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]); doc.rect(M, y, W - 2 * M, 8, 'F');
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
        var x = M; cols.forEach(function (c) { doc.text(c[0].toUpperCase(), x + 2, y + 5.3); x += c[1]; });
        return y + 8;
      }
      band(true);
      var a2 = rows.filter(function (r) { return r.package === '2days'; }).length, d2 = rows.filter(function (r) { return r.package === 'days'; }).length, w2 = rows.length - a2 - d2;
      doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
      doc.text(groupLabel(g) + ': ' + rows.length + (rows.length === 1 ? ' person' : ' people'), M, 40);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 103, 136);
      doc.text('2-Day: ' + a2 + '   |   2-Week: ' + w2 + '   |   Pick-Your-Days: ' + d2 + '   |   Generated ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), M, 45.5);
      var y = head(50);
      rows.forEach(function (r, i) {
        if (y + RH > H - 14) { doc.addPage(); band(false); y = head(20); }
        if (i % 2 === 0) { doc.setFillColor(ZEBRA[0], ZEBRA[1], ZEBRA[2]); doc.rect(M, y, W - 2 * M, RH, 'F'); }
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, y + RH, W - M, y + RH);
        doc.setTextColor(20, 32, 74); doc.setFontSize(9);
        var vals = sheet
          ? [String(i + 1), r.name, r.phone || '', pkgName(r.package, r.days), '']
          : [String(i + 1), r.name, r.email, r.phone || '-', pkgName(r.package, r.days), r.status === 'paid' ? 'Paid' : 'Not paid', r.attended ? 'Yes' : '', fmtDate(r.paid_at || r.created_at)];
        var x = M;
        vals.forEach(function (v, k) {
          doc.setFont('helvetica', k === 1 ? 'bold' : 'normal');
          if (!sheet && k === 5) doc.setTextColor(v === 'Paid' ? 19 : 178, v === 'Paid' ? 147 : 115, v === 'Paid' ? 95 : 0); else doc.setTextColor(20, 32, 74);
          doc.text(fit(v, cols[k][1]), x + 2, y + RH / 2 + 1.2); x += cols[k][1];
        });
        if (sheet) { doc.setDrawColor(150, 160, 190); doc.setLineWidth(0.25); doc.line(M + 10 + 78 + 40 + 28 + 4, y + RH - 2.5, W - M - 4, y + RH - 2.5); }
        y += RH;
      });
      var pages = doc.getNumberOfPages();
      for (var p = 1; p <= pages; p++) {
        doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120, 132, 165);
        doc.text('CleverMent Tech Summit 1.0  |  Confidential: for organisers only', M, H - 7);
        doc.text('Page ' + p + ' of ' + pages, W - M, H - 7, { align: 'right' });
      }
      doc.save('Tech-Summit-1.0-' + (sheet ? 'Attendance-Sheet' : 'Participant-List') + '-' + g + '.pdf');
      msg.textContent = 'PDF downloaded.';
    } catch (e) { msg.textContent = e.message || 'Could not make the PDF.'; }
    btn.disabled = false; btn.textContent = label;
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
