// Flightgame, the release: the fly page (fly/) with only the Airbus A320 released.
//   - The start screen still shows every aircraft, but all but the released ones carry a "Work in Progress" stamp and
//     cannot be picked; a link (?type=) or a saved pick of another type starts in the A320; taking over one of your
//     planes in the air works only for an A320.
//   - Two looks for the screens around the flying (not the aircraft's own displays): 'paper' (the default, css/final.css)
//     and 'night' (the fly page's own). A switch in the start screen's header; kept in localStorage flightgame.final.look.
// Loaded after the fly page's src/select.js and before its src/boot.js, which opens the start screen.
(function () {
  'use strict';
  const RELEASED = ['A320'];
  const ok = (type) => RELEASED.includes(type);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- the look ----------
  const LOOK_KEY = 'flightgame.final.look';
  const LOOKS = [['paper', 'Paper'], ['night', 'Night']];
  let look = 'paper';
  try { const v = localStorage.getItem(LOOK_KEY); if (LOOKS.some(([k]) => k === v)) look = v; } catch (e) { /* private mode */ }
  function setLook(k) {
    look = k;
    document.documentElement.dataset.look = k;
    try { localStorage.setItem(LOOK_KEY, k); } catch (e) { /* */ }
    document.querySelectorAll('[data-look-pick]').forEach((b) => b.classList.toggle('on', b.dataset.lookPick === k));
    if (k === 'paper') plainAll();
  }

  // The paper look has no pictograms on its buttons: the fly page's "🎥 Camera", "⚑ Checkpoint", "▶ Resume"... lose
  // their leading symbol (a watcher, as the flying rewrites some labels as it goes, as the limiter's).
  const LEAD = /^[\s\p{Extended_Pictographic}←-⯿️]+(?=\S)/u;
  const EMOJI = /[\u{1F000}-\u{1FAFF}]️?\s?/gu; // (pictures anywhere, as the weather's moon; arrows and the like stay)
  function plain(root) {
    if (look !== 'paper' || !root) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      let t = n.nodeValue;
      if (t && EMOJI.test(t)) { t = t.replace(EMOJI, ''); n.nodeValue = t; }
      EMOJI.lastIndex = 0;
      if (!t || !LEAD.test(t)) continue;
      // (only a label's first words: a ↑↓ in the middle of the keys list stays)
      const prev = n.previousSibling;
      if (prev && prev.nodeType === 3 && prev.nodeValue.trim()) continue;
      n.nodeValue = t.replace(LEAD, '');
    }
  }
  const PLAIN = ['#pilot-hud .pl-bar', '#pilot-menu', '#pilot-start .fs-head', '#fs-wx', '#fly-badge'];
  const plainAll = () => PLAIN.forEach((s) => document.querySelectorAll(s).forEach(plain));
  new MutationObserver((list) => {
    if (look !== 'paper') return;
    for (const m of list) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (!el) continue;
      const box = el.closest(PLAIN.join(','));
      if (box) plain(box);
      else for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches(PLAIN.join(','))) plain(n); n.querySelectorAll && n.querySelectorAll(PLAIN.join(',')).forEach(plain); }
    }
  }).observe(document.body || document.documentElement, { subtree: true, childList: true, characterData: true });
  setLook(look);

  // ---------- the start screen: only the A320 ----------
  const sel = FG.flySelect;
  const open0 = sel.open;
  sel.open = function (opts = {}) {
    const o = { ...opts };
    if (!ok(o.type)) o.type = RELEASED[0];
    open0.call(this, o);
    const el = document.getElementById('pilot-start');
    if (el) dress(el);
  };

  function note(el, text) {
    const b = el.querySelector('#fs-blurb');
    if (b) { b.textContent = text; b.classList.add('fs-wipnote'); }
  }
  function dress(el) {
    // header: the game's name and the release, and the look switch
    const head = el.querySelector('.fs-head');
    if (head) {
      head.querySelector('h2').textContent = 'Flightgame';
      const sub = head.querySelector('.fs-sub');
      if (sub) sub.textContent = 'Release 1 · the Airbus A320. More aircraft are on the way.';
      const back = head.querySelector('.fs-back');
      if (back) back.remove();
      const sw = document.createElement('div');
      sw.className = 'fs-look';
      sw.innerHTML = `<span>Look</span>${LOOKS.map(([k, n]) => `<button type="button" data-look-pick="${k}" class="${k === look ? 'on' : ''}">${n}</button>`).join('')}`;
      head.appendChild(sw);
    }
    const go = el.querySelector('[data-ps="go"]');
    if (go) go.textContent = 'Fly the A320';

    // the gallery: every card but the released ones stamped and dimmed (select.js redraws it on each filter/search)
    const gal = el.querySelector('#fs-gallery');
    const stamp = () => {
      gal.querySelectorAll('.fs-plane').forEach((c) => {
        if (ok(c.dataset.type) || c.classList.contains('wip')) return;
        c.classList.add('wip');
        c.setAttribute('aria-disabled', 'true');
        c.title = `${c.querySelector('b') ? c.querySelector('b').textContent : c.dataset.type}: Work in Progress`;
        const s = document.createElement('span');
        s.className = 'fs-wip';
        s.textContent = 'Work in Progress';
        c.appendChild(s);
      });
      // released ones first
      [...gal.querySelectorAll('.fs-plane:not(.wip)')].reverse().forEach((c) => gal.prepend(c));
    };
    if (gal) { stamp(); new MutationObserver(stamp).observe(gal, { childList: true }); }

    // a click on a stamped card does nothing but say so
    el.addEventListener('click', (e) => {
      const lk = e.target.closest('[data-look-pick]');
      if (lk) { e.stopPropagation(); setLook(lk.dataset.lookPick); return; }
      const c = e.target.closest('.fs-plane.wip');
      if (!c) return;
      e.stopPropagation(); e.preventDefault();
      const name = c.querySelector('b') ? c.querySelector('b').textContent : c.dataset.type;
      note(el, `${name} is Work in Progress. In this release you fly the Airbus A320.`);
    }, true);

    // taking over: only planes of a released type
    const tk = el.querySelector('#fs-plane');
    if (tk) {
      let any = false;
      [...tk.options].forEach((o) => {
        const p = (FG.game.state.planes || []).find((x) => String(x.id) === o.value);
        const yes = p && ok(p.type);
        o.disabled = !yes; any = any || yes;
        if (!yes) o.textContent += ' (Work in Progress)';
      });
      const first = [...tk.options].find((o) => !o.disabled);
      if (first) tk.value = first.value;
      if (!any) {
        const r = el.querySelector('input[name="ps-mode"][value="takeover"]');
        if (r) { r.disabled = true; r.closest('.fs-mode').classList.add('off'); }
        if (r && r.checked) { const rw = el.querySelector('input[name="ps-mode"][value="runway"]'); rw.checked = true; rw.dispatchEvent(new Event('change', { bubbles: true })); }
      } else if (first) tk.dispatchEvent(new Event('change', { bubbles: true }));
    }
    plain(head); plain(el.querySelector('#fs-wx'));
  }

  // ---------- the last guard: nothing but a released type takes off ----------
  const P = FG.pilot;
  const start0 = P.start;
  P.start = function (o = {}) {
    if (!ok(o.type)) {
      setTimeout(() => {
        P.open({ type: RELEASED[0] });
        const el = document.getElementById('pilot-start');
        if (el) note(el, `${esc(o.type || 'That aircraft')} is Work in Progress. In this release you fly the Airbus A320.`);
      }, 0);
      return undefined;
    }
    return start0.apply(this, arguments);
  };

  // the badge in the corner while the start screen is up
  const badge = () => {
    const b = document.getElementById('fly-badge');
    if (!b) return false;
    const s = b.querySelector('span');
    if (s) s.textContent = 'Flightgame';
    const a = b.querySelector('a');
    if (a) a.remove();
    return true;
  };
  const tb = setInterval(() => { if (badge()) clearInterval(tb); }, 100);
  setTimeout(() => clearInterval(tb), 60000);

  // the loading screen speaks of this release, not of the airline game behind it
  const ld = document.getElementById('ld-text');
  if (ld) {
    const fix = () => { if (/^Back to your airline/.test(ld.textContent)) ld.textContent = 'Getting the A320 ready…'; };
    new MutationObserver(fix).observe(ld, { childList: true, characterData: true, subtree: true });
    fix();
  }

  FG.final = { released: RELEASED, setLook, look: () => look };
})();
