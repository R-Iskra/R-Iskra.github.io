/**
 * A live, in-browser port of the Competitive-Matchmaking-Algorithm repo
 * (Matchmaker.java and MatchmakingUtils.java), drawn on a canvas. The rules
 * and settings are the same as the Java code; only the queue is smaller and
 * players keep arriving instead of joining in one big batch.
 *
 * Each player has a visible rank and a hidden skill rating (SR). To form a
 * match, players are tried as the seed in order of wait time, longest first.
 * A candidate is eligible if their rank is within the seed's rank gap and
 * their SR is within the seed's SR gap, which grows the longer the seed waits.
 * The nine eligible players closest to the seed in SR join them, a snake draft
 * on SR splits the ten into two teams, and the match is accepted only if the
 * team averages are close enough. Otherwise the next seed is tried.
 *
 * A plain script rather than a module, so the site also works when index.html
 * is opened straight from disk. Everything is wrapped in a function so the
 * only global it adds is startMatchmaker.
 */
(() => {
  'use strict';

  /* Matchmaking settings, the same values as MatchmakingConfig.java */
  const TEAM_SIZE = 5;
  const PLAYERS_PER_MATCH = TEAM_SIZE * 2;
  const BASE_SR_GAP = 200; // SR either side of the seed when they join
  const SR_GROWTH_RATE = 5; // SR added to the gap per second in queue
  const MAX_SR_GAP = 600;
  const MAX_TEAM_SR_DIFF = 50; // largest allowed gap between team average SRs
  const LOW_RANK_GAP = 2;
  const MID_RANK_GAP = 2;
  const HIGH_RANK_GAP = 1;

  // Team for each player after sorting by SR, lowest first: A B B A A B B A A B
  const SNAKE_DRAFT = [0, 1, 1, 0, 0, 1, 1, 0, 0, 1];

  /* Ranks, as in Rank.java, with how common each is, as in Main.java */
  const RANKS = [
    { name: 'Iron', baseSR: 1000, rankGap: LOW_RANK_GAP, share: 0.15 },
    { name: 'Bronze', baseSR: 1200, rankGap: LOW_RANK_GAP, share: 0.25 },
    { name: 'Silver', baseSR: 1400, rankGap: LOW_RANK_GAP, share: 0.2 },
    { name: 'Gold', baseSR: 1600, rankGap: MID_RANK_GAP, share: 0.15 },
    { name: 'Platinum', baseSR: 1800, rankGap: MID_RANK_GAP, share: 0.1 },
    { name: 'Emerald', baseSR: 2000, rankGap: MID_RANK_GAP, share: 0.08 },
    { name: 'Amethyst', baseSR: 2200, rankGap: HIGH_RANK_GAP, share: 0.04 },
    { name: 'Ruby', baseSR: 2400, rankGap: HIGH_RANK_GAP, share: 0.02 },
    { name: 'Diamond', baseSR: 2600, rankGap: HIGH_RANK_GAP, share: 0.01 },
  ];
  const SR_SPREAD = 200; // a player's SR is their rank's base SR plus or minus up to this
  const SR_MIN = RANKS[0].baseSR - SR_SPREAD;
  const SR_MAX = RANKS[RANKS.length - 1].baseSR + SR_SPREAD;

  /* Demo pacing (not part of the algorithm) */
  const JOIN_EVERY_MS = 240;
  const MAX_QUEUE = 70;
  const MATCH_EVERY_MS = 350;
  const TEAMS_SHOWN_MS = 1500; // then the teams slide off to the right
  const TEAMS_GONE_MS = 2200;
  const NEXT_MATCH_AFTER_MS = 1600;
  const WAIT_HISTORY = 200; // waits kept for the running average

  // Dot colors from low to high rating: blue, bone, amber.
  const LOW = [111, 143, 166];
  const MID = [232, 228, 218];
  const HIGH = [214, 167, 122];

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (from, to, amount) => from + (to - from) * amount;
  const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

  function ratingColor(rating) {
    const t = clamp((rating - SR_MIN) / (SR_MAX - SR_MIN), 0, 1);
    const [from, to, amount] = t < 0.5 ? [LOW, MID, t * 2] : [MID, HIGH, (t - 0.5) * 2];
    return `rgb(${from.map((channel, i) => Math.round(lerp(channel, to[i], amount))).join(',')})`;
  }

  // Picks a rank index, weighted by how common each rank is.
  function randomRank() {
    let roll = Math.random();
    for (let i = 0; i < RANKS.length; i += 1) {
      roll -= RANKS[i].share;
      if (roll < 0) return i;
    }
    return RANKS.length - 1;
  }

  const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

  /**
   * Starts the simulation on `canvas` and writes live numbers into `statsElement`.
   * Returns a function that stops it.
   */
  function startMatchmaker(canvas, statsElement) {
    const ctx = canvas.getContext('2d');
    let width = 0;
    let height = 0;

    let clock = 0; // simulated time in ms
    let queue = [];
    let teamPlayers = []; // the ten players of the last match while they're on screen
    let matchTime = null; // when the last match formed, while its teams are on screen
    let matchCount = 0;
    let recentWaits = [];
    let lastMatchSummary = '';
    let joinTimer = 0;
    let matchTimer = 0;

    // The queue fills the left part of the canvas; the two teams line up on the right.
    const queueWidth = () => width * 0.56;
    const teamsLeft = () => queueWidth() + 30;
    const teamColumnX = (team) =>
      teamsLeft() + (width - teamsLeft() - 10) * (team === 0 ? 0.25 : 0.75);

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const scale = window.devicePixelRatio || 1;
      width = rect.width;
      height = rect.height;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      // Resizing clears the canvas, so redraw the still frame when not animating.
      if (prefersReducedMotion) draw();
    }

    function addPlayer() {
      const rank = randomRank();
      queue.push({
        rank,
        rating: RANKS[rank].baseSR + randomInt(-SR_SPREAD, SR_SPREAD),
        joinedAt: clock,
        x: Math.random() * queueWidth(),
        y: -10,
        targetX: 15 + Math.random() * (queueWidth() - 30),
        targetY: 24 + Math.random() * (height - 40),
      });
    }

    // MatchmakingUtils.allowedSRGap: grows with whole seconds waited, up to the cap.
    function allowedSRGap(seed) {
      const waitSeconds = Math.floor((clock - seed.joinedAt) / 1000);
      return Math.min(BASE_SR_GAP + SR_GROWTH_RATE * waitSeconds, MAX_SR_GAP);
    }

    // MatchmakingUtils.isEligible: close enough in both rank and SR.
    function isEligible(seed, candidate) {
      const rankDistance = Math.abs(seed.rank - candidate.rank);
      const srDiff = Math.abs(seed.rating - candidate.rating);
      return rankDistance <= RANKS[seed.rank].rankGap && srDiff <= allowedSRGap(seed);
    }

    // Matchmaker.splitTeams: snake draft on SR, lowest first.
    function splitTeams(players) {
      const teams = [[], []];
      [...players]
        .sort((a, b) => a.rating - b.rating)
        .forEach((player, pick) => teams[SNAKE_DRAFT[pick]].push(player));
      return teams;
    }

    // Matchmaker.attemptMatch: try each seed, longest wait first, until a
    // balanced match forms. Returns true if one did.
    function tryToMatch() {
      if (queue.length < PLAYERS_PER_MATCH) return false;

      const byWait = [...queue].sort((a, b) => a.joinedAt - b.joinedAt);
      for (const seed of byWait) {
        const distance = (player) => Math.abs(player.rating - seed.rating);
        const nearest = queue
          .filter((player) => player !== seed && isEligible(seed, player))
          .sort((a, b) => distance(a) - distance(b))
          .slice(0, PLAYERS_PER_MATCH - 1);
        if (nearest.length < PLAYERS_PER_MATCH - 1) continue;

        const players = [...nearest, seed];
        const teams = splitTeams(players);
        const [averageA, averageB] = teams.map((team) =>
          average(team.map((player) => player.rating)),
        );
        if (Math.abs(averageA - averageB) > MAX_TEAM_SR_DIFF) continue;

        formMatch(seed, players, teams, averageA, averageB);
        return true;
      }
      return false;
    }

    function formMatch(seed, players, teams, averageA, averageB) {
      const seedWait = (clock - seed.joinedAt) / 1000;

      queue = queue.filter((player) => !players.includes(player));
      matchCount += 1;
      recentWaits.push(...players.map((player) => (clock - player.joinedAt) / 1000));
      recentWaits = recentWaits.slice(-WAIT_HISTORY);

      // Line each team up in its column.
      const rowHeight = (height - 40) / TEAM_SIZE;
      teams.forEach((team, side) =>
        team.forEach((player, row) => {
          player.targetX = teamColumnX(side);
          player.targetY = 28 + rowHeight * (row + 0.5);
        }),
      );
      teamPlayers = players;
      matchTime = clock;

      lastMatchSummary =
        `Match <b>#${matchCount}</b> · ${RANKS[seed.rank].name} seed waited ` +
        `<b>${seedWait.toFixed(1)}s</b> · Team A ${Math.round(averageA)} · Team B ${Math.round(averageB)}`;
    }

    function update(elapsed) {
      clock += elapsed;
      joinTimer += elapsed;
      matchTimer += elapsed;

      while (joinTimer > JOIN_EVERY_MS) {
        joinTimer -= JOIN_EVERY_MS;
        if (queue.length < MAX_QUEUE) addPlayer();
      }

      if (matchTimer > MATCH_EVERY_MS) {
        matchTimer = 0;
        if (matchTime === null || clock - matchTime > NEXT_MATCH_AFTER_MS) tryToMatch();
      }

      if (matchTime !== null && clock - matchTime > TEAMS_SHOWN_MS) {
        teamPlayers.forEach((player) => {
          player.targetX = width + 30;
        });
      }
      if (matchTime !== null && clock - matchTime > TEAMS_GONE_MS) {
        matchTime = null;
        teamPlayers = [];
      }
    }

    function drawDot(player, radius) {
      ctx.fillStyle = ratingColor(player.rating);
      ctx.beginPath();
      ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);

      // Divider between the queue and the teams
      ctx.strokeStyle = 'rgb(232 228 218 / 0.14)';
      ctx.beginPath();
      ctx.moveTo(queueWidth() + 10, 8);
      ctx.lineTo(queueWidth() + 10, height - 8);
      ctx.stroke();

      // Labels
      const narrow = width < 380;
      ctx.fillStyle = '#7f7b73';
      ctx.font = 'italic 15px "EB Garamond", serif';
      ctx.textAlign = 'left';
      ctx.fillText('the queue', 8, 16);
      ctx.textAlign = 'center';
      ctx.fillText(narrow ? 'A' : 'team A', teamColumnX(0), 16);
      ctx.fillText(narrow ? 'B' : 'team B', teamColumnX(1), 16);

      // Waiting players: a dot plus a faint ring that grows with their wait
      for (const player of queue) {
        player.x = lerp(player.x, player.targetX, 0.06);
        player.y = lerp(player.y, player.targetY, 0.06);
        const ringRadius = Math.min(24, 5 + ((clock - player.joinedAt) / 1000) * 2);
        ctx.strokeStyle = ratingColor(player.rating);
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.arc(player.x, player.y, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        drawDot(player, 3.5);
      }

      // The last match's teams
      for (const player of teamPlayers) {
        player.x = lerp(player.x, player.targetX, 0.1);
        player.y = lerp(player.y, player.targetY, 0.1);
        drawDot(player, 5.5);
      }

      const averageWait = recentWaits.length ? average(recentWaits) : 0;
      statsElement.innerHTML = [
        `<span>In queue <b>${queue.length}</b></span>`,
        `<span>Matches <b>${matchCount}</b></span>`,
        `<span>Average wait <b>${averageWait.toFixed(1)}s</b></span>`,
        lastMatchSummary && `<span>${lastMatchSummary}</span>`,
      ].join('');
    }

    // Run only while the canvas is on screen.
    let running = true;
    let onScreen = true;
    let lastFrame = null;

    function frame(now) {
      if (!running) return;
      if (onScreen && width) {
        const elapsed = Math.min(50, now - (lastFrame ?? now));
        update(elapsed);
        draw();
      }
      lastFrame = now;
      requestAnimationFrame(frame);
    }

    const resizeObserver = new ResizeObserver(resize);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
    });
    resizeObserver.observe(canvas);
    visibilityObserver.observe(canvas);
    resize();

    if (prefersReducedMotion) {
      // No animation: simulate about twelve seconds and draw one settled frame.
      for (let i = 0; i < 240; i += 1) update(50);
      for (let i = 0; i < 60; i += 1) draw();
    } else {
      requestAnimationFrame(frame);
    }

    return function stop() {
      running = false;
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }

  window.startMatchmaker = startMatchmaker;
})();
