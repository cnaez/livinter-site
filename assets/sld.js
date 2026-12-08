/* LIVINTER: a substation drawing that explains itself, step by step. */
(() => {
  'use strict';
  const root = document.querySelector('[data-sld]');
  if (!root || !window.LV) return;
  const T = {
    de: {
      title: 'Vereinfachter Schaltplan eines Umspannwerks', l2: 'Schutz', l3: 'Sammelschiene',
      go: 'Zeichnung lesen', again: 'Noch einmal', start: 'Ein Schaltplan, wie ihn Ingenieure täglich lesen. Lassen Sie ihn sich erklären.',
      st: [['Einspeisung, 110 kV', 'Hier kommt die Hochspannungsleitung im Umspannwerk an.'],
        ['Stromwandler und Schutz', 'Der Wandler misst den Strom. Das Schutzgerät erkennt daran einen Fehler in Millisekunden.'],
        ['Leistungsschalter', 'Auf den Befehl des Schutzes trennt er die Leitung, bevor Schaden entsteht.'],
        ['Sammelschiene', 'Sie verteilt die Energie auf die Abgänge des Umspannwerks.'],
        ['Transformator, 110 auf 20 kV', 'Er setzt die Spannung für das regionale Verteilnetz herab.']],
      end: 'So liest Octalior ganze Projektunterlagen, mit Hunderten Seiten, Plänen und Tabellen.'
    },
    en: {
      title: 'Simplified single-line diagram of a substation', l2: 'Relay', l3: 'Busbar',
      go: 'Read the drawing', again: 'Again', start: 'A single-line diagram, the kind engineers read every day. Let it explain itself.',
      st: [['Incoming feeder, 110 kV', 'This is where the high-voltage line enters the substation.'],
        ['Current transformer and protection', 'The transformer measures the current. The protection relay uses it to detect a fault within milliseconds.'],
        ['Circuit breaker', 'On the relay’s command it opens the circuit before damage is done.'],
        ['Busbar', 'It distributes the power to the substation’s outgoing feeders.'],
        ['Transformer, 110 to 20 kV', 'It steps the voltage down for the regional distribution grid.']],
      end: 'This is how Octalior reads entire project files, with hundreds of pages, drawings and tables.'
    }
  };
  const t = () => T[LV.lang] || T.de;
  const go = root.querySelector('.sld-go'), h = root.querySelector('.sld-h'), p = root.querySelector('.sld-p');
  const dots = Array.from(root.querySelectorAll('.dots button')), groups = Array.from(root.querySelectorAll('g.s'));
  let step = -1, timer = 0;
  function show(i) {
    step = i; const d = t();
    root.classList.toggle('reading', i >= 0 && i < 5);
    groups.forEach((g, j) => g.classList.toggle('on', j === i));
    dots.forEach((b, j) => b.classList.toggle('on', i >= 0 && j <= Math.min(i, 4)));
    if (i < 0) { h.textContent = ''; p.textContent = d.start; }
    else if (i < 5) { h.textContent = d.st[i][0]; p.textContent = d.st[i][1]; }
    else { h.textContent = 'Octalior'; p.textContent = d.end; }
    go.textContent = i >= 5 ? d.again : d.go;
  }
  function run() { clearTimeout(timer); let i = 0; const next = () => { show(i); i++; if (i <= 5) timer = setTimeout(next, 2600); }; next(); }
  go.addEventListener('click', run);
  dots.forEach((b, j) => b.addEventListener('click', () => { clearTimeout(timer); show(j); }));
  LV.onLang(() => {
    const d = t();
    root.querySelectorAll('[data-sl]').forEach((el) => { el.textContent = d[el.dataset.sl]; });
    show(step);
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { root.classList.add('drawn'); io.disconnect(); } }, { threshold: .3 });
    io.observe(root);
  } else root.classList.add('drawn');
})();
