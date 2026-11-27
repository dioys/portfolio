// Logo strip + projects slider.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 640px)');   // phones: projects are stacked, so the slider rests

// Logo strip: add a hidden copy of the logos so the right-to-left loop never shows a gap.
const logos = document.querySelector('.logos');
for (const li of [...logos.children]) { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); logos.append(c); }

// Projects: Atom -> Gamy -> Shrimp Farm -> Atom ... drifting slowly right to left.
// Next glides quickly to the following project. Hovering a project's photos glides it to the centre, pops it up
// and makes it glow; moving off the photos brings the drift back.
const slider = document.querySelector('.slider'), track = slider.querySelector('.track');
const DRIFT = .03, GLIDE = 700;               // drift speed (px per ms), Next glide time (ms)
const first = track.children[0], count = track.children.length;
for (const s of [...track.children]) { const c = s.cloneNode(true); c.setAttribute('aria-hidden', 'true'); c.inert = true; track.append(c); }
let x = 0, glide = null, hover = false, last = performance.now();

function tick(now) {
  if (phone.matches) { last = now; return requestAnimationFrame(tick); }
  const dt = Math.min(50, now - last); last = now;
  const loop = track.children[count].offsetLeft - first.offsetLeft;     // width of one round of the three projects
  if (glide) {                                                           // Next: fast, smooth glide
    const p = Math.min(1, (now - glide.t0) / GLIDE), e = 1 - (1 - p) ** 3;
    x = glide.from + (glide.to - glide.from) * e;
    if (p === 1) glide = null;
  } else if (!hover && !still) x += DRIFT * dt;                         // slow drift
  if (x >= loop) { x -= loop; if (glide) { glide.from -= loop; glide.to -= loop; } }   // seamless loop
  track.style.transform = `translateX(${-x}px)`;
  requestAnimationFrame(tick);
}

const glideTo = to => { if (still) x = to; else glide = { from: x, to, t0: performance.now() }; };

document.querySelector('.next').onclick = () => {
  release();
  const start = s => s.offsetLeft - first.offsetLeft;                    // where each project lines up
  const from = glide ? glide.to : x;                                     // if already gliding, go one further
  const target = [...track.children].find(s => start(s) > from + 2);
  glideTo(target ? start(target) : start(track.children[count]));
};

// Hover: centre the project under the mouse and light it up (only in the clear middle, not the faded edges).
let focused = null;
const release = () => { focused?.classList.remove('focus'); focused = null; hover = false; };
slider.addEventListener('mouseover', e => {
  const shots = e.target.closest('.shots');
  if (!shots) return release();                                          // only the photos count, not the logo or text
  const s = shots.closest('.slide'), box = slider.getBoundingClientRect();
  if (s === focused || glide) return;
  const f = (e.clientX - box.left) / box.width;
  if (f < .07 || f > .93) return;
  hover = true;
  focused?.classList.remove('focus');
  (focused = s).classList.add('focus');
  const r = s.getBoundingClientRect();
  glideTo(x + (r.left + r.width / 2) - (box.left + box.width / 2));
});
slider.addEventListener('mouseleave', release);
let touchTimer;                                                         // phones: a touch pauses it for 5 s
slider.addEventListener('touchstart', () => { hover = true; clearTimeout(touchTimer); touchTimer = setTimeout(() => hover = false, 5000); }, { passive: true });


// The whole photo box opens the project page, including the gaps between photos (where "See more details" sits).
track.addEventListener('click', e => {
  const box = e.target.closest('.shots');
  if (box && !e.target.closest('a')) location.href = box.querySelector('a.media').href;
});

requestAnimationFrame(tick);
