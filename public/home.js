// Keep the existing tracker hashes so bookmarks and installed apps still work.
// The public home screen can render before the tracker needs an owner session.
const hub = document.querySelector('#hub');
const tracker = document.querySelector('#tracker');

async function showPage() {
  const onHome = !location.hash || location.hash === '#home' || location.hash === '#';
  const changed = hub.hidden === onHome;
  hub.hidden = !onHome;
  tracker.hidden = onHome;
  document.title = onHome ? 'JeevesPT' : 'Effortless Gait · JeevesPT';
  if (changed) window.scrollTo(0, 0);
  if (!onHome) await import('./app.js');
}

window.addEventListener('hashchange', showPage);
showPage();
