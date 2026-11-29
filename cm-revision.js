/* CleverMent - Revision (Theory)
   Teacher: upload documents, choose class and which students may open them.
   Student: one list with search and file-type filters; open to view, or download.
   Needs: supabase_revision.sql (database) and the matching server.js. */
(function () {
  'use strict';
  var API = (typeof BACKEND_URL !== 'undefined' && BACKEND_URL) ? BACKEND_URL : 'https://api.thecleverment.com';
  var MAX_BYTES = 15 * 1024 * 1024;
  var ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp,.gif';
  var OK_EXT = /\.(pdf|docx?|pptx?|xlsx?|txt|jpe?g|png|webp|gif)$/i;
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

  var KINDS = {
    pdf: { label: 'PDF', color: '#e0394b' },
    word: { label: 'Word', color: '#2563eb' },
    powerpoint: { label: 'PowerPoint', color: '#d9480f' },
    excel: { label: 'Excel', color: '#0f9f6e' },
    image: { label: 'Images', color: '#7c3aed' },
    other: { label: 'Other', color: '#64748b' }
  };
  function groupOf(k) { return KINDS[k] ? k : 'other'; }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtSize(n) { n = Number(n) || 0; if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB'; if (n >= 1024) return Math.round(n / 1024) + ' KB'; return n + ' B'; }
  function fmtDate(v) { var d = new Date(v); if (isNaN(d.getTime())) return ''; return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function ic(path, size) { return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>'; }
  var ICON = {
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    dl: '<path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>'
  };

  /* ---------- styles ---------- */
  function addStyles() {
    if ($('cmRevStyle')) return;
    var css = [
      '.rv-card{background:var(--p-surface,#fff);border:1px solid var(--p-line,#e2e8f5);border-radius:14px;padding:16px;margin-bottom:14px}',
      '.rv-card h4{margin:0 0 10px;font-size:16px}',
      '.rv-row{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--p-line,#e2e8f5);border-radius:12px;background:var(--p-surface,#fff);margin-bottom:10px}',
      '.rv-row.rv-click{cursor:pointer}',
      '.rv-row.rv-click:hover{border-color:var(--p-blue,#2563eb)}',
      '.rv-badge{flex:0 0 auto;width:46px;height:52px;border-radius:10px;color:#fff;display:flex;align-items:center;justify-content:center;font:700 11px/1 Inter,Arial,sans-serif;letter-spacing:.03em;text-transform:uppercase}',
      '.rv-main{flex:1;min-width:0}',
      '.rv-title{font-weight:700;font-size:15px;line-height:1.3;overflow-wrap:anywhere}',
      '.rv-meta{font-size:12.5px;color:var(--p-muted,#5b6b8c);margin-top:3px;overflow-wrap:anywhere}',
      '.rv-note{font-size:13px;margin-top:5px;color:var(--p-text,#1e2b4f)}',
      '.rv-actions{display:flex;gap:6px;flex:0 0 auto}',
      '.rv-ibtn{width:38px;height:38px;border-radius:10px;border:1px solid var(--p-line-2,#d3dcee);background:var(--p-surface-2,#f8faff);color:var(--p-ink,#0f1b3d);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}',
      '.rv-ibtn:hover{border-color:var(--p-blue,#2563eb);color:var(--p-blue,#2563eb)}',
      '.rv-ibtn.rv-danger:hover{border-color:#e0394b;color:#e0394b}',
      '.rv-dlbtn{display:inline-flex;align-items:center;gap:6px;border:0;border-radius:10px;background:var(--p-blue,#2563eb);color:#fff;font:600 13px Inter,Arial,sans-serif;padding:9px 13px;cursor:pointer}',
      '.rv-chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px}',
      '.rv-chip{border:1px solid var(--p-line-2,#d3dcee);background:var(--p-surface,#fff);color:var(--p-ink,#0f1b3d);border-radius:999px;padding:7px 14px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}',
      '.rv-chip.on{background:var(--p-blue,#2563eb);border-color:var(--p-blue,#2563eb);color:#fff}',
      '.rv-search{position:relative}',
      '.rv-search svg{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:var(--p-muted,#5b6b8c);pointer-events:none}',
      '.rv-search input{width:100%;box-sizing:border-box;padding:12px 14px 12px 40px;border-radius:12px;border:1px solid var(--p-line-2,#d3dcee);background:var(--p-surface,#fff);color:var(--p-ink,#0f1b3d);font-size:15px}',
      '.rv-empty{padding:26px 10px;text-align:center;color:var(--p-muted,#5b6b8c);font-size:14px}',
      '.rv-students{max-height:240px;overflow:auto;border:1px solid var(--p-line,#e2e8f5);border-radius:10px;padding:6px 10px;margin-top:8px}',
      '.rv-students label{display:flex;gap:10px;align-items:center;padding:7px 0;font-size:14px;cursor:pointer;border-bottom:1px solid var(--p-line,#e2e8f5)}',
      '.rv-students label:last-child{border-bottom:0}',
      '.rv-students input{width:18px;height:18px}',
      '.rv-radio{display:flex;gap:10px;align-items:flex-start;padding:8px 0;cursor:pointer;font-size:14px}',
      '.rv-radio input{margin-top:3px;width:18px;height:18px}',
      '.rv-status{font-size:13.5px;margin-top:10px}',
      '.rv-viewer{position:fixed;inset:0;z-index:100002;background:var(--p-bg,#f3f6fc);display:flex;flex-direction:column}',
      '.rv-vbar{display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--p-surface,#fff);border-bottom:1px solid var(--p-line,#e2e8f5)}',
      '.rv-vtitle{flex:1;min-width:0;font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.rv-vbody{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px 8px}',
      '.rv-vbody iframe{width:100%;height:100%;min-height:70vh;border:0;border-radius:8px;background:#fff}',
      '.rv-pdf{display:flex;flex-direction:column;align-items:center;gap:10px}',
      '.rv-page{background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);border-radius:4px;overflow:hidden;max-width:100%}',
      '.rv-page canvas{display:block;width:100%;height:auto}',
      '.rv-img{display:block;max-width:100%;margin:0 auto;border-radius:8px;background:#fff;cursor:zoom-in}',
      '.rv-img.zoom{max-width:none;width:190%;cursor:zoom-out}',
      '.rv-text{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--p-surface,#fff);border:1px solid var(--p-line,#e2e8f5);border-radius:10px;padding:14px;font-size:14px;line-height:1.55}',
      '.rv-center{max-width:420px;margin:60px auto;text-align:center;font-size:14.5px;color:var(--p-text,#1e2b4f)}',
      '.rv-modal{position:fixed;inset:0;z-index:100001;background:rgba(15,23,42,.58);display:flex;align-items:center;justify-content:center;padding:16px}',
      '.rv-box{background:var(--p-surface,#fff);color:var(--p-ink,#0f1b3d);border-radius:16px;width:100%;max-width:520px;max-height:92vh;overflow:auto;padding:18px}',
      '@media(max-width:560px){.rv-row{flex-wrap:wrap}.rv-actions{width:100%;justify-content:flex-end}}'
    ].join('\n');
    var st = document.createElement('style'); st.id = 'cmRevStyle'; st.textContent = css; document.head.appendChild(st);
  }

  /* ---------- auth + requests ---------- */
  function teacherHeaders(extra) {
    var a = '', t = '', act = '';
    try { a = localStorage.getItem('cleverment_admin_token') || ''; t = localStorage.getItem('cleverment_teacher_token') || ''; act = localStorage.getItem('cleverment_admin_act_as_teacher') || ''; } catch (e) {}
    var tok = (a && act) ? a : (t || a);
    return Object.assign({ 'Authorization': 'Bearer ' + tok }, extra || {});
  }
  function studentHeaders() {
    var t = ''; try { t = localStorage.getItem('cleverment_student_token') || ''; } catch (e) {}
    return { 'Authorization': 'Bearer ' + t };
  }
  async function call(url, opts, who) {
    var r;
    try { r = await fetch(API + url, opts); } catch (e) { throw new Error('Could not reach the server. Check your connection and try again.'); }
    var d = {}; try { d = await r.json(); } catch (e) {}
    if (r.status === 401 && who === 'student' && typeof studentLogout === 'function') { studentLogout(); throw new Error('Please log in again.'); }
    if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.');
    return d;
  }

  /* ---------- shared pieces ---------- */
  function badge(d) {
    var g = groupOf(d.kind), c = KINDS[g].color;
    return '<div class="rv-badge" style="background:' + c + '">' + esc(String(d.ext || 'file').slice(0, 4)) + '</div>';
  }
  function readAsDataUrl(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result || '')); };
      fr.onerror = function () { rej(new Error('Could not read ' + file.name)); };
      fr.readAsDataURL(file);
    });
  }

  /* ---------- viewer (used by teacher and student) ---------- */
  var pdfLoading = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfLoading) return pdfLoading;
    pdfLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = PDFJS + 'pdf.min.js';
      s.onload = function () {
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; } catch (e) {}
        res(window.pdfjsLib);
      };
      s.onerror = function () { pdfLoading = null; rej(new Error('pdf')); };
      document.head.appendChild(s);
    });
    return pdfLoading;
  }

  var viewerPdf = null;
  function closeViewer() {
    var v = $('rvViewer'); if (v) v.remove();
    document.body.style.overflow = '';
    if (viewerPdf) { try { viewerPdf.destroy(); } catch (e) {} viewerPdf = null; }
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') closeViewer(); }

  async function startDownload(getUrl, fileName, statusEl) {
    try {
      if (statusEl) statusEl.textContent = 'Preparing download...';
      var d = await getUrl(true);
      var a = document.createElement('a');
      a.href = d.url; a.download = fileName || ''; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      if (statusEl) statusEl.textContent = '';
    } catch (e) { if (statusEl) statusEl.textContent = e.message; else alert(e.message); }
  }

  function renderPdf(body, url) {
    return loadPdfJs().then(function (lib) { return lib.getDocument({ url: url }).promise; }).then(function (pdf) {
      viewerPdf = pdf;
      body.innerHTML = '';
      var wrap = document.createElement('div'); wrap.className = 'rv-pdf'; body.appendChild(wrap);
      var width = Math.max(260, Math.min(body.clientWidth - 16, 1000));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      return pdf.getPage(1).then(function (first) {
        var v1 = first.getViewport({ scale: 1 });
        var guess = (width / v1.width) * v1.height;
        var boxes = [], done = {};
        for (var i = 1; i <= pdf.numPages; i++) {
          var box = document.createElement('div'); box.className = 'rv-page';
          box.style.width = width + 'px'; box.style.height = Math.round(guess) + 'px'; box.setAttribute('data-n', i);
          wrap.appendChild(box); boxes.push(box);
        }
        function paint(n) {
          if (done[n]) return; done[n] = true;
          pdf.getPage(n).then(function (page) {
            var base = page.getViewport({ scale: 1 });
            var scale = width / base.width;
            var vp = page.getViewport({ scale: scale * dpr });
            var cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
            var b = boxes[n - 1]; b.style.height = Math.round(base.height * scale) + 'px';
            return page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function () { b.appendChild(cv); });
          }).catch(function () { done[n] = false; });
        }
        if ('IntersectionObserver' in window) {
          var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) { if (en.isIntersecting) { paint(Number(en.target.getAttribute('data-n'))); io.unobserve(en.target); } });
          }, { root: body, rootMargin: '900px 0px' });
          boxes.forEach(function (b) { io.observe(b); });
        } else { boxes.forEach(function (b, k) { paint(k + 1); }); }
      });
    });
  }

  async function openViewer(o) {
    // o: { title, fileName, kind, ext, getUrl(download) }
    addStyles(); closeViewer();
    var v = document.createElement('div'); v.id = 'rvViewer'; v.className = 'rv-viewer';
    v.innerHTML = '<div class="rv-vbar"><button type="button" class="rv-ibtn" id="rvVBack" aria-label="Close" title="Close">' + ic(ICON.back, 20) + '</button>' +
      '<div class="rv-vtitle">' + esc(o.title) + '</div>' +
      '<button type="button" class="rv-dlbtn" id="rvVDl" aria-label="Download">' + ic(ICON.dl, 16) + '<span>Download</span></button></div>' +
      '<div class="rv-vbody" id="rvVBody"><div class="rv-center">Opening document...</div></div>';
    document.body.appendChild(v);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    var body = $('rvVBody');
    $('rvVBack').onclick = closeViewer;
    $('rvVDl').onclick = function () { startDownload(o.getUrl, o.fileName, null); };

    function fallback(msg) {
      body.innerHTML = '<div class="rv-center"><p>' + esc(msg) + '</p><p><button type="button" class="rv-dlbtn" id="rvFbDl">' + ic(ICON.dl, 16) + '<span>Download file</span></button></p><div class="rv-status" id="rvFbSt"></div></div>';
      $('rvFbDl').onclick = function () { startDownload(o.getUrl, o.fileName, $('rvFbSt')); };
    }
    var data;
    try { data = await o.getUrl(false); } catch (e) { fallback(e.message); return; }
    if (!$('rvViewer')) return;
    var url = data.url, kind = o.kind, ext = String(o.ext || '').toLowerCase();
    try {
      if (kind === 'image') {
        body.innerHTML = '<img class="rv-img" alt="' + esc(o.title) + '" src="' + esc(url) + '">';
        var im = body.querySelector('img');
        im.onclick = function () { im.classList.toggle('zoom'); };
        im.onerror = function () { fallback('This image could not be shown. You can download it instead.'); };
      } else if (kind === 'pdf') {
        await renderPdf(body, url);
      } else if (kind === 'word' || kind === 'powerpoint' || kind === 'excel') {
        body.innerHTML = '<iframe title="' + esc(o.title) + '" allowfullscreen src="https://view.officeapps.live.com/op/embed.aspx?src=' + encodeURIComponent(url) + '"></iframe>' +
          '<div class="rv-meta" style="text-align:center;margin-top:8px">If the document does not appear, tap Download at the top.</div>';
      } else if (ext === 'txt') {
        var r = await fetch(url); var txt = await r.text();
        body.innerHTML = '<div class="rv-text"></div>'; body.firstChild.textContent = txt.slice(0, 200000);
      } else {
        fallback('This file type cannot be previewed here. Please download it.');
      }
    } catch (e) { fallback('The document could not be shown here. Please download it instead.'); }
  }

  /* =====================================================
     STUDENT: Revision Section (Theory)
     ===================================================== */
  var S = { docs: [], filter: 'all', q: '' };

  function studentOpen() {
    var p = $('saPanelRevision'); if (!p) return;
    addStyles();
    if (!p.getAttribute('data-ready')) {
      p.setAttribute('data-ready', '1');
      p.innerHTML = '<div class="sa-hello"><h2>Revision Section (Theory)</h2><p>Study notes and documents shared by your teacher. Tap a document to read it, or download it.</p></div>' +
        '<div class="rv-search">' + ic(ICON.search, 18) + '<input type="search" id="rvSearch" placeholder="Search documents..." autocomplete="off" aria-label="Search documents"></div>' +
        '<div class="rv-chips" id="rvChips"></div><div id="rvList"><div class="rv-empty">Loading...</div></div>';
      $('rvSearch').addEventListener('input', function () { S.q = this.value; studentRender(); });
    }
    studentLoad();
  }
  async function studentLoad() {
    try {
      var d = await call('/api/student/revision', { headers: studentHeaders() }, 'student');
      S.docs = d.docs || [];
      S.setup = !!d.setupNeeded;
      studentRender();
    } catch (e) { var l = $('rvList'); if (l) l.innerHTML = '<div class="rv-empty" style="color:#dc3545">' + esc(e.message) + '</div>'; }
  }
  function studentRender() {
    var chips = $('rvChips'), list = $('rvList'); if (!chips || !list) return;
    var present = {}; S.docs.forEach(function (d) { present[groupOf(d.kind)] = (present[groupOf(d.kind)] || 0) + 1; });
    if (S.filter !== 'all' && !present[S.filter]) S.filter = 'all';
    var html = '<button type="button" class="rv-chip' + (S.filter === 'all' ? ' on' : '') + '" data-f="all">All (' + S.docs.length + ')</button>';
    Object.keys(KINDS).forEach(function (k) {
      if (present[k]) html += '<button type="button" class="rv-chip' + (S.filter === k ? ' on' : '') + '" data-f="' + k + '">' + KINDS[k].label + ' (' + present[k] + ')</button>';
    });
    chips.innerHTML = S.docs.length ? html : '';
    Array.prototype.forEach.call(chips.querySelectorAll('.rv-chip'), function (b) {
      b.onclick = function () { S.filter = b.getAttribute('data-f'); studentRender(); };
    });
    var q = S.q.trim().toLowerCase();
    var shown = S.docs.filter(function (d) {
      if (S.filter !== 'all' && groupOf(d.kind) !== S.filter) return false;
      if (!q) return true;
      return (d.title + ' ' + d.fileName + ' ' + (d.description || '') + ' ' + (KINDS[groupOf(d.kind)].label) + ' ' + d.ext).toLowerCase().indexOf(q) !== -1;
    });
    if (S.setup) { list.innerHTML = '<div class="rv-empty">This section is not ready yet. Please tell your teacher.</div>'; return; }
    if (!S.docs.length) { list.innerHTML = '<div class="rv-empty">No revision documents yet. When your teacher shares one, it will appear here.</div>'; return; }
    if (!shown.length) { list.innerHTML = '<div class="rv-empty">No document matches your search.</div>'; return; }
    list.innerHTML = shown.map(function (d) {
      return '<div class="rv-row rv-click" data-id="' + esc(d.id) + '" role="button" tabindex="0">' + badge(d) +
        '<div class="rv-main"><div class="rv-title">' + esc(d.title) + '</div>' +
        '<div class="rv-meta">' + esc(KINDS[groupOf(d.kind)].label) + ' · ' + fmtSize(d.size) + ' · ' + fmtDate(d.createdAt) + '</div>' +
        (d.description ? '<div class="rv-note">' + esc(d.description) + '</div>' : '') + '</div>' +
        '<div class="rv-actions"><button type="button" class="rv-dlbtn" data-dl="' + esc(d.id) + '" aria-label="Download ' + esc(d.title) + '">' + ic(ICON.dl, 16) + '<span>Download</span></button></div></div>';
    }).join('');
    Array.prototype.forEach.call(list.querySelectorAll('.rv-row'), function (row) {
      var id = row.getAttribute('data-id');
      var doc = S.docs.filter(function (x) { return String(x.id) === id; })[0];
      function getUrl(dl) { return call('/api/student/revision/' + encodeURIComponent(id) + '/url' + (dl ? '?download=1' : ''), { headers: studentHeaders() }, 'student'); }
      row.onclick = function (ev) {
        if (ev.target.closest && ev.target.closest('[data-dl]')) { ev.stopPropagation(); startDownload(getUrl, doc.fileName, null); return; }
        openViewer({ title: doc.title, fileName: doc.fileName, kind: doc.kind, ext: doc.ext, getUrl: getUrl });
      };
      row.onkeydown = function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === row) { ev.preventDefault(); row.click(); } };
    });
  }

  /* =====================================================
     TEACHER: Revision (Theory) upload page
     ===================================================== */
  var T = { cls: '', students: {}, docs: [] };

  // "Who can open it": whole class or ticked students. Returns { get() }.
  function audiencePicker(host, students, initial) {
    initial = initial || { audience: 'class', keys: [] };
    var chosen = {}; (initial.keys || []).forEach(function (k) { chosen[String(k).toLowerCase()] = true; });
    var mode = initial.audience === 'selected' ? 'selected' : 'class';
    var uid = 'rvA' + Math.random().toString(36).slice(2, 7);
    host.innerHTML = '<label class="rv-radio"><input type="radio" name="' + uid + '" value="class"' + (mode === 'class' ? ' checked' : '') + '><span><b>Whole class</b><br><span class="rv-meta">Every student on this class roster can open it.</span></span></label>' +
      '<label class="rv-radio"><input type="radio" name="' + uid + '" value="selected"' + (mode === 'selected' ? ' checked' : '') + '><span><b>Only selected students</b><br><span class="rv-meta">Tick the students who should see it.</span></span></label>' +
      '<div id="' + uid + 'L" style="display:' + (mode === 'selected' ? 'block' : 'none') + '"></div>';
    var listHost = $(uid + 'L');
    function paintList() {
      if (!students.length) { listHost.innerHTML = '<div class="rv-meta">No students on this class roster yet. Add them in Class Roster first.</div>'; return; }
      var n = Object.keys(chosen).length;
      listHost.innerHTML = '<label style="display:flex;gap:10px;align-items:center;font-weight:600;font-size:14px;margin-top:6px"><input type="checkbox" id="' + uid + 'All" style="width:18px;height:18px"' + (n === students.length ? ' checked' : '') + '> Select all (<span id="' + uid + 'N">' + n + '</span> chosen)</label>' +
        '<div class="rv-students">' + students.map(function (s) {
          var k = String(s.admissionNumber).trim().toLowerCase();
          return '<label><input type="checkbox" data-k="' + esc(k) + '"' + (chosen[k] ? ' checked' : '') + '><span>' + esc(s.name) + ' <span class="rv-meta">(' + esc(s.admissionNumber) + ')</span></span></label>';
        }).join('') + '</div>';
      var all = $(uid + 'All');
      function count() { var c = $(uid + 'N'); if (c) c.textContent = Object.keys(chosen).length; all.checked = Object.keys(chosen).length === students.length; }
      all.onchange = function () {
        chosen = {};
        Array.prototype.forEach.call(listHost.querySelectorAll('input[data-k]'), function (cb) { cb.checked = all.checked; if (all.checked) chosen[cb.getAttribute('data-k')] = true; });
        count();
      };
      Array.prototype.forEach.call(listHost.querySelectorAll('input[data-k]'), function (cb) {
        cb.onchange = function () { var k = cb.getAttribute('data-k'); if (cb.checked) chosen[k] = true; else delete chosen[k]; count(); };
      });
    }
    paintList();
    Array.prototype.forEach.call(host.querySelectorAll('input[type=radio]'), function (r) {
      r.onchange = function () { mode = r.value; listHost.style.display = mode === 'selected' ? 'block' : 'none'; };
    });
    return {
      get: function () {
        var nums = students.filter(function (s) { return chosen[String(s.admissionNumber).trim().toLowerCase()]; }).map(function (s) { return s.admissionNumber; });
        return { audience: mode, admissionNumbers: nums };
      }
    };
  }

  async function loadStudents(cls) {
    if (T.students[cls]) return T.students[cls];
    var d = await call('/api/teacher/revision/students?className=' + encodeURIComponent(cls), { headers: teacherHeaders() });
    T.students[cls] = d.students || [];
    return T.students[cls];
  }

  function teacherOpen() {
    var host = $('revTeacherHost'); if (!host) return;
    addStyles();
    if (!host.getAttribute('data-ready')) {
      host.setAttribute('data-ready', '1');
      var src = $('rosterClassSelect');
      var opts = src ? src.innerHTML : '<option value="">-- Select Class --</option>';
      host.innerHTML = '<div class="rv-card"><div class="form-group"><label for="rvClass">Class</label><select id="rvClass" class="form-input">' + opts + '</select></div>' +
        '<div id="rvFormHost"></div></div><div id="rvTList"></div>';
      var sel = $('rvClass'); sel.value = '';
      sel.onchange = function () { T.cls = sel.value; teacherClassChanged(); };
    }
    if (T.cls) teacherClassChanged(true);
  }

  async function teacherClassChanged() {
    var fh = $('rvFormHost'), lh = $('rvTList');
    if (!T.cls) { fh.innerHTML = '<p class="helper-text">Choose a class to upload revision documents for it.</p>'; lh.innerHTML = ''; return; }
    fh.innerHTML = '<p class="helper-text">Loading...</p>';
    var students = [];
    try { students = await loadStudents(T.cls); } catch (e) { fh.innerHTML = '<p class="helper-text" style="color:#dc3545">' + esc(e.message) + '</p>'; return; }
    fh.innerHTML = '<h4>Upload documents</h4>' +
      '<div class="form-group"><label for="rvFile">Files (PDF, Word, PowerPoint, Excel, TXT or images, up to 15 MB each)</label><input type="file" id="rvFile" class="form-input" multiple accept="' + ACCEPT + '"></div>' +
      '<div class="form-group"><label for="rvTitle">Title (optional, used when you pick one file)</label><input type="text" id="rvTitle" class="form-input" maxlength="150" placeholder="e.g. Photosynthesis notes"></div>' +
      '<div class="form-group"><label for="rvDesc">Note for students (optional)</label><input type="text" id="rvDesc" class="form-input" maxlength="500" placeholder="e.g. Read pages 1 to 5 before Friday"></div>' +
      '<div class="form-group"><label>Who can open it</label><div id="rvAud"></div></div>' +
      '<button type="button" class="primary-btn" id="rvUpBtn" style="display:inline-flex;align-items:center;gap:8px">' + ic(ICON.upload, 18) + '<span>Upload</span></button>' +
      '<div class="rv-status" id="rvUpStatus" role="status"></div>';
    var picker = audiencePicker($('rvAud'), students, { audience: 'class', keys: [] });
    $('rvUpBtn').onclick = function () { teacherUpload(picker); };
    teacherLoadList();
  }

  async function teacherUpload(picker) {
    var st = $('rvUpStatus'), btn = $('rvUpBtn'), fileEl = $('rvFile');
    var files = Array.prototype.slice.call(fileEl.files || []);
    function say(m, bad) { st.style.color = bad ? '#dc3545' : ''; st.textContent = m; }
    if (!files.length) { say('Please choose at least one file.', true); return; }
    var aud = picker.get();
    if (aud.audience === 'selected' && !aud.admissionNumbers.length) { say('Tick at least one student, or choose Whole class.', true); return; }
    var bad = files.filter(function (f) { return !OK_EXT.test(f.name) || f.size > MAX_BYTES || !f.size; });
    if (bad.length) { say(bad[0].name + ': this file type is not supported or is larger than 15 MB (or empty).', true); return; }
    btn.disabled = true;
    var title = (files.length === 1 ? ($('rvTitle').value || '').trim() : ''), desc = ($('rvDesc').value || '').trim();
    var okCount = 0, errors = [];
    for (var i = 0; i < files.length; i++) {
      say('Uploading ' + (i + 1) + ' of ' + files.length + ': ' + files[i].name + ' ... please keep this page open.');
      try {
        var dataUrl = await readAsDataUrl(files[i]);
        await call('/api/teacher/revision', {
          method: 'POST', headers: teacherHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ className: T.cls, fileName: files[i].name, title: title, description: desc, dataUrl: dataUrl, audience: aud.audience, admissionNumbers: aud.admissionNumbers })
        });
        okCount++;
      } catch (e) { errors.push(files[i].name + ': ' + e.message); }
    }
    btn.disabled = false;
    if (okCount) { fileEl.value = ''; $('rvTitle').value = ''; $('rvDesc').value = ''; }
    if (errors.length) say((okCount ? okCount + ' uploaded. ' : '') + 'Problem: ' + errors.join(' | '), true);
    else say(okCount + (okCount === 1 ? ' document' : ' documents') + ' uploaded. Students you chose can open it now.');
    teacherLoadList();
  }

  async function teacherLoadList() {
    var lh = $('rvTList'); if (!lh || !T.cls) return;
    lh.innerHTML = '<div class="rv-empty">Loading documents...</div>';
    try {
      var d = await call('/api/teacher/revision?className=' + encodeURIComponent(T.cls), { headers: teacherHeaders() });
      if (d.setupNeeded) { lh.innerHTML = '<div class="rv-empty" style="color:#dc3545">Run supabase_revision.sql in Supabase first.</div>'; return; }
      T.docs = d.docs || [];
      teacherRenderList();
    } catch (e) { lh.innerHTML = '<div class="rv-empty" style="color:#dc3545">' + esc(e.message) + '</div>'; }
  }

  function teacherRenderList() {
    var lh = $('rvTList');
    if (!T.docs.length) { lh.innerHTML = '<div class="rv-empty">No documents uploaded for this class yet.</div>'; return; }
    lh.innerHTML = '<h4 style="margin:6px 0 10px">Uploaded for ' + esc(T.cls) + ' (' + T.docs.length + ')</h4>' + T.docs.map(function (d) {
      var who = d.audience === 'selected' ? d.admissionKeys.length + (d.admissionKeys.length === 1 ? ' student' : ' students') : 'Whole class';
      return '<div class="rv-row" data-id="' + esc(d.id) + '">' + badge(d) +
        '<div class="rv-main"><div class="rv-title">' + esc(d.title) + '</div>' +
        '<div class="rv-meta">' + esc(d.fileName) + ' · ' + fmtSize(d.size) + ' · ' + fmtDate(d.createdAt) + ' · Visible to: ' + esc(who) + '</div>' +
        (d.description ? '<div class="rv-note">' + esc(d.description) + '</div>' : '') + '</div>' +
        '<div class="rv-actions">' +
        '<button type="button" class="rv-ibtn" data-a="view" title="View" aria-label="View">' + ic(ICON.eye) + '</button>' +
        '<button type="button" class="rv-ibtn" data-a="edit" title="Edit" aria-label="Edit">' + ic(ICON.edit) + '</button>' +
        '<button type="button" class="rv-ibtn rv-danger" data-a="del" title="Delete" aria-label="Delete">' + ic(ICON.trash) + '</button></div></div>';
    }).join('');
    Array.prototype.forEach.call(lh.querySelectorAll('.rv-row'), function (row) {
      var id = row.getAttribute('data-id');
      var doc = T.docs.filter(function (x) { return String(x.id) === id; })[0];
      row.querySelector('[data-a=view]').onclick = function () {
        openViewer({ title: doc.title, fileName: doc.fileName, kind: doc.kind, ext: doc.ext,
          getUrl: function (dl) { return call('/api/teacher/revision/' + encodeURIComponent(id) + '/url' + (dl ? '?download=1' : ''), { headers: teacherHeaders() }); } });
      };
      row.querySelector('[data-a=edit]').onclick = function () { teacherEdit(doc); };
      row.querySelector('[data-a=del]').onclick = async function () {
        if (!confirm('Delete "' + doc.title + '"? Students will no longer see it.')) return;
        try { await call('/api/teacher/revision/' + encodeURIComponent(id), { method: 'DELETE', headers: teacherHeaders() }); teacherLoadList(); }
        catch (e) { alert(e.message); }
      };
    });
  }

  async function teacherEdit(doc) {
    var students = [];
    try { students = await loadStudents(doc.className); } catch (e) { alert(e.message); return; }
    var m = document.createElement('div'); m.className = 'rv-modal';
    m.innerHTML = '<div class="rv-box" role="dialog" aria-modal="true"><h4>Edit document</h4>' +
      '<div class="form-group"><label for="rvEt">Title</label><input type="text" id="rvEt" class="form-input" maxlength="150" value="' + esc(doc.title) + '"></div>' +
      '<div class="form-group"><label for="rvEd">Note for students</label><input type="text" id="rvEd" class="form-input" maxlength="500" value="' + esc(doc.description) + '"></div>' +
      '<div class="form-group"><label>Who can open it</label><div id="rvEa"></div></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button type="button" class="secondary-btn" id="rvEc">Cancel</button><button type="button" class="primary-btn" id="rvEs">Save</button></div>' +
      '<div class="rv-status" id="rvEst" role="status"></div></div>';
    document.body.appendChild(m);
    var picker = audiencePicker($('rvEa'), students, { audience: doc.audience, keys: doc.admissionKeys });
    function close() { m.remove(); }
    $('rvEc').onclick = close;
    m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
    $('rvEs').onclick = async function () {
      var a = picker.get(), st = $('rvEst');
      if (a.audience === 'selected' && !a.admissionNumbers.length) { st.style.color = '#dc3545'; st.textContent = 'Tick at least one student, or choose Whole class.'; return; }
      $('rvEs').disabled = true; st.style.color = ''; st.textContent = 'Saving...';
      try {
        await call('/api/teacher/revision/' + encodeURIComponent(doc.id), {
          method: 'PUT', headers: teacherHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ title: $('rvEt').value, description: $('rvEd').value, audience: a.audience, admissionNumbers: a.admissionNumbers })
        });
        close(); teacherLoadList();
      } catch (e) { st.style.color = '#dc3545'; st.textContent = e.message; $('rvEs').disabled = false; }
    };
  }

  /* ---------- hook into the existing menus ---------- */
  function hook() {
    try {
      if (typeof CM_FEATURE_CATALOG !== 'undefined' && !CM_FEATURE_CATALOG.some(function (k) { return k.key === 'revisionTheory'; })) {
        CM_FEATURE_CATALOG.push({ key: 'revisionTheory', label: 'Revision (Theory)', detail: 'Menu: upload revision documents for students' });
      }
      if (typeof CM_TEACHER_NAV_FEATURES !== 'undefined') CM_TEACHER_NAV_FEATURES.revisionSection = 'revisionTheory';
    } catch (e) {}

    var origStudent = window.studentAreaShow;
    window.studentAreaShow = function (p) {
      var r = typeof origStudent === 'function' ? origStudent.apply(this, arguments) : undefined;
      var panel = $('saPanelRevision');
      if (panel) panel.style.display = (p === 'revision') ? 'block' : 'none';
      if (p === 'revision') studentOpen();
      return r;
    };

    var origTeacher = window.showTeacherSection;
    window.showTeacherSection = function (panelId) {
      var r = typeof origTeacher === 'function' ? origTeacher.apply(this, arguments) : undefined;
      if (panelId === 'revisionSection') {
        var off = false; try { off = typeof cmTeacherFeatureOff === 'function' && cmTeacherFeatureOff('revisionTheory'); } catch (e) {}
        if (!off) teacherOpen();
      }
      return r;
    };
  }
  hook();
})();
