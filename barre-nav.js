// Barre de navigation (2026-12-08) : garde les liens sur une ligne ; ceux qui ne tiennent pas passent, depuis la fin,
// dans le menu « Plus ». Le lien de la page active reste visible tant que possible. Sans JS : la barre défile (overflow).
(function () {
  const nav = document.querySelector('header.barre .nav-links');
  const plus = document.querySelector('header.barre .nav-plus');
  if (!nav || !plus) return;
  const menu = plus.querySelector('.nav-menu');
  const liens = [...nav.querySelectorAll('a')];
  function ranger() {
    liens.forEach(a => nav.appendChild(a));
    plus.hidden = true;
    if (nav.scrollWidth <= nav.clientWidth) return;
    plus.hidden = false;
    const ordre = liens.filter(a => !a.classList.contains('active')).reverse().concat(liens.filter(a => a.classList.contains('active')));
    const sortis = [];
    for (const a of ordre) {
      if (nav.scrollWidth <= nav.clientWidth) break;
      sortis.push(a); menu.prepend(a);
    }
    // ordre d'origine dans le menu
    liens.filter(a => sortis.includes(a)).forEach(a => menu.appendChild(a));
  }
  let t = null;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(ranger, 80); });
  document.addEventListener('click', e => { if (plus.open && !plus.contains(e.target)) plus.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && plus.open) { plus.open = false; plus.querySelector('summary').focus(); } });
  // L'état « active » peut changer après le chargement (page d'un match) : on range à nouveau.
  new MutationObserver(ranger).observe(nav.parentNode, { subtree: true, attributes: true, attributeFilter: ['class'] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ranger);
  ranger();
})();
