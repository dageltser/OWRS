/* BUTTON STATES. Colors, icons, words and flashing for the few buttons that move a project along.
   Green means "you can press this". It never means a design is safe. What's missing comes from guide.js and the design checks, so there are no rules here.
   Colors are set in style.css, under "button states". Timing is set just below. */
(function (root) {
const PULSES = 3, PULSE_MS = 1000, REMIND_MS = 20000, REMINDERS = 2;
const I = d => `<svg class="bi" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">${d}</svg>`, line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const ICON = { idle: I('<circle cx="8" cy="8" r="2.5" fill="currentColor"/>'), bad: I(`<path d="M8 2 14.5 13.5h-13Z" ${line}/><path d="M8 6.5v3.2M8 11.6v.1" ${line}/>`), ready: I(`<path d="M3 8h9M8.5 4 12.5 8l-4 4" ${line}/>`), busy: I(`<path d="M8 2a6 6 0 1 1-6 6" ${line} class="spin"/>`), done: I(`<path d="M3 8.5 6.5 12 13 4.5" ${line}/>`) }; ICON.draft = ICON.bad;
root.WRIcons = ICON; root.WRButtons = function (A) { // A: what guide.js lends this file
  const { $, $$, put, attr } = A, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let now = {}, turn = {}, lit = null, key = '', due = '', reminders = 0, idleT = 0, said = '', tipFor = null, tipAt = 0, booted = false;
  // label: words shown. all: every label the button can have, so its size never changes
  function paint(b, k, s) {
    if (!b) return; const sig = s.st + '|' + s.label; if (b.dataset.st !== s.st) b.dataset.st = s.st; if (b.dataset.bk !== k) b.dataset.bk = k;
    if (b.sig !== sig || !b.querySelector('.bt')) { b.sig = sig; const o = (s.all || []).filter(x => x !== s.label); b.innerHTML = `${ICON[s.st]}<span class="bl"><span class="bt">${esc(s.label)}</span>${o.map(x => `<span class="bz" data-t="${esc(x)}"></span>`).join('')}</span>`; }
    attr(b, 'aria-label', s.st === 'done' ? s.label + ', done' : s.st === 'bad' ? `${s.label}. ${s.name} isn't ready` : null); attr(b, 'title', null); if (b.disabled !== (s.st === 'busy')) b.disabled = s.st === 'busy';
  }
  // ---- flashing: one button at a time ----
  const still = () => !A.flashOn() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const typing = () => { const e = document.activeElement; return !!e && ((e.tagName === 'INPUT' && !/checkbox|radio|file|button/.test(e.type)) || e.tagName === 'TEXTAREA') && !(e.id === 'i-addr' && A.picked()); };
  const stop = () => { if (lit) { lit.classList.remove('fx', 'fx2'); lit = null; } };
  function flash(kind) { stop(); const b = now.el; if (!b || still() || document.hidden || !/^(bad|draft|ready)$/.test(b.dataset.st) || !b.getClientRects().length) return; void b.offsetWidth; b.classList.add('fx'); if (kind === 'turned') b.classList.add('fx2'); lit = b; b.addEventListener('animationend', () => { if (lit === b) stop(); }, { once: true }); }
  function wait() { clearTimeout(idleT); if (reminders < REMINDERS && now.el) idleT = setTimeout(() => { if (typing()) return wait(); reminders++; flash(); wait(); }, REMIND_MS); }
  const tryFlash = () => { if (due && !typing()) { const k = due; due = ''; flash(k); } };
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, wait, { passive: true, capture: true });
  document.addEventListener('focusout', () => setTimeout(tryFlash, 60));
  // ---- the list of what's missing, on hover or focus ----
  const tip = document.createElement('div'); tip.id = 'btip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.append(tip);
  const hide = () => { if (tipFor) tipFor.removeAttribute('aria-describedby'); tipFor = null; tip.hidden = true; };
  function show(b) {
    const s = b && turn[b.dataset.bk]; if (!s || !(s.P && s.P.length || s.note)) return hide(); const L = s.P || [];
    tip.innerHTML = (L.length ? `<b>Before you can continue:</b><ul>${L.slice(0, 8).map(p => `<li>${esc(p.msg)}</li>`).join('')}</ul>${L.length > 8 ? `<p>And ${L.length - 8} more.</p>` : ''}` : '') + (s.note ? `<p>${esc(s.note)}</p>` : ''); tip.hidden = false; tipFor = b; b.setAttribute('aria-describedby', 'btip');
    const r = b.getBoundingClientRect(), t = tip.getBoundingClientRect(); tipAt = r.top; tip.style.left = Math.max(4, Math.min(r.left, innerWidth - t.width - 4)) + 'px'; tip.style.top = (r.bottom + t.height + 8 < innerHeight ? r.bottom + 4 : Math.max(4, r.top - t.height - 4)) + 'px';
  }
  const own = e => e.target.closest && e.target.closest('[data-bk]');
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = own(e); if (b) { if (b !== tipFor) show(b); } else if (tipFor && tipFor !== document.activeElement) hide(); }); document.addEventListener('focusin', e => { const b = own(e); if (b && b.matches(':focus-visible')) show(b); else hide(); }); document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); }); addEventListener('scroll', () => { if (tipFor && (!tipFor.isConnected || Math.abs(tipFor.getBoundingClientRect().top - tipAt) > 2)) hide(); }, { capture: true, passive: true }); // stays when the button itself hasn't moved, as in the bar at the top
  // ---- a red button takes the person to each problem in turn ----
  let at = {}; document.addEventListener('click', e => {
    const b = own(e); if (!b) return; A.fresh(); const s = turn[b.dataset.bk]; hide(); if (!s || !(s.st === 'bad' || s.st === 'idle') || !s.P.length) return;
    e.preventDefault(); e.stopImmediatePropagation(); const last = at[s.key || b.dataset.bk], i = s.P.findIndex(p => p.id === last), p = s.P[(i + 1) % s.P.length]; at[s.key || b.dataset.bk] = p.id; p.go(s.st === 'bad');
  }, true);
  // ---- spoken once for screen readers ----
  const live = document.createElement('div'); live.className = 'vh'; live.setAttribute('role', 'status'); document.body.append(live);
  const speak = t => { if (t && t !== said) { said = t; live.textContent = t; } };
  // S: state of each button. n: the next step, as { key, el }
  function draw(S, n) {
    turn = S; for (const k in S) for (const b of S[k].els) paint(b, k, S[k]); if (tipFor) { if (!tipFor.isConnected) hide(); else if (!(turn[tipFor.dataset.bk] || {}).P) hide(); }
    const s = n && S[n.key], id = s ? n.step + ':' + s.st + ':' : '', old = key; now = n && n.el ? n : {}; if (!booted) { booted = true; key = id; wait(); return; } if (id === old) { if (lit && lit !== now.el) stop(); tryFlash(); return; }
    key = id; stop(); reminders = 0; wait(); due = '';
    if (!s) return; if (/^(bad|draft|ready)$/.test(s.st)) due = s.st === 'ready' && /:bad:/.test(old) ? 'turned' : 'plain'; tryFlash();
    speak(s.st === 'ready' ? `${s.name} is ready.` : s.st === 'bad' ? `${s.name} isn't ready. ${s.P.length} to fix.` : s.st === 'draft' ? `${s.label} is available. The design hasn't passed.` : '');
  }
  return { draw, stop, typing, reset: () => { key = ''; at = {}; due = ''; stop(); }, PULSES, PULSE_MS };
};
})(typeof window === 'undefined' ? globalThis : window);
