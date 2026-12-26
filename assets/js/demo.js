/* Clickt — the product demo: the step player on the Demo page (all five parts) and on
   each product page (that part), plus the whole film in a dialog. Markup: tools/lib/demo.mjs.

   The player shows a part's own app recording and plays it by itself: each step's move,
   then a stop on its card long enough to read it (the Next button fills up meanwhile),
   then on to the next step; on the Demo page it carries on into the next part. The
   step's words show beside it. Back (or ←) goes to the step before and stops there, for
   a closer look; Play carries on. Next (→) skips ahead, any step in the list plays from
   there, and a tap on the screen pauses or plays. On iPad the screen zooms in on the
   card and the control it points at; it zooms out while the screen changes.
   It runs only while it is on screen and the tab is in front. Reduced motion, lite mode
   and slow networks: it waits for Play (and those get the smaller files).
   Until the recording has a picture, the part's still image covers it; a load that
   stalls is retried. Without JavaScript the recording keeps the browser's own controls. */
(function () {
  'use strict';
  var C = window.Clickt;
  var qsa = (C && C.qsa) || function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var reduced = !!(C ? C.reduced : (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  var perf = window.ClicktPerf;
  var small = function () { return !!(perf && (perf.lite || perf.slowNet)); };
  var smooth = reduced ? 'auto' : 'smooth';
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ZOOM_MAX = { ipad: 2.2, iphone: 1.4 };
  var ZOOM_MIN = { ipad: 1.5, iphone: 1.25 }; // at least this close on the card, even if the lit control is wide
  var TAP = 0.45;      // s before the guide moves on: its Next button shows the tap
  var INTRO_HOLD = 3.4; // s on the welcome card

  function setup(root) {
    var dataEl = root.querySelector('[data-ds-data]');
    var video = root.querySelector('.ds-video');
    if (!dataEl || !video || !video.play) return null;
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (e) { return null; }
    var order = Object.keys(data);
    var whole = order.length > 1;
    // The data names its files from the site root; load them from beside the first
    // recording instead (its src is written relative to the page), so the page also
    // works opened from disk or from a server whose root is another folder.
    var dir = (video.getAttribute('src') || '').replace(/[^\/]*$/, '');
    order.forEach(function (id) {
      var m = data[id].media;
      ['src', 'lite', 'poster'].forEach(function (k) { if (m[k]) m[k] = dir + m[k].split('/').pop(); });
    });
    var device = root.querySelector('[data-ds-device]');
    var stage = root.querySelector('[data-ds-stage]');
    var still = root.querySelector('.ds-still');
    var ring = root.querySelector('.ds-ring');
    var hit = root.querySelector('[data-ds-hit]');
    var nextBtn = root.querySelector('[data-ds-next]');
    var backBtn = root.querySelector('[data-ds-back]');
    var playBtn = root.querySelector('[data-ds-play]');
    var zoomBtn = root.querySelector('[data-ds-zoom]');
    var nextPartBtn = root.querySelector('[data-ds-nextpart]');
    var bar = root.querySelector('.ds-progress i');
    var listsBox = root.querySelector('.ds-lists');
    var tabs = qsa('[data-ds-part]', root);
    var tabsBox = root.querySelector('.ds-tabs');
    var lists = {}, caps = {};
    qsa('[data-ds-steps]', root).forEach(function (ol) { lists[ol.getAttribute('data-ds-steps')] = ol; });
    qsa('[data-ds-cap]', root).forEach(function (c) { caps[c.getAttribute('data-ds-cap')] = c; });

    var auto = !reduced && !small();  // plays by itself
    var part = order[0];   // the part on screen
    var i = 0;             // 0 = the welcome card, n = step n
    var phase = 'card';    // card: on stop i (maybe playing on towards the next move) · moving: into stop i · end
    var act = 'idle';      // idle: still · wait: still, reading time running · run: the recording plays
    var mode = auto ? 'play' : 'pause';
    var zoomOn = true;
    var seen = {};         // furthest step reached, per part
    var listTouched = 0;
    order.forEach(function (id) { seen[id] = 0; });

    video.removeAttribute('controls');
    video.controls = false;
    root.classList.add('ds--js', 'is-intro', 'is-loading', 'is-held');
    if (small()) video.src = data[part].media.lite;
    if (auto) video.preload = 'auto';

    var P = function () { return data[part]; };
    var count = function () { return P().steps.length; };
    var stop = function (n) { return n === 0 ? P().intro : P().steps[n - 1]; };
    // When the guide moves on from stop n (the next step's press, or the part's end).
    var leave = function (n) { return n < count() ? P().steps[n].press : P().end; };

    /* --- the picture: zoom, the guide's tap ---------------------------------------------- */
    // Fit the card and the lit control; when they are too spread out for that to help,
    // come in on the card anyway and keep as much of the control as still fits.
    var fit = function (b, m) { return Math.min(1 / (b[2] + 2 * m), 1 / (b[3] + 2 * m)); };
    var axis = function (z, c, lo, hi, m) {
      // c: where to centre; lo..hi: the card, which must stay in view
      var span = 1 / z, v = c - span / 2;
      if (lo != null) v = clamp(v, hi + m - span, lo - m);
      return -clamp(v, 0, 1 - span) * z;
    };
    var zoomTo = function (s) {
      var z = 1, tx = 0, ty = 0, box = s && s.focus, card = s && s.card, spot = s && s.spot;
      if (zoomOn && box) {
        var m = 0.04, dev = P().device, low = ZOOM_MIN[dev] || 1;
        z = Math.min(fit(box, m), ZOOM_MAX[dev] || 1.4);
        if (card && z < low) z = Math.max(z, Math.min(fit(card, m), low));
        if (z < 1.12) z = 1;
        // a lit control wider than the view (a whole row) is read from its left, where its label is
        var cx = spot && spot[2] > 0.9 / z ? spot[0] + 0.5 / z : box[0] + box[2] / 2;
        tx = axis(z, cx, card && card[0], card && card[0] + card[2], m);
        ty = axis(z, box[1] + box[3] / 2, card && card[1], card && card[1] + card[3], m);
      }
      stage.style.transform = z === 1 ? '' : 'translate(' + (tx * 100).toFixed(2) + '%,' + (ty * 100).toFixed(2) + '%) scale(' + z.toFixed(3) + ')';
    };
    var tapping = false;
    var tap = function (on) {
      if (on === tapping) return;
      tapping = on;
      var b = on && stop(i) && stop(i).next;
      if (on && b && ring) {
        var px = 0.012, py = 0.006;
        ring.style.left = ((b[0] - px) * 100).toFixed(2) + '%';
        ring.style.top = ((b[1] - py) * 100).toFixed(2) + '%';
        ring.style.width = ((b[2] + 2 * px) * 100).toFixed(2) + '%';
        ring.style.height = ((b[3] + 2 * py) * 100).toFixed(2) + '%';
      }
      root.classList.toggle('is-tap', !!(on && b));
    };

    /* --- the words, the list, progress ---------------------------------------------------- */
    var scrollListTo = function (el) {
      if (!listsBox || !el || listsBox.scrollHeight <= listsBox.clientHeight + 2) return;
      if (Date.now() - listTouched < 4000) return;
      var top = el.getBoundingClientRect().top - listsBox.getBoundingClientRect().top + listsBox.scrollTop - listsBox.clientHeight * 0.3;
      if (listsBox.scrollTo) listsBox.scrollTo({ top: Math.max(0, top), behavior: smooth }); else listsBox.scrollTop = top;
    };
    if (listsBox) ['wheel', 'touchmove', 'pointerdown'].forEach(function (type) {
      listsBox.addEventListener(type, function () { listTouched = Date.now(); }, { passive: true });
    });
    var current = null;
    var render = function () {
      var cap = caps[part + ':' + i];
      if (cap && cap !== current) {
        if (current) { current.hidden = true; current.classList.remove('is-in'); }
        cap.hidden = false;
        if (current) { void cap.offsetWidth; cap.classList.add('is-in'); }
        current = cap;
      }
      root.classList.toggle('is-intro', i === 0);
      if (i > seen[part]) seen[part] = i;
      qsa('.ds-step', lists[part]).forEach(function (b, n) {
        b.classList.toggle('is-on', n + 1 === i);
        b.classList.toggle('is-seen', n + 1 <= seen[part] && n + 1 !== i);
        if (n + 1 === i) { b.setAttribute('aria-current', 'step'); scrollListTo(b); } else b.removeAttribute('aria-current');
      });
      if (bar) bar.style.transform = 'scaleX(' + (i / count()).toFixed(4) + ')';
      tabs.forEach(function (t) {
        var id = t.getAttribute('data-ds-part');
        var pr = t.querySelector('.ds-prog i');
        if (pr) pr.style.transform = 'scaleX(' + ((id === part ? i : seen[id]) / data[id].steps.length).toFixed(4) + ')';
      });
      if (backBtn) backBtn.disabled = phase !== 'end' && i === 0 && order.indexOf(part) === 0;
      if (nextPartBtn) nextPartBtn.hidden = order.indexOf(part) === order.length - 1;
    };
    var ui = function () {
      root.classList.toggle('is-playing', mode === 'play');
      root.classList.toggle('is-end', phase === 'end');
      if (playBtn) playBtn.setAttribute('aria-pressed', mode === 'play' ? 'true' : 'false');
    };
    // Reading time for a card: its words beside the device, within limits.
    var words = function (n) {
      var c = caps[part + ':' + n];
      return c ? (c.textContent || '').trim().split(/\s+/).length : 8;
    };
    var holdFor = function (n) { return n === 0 ? INTRO_HOLD : clamp(2.4 + 0.16 * words(n), 3.6, 5); };
    // The Next button fills up until the guide moves on.
    var countdown = function (s) {
      root.classList.remove('is-count');
      if (!s || !nextBtn) return;
      nextBtn.style.setProperty('--cd', s.toFixed(2) + 's');
      void nextBtn.offsetWidth;
      root.classList.add('is-count');
    };

    /* --- the recording ---------------------------------------------------------------------- */
    var pendingSeek = null, wantPlay = false, dog = 0, tries = 0;
    // Nothing runs while the still covers the recording: the reading time waits for a picture.
    var cover = function (on) { root.classList.toggle('is-loading', on); check(); };
    var uncover = function () {
      if (!root.classList.contains('is-loading')) return;
      // the frame is decoded; let it reach the screen before the still goes
      setTimeout(function () { if (!video.seeking && video.readyState >= 2) cover(false); }, 80);
    };
    // A load or seek that has not given a picture in 4 s starts again (twice at most).
    var watch = function () {
      clearTimeout(dog);
      dog = setTimeout(function () {
        dog = 0;
        if (video.readyState >= 2 && !video.seeking) return;
        if (tries >= 2) return;
        tries++;
        var t = pendingSeek != null ? pendingSeek : video.currentTime;
        video.preload = 'auto';
        video.load();
        pendingSeek = t;
        watch();
      }, 4000);
    };
    var seekTo = function (t) {
      if (video.readyState >= 1) {
        pendingSeek = null;
        if (Math.abs(video.currentTime - t) > 0.02) video.currentTime = t;
        else if (video.readyState >= 2) uncover();
      } else { pendingSeek = t; video.preload = 'auto'; }
      watch();
    };
    var kick;
    var onPlayFail = function (err) {
      if (err && err.name === 'AbortError') return;
      // The browser will not play it by itself: wait for Play.
      wantPlay = false; mode = 'pause'; act = 'idle'; countdown(0); tap(false); ui();
    };
    var run = function () {
      wantPlay = true;
      if (pendingSeek != null || video.readyState < 1) { video.preload = 'auto'; return; } // plays once it can
      var pr = video.play();
      if (pr && pr.catch) pr.catch(onPlayFail);
      kick();
    };
    var halt = function () { wantPlay = false; if (!video.paused) video.pause(); };
    video.addEventListener('progress', function () { if (dog) watch(); }); // still arriving: give it time
    video.addEventListener('loadedmetadata', function () {
      if (pendingSeek != null) { video.currentTime = pendingSeek; pendingSeek = null; }
      else if (video.readyState >= 2) uncover();
    });
    video.addEventListener('seeked', function () { tries = 0; uncover(); if (wantPlay && video.paused && allowed()) run(); });
    video.addEventListener('loadeddata', function () { if (!video.seeking) uncover(); });
    video.addEventListener('playing', function () { tries = 0; uncover(); });
    video.addEventListener('error', function () { watch(); });

    /* --- what happens next -------------------------------------------------------------------- */
    var onScreen = false;
    var live = function () { return mode === 'play' && onScreen && !document.hidden && phase !== 'end' && !root.classList.contains('is-loading'); };
    // A move someone asked for plays even when paused; otherwise only while live.
    var allowed = function () { return live() || (mode === 'pause' && phase === 'moving'); };
    var timer = 0, timerLeft = 0, timerAt = 0;
    var armTimer = function () {
      clearTimeout(timer);
      timerAt = Date.now();
      timer = setTimeout(function () { timer = 0; timerLeft = 0; act = 'run'; run(); }, timerLeft);
    };
    var freezeTimer = function () {
      if (!timer) return;
      clearTimeout(timer); timer = 0;
      timerLeft = Math.max(0, timerLeft - (Date.now() - timerAt));
    };
    var cancelTimer = function () { clearTimeout(timer); timer = 0; timerLeft = 0; };

    // On a card while playing: keep it up for its reading time, then go on. The recording
    // already rests on the card for a while before the next move; only the rest is waited.
    var wait = function () {
      var hold = holdFor(i), rest = Math.max(0, leave(i) - stop(i).t);
      countdown(Math.max(hold, rest));
      cancelTimer();
      timerLeft = Math.max(0, hold - rest) * 1000;
      if (timerLeft < 300) { act = 'run'; if (live()) run(); else if (!video.paused) video.pause(); return; }
      act = 'wait';
      halt();
      if (live()) armTimer();
    };
    var arrive = function () {
      phase = 'card';
      zoomTo(stop(i));
      if (mode === 'play') wait();
      else { act = 'idle'; halt(); countdown(0); }
      ui();
    };
    // Rest on stop n (no move).
    var showCard = function (n) {
      cancelTimer(); tap(false);
      i = clamp(n, 0, count());
      phase = 'card';
      render();
      seekTo(stop(i).t);
      arrive();
    };
    // Play stop n's own move, from the moment the guide moves on.
    var move = function (n) {
      cancelTimer(); tap(false); countdown(0);
      i = clamp(n, 1, count());
      phase = 'moving';
      render();
      zoomTo(null);
      seekTo(Math.max(0, stop(i).press - 0.12));
      act = 'run';
      if (allowed()) run(); else { wantPlay = true; if (!video.paused) video.pause(); }
      ui();
    };
    var setPart, ended;
    ended = function () {
      cancelTimer(); tap(false); countdown(0); halt(); act = 'idle';
      var k = order.indexOf(part);
      if (mode === 'play' && k + 1 < order.length) { setPart(order[k + 1]); showCard(0); return; }
      phase = 'end';
      mode = 'pause';
      zoomTo(null);
      render(); ui();
    };

    kick = function () { if (!raf) raf = requestAnimationFrame(loop); };
    var raf = 0;
    var loop = function () {
      raf = 0;
      if (video.paused || phase === 'end') return;
      var t = video.currentTime, st = P().steps, n = 0;
      for (var k = 0; k < st.length; k++) if (t >= st[k].press - 0.02) n = k + 1;
      if (n > i) { i = n; phase = 'moving'; tap(false); countdown(0); render(); zoomTo(null); }
      if (phase === 'moving' && t >= stop(i).t - 0.03) arrive();
      else if (phase === 'card') {
        tap(leave(i) - t <= TAP && i < count());
        if (i === count() && t >= P().end - 0.03) { ended(); return; }
      }
      if (!video.paused) kick();
    };
    video.addEventListener('play', function () { kick(); });
    video.addEventListener('ended', function () { if (phase !== 'end') ended(); });

    // Becoming live (on screen, tab in front, playing) or not.
    var wasLive = false;
    var check = function () {
      var l = live();
      if (l === wasLive) return;
      wasLive = l;
      root.classList.toggle('is-held', !l);
      if (!l) {
        freezeTimer();
        if (!video.paused) video.pause(); // still wanted: it goes on when live again
        return;
      }
      if (act === 'wait') armTimer();
      else if (act === 'run') run();
      else if (phase === 'card') wait();
    };

    /* --- what people do ------------------------------------------------------------------------- */
    var play = function () {
      mode = 'play'; ui();
      if (phase === 'end') { showCard(0); check(); return; }
      if (act === 'idle' && phase === 'card') {
        // They have looked: move on soon, not after the rest of the recording's pause.
        var to = leave(i);
        if (to - video.currentTime > 0.9) seekTo(to - 0.6);
        countdown(0.6);
        act = 'run';
      }
      wasLive = false; check();
      if (act === 'run' && live()) run();
    };
    var pause = function () {
      mode = 'pause'; ui();
      cancelTimer(); countdown(0);
      if (phase === 'card') { act = 'idle'; halt(); tap(false); }
      // moving: the move finishes, then it rests on its card
      wasLive = live();
    };
    var next = function () {
      if (phase === 'end') { var k = order.indexOf(part); if (k + 1 < order.length) { setPart(order[k + 1]); mode = 'play'; showCard(0); check(); } return; }
      if (phase === 'moving') { cancelTimer(); seekTo(stop(i).t); arrive(); return; }
      if (i >= count()) { ended(); return; }
      move(i + 1);
    };
    // Back: the step before, and stay there.
    var back = function () {
      if (mode === 'play') pause();
      cancelTimer(); countdown(0);
      if (phase === 'end') { showCard(count()); ui(); return; }
      var n = i - 1;
      if (n < 0) {
        var k = order.indexOf(part);
        if (k > 0) { setPart(order[k - 1]); showCard(count()); }
        return;
      }
      showCard(n);
    };

    setPart = function (id) {
      if (!data[id] || id === part) return;
      cancelTimer(); tap(false); countdown(0); halt();
      part = id;
      var d = P();
      // The old still stays on screen until the new one has loaded: hide it till then.
      if (still) { root.classList.add('is-stale'); still.src = d.media.poster; if (still.complete && still.naturalWidth) root.classList.remove('is-stale'); }
      cover(true);
      ahead();
      video.poster = d.media.poster;
      video.setAttribute('width', d.w);
      video.setAttribute('height', d.h);
      video.preload = 'auto';
      tries = 0;
      video.src = small() ? d.media.lite : d.media.src;
      device.classList.toggle('tablet', d.device === 'ipad');
      device.classList.toggle('phone', d.device !== 'ipad');
      root.style.setProperty('--mc', 'var(--' + id + ')');
      root.setAttribute('data-ds-part-now', id);
      Object.keys(lists).forEach(function (k) { lists[k].classList.toggle('is-on', k === id); });
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-ds-part') === id;
        t.classList.toggle('is-on', on);
        if (on) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
        if (on && tabsBox && tabsBox.scrollWidth > tabsBox.clientWidth + 2) {
          var left = t.offsetLeft - (tabsBox.clientWidth - t.offsetWidth) / 2;
          if (tabsBox.scrollTo) tabsBox.scrollTo({ left: left, behavior: smooth }); else tabsBox.scrollLeft = left;
        }
      });
      if (listsBox) { listTouched = 0; listsBox.scrollTop = 0; }
      stage.style.transition = 'none';
      zoomTo(null);
      void stage.offsetWidth;
      stage.style.transition = '';
    };
    if (lists[part]) lists[part].classList.add('is-on');
    if (still) still.addEventListener('load', function () { root.classList.remove('is-stale'); });
    // The next part's still, ready before it is needed.
    var ahead = function () {
      var k = order.indexOf(part);
      if (k + 1 < order.length) { var im = new Image(); im.src = data[order[k + 1]].media.poster; }
    };

    if (nextBtn) nextBtn.addEventListener('click', next);
    if (backBtn) backBtn.addEventListener('click', back);
    if (playBtn) playBtn.addEventListener('click', function () { if (mode === 'play') pause(); else play(); });
    if (zoomBtn) zoomBtn.addEventListener('click', function () {
      zoomOn = !zoomOn;
      zoomBtn.setAttribute('aria-pressed', zoomOn ? 'true' : 'false');
      if (phase === 'card') zoomTo(zoomOn ? stop(i) : null);
    });
    qsa('[data-ds-go]', root).forEach(function (b) {
      b.addEventListener('click', function () { move(parseInt(b.getAttribute('data-ds-go'), 10) || 1); });
    });
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        var id = t.getAttribute('data-ds-part');
        if (auto) mode = 'play';
        if (id !== part) setPart(id);
        showCard(0);
        wasLive = false; check();
      });
    });
    var again = root.querySelector('[data-ds-again]');
    if (again) again.addEventListener('click', function () { mode = 'play'; showCard(0); wasLive = false; check(); });
    if (nextPartBtn) nextPartBtn.addEventListener('click', next);
    // The screen: a tap pauses or plays, a sideways swipe is Next or Back.
    if (hit) {
      var x0 = null, y0 = null;
      hit.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; });
      hit.addEventListener('pointerup', function (e) {
        if (x0 == null) return;
        var dx = e.clientX - x0, dy = e.clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else back(); }
        else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { if (mode === 'play') pause(); else play(); }
      });
      hit.addEventListener('pointercancel', function () { x0 = null; });
    }
    // Live while most of the device is on screen; ← → while the player is.
    var keysOn = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        var r = es[es.length - 1].intersectionRatio;
        if (r >= 0.6) onScreen = true; else if (r < 0.25) onScreen = false;
        check();
      }, { threshold: [0, 0.25, 0.6, 1] }).observe(device);
      new IntersectionObserver(function (es) { keysOn = es[es.length - 1].intersectionRatio >= 0.4; }, { threshold: [0, 0.4, 0.8] }).observe(root);
    } else { onScreen = true; keysOn = true; }
    document.addEventListener('keydown', function (e) {
      if (!keysOn || e.altKey || e.ctrlKey || e.metaKey) return;
      var el = document.activeElement;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    });
    document.addEventListener('visibilitychange', check);
    document.addEventListener('clickt:lite', function () {
      if (video.currentSrc.indexOf(P().media.lite) < 0) { var t = video.currentTime; video.src = P().media.lite; seekTo(t); if (act === 'run' && live()) run(); }
    });

    render();
    seekTo(P().intro.t);
    arrive();
    if (whole && auto) ahead();
    if (!auto) { act = 'idle'; countdown(0); }
    ui();
    check();

    return {
      root: root,
      has: function (id) { return !!data[id]; },
      pause: function () { if (mode === 'play') pause(); },
      // From elsewhere on the page: bring the player into view and play a part from a step.
      go: function (id, n) {
        root.scrollIntoView({ behavior: smooth, block: 'start' });
        mode = 'play';
        if (id !== part) setPart(id);
        if (n > 0) move(n); else showCard(0);
        wasLive = false; check();
      },
      start: function () {
        root.scrollIntoView({ behavior: smooth, block: 'start' });
        if (mode !== 'play') play();
      },
    };
  }


  var players = qsa('[data-ds]').map(setup).filter(Boolean);
  var main = players[0];

  /* --- the whole film, in a dialog -------------------------------------------------------------- */
  var dlg = document.querySelector('[data-ds-film]');
  if (dlg && dlg.showModal) {
    var fv = dlg.querySelector('video');
    qsa('[data-ds-film-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        players.forEach(function (pl) { pl.pause(); });
        if (!fv.getAttribute('src')) fv.src = small() ? fv.getAttribute('data-lite-src') : fv.getAttribute('data-src');
        dlg.showModal();
        var pr = fv.play();
        if (pr && pr.catch) pr.catch(function () {});
      });
    });
    var close = function () { if (dlg.open) dlg.close(); };
    qsa('[data-ds-film-close]', dlg).forEach(function (b) { b.addEventListener('click', close); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); }); /* the backdrop */
    dlg.addEventListener('close', function () { fv.pause(); });
  } else if (dlg) {
    qsa('[data-ds-film-open]').forEach(function (b) { b.hidden = true; });
  }

  if (!main) return;

  /* --- Demo page: links into the player ------------------------------------------------------ */
  qsa('[data-ds-jump]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = (b.getAttribute('data-ds-jump') || '').split(':');
      if (main.has(v[0])) main.go(v[0], parseInt(v[1], 10) || 0);
    });
  });
  qsa('[data-ds-start]').forEach(function (a) {
    a.addEventListener('click', function (ev) { ev.preventDefault(); main.start(); });
  });
  // demo.html#teams opens Teams.
  var fromHash = function () {
    var id = (location.hash || '').slice(1);
    if (id && main.has(id)) main.go(id, 0);
  };
  requestAnimationFrame(fromHash);
  window.addEventListener('hashchange', fromHash);

  /* --- Demo page: find a feature -------------------------------------------------------------- */
  var sec = document.querySelector('[data-demo-find-sec]');
  var find = document.querySelector('[data-demo-find]');
  if (sec) sec.hidden = false;
  if (!find) return;
  var input = find.querySelector('.df-input');
  var clear = find.querySelector('[data-demo-clear]');
  var none = find.querySelector('.df-none');
  var items = qsa('.df-item', find);
  var chips = qsa('[data-q]', find);
  var PARTS = ['notes', 'checklist', 'teams', 'builder', 'presentation'];
  var STOP = ' a an the to my i in of and or for how do does can with on it is from into me we our your you want make use get see show what where when ';
  // Words people type → words the steps use.
  var ALSO = {
    assign: ['give', 'fill'], delegate: ['give', 'fill'], todo: ['task', 'item', 'checklist'], job: ['task'], work: ['work', 'task'],
    meeting: ['meeting', 'record'], transcribe: ['record', 'said', 'spoke'], transcript: ['record', 'said', 'spoke'], minute: ['record', 'summary'],
    speaker: ['spoke', 'said'], summar: ['summary'], audio: ['record'], voice: ['record'],
    chart: ['chart', 'analysis'], graph: ['chart'], spreadsheet: ['excel', 'csv', 'data'], xlsx: ['excel'], xls: ['excel'], table: ['table', 'data'],
    ppt: ['powerpoint'], pptx: ['powerpoint'], slides: ['slide', 'deck'], deck: ['deck', 'slide'], theme: ['theme', 'brand'], font: ['font', 'brand'], colour: ['colour', 'brand'], color: ['colour', 'brand'],
    ai: ['ai', 'copilot'], gpt: ['ai', 'copilot'], chatgpt: ['ai', 'copilot'], assistant: ['ai', 'copilot'], copilot: ['copilot'],
    reminder: ['deadline', 'due'], remind: ['deadline', 'due'], due: ['due', 'deadline'], schedule: ['calendar', 'deadline'], date: ['deadline', 'calendar'],
    recurring: ['repeat'], daily: ['repeat', 'daily'], weekly: ['repeat', 'weekly'], monthly: ['repeat', 'monthly'],
    member: ['people', 'someone', 'join', 'member'], people: ['people', 'someone'], add: ['add'], join: ['join', 'request'],
    poll: ['invite', 'yes'], vote: ['invite', 'yes'], question: ['question', 'invite', 'ask'], announcement: ['announc'], announce: ['announc'], post: ['post', 'announc'], news: ['announc'],
    language: ['english', 'hindi', 'nepali'], translate: ['hindi', 'nepali'], word: ['word'], docx: ['word'], markdown: ['markdown'], import: ['import', 'bring', 'file'], upload: ['import', 'file', 'add'],
    pdf: ['pdf'], export: ['export'], share: ['send', 'export'], present: ['present'], screen: ['screen'], done: ['done', 'complete', 'tick'], finish: ['complete', 'done'], complete: ['complete', 'done'],
    folder: ['folder'], search: ['find'], find: ['find'], analys: ['analysis'], report: ['report', 'pages'],
  };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim(); };
  var stem = function (w) { return w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; };
  var alts = function (w) {
    var out = [w];
    Object.keys(ALSO).forEach(function (k) { if (w === k || (k.length > 4 && w.indexOf(k) === 0)) out = out.concat(ALSO[k]); });
    return out;
  };
  var phraseMatch = function (words, tokens) {
    return words.every(function (w) {
      var as = alts(w);
      return tokens.some(function (tok) { return as.some(function (a) { return tok.indexOf(a) === 0; }); });
    });
  };
  var run = function (q) {
    var query = norm(q);
    var shown = 0;
    if (clear) clear.hidden = !input.value;
    if (!query) {
      items.forEach(function (li) { li.hidden = true; });
      if (none) none.hidden = true;
      return;
    }
    var wholePart = PARTS.indexOf(query) >= 0 ? query : (PARTS.indexOf(query + 's') >= 0 ? query + 's' : null);
    var phrases = String(q).split('|').map(function (ph) {
      return norm(ph).split(' ').filter(function (w) { return w && STOP.indexOf(' ' + w + ' ') < 0; }).map(stem);
    }).filter(function (ws) { return ws.length; });
    items.forEach(function (li) {
      var ok;
      if (wholePart) ok = li.getAttribute('data-part') === wholePart;
      else {
        var txt = li.querySelector('.df-txt');
        var tokens = norm(txt ? txt.textContent : '').split(' ');
        ok = phrases.some(function (ws) { return phraseMatch(ws, tokens); });
      }
      li.hidden = !ok;
      if (ok) shown++;
    });
    if (none) none.hidden = shown > 0;
  };
  input.addEventListener('input', function () {
    chips.forEach(function (c) { c.classList.remove('is-on'); });
    run(input.value);
  });
  input.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      var first = items.filter(function (li) { return !li.hidden; })[0];
      if (first) { ev.preventDefault(); first.querySelector('button').click(); }
    } else if (ev.key === 'Escape') { input.value = ''; run(''); }
  });
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var was = c.classList.contains('is-on');
      chips.forEach(function (x) { x.classList.remove('is-on'); });
      if (was) { input.value = ''; run(''); return; }
      c.classList.add('is-on');
      input.value = c.textContent.trim();
      run(c.getAttribute('data-q'));
    });
  });
  if (clear) clear.addEventListener('click', function () {
    input.value = '';
    chips.forEach(function (x) { x.classList.remove('is-on'); });
    run('');
    input.focus();
  });
})();
