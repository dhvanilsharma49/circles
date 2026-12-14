// Standalone entry point. Live (sign-in + database) when js/config.js has a project; the simulated demo with ?demo or when it is empty.
// Inside Vitals you would instead call mountCircles(el, { source, prefix: '/circles' }).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=0295b75e';

const root = document.getElementById('circles');
if (SUPABASE_URL && SUPABASE_KEY && !new URLSearchParams(location.search).has('demo')) {
  import('./app.js?v=0295b75e').then(m => m.startLive(root)).catch(e => { root.innerHTML = `<p class="c-loading">Could not start: ${String(e.message).replace(/[<&]/g, '')}</p>`; });
} else {
  Promise.all([import('./circles.js?v=0295b75e'), import('./data-demo.js?v=0295b75e')]).then(([c, d]) => c.mountCircles(root, { source: d.createDemo() }));
}
