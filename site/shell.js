/* MENUS. The project menu and the settings menu in the bar at the top. They only open and close: every control inside is handled by app.js. */
(function (root) {
const M = [['pmb', 'pmenu'], ['smb', 'smenu']]; let $ = i => document.getElementById(i);
const pair = m => M.find(x => x[1] === m.id), set = ([b, m], on) => { $(m).hidden = !on; $(b).setAttribute('aria-expanded', String(on)); if (on) { const r = $(m).getBoundingClientRect(); $(m).style.marginLeft = r.right > innerWidth - 6 ? innerWidth - 6 - r.right + 'px' : r.left < 6 ? 6 - r.left + 'px' : ''; } else $(m).style.marginLeft = ''; };
const shut = but => M.forEach(x => { if (x[1] !== but && !$(x[1]).hidden) set(x, false); });
root.WRShell = {
  shut, open: e => { const m = e && e.closest('.menu'); if (m && m.hidden) { shut(m.id); set(pair(m), true); } },
  // What to outline when a control sits in a closed menu: the button that opens it
  face: e => { const m = e && e.closest('.menu'); return m && m.hidden ? $(pair(m)[0]) : e; },
  start: () => {
    for (const x of M) {
      const [b, m] = x; $(b).onclick = () => { const on = $(m).hidden; shut(m); set(x, on); if (on) { const f = $(m).querySelector('input,select,button'); if (f) f.focus({ preventScroll: true }); } };
      $(m).addEventListener('keydown', e => { if (e.key === 'Escape') { set(x, false); $(b).focus(); } if (e.key === 'Enter' && e.target.id === 'pname') { e.preventDefault(); e.target.blur(); set(x, false); $(b).focus(); } });
      $(m).addEventListener('focusout', e => { if (e.relatedTarget && !$(m).contains(e.relatedTarget) && e.relatedTarget !== $(b)) set(x, false); });
    }
    // Picking an action closes the project menu. Settings stays open, so several can be changed
    $('pmenu').addEventListener('click', e => { if (e.target.closest('button')) set(M[0], false); });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.mw')) shut(); });
  }
};
})(typeof window === 'undefined' ? globalThis : window);
