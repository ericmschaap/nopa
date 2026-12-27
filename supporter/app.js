// Korda supporter page. No build step, no account: everything goes through the SQL functions
// the anon key may call, plus one upload into the notes bucket.
(function () {
  'use strict';

  var CONFIG = window.NOPA_CONFIG || {};
  var SAMPLE_RATE = 22050;      // stored messages are mono 16-bit WAV at this rate
  var MAX_SECONDS = 60;
  var SHOWN = 8;                // coming sessions listed before "more sessions"
  var MAX_CHARS = 280;           // text only for now (#41)
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var WORDS = { light: 'easy', hard: 'hard', big: 'big' };   // replaced by the circle's own words (#43)

  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var token = params.get('c');
  var stopToken = params.get('stop');   // "stop these" link from an opened email

  var circle = null;            // { name, athlete_name, finish_date, words, sessions_together }
  var plan = [];                // [{ id, day, kind, minutes, title, messages }]
  var picked = null;            // a day (YYYY-MM-DD) picked from the coming sessions
  var target = null;            // the session the message is for; null is "any time"
  var recording = null;
  var note = null;              // { wav, durationMs, url }
  var mode = 'text';            // 'text' or 'voice'
  var shown = SHOWN;
  var lastSent = null;          // { t: delete token, ... } of the message just sent
  var status = {};              // delete token -> { opened_at, thanked_at, reply_kind, reply_body, email_asked }
  var emailReady = null;        // can this Korda send "they opened it" emails? (needs a sending address)

  // ---------- backend ----------
  function headers(extra) {
    var h = { apikey: CONFIG.supabaseAnonKey, Authorization: 'Bearer ' + CONFIG.supabaseAnonKey };
    for (var k in extra) h[k] = extra[k];
    return h;
  }
  function rpc(name, args) {
    return fetch(CONFIG.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(args),
    }).then(function (res) {
      return res.text().then(function (text) {
        var body = text ? JSON.parse(text) : null;
        if (!res.ok) throw new Error((body && body.message) || 'Request failed');
        return body;
      });
    });
  }
  function uploadWav(path, blob) {
    return fetch(CONFIG.supabaseUrl + '/storage/v1/object/notes/' + path, {
      method: 'POST', headers: headers({ 'Content-Type': 'audio/wav' }), body: blob,
    }).then(function (res) { if (!res.ok) throw new Error('Upload failed'); });
  }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  // ---------- what this browser sent (kept only here, to show "opened" and to remove it) ----------
  var KEY = 'nopa.sent.' + token;
  function mine() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function saveMine(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* private mode: nothing kept */ } }
  function rememberName(name) { try { localStorage.setItem('nopa.name', name); } catch (e) { /* fine */ } }
  function savedName() { try { return localStorage.getItem('nopa.name') || ''; } catch (e) { return ''; } }
  // A random key for this browser, so the athlete can remove a sender without anyone having an
  // account. Only its hash is stored with the message.
  var senderKey = (function () {
    var k = null;
    try { k = localStorage.getItem('nopa.sender'); } catch (e) { /* private mode */ }
    if (!/^[0-9a-f]{32,64}$/.test(k || '')) {
      k = uuid().replace(/-/g, '');
      try { localStorage.setItem('nopa.sender', k); } catch (e) { /* kept for this visit only */ }
    }
    return k;
  })();
  function loadStatus() {
    var list = mine();
    if (!list.length) return Promise.resolve();
    return rpc('my_sent_messages', { p_delete_tokens: list.map(function (m) { return m.t; }) }).then(function (rows) {
      var known = {};
      status = {};
      (rows || []).forEach(function (r) { known[r.delete_token] = true; status[r.delete_token] = r; });
      // Removed by the athlete, or gone with the goal: forget it here too.
      saveMine(list.filter(function (m) { return known[m.t]; }));
    }).catch(function () { /* show what we have */ });
  }
  function removeMine(t) {
    return rpc('remove_my_message', { p_delete_token: t }).then(function () {
      saveMine(mine().filter(function (m) { return m.t !== t; }));
    });
  }

  // Where "start your own circle" goes, with the moment that brought them (no names, see 013).
  function startUrl(source) {
    var base = CONFIG.appUrl || '../app/';
    try {
      var u = new URL(base, location.href);
      u.searchParams.set('from', source); u.searchParams.set('ref', token);
      return u.toString();
    } catch (e) { return base; }
  }
  // The athlete's own app keeps the share links of their circles in this browser (same site).
  function isMyOwnCircle() {
    try { return JSON.parse(localStorage.getItem('nopa.mine') || '[]').indexOf(token) >= 0; } catch (e) { return false; }
  }
  function replyAudio(t) {
    return fetch(CONFIG.supabaseUrl + '/functions/v1/korda-reply', {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ token: t }),
    }).then(function (res) { if (!res.ok) throw new Error('reply'); return res.json(); })
      .then(function (b) { if (!b || !b.url) throw new Error('reply'); return b.url; });
  }

  // ---------- days and words ----------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function daysBetween(a, b) { var x = parse(a), y = parse(b); return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5); }
  function dayLabel(s) {
    var today = iso(new Date()), n = daysBetween(today, s), d = parse(s);
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow';
    return n < 7 ? DAYS[d.getDay()] : DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  }
  function word(kind) { var w = (circle && circle.words && circle.words[kind]) || WORDS[kind]; return /^(easy|hard|big|light|long)$/i.test(w) ? w + ' one' : w; }
  function withArticle(w) { return /[^s]s$|^(technique|training)$/i.test(w) ? w : (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w; }
  function phrase(s) { var l = dayLabel(s.day); return (l === 'Today' || l === 'Tomorrow' ? l.toLowerCase() : l) + "'s " + word(s.kind); }
  function mmss(ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function who() { return circle.athlete_name || 'them'; }
  function sessionOn(day) { for (var i = 0; i < plan.length; i++) if (plan[i].day === day) return plan[i]; return null; }
  var picking = false;          // is the list of other days open?
  function setField(top, bottom) {
    document.body.className = 'on-' + bottom;   // what shows past the end of the page
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--' + top).trim();
  }
  function show(view) {
    ['loading', 'notfound', 'offline', 'pick', 'note', 'sent'].forEach(function (v) { $('v-' + v).hidden = v !== view; });
    var place = window.KORDA_PLACES[sport()];
    if (view === 'pick') setField(place.top, $('p-rest').hidden ? place.bottom : 'cream');
    else if (view === 'sent') setField(place.top, 'cream');
    else if (view === 'note') setField('cobalt', 'cobalt');
    else setField('sun', 'sun');
    window.scrollTo(0, 0);
  }

  // ---------- the place ----------
  // The link carries the circle's session words, not its sport; a word the athlete left as it was
  // names the sport. Renamed all three? Then the road, which suits any goal.
  var SPORT_WORDS = {
    run: ['easy run', 'intervals', 'long run'], swim: ['easy swim', 'sets', 'long swim'],
    lift: ['technique', 'heavy day', 'max day'], climb: ['short outing', 'training', 'big day'],
  };
  function sport() {
    var w = (circle && circle.words) || {}, kinds = ['light', 'hard', 'big'];
    for (var k in SPORT_WORDS) for (var i = 0; i < 3; i++) if (w[kinds[i]] === SPORT_WORDS[k][i]) return k;
    return 'other';
  }
  var FILLS = ['#FFFFFF', '#F7A8B8', '#8FD0F2', '#FFE08A', '#B7E3C8', '#FFC2A3'];
  /** The place, a plain dot per person already there (never who), and a free spot, or yours. */
  function drawPlace(box, there, me) {
    var id = sport(), sc = window.KORDA_SCENES[id], place = window.KORDA_PLACES[id];
    var n = Math.min(there, sc.spots.length - 1), dots = '';
    for (var i = 0; i < n; i++) dots += '<circle cx="' + sc.spots[i][0] + '" cy="' + sc.spots[i][1] + '" r="13" fill="' + FILLS[i % FILLS.length] + '" stroke="#16161D" stroke-width="2"/>';
    var s = sc.spots[n];
    dots += me ? '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="17" fill="#fff" stroke="#16161D" stroke-width="3"/><text x="' + s[0] + '" y="' + (s[1] + 6) + '" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="17" fill="#16161D"></text>'
      : '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="15" fill="#fff" fill-opacity=".55" stroke="#16161D" stroke-width="2.5" stroke-dasharray="5 4"/>';
    box.innerHTML = '<svg viewBox="0 0 390 364" role="img" preserveAspectRatio="xMidY' + (id === 'run' || id === 'swim' ? 'Mid' : 'Max') + ' meet">' + sc.art + dots + '</svg>';
    var svg = box.firstChild;
    svg.setAttribute('aria-label', sc.label + (me ? ', with you in it' : ', with a free spot for you'));
    if (me) svg.querySelector('text').textContent = Array.from(me.trim())[0].toLocaleUpperCase();
    var poster = box.parentNode;
    poster.querySelector('header').className = 'on-' + place.top; box.className = 'place on-' + place.top;
    poster.querySelector('.under').className = 'under on-' + place.bottom;
    poster.querySelector('.arch path').setAttribute('fill', 'var(--' + place.bottom + ')');
  }

  // ---------- one session to be there for, and the others behind "another day" (#43) ----------
  function comingSessions() { var today = iso(new Date()); return plan.filter(function (s) { return s.day >= today; }); }
  function there(n) { return n === 0 ? 'No one is there yet.' : n === 1 ? 'One person is already there.' : n + ' people are already there.'; }
  function drawDays(chosen) {
    var box = $('p-cal'), open = comingSessions();
    box.textContent = '';
    open.slice(0, shown).forEach(function (s) {
      var d = parse(s.day);
      var b = el('button', 's' + (s.day === chosen ? ' sel' : ''));
      var what = dayLabel(s.day) + ': ' + word(s.kind) + (s.title ? ', ' + s.title : '');
      b.appendChild(el('span', null, what));
      b.appendChild(el('span', 'who', s.messages === 0 ? 'open' : s.messages === 1 ? '1 is there' : s.messages + ' are there'));
      b.setAttribute('data-day', s.day);
      b.setAttribute('aria-label', DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + what + ', ' +
        (s.messages === 0 ? 'no one yet' : s.messages === 1 ? '1 message' : s.messages + ' messages'));
      b.onclick = function () { picked = s.day; picking = false; drawPick(); window.scrollTo(0, 0); };
      box.appendChild(b);
    });
    $('p-more').hidden = open.length <= shown;
    $('p-days').hidden = !picking;
    $('p-other').hidden = open.length < 2;
    $('p-other').setAttribute('aria-expanded', String(picking));
  }
  function titleSize(name) { var n = name.length, w = Math.max.apply(null, name.split(/\s+/).map(function (x) { return x.length; }));
    return n <= 9 && w <= 8 ? 'l' : n <= 18 && w <= 11 ? 'm' : n <= 32 && w <= 15 ? 's' : 'xs'; }
  function drawPick() {
    var name = who(), open = comingSessions(), sent = mine().map(function (m) { return m.day; });
    // The next session they are not there for yet, unless they picked one.
    var s = (picked && sessionOn(picked)) || open.filter(function (x) { return sent.indexOf(x.day) < 0; })[0] || open[0] || null, d = parse(circle.finish_date);
    var chosen = s ? s.day : null;
    $('p-who').textContent = (circle.athlete_name || 'Someone close to you') + ' is working towards';
    $('p-name').textContent = circle.name; $('p-name').className = titleSize(circle.name);
    $('p-date').textContent = d.getDate() + ' ' + MONTHS[d.getMonth()];
    document.title = circle.name + ' – Korda';
    drawPlace($('p-place'), s ? s.messages : 0, null);
    $('p-ask').textContent = s
      ? dayLabel(s.day) + ', ' + name + ' has ' + withArticle(word(s.kind)) + (s.title ? ': ' + s.title : '') + '.'
      : 'Be there for ' + name + "'s next training day.";
    $('p-why').textContent = (s ? there(s.messages) + ' ' : '') + 'Leave a few words, and ' + name + ' reads them ' +
      (!s ? 'on the day.' : dayLabel(s.day) === 'Today' ? 'today.' : 'that morning.');
    $('p-go').textContent = !s ? 'Leave a message' : s.messages === 0 ? 'Be the first' : 'Be there too';
    $('p-go').onclick = function () { openNote(s); };
    $('p-any').hidden = !s;
    drawDays(chosen);
    drawMine();
    var n = circle.sessions_together || 0;
    $('together-head').hidden = n === 0;
    $('together-head').textContent = n === 1 ? 'One session together so far' : n + ' sessions together so far';
    $('p-rest').hidden = n === 0 && $('p-mine').hidden;
    $('p-yours').hidden = !isMyOwnCircle();
    $('p-open-app').href = CONFIG.appUrl || '../app/';
  }
  function sentLabel(m) {
    var today = iso(new Date());
    if (!m.day) return 'Any time';
    return m.day < today ? DAYS[parse(m.day).getDay()] + ' ' + parse(m.day).getDate() + ' ' + MONTHS[parse(m.day).getMonth()] : dayLabel(m.day);
  }
  function drawMine() {
    var list = mine(), box = $('p-mine-list'), anyOpened = false, name = who();
    $('p-mine').hidden = !list.length;
    box.textContent = '';
    list.forEach(function (m) {
      var st = status[m.t] || {}, item = el('div', 'sent'), row = el('div', 'row'), left = el('span');
      if (st.opened_at) anyOpened = true;
      left.appendChild(document.createTextNode(sentLabel(m) + (m.kind === 'voice' ? ', voice' : '') + ' · '));
      left.appendChild(el('span', st.opened_at ? 'opened' : 'soft', st.opened_at ? name + ' opened it' : 'not opened yet'));
      var rm = el('button', 'txt', 'remove');
      rm.onclick = function () {
        rm.disabled = true;
        removeMine(m.t).then(function () { return load(); }).then(function () { drawPick(); show('pick'); }).catch(function () { rm.disabled = false; });
      };
      row.appendChild(left); row.appendChild(rm); item.appendChild(row);
      if (st.thanked_at || st.reply_kind) {
        var back = el('div', 'back');
        if (st.thanked_at) back.appendChild(el('p', null, '♥ ' + name + ' sent you a heart'));
        if (st.reply_kind === 'text') back.appendChild(el('p', null, name + ' wrote back: “' + st.reply_body + '”'));
        if (st.reply_kind === 'voice') {
          var play = el('button', 'txt', 'Play ' + name + "'s reply" + (st.reply_duration_ms ? ' (' + mmss(st.reply_duration_ms) + ')' : ''));
          play.onclick = function () {
            play.disabled = true;
            replyAudio(m.t).then(function (url) {
              var a = el('audio'); a.controls = true; a.src = url; back.replaceChild(a, play); a.play().catch(function () {});
            }).catch(function () { play.disabled = false; play.textContent = "That didn't load. Try again"; });
          };
          back.appendChild(play);
        }
        item.appendChild(back);
      }
      box.appendChild(item);
    });
    // The moment they see it landed is the moment to ask, quietly, about their own goal.
    $('p-recruit').hidden = !anyOpened || isMyOwnCircle();
    $('p-own').href = startUrl('opened_on_link');
  }
  function load() {
    return Promise.all([rpc('get_circle_by_token', { p_token: token }), rpc('get_plan_by_token', { p_token: token })]).then(function (r) {
      if (!r[0] || !r[0].length) { var e = new Error('not found'); e.notFound = true; throw e; }
      circle = r[0][0]; plan = r[1] || [];
      return loadStatus();
    });
  }

  // ---------- audio: whatever the browser recorded -> mono 16-bit WAV ----------
  // An OfflineAudioContext decodes (and resamples) without touching the device's audio output.
  function decodeToMono(blob) {
    return blob.arrayBuffer().then(function (ab) {
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var ctx = new OAC(1, SAMPLE_RATE, SAMPLE_RATE);
      return new Promise(function (res, rej) {
        var p = ctx.decodeAudioData(ab, res, rej);
        if (p && p.catch) p.catch(rej);
      });
    }).then(function (buf) {
      var n = buf.length, mono = new Float32Array(n), ch = buf.numberOfChannels;
      for (var c = 0; c < ch; c++) {
        var d = buf.getChannelData(c);
        for (var i = 0; i < n; i++) mono[i] += d[i] / ch;
      }
      if (buf.sampleRate !== SAMPLE_RATE) {   // the browser did not resample: do it linearly
        var ratio = buf.sampleRate / SAMPLE_RATE, m = Math.floor(n / ratio), out = new Float32Array(m);
        for (var j = 0; j < m; j++) {
          var x = j * ratio, x0 = Math.floor(x), x1 = Math.min(x0 + 1, n - 1);
          out[j] = mono[x0] + (mono[x1] - mono[x0]) * (x - x0);
        }
        mono = out;
      }
      if (mono.length > MAX_SECONDS * SAMPLE_RATE) mono = mono.subarray(0, MAX_SECONDS * SAMPLE_RATE);
      return mono;
    });
  }
  function wavFromMono(f32) {
    var n = f32.length, pcm = new Int16Array(n);
    for (var i = 0; i < n; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, f32[i])) * 32767);
    var bytes = n * 2, hd = new DataView(new ArrayBuffer(44));
    var str = function (o, s) { for (var k = 0; k < s.length; k++) hd.setUint8(o + k, s.charCodeAt(k)); };
    str(0, 'RIFF'); hd.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt ');
    hd.setUint32(16, 16, true); hd.setUint16(20, 1, true); hd.setUint16(22, 1, true);
    hd.setUint32(24, SAMPLE_RATE, true); hd.setUint32(28, SAMPLE_RATE * 2, true); hd.setUint16(32, 2, true);
    hd.setUint16(34, 16, true); str(36, 'data'); hd.setUint32(40, bytes, true);
    return new Blob([hd.buffer, pcm.buffer], { type: 'audio/wav' });
  }

  // ---------- writing or recording ----------
  function step(which) {
    $('n-record').hidden = mode !== 'voice' || which !== 'record';
    $('n-review').hidden = mode !== 'voice' || which !== 'review';
  }
  function setMode(next) {
    if (next !== 'voice') stopRecording();
    mode = next;
    $('n-mode-text').setAttribute('aria-pressed', String(mode === 'text'));
    $('n-mode-voice').setAttribute('aria-pressed', String(mode === 'voice'));
    $('n-text').hidden = mode !== 'text';
    step(note ? 'review' : 'record');
    $('n-send-oops').hidden = true;
    if (mode === 'text') setTimeout(function () { $('n-body').focus(); }, 0);
  }
  function countChars() {
    var left = MAX_CHARS - $('n-body').value.length;
    $('n-count').textContent = left <= 60 ? (left === 1 ? '1 character left' : left + ' characters left') : '';
  }
  function resetRecord() {
    $('n-timer').hidden = true; $('n-rec').textContent = 'Record'; $('n-rec').className = 'btn main'; $('n-rec').disabled = false;
  }
  function recordError(msg) { $('n-rec-oops').textContent = msg; $('n-rec-oops').hidden = false; }
  function openNote(session) {
    target = session;
    $('n-for').textContent = session ? 'For ' + phrase(session) : 'Any time';
    $('n-rec-oops').hidden = true; $('n-send-oops').hidden = true;
    $('n-privacy').textContent = 'Only ' + who() + ' can open it. You can remove it at any time, and it goes if ' + who() + ' deletes the goal.';
    $('n-for').className = $('n-for').textContent.length > 26 ? 's' : '';
    if (!$('n-first').value) $('n-first').value = savedName();
    resetRecord(); setMode(mode); show('note');
  }
  function startRecording() {
    $('n-rec-oops').hidden = true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      recordError("This browser can't record sound. Try opening the link in Safari or Chrome.");
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var recorder = new MediaRecorder(stream), chunks = [];
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });   // let go of the microphone
        clearInterval(recording.tick); clearTimeout(recording.stopTimer);
        recording = null;
        finishRecording(new Blob(chunks, { type: recorder.mimeType || (chunks[0] && chunks[0].type) || '' }));
      };
      recording = { recorder: recorder, startedAt: Date.now() };
      recording.tick = setInterval(function () { $('n-timer').textContent = mmss(Date.now() - recording.startedAt); }, 250);
      recording.stopTimer = setTimeout(stopRecording, MAX_SECONDS * 1000);
      recorder.start();
      $('n-timer').textContent = '0:00'; $('n-timer').hidden = false;
      $('n-rec').textContent = 'Stop'; $('n-rec').className = 'btn main red';
    }).catch(function () {
      recordError("We couldn't reach your microphone. Allow microphone access for this page in your browser, then try again.");
    });
  }
  function stopRecording() {
    if (recording && recording.recorder.state !== 'inactive') recording.recorder.stop();
  }
  function finishRecording(blob) {
    $('n-rec').disabled = true; $('n-rec').textContent = 'One moment…';
    decodeToMono(blob).then(function (mono) {
      if (mono.length < SAMPLE_RATE * 0.5) throw new Error('too short');
      if (note) URL.revokeObjectURL(note.url);
      var wav = wavFromMono(mono);
      note = { wav: wav, durationMs: Math.round((mono.length / SAMPLE_RATE) * 1000), url: URL.createObjectURL(wav) };
      $('n-preview').src = note.url;
      resetRecord(); step('review');
      $('n-send-oops').hidden = true;
    }).catch(function () {
      resetRecord();
      recordError("That recording didn't come through. Please try once more.");
    });
  }

  // ---------- sending ----------
  function sendError(msg) { var oops = $('n-send-oops'); oops.textContent = msg; oops.hidden = false; }
  function sendNote() {
    var name = $('n-first').value.trim(), body = $('n-body').value.trim();
    $('n-send-oops').hidden = true;
    if (mode === 'text' && !body) { sendError('Write a few words first.'); $('n-body').focus(); return; }
    if (mode === 'voice' && !note) { sendError('Record your message first, or switch to writing.'); return; }
    if (!name) {
      sendError('Add your first name, so ' + who() + ' knows it is you.');
      $('n-first').focus();
      return;
    }
    $('n-send').disabled = true; $('n-redo').disabled = true; $('n-send').textContent = 'Sending…';
    var send;
    if (mode === 'text') {
      send = rpc('submit_message', { p_token: token, p_sender_name: name, p_sender_key: senderKey, p_body: body, p_session_id: target ? target.id : null });
    } else {
      var path = 'inbox/' + token + '/' + uuid() + '.wav';
      send = uploadWav(path, note.wav).then(function () {
        return rpc('submit_message', { p_token: token, p_sender_name: name, p_sender_key: senderKey, p_audio_path: path, p_duration_ms: note.durationMs, p_session_id: target ? target.id : null });
      });
    }
    send.then(function (rows) {
      lastSent = { t: rows[0].delete_token, day: target ? target.day : null, kind: mode, at: new Date().toISOString() };
      saveMine(mine().concat([lastSent]));
      rememberName(name);
      $('n-preview').pause();
      $('n-body').value = ''; countChars();
      if (note) { URL.revokeObjectURL(note.url); note = null; }
      $('t-line').textContent = target
        ? who() + ' will see it on the morning of ' + phrase(target) + '.'
        : who() + ' can open it whenever they like.';
      $('t-later').textContent = 'Come back to this link to see when ' + who() + ' has opened it.';
      $('t-remove').disabled = false; $('t-remove').textContent = 'remove my message';
      drawPlace($('t-place'), target ? target.messages : 0, name);
      offerEmail();
      show('sent');
      load().catch(function () {});   // so the sessions are fresh when they go back
    }).catch(function (e) {
      var why = (e && e.message) || '';
      sendError(/too_many_messages_sender/.test(why)
        ? "You've sent " + who() + ' a lot today. Thank you! Please leave the next one for later.'
        : /too_many/.test(why)
        ? 'A lot of messages have arrived for ' + who() + ' just now. Please try again a little later.'
        : /sender_removed/.test(why)
        ? 'This circle is not taking messages from this browser.'
        : /message_too_long/.test(why)
        ? 'That is a little long. Keep it to 280 characters.'
        : "Your message didn't go through. Check your connection and try again.");
    }).then(function () {
      $('n-send').disabled = false; $('n-redo').disabled = false; $('n-send').textContent = 'Send';
    });
  }

  // ---------- "tell me when they open it" (only once Korda can send email) ----------
  function checkEmailReady() {
    if (emailReady !== null) return Promise.resolve(emailReady);
    return rpc('opened_email_ready', {}).then(function (ok) { emailReady = ok === true; return emailReady; })
      .catch(function () { return false; });
  }
  function offerEmail() {
    $('t-email').hidden = true; $('t-email-done').hidden = true; $('t-email-oops').hidden = true;
    $('t-email-ask').textContent = 'Want to hear when ' + who() + ' opens it?';
    $('t-email-go').disabled = false; $('t-email-go').textContent = 'Tell me';
    checkEmailReady().then(function (ok) { $('t-email').hidden = !ok; });
  }
  function askEmail() {
    var email = $('t-email-input').value.trim();
    $('t-email-oops').hidden = true;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      $('t-email-oops').textContent = 'That email address doesn\'t look right.'; $('t-email-oops').hidden = false; return;
    }
    $('t-email-go').disabled = true; $('t-email-go').textContent = 'One moment…';
    rpc('ask_opened_email', { p_delete_token: lastSent.t, p_email: email }).then(function () {
      try { localStorage.setItem('nopa.email', email); } catch (e) { /* fine */ }
      $('t-email').hidden = true;
      $('t-email-done').textContent = "We'll email you once, when " + who() + ' opens it.';
      $('t-email-done').hidden = false;
    }).catch(function () {
      $('t-email-go').disabled = false; $('t-email-go').textContent = 'Tell me';
      $('t-email-oops').textContent = "That didn't go through. Try again."; $('t-email-oops').hidden = false;
    });
  }
  function stopEmails() {
    var url = new URL(location.href); url.searchParams.delete('stop');
    history.replaceState(null, '', url.toString());
    return rpc('stop_opened_emails', { p_stop_token: stopToken }).then(function (ok) {
      $('p-notice').textContent = ok ? "Done. You won't get any more emails from Korda." : 'There was nothing left to stop: no more emails will come.';
      $('p-notice').hidden = false;
    }).catch(function () {});
  }

  function init() {
    $('p-any').onclick = function () { openNote(null); };
    $('p-more').onclick = function () { shown += SHOWN; drawPick(); };
    $('p-other').onclick = function () { picking = !picking; drawPick(); if (picking) $('p-days').scrollIntoView({ block: 'nearest' }); };
    $('n-back').onclick = function () { stopRecording(); $('n-preview').pause(); show('pick'); };
    $('n-mode-text').onclick = function () { setMode('text'); };
    $('n-mode-voice').onclick = function () { setMode('voice'); };
    $('n-body').oninput = countChars;
    $('n-rec').onclick = function () { recording ? stopRecording() : startRecording(); };
    $('n-redo').onclick = function () { $('n-preview').pause(); step('record'); };
    $('n-send').onclick = sendNote;
    $('t-another').onclick = function () { picked = null; drawPick(); show('pick'); };
    $('t-remove').onclick = function () {
      $('t-remove').disabled = true;
      removeMine(lastSent.t).then(function () {
        $('t-line').textContent = 'Your message is removed.'; $('t-later').textContent = '';
        $('t-remove').textContent = 'removed';
        return load();
      }).catch(function () { $('t-remove').disabled = false; });
    };
    $('t-own').href = startUrl('after_sending');
    $('t-email-go').onclick = askEmail;
    $('t-feedback').href = (CONFIG.feedbackUrl || '../feedback/') + '?from=sender';
    try { $('t-email-input').value = localStorage.getItem('nopa.email') || ''; } catch (e) { /* fine */ }

    if (!token) { show('notfound'); return; }
    load().then(function () {
      if (stopToken) stopEmails();
      drawPick(); show('pick');
      rpc('log_link_opened', { p_token: token }).catch(function () {});
    }).catch(function (e) { show(e && e.notFound ? 'notfound' : 'offline'); });
  }

  init();
})();
