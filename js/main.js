/**
 * Page behavior. The content lives in index.html; this script only adds:
 *  - the sticky header's height, for anchor jumps,
 *  - the ornaments on the journal cards and entry pages,
 *  - the item counts in the Skills toolbox,
 *  - hash routing that opens one journal entry at a time,
 *  - the page-turn arrows and arrow-key navigation between entries,
 *  - the live matchmaking simulation and the drifting dust.
 *
 * It uses startDust and startMatchmaker from dust.js and matchmaker.js, which
 * index.html loads first. These are plain scripts rather than modules, so the
 * site also works when index.html is opened straight from disk.
 */
(() => {
  'use strict';

  const ORNAMENTS = 'assets/ornaments';
  const SITE_TITLE = document.title;

  const journalList = document.querySelector('.journal-list');
  const entryView = document.querySelector('.entry-view');
  const entryPages = [...document.querySelectorAll('.entry-page')];
  const pageTurn = document.querySelector('.page-turn');
  const prevLink = pageTurn.querySelector('.page-turn-prev');
  const nextLink = pageTurn.querySelector('.page-turn-next');

  let openIndex = -1;
  let stopMatchmaker = null;

  /* Sticky header height
     -------------------------------------------------------------------------- */

  // Anchor jumps leave room for the sticky header. Its height changes when the
  // nav wraps onto a second row, so measure it rather than guess.
  const header = document.querySelector('.site-header');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-offset', `${header.offsetHeight}px`);
  }).observe(header);

  /* Ornaments
     -------------------------------------------------------------------------- */

  const ornament = (image, position) =>
    `<img class="ornament ${position}" src="${ORNAMENTS}/${image}.svg" alt="">`;

  const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
    .map((corner) => ornament('corner', `corner-${corner}`))
    .join('');

  function addFrame(element, { bottomCrest = false } = {}) {
    const crests =
      ornament('crest', 'crest-top') + (bottomCrest ? ornament('crest', 'crest-bottom') : '');
    element.insertAdjacentHTML('beforeend', CORNERS + crests);
  }

  document.querySelectorAll('.entry-card').forEach((card) => addFrame(card));
  entryPages.forEach((page) => addFrame(page, { bottomCrest: true }));

  /* Toolbox counts
     -------------------------------------------------------------------------- */

  document.querySelectorAll('.toolbox-row').forEach((row) => {
    const count = document.createElement('small');
    count.className = 'toolbox-count';
    count.textContent = row.querySelectorAll('li').length;
    row.querySelector('dt').append(count);
  });

  /* Page-turn arrows
     -------------------------------------------------------------------------- */

  const entryAt = (index) => entryPages[(index + entryPages.length) % entryPages.length];
  const titleOf = (page) => page.querySelector('h2').textContent;

  function pointLink(link, page, direction) {
    const title = titleOf(page);
    link.href = `#${page.id}`;
    link.title = title;
    link.setAttribute('aria-label', `${direction} entry: ${title}`);
    link.querySelector('.page-turn-label').textContent = title;
  }

  // Show the arrows only while the open entry page crosses the middle of the
  // screen, so they don't hang over the sections below it. The negative margins
  // shrink the observed area to a line across the middle of the viewport.
  const midlineObserver = new IntersectionObserver(
    ([observed]) => pageTurn.classList.toggle('is-away', !observed.isIntersecting),
    { rootMargin: '-50% 0px -50% 0px' },
  );

  /* Routing
     -------------------------------------------------------------------------- */

  function openEntry(index) {
    const page = entryPages[index];
    openIndex = index;

    journalList.hidden = true;
    entryView.hidden = false;
    entryPages.forEach((other) => {
      other.hidden = other !== page;
    });

    pageTurn.hidden = false;
    pointLink(prevLink, entryAt(index - 1), 'Previous');
    pointLink(nextLink, entryAt(index + 1), 'Next');
    midlineObserver.disconnect();
    midlineObserver.observe(page);

    const matchmaker = page.querySelector('.matchmaker');
    if (matchmaker) {
      matchmaker.hidden = false;
      stopMatchmaker = startMatchmaker(
        matchmaker.querySelector('canvas'),
        matchmaker.querySelector('.sim-stats'),
      );
    }

    document.title = `${titleOf(page)} · ${SITE_TITLE}`;
    page.scrollIntoView({ block: 'start' });

    // Move keyboard and screen reader focus to the entry that just opened.
    const heading = page.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }

  function showJournalList() {
    openIndex = -1;
    midlineObserver.disconnect();
    pageTurn.hidden = true;
    entryView.hidden = true;
    journalList.hidden = false;
    document.title = SITE_TITLE;
  }

  function route() {
    const id = decodeURIComponent(location.hash.slice(1));
    const index = entryPages.findIndex((page) => page.id === id);
    const entryWasOpen = openIndex !== -1;

    stopMatchmaker?.();
    stopMatchmaker = null;

    if (index !== -1) {
      openEntry(index);
      return;
    }

    showJournalList();

    // Closing an entry changes the height of the page above the target, so the
    // browser's own jump to it may have landed in the wrong place. Jump again.
    if (entryWasOpen && id) {
      document.getElementById(id)?.scrollIntoView({ block: 'start' });
    }
  }

  window.addEventListener('hashchange', route);

  // Left and right arrow keys turn the page while an entry is open.
  document.addEventListener('keydown', (event) => {
    if (openIndex === -1 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    if (event.key === 'ArrowLeft') location.hash = prevLink.hash;
    if (event.key === 'ArrowRight') location.hash = nextLink.hash;
  });

  /* Start
     -------------------------------------------------------------------------- */

  startDust(document.querySelector('.dust'));
  route();
})();
