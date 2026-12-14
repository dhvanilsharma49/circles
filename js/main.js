// Standalone entry point. Live (sign-in + database) when js/config.js has a project; the simulated demo with ?demo or when it is empty.
// Inside Vitals you would instead call mountCircles(el, { source, prefix: '/circles' }).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=640145df';

const root = document.getElementById('circles');
if (SUPABASE_URL && SUPABASE_KEY && !new URLSearchParams(location.search).has('demo')) {
  import('./app.js?v=640145df').then(m => m.startLive(root)).catch(e => { root.innerHTML = `<p class="c-loading">Could not start: ${String(e.message).replace(/[<&]/g, '')}</p>`; });
} else {
  Promise.all([import('./circles.js?v=640145df'), import('./data-demo.js?v=640145df')]).then(([c, d]) => c.mountCircles(root, { source: d.createDemo() }));
}
