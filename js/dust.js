/**
 * Faint motes of dust drifting up behind the page, drawn on a fixed,
 * full-screen canvas. With reduced motion on, they're drawn once and stay put.
 *
 * A plain script rather than a module, so the site also works when index.html
 * is opened straight from disk. Everything is wrapped in a function so the
 * only global it adds is startDust.
 */
(() => {
  'use strict';

  const MOTE_COUNT = 70;
  const FRAME_MS = 33; // about 30 frames a second is plenty for slow dust
  const MOTE_COLOR = '#e8e4da';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Positions and speeds are fractions of the screen, so motes survive a resize.
  function createMote() {
    return {
      x: Math.random(),
      y: Math.random(),
      speed: 0.00003 + Math.random() * 0.00007,
      radius: 0.5 + Math.random() * 1.4,
      phase: Math.random() * 6, // offsets the sway and twinkle so motes don't move in step
    };
  }

  function startDust(canvas) {
    const ctx = canvas.getContext('2d');
    const motes = Array.from({ length: MOTE_COUNT }, createMote);
    let width = 0;
    let height = 0;

    function resize() {
      const scale = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }

    function drift(mote, time) {
      mote.y -= mote.speed * 16;
      mote.x += Math.sin(time / 3000 + mote.phase) * 0.00005;
      if (mote.y < 0) {
        mote.y = 1;
        mote.x = Math.random();
      }
    }

    function draw(time) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = MOTE_COLOR;
      for (const mote of motes) {
        ctx.globalAlpha = 0.12 + 0.3 * Math.abs(Math.sin(time / 2000 + mote.phase));
        ctx.beginPath();
        ctx.arc(mote.x * width, mote.y * height, mote.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    resize();

    if (prefersReducedMotion) {
      draw(1000);
      window.addEventListener('resize', () => {
        resize();
        draw(1000);
      });
      return;
    }

    window.addEventListener('resize', resize);

    let lastDrawn = 0;
    function frame(time) {
      if (time - lastDrawn > FRAME_MS) {
        lastDrawn = time;
        motes.forEach((mote) => drift(mote, time));
        draw(time);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  window.startDust = startDust;
})();
