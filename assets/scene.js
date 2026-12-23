// Homepage scenes: the project stage, the news trace and the course in the margin.
import { PointPicture, still } from './points.js';

const quiet = () => still.matches || document.documentElement.classList.contains('motion-paused');
const wide = window.matchMedia('(min-width: 1080px)');
const poster = (media) => {
  const video = media.querySelector('video');
  return video ? video.dataset.poster || video.getAttribute('poster') : media.querySelector('img').src;
};

/* ---------- Projects: text scrolls on the left, one stage stays on the right ---------- */

function stageFor(list) {
  const works = Array.from(list.querySelectorAll('.work')).map((article) => ({ article, media: article.querySelector('.work-media') }));
  let stage = null, points = null, active = null, seen = false, settled = 0;

  const video = (work) => work && work.media.querySelector('video[data-autoplay]');
  const settle = (work) => {
    if (work !== active) return;
    work.media.classList.add('on');
    if (points) points.hide();
    const clip = video(work);
    if (clip && seen && !quiet()) clip.play().catch(() => {});
  };

  function choose() {
    if (!stage) return;
    const middle = window.innerHeight * 0.5;
    let best = null, distance = Infinity;
    for (const work of works) {
      if (!work.article.offsetHeight) continue;
      const box = work.article.getBoundingClientRect();
      const d = box.top > middle ? box.top - middle : box.bottom < middle ? middle - box.bottom : 0;
      if (d < distance) { distance = d; best = work; }
    }
    if (!best || best === active) return;
    if (active) {
      active.article.classList.remove('current');
      const clip = video(active);
      if (clip) clip.pause();
    }
    active = best;
    active.article.classList.add('current');
    clearTimeout(settled);
    if (seen) settled = setTimeout(present, 140);
  }

  function present() {
    const work = active;
    if (!work) return;
    const clear = () => works.forEach((other) => { if (other !== active) other.media.classList.remove('on'); });
    // A project forms out of points once. After that it simply fades in.
    if (!points || work.met || quiet()) { clear(); work.met = true; if (points) points.forget(); settle(work); return; }
    points.show({ src: poster(work.media), element: work.media, tone: work.media.querySelector('[data-hover]') && work.media.dataset.work !== 'sculpt' ? 0.45 : 1, start: () => works.forEach((other) => other.media.classList.remove('on')), done: () => { work.met = true; settle(work); } });
  }

  const watcher = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    const clip = video(active);
    if (seen) present();
    else if (clip) clip.pause();
  }, { threshold: 0.35 });

  function build() {
    if (stage) return;
    stage = document.createElement('div');
    stage.className = 'stage';
    const frame = document.createElement('div');
    frame.className = 'stage-frame';
    stage.append(frame);
    works.forEach((work) => frame.append(work.media));
    list.append(stage);
    list.classList.add('staged');
    if (!still.matches) {
      try { points = new PointPicture(frame, { columns: 232, rows: 130, lost: () => { points = null; if (seen) present(); } }); } catch (error) { points = null; }
    }
    choose();
    watcher.observe(frame);
  }

  function strike() {
    if (!stage) return;
    watcher.disconnect();
    if (points) points.dispose();
    points = null;
    works.forEach((work) => { work.media.classList.remove('on'); work.article.classList.remove('current'); work.article.prepend(work.media); });
    stage.remove();
    stage = active = null;
    seen = false;
    list.classList.remove('staged');
  }

  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; choose(); });
  };
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('resize', later, { passive: true });
  list.addEventListener('focusin', later);
  document.addEventListener('motion:change', () => {
    const clip = video(active);
    if (!clip || !stage) return;
    if (quiet()) clip.pause(); else if (seen) settle(active);
  });
  const fit = () => (wide.matches ? build() : strike());
  wide.addEventListener('change', fit);
  fit();
}

/* ---------- News and years: the trace lights up as far as the reader has come ---------- */

function trace(list) {
  let queued = false;
  const update = () => {
    queued = false;
    const box = list.getBoundingClientRect();
    const done = Math.min(1, Math.max(0, (window.innerHeight * 0.62 - box.top) / box.height));
    list.style.setProperty('--reached', done.toFixed(4));
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('resize', later, { passive: true });
  update();
}

/* ---------- Course: the section being read, and how far along the page it is ---------- */

function course(nav) {
  const stops = Array.from(nav.querySelectorAll('a'), (link) => ({ link, section: document.querySelector(link.hash) }));
  const end = document.querySelector('.site-footer');
  const other = document.querySelector('.language-switch a'), page = other && other.getAttribute('href');
  let queued = false;
  const update = () => {
    queued = false;
    const line = window.innerHeight * 0.45, tops = stops.map((stop) => stop.section.getBoundingClientRect().top - line);
    let at = -1;
    tops.forEach((top, i) => { if (top <= 0) at = i; });
    const last = end.getBoundingClientRect().top;
    nav.classList.toggle('under-way', tops[0] < 0 && last > window.innerHeight * 0.35);
    // The other language opens at the same section.
    if (other) other.setAttribute('href', page + (at < 0 ? '' : stops[at].link.hash));
    const next = at < stops.length - 1 ? tops[at + 1] : null;
    const within = at < 0 || next === null ? 0 : -tops[at] / Math.max(1, next - tops[at]);
    nav.style.setProperty('--reached', (Math.max(0, at + within) / (stops.length - 1)).toFixed(4));
    stops.forEach(({ link }, i) => {
      link.classList.toggle('passed', i < at);
      if (i === at) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
    });
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('resize', later, { passive: true });
  nav.classList.add('ready');
  update();
}

document.querySelectorAll('.course').forEach(course);
document.querySelectorAll('.works').forEach(stageFor);
document.querySelectorAll('.news-list, .path').forEach(trace);
