/* Aurora-7 — UI + Interactive Ship Map */
const UI = (() => {
  const el = {}, screens = {};
  let onScreenChange, onPlayCb = null, pendingLevel = -1;
  let shipProgress = {}, hoveredSection = -1;

  // Ship sections — relative coords inside a vertically-centered ship
  // Laid out bow (top) to stern (bottom), spanning the width naturally
  const SECTIONS = [
    { id:0,  x:.50, y:.07, w:.16, h:.05, label:'LIGHTS' },
    { id:1,  x:.50, y:.14, w:.24, h:.05, label:'LIFE SUPPORT' },
    { id:2,  x:.36, y:.22, w:.15, h:.05, label:'WATER' },
    { id:3,  x:.64, y:.22, w:.15, h:.05, label:'COMMS' },
    { id:4,  x:.50, y:.30, w:.32, h:.05, label:'NAVIGATION' },
    { id:5,  x:.50, y:.38, w:.40, h:.05, label:'SHIELDS' },
    { id:6,  x:.35, y:.46, w:.17, h:.05, label:'MEDBAY' },
    { id:7,  x:.65, y:.46, w:.17, h:.05, label:'CARGO' },
    { id:8,  x:.50, y:.54, w:.36, h:.05, label:'WEAPONS' },
    { id:9,  x:.50, y:.62, w:.30, h:.05, label:'ENGINEERING' },
    { id:10, x:.50, y:.72, w:.24, h:.06, label:'BRIDGE' },
    { id:11, x:.50, y:.84, w:.20, h:.09, label:'REACTOR' },
  ];

  function init(cb) {
    onScreenChange = cb.onScreenChange;
    onPlayCb = cb.onPlay || null;
    screens.title = document.getElementById('titleScreen');
    screens.levelSelect = document.getElementById('levelSelect');
    screens.gameHud = document.getElementById('gameHud');
    el.levelComplete = document.getElementById('levelComplete');
    el.levelFailed = document.getElementById('levelFailed');
    el.gameComplete = document.getElementById('gameComplete');
    el.storyModal = document.getElementById('storyModal');
    el.btnStart = document.getElementById('btnStart');
    el.btnMute = document.getElementById('btnMute');
    el.btnBackTitle = document.getElementById('btnBackTitle');
    el.btnBackSystems = document.getElementById('btnBackSystems');
    el.btnRestart = document.getElementById('btnRestart');
    el.btnNextLevel = document.getElementById('btnNextLevel');
    el.btnReplay = document.getElementById('btnReplay');
    el.btnToSystems = document.getElementById('btnToSystems');
    el.btnRetry = document.getElementById('btnRetry');
    el.btnFailMap = document.getElementById('btnFailMap');
    el.btnCredits = document.getElementById('btnCredits');
    el.btnStoryGo = document.getElementById('btnStoryGo');
    el.powerCount = document.getElementById('powerCount');
    el.hudSystem = document.getElementById('hudSystem');
    el.hudScore = document.getElementById('hudScore');
    el.hudMoves = document.getElementById('hudMoves');
    el.objectiveText = document.getElementById('objectiveText');
    el.objFill = document.getElementById('objFill');
    el.comboPopup = document.getElementById('comboPopup');
    el.starRating = document.getElementById('starRating');
    el.completionStats = document.getElementById('completionStats');
    el.completeTitle = document.getElementById('completeTitle');
    el.finalStars = document.getElementById('finalStars');
    el.shipCanvas = document.getElementById('shipCanvas');
    el.storyIcon = document.getElementById('storyIcon');
    el.storyTitle = document.getElementById('storyTitle');
    el.storyText = document.getElementById('storyText');
    el.storyObj = document.getElementById('storyObj');

    el.btnStart.onclick = () => { Audio.init(); Audio.startDrone(); showScreen('levelSelect'); };
    el.btnMute.onclick = () => { Audio.init(); const m = Audio.toggleMute(); el.btnMute.querySelector('.btn-text').textContent = m ? '🔇' : '🔊'; };
    el.btnBackTitle.onclick = () => showScreen('title');
    el.btnBackSystems.onclick = () => { cb.onBack(); showScreen('levelSelect'); };
    el.btnRestart.onclick = () => cb.onRestart();
    el.btnNextLevel.onclick = () => cb.onNext();
    el.btnReplay.onclick = () => { hideModal(el.levelComplete); cb.onRestart(); };
    el.btnToSystems.onclick = () => { hideModal(el.levelComplete); showScreen('levelSelect'); };
    el.btnRetry.onclick = () => { hideModal(el.levelFailed); cb.onRestart(); };
    el.btnFailMap.onclick = () => { hideModal(el.levelFailed); showScreen('levelSelect'); };
    el.btnCredits.onclick = () => { hideModal(el.gameComplete); showScreen('title'); };
    el.btnStoryGo.onclick = () => { hideModal(el.storyModal); if (onPlayCb && pendingLevel >= 0) onPlayCb(pendingLevel); };

    // Ship canvas interaction
    el.shipCanvas.addEventListener('pointermove', onShipMove);
    el.shipCanvas.addEventListener('pointerdown', onShipClick);
    el.shipCanvas.addEventListener('pointerleave', () => { hoveredSection = -1; });
  }

  function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    [el.levelComplete, el.levelFailed, el.gameComplete, el.storyModal].forEach(m => m && m.classList.remove('active'));
    const map = { title:'titleScreen', levelSelect:'levelSelect', gameHud:'gameHud' };
    const s = document.getElementById(map[name]);
    if (s) s.classList.add('active');
    if (name === 'levelSelect') sizeShipCanvas();
    if (onScreenChange) onScreenChange(name);
  }
  function showModal(m) { m.classList.add('active'); }
  function hideModal(m) { m.classList.remove('active'); }

  // --- Ship canvas sizing ---
  function sizeShipCanvas() {
    const c = el.shipCanvas;
    const dpr = window.devicePixelRatio || 1;
    c.width = window.innerWidth * dpr;
    c.height = window.innerHeight * dpr;
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // --- Hit test: which section is at this screen point? ---
  function sectionAtPoint(px, py) {
    const W = window.innerWidth, H = window.innerHeight;
    // Ship is drawn within a centered region
    const shipW = Math.min(W * 0.88, 400);
    const shipH = H * 0.82;
    const ox = (W - shipW) / 2;
    const oy = H * 0.09;
    for (let i = SECTIONS.length - 1; i >= 0; i--) {
      const s = SECTIONS[i];
      const sx = ox + (s.x - s.w/2) * shipW;
      const sy = oy + (s.y - s.h/2) * shipH;
      const sw = s.w * shipW;
      const sh = s.h * shipH;
      if (px >= sx && px <= sx + sw && py >= sy && py <= sy + sh) return i;
    }
    return -1;
  }

  function onShipMove(e) {
    const idx = sectionAtPoint(e.clientX, e.clientY);
    const unlocked = idx >= 0 && (idx === 0 || shipProgress[idx-1]?.completed);
    hoveredSection = unlocked ? idx : -1;
    el.shipCanvas.style.cursor = hoveredSection >= 0 ? 'pointer' : 'default';
  }

  function onShipClick(e) {
    const idx = sectionAtPoint(e.clientX, e.clientY);
    if (idx < 0) return;
    const unlocked = idx === 0 || shipProgress[idx-1]?.completed;
    if (!unlocked) return;
    showStoryBriefing(idx);
  }

  // --- Draw the ship ---
  function drawShip(progress) {
    shipProgress = progress;
    const c = el.shipCanvas;
    if (!c.width) sizeShipCanvas();
    const ctx = c.getContext('2d');
    const W = window.innerWidth, H = window.innerHeight;
    ctx.clearRect(0, 0, W, H);

    const shipW = Math.min(W * 0.88, 400);
    const shipH = H * 0.82;
    const ox = (W - shipW) / 2;
    const oy = H * 0.09;
    const now = performance.now();

    // Count online
    let online = 0;
    for (let i = 0; i < Levels.count(); i++) if (progress[i]?.completed) online++;
    el.powerCount.textContent = online;

    // --- Hull outline ---
    ctx.save();
    ctx.translate(ox, oy);

    ctx.beginPath();
    const hull = [
      [.50,.01],[.60,.06],[.68,.14],[.74,.24],[.78,.36],[.78,.44],
      [.76,.52],[.74,.58],[.72,.66],[.70,.76],[.68,.84],[.66,.92],[.60,.97],
      [.40,.97],[.34,.92],[.32,.84],[.30,.76],[.28,.66],[.26,.58],
      [.24,.52],[.22,.44],[.22,.36],[.26,.24],[.32,.14],[.40,.06]
    ];
    hull.forEach(([hx,hy],i) => {
      const px = hx * shipW, py = hy * shipH;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.closePath();

    // Hull fill — subtle gradient
    const hullGrad = ctx.createLinearGradient(0, 0, 0, shipH);
    hullGrad.addColorStop(0, 'rgba(0,240,255,0.02)');
    hullGrad.addColorStop(0.5, 'rgba(10,5,30,0.3)');
    hullGrad.addColorStop(1, 'rgba(0,240,255,0.02)');
    ctx.fillStyle = hullGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,240,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Spine
    ctx.beginPath();
    ctx.moveTo(.50*shipW, .03*shipH);
    ctx.lineTo(.50*shipW, .95*shipH);
    ctx.strokeStyle = 'rgba(0,240,255,0.05)';
    ctx.lineWidth = .5;
    ctx.setLineDash([3,5]); ctx.stroke(); ctx.setLineDash([]);

    // --- Sections ---
    for (const sec of SECTIONS) {
      const sx = (sec.x - sec.w/2) * shipW;
      const sy = (sec.y - sec.h/2) * shipH;
      const sw = sec.w * shipW;
      const sh = sec.h * shipH;
      const cx = sec.x * shipW;
      const cy = sec.y * shipH;
      const p = progress[sec.id] || {};
      const unlocked = sec.id === 0 || progress[sec.id - 1]?.completed;
      const completed = !!p.completed;
      const hovered = hoveredSection === sec.id;
      const pulse = 0.5 + 0.3 * Math.sin(now * 0.003 + sec.id * 0.8);

      if (completed) {
        // --- ONLINE: bright green glow ---
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(sw, sh));
        glow.addColorStop(0, `rgba(0,255,136,${0.12 * pulse})`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(sx - sw*.3, sy - sh*.3, sw*1.6, sh*1.6);

        ctx.fillStyle = `rgba(0,255,136,${0.06 + 0.03 * pulse})`;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = `rgba(0,255,136,${0.35 + 0.15 * pulse})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, sy, sw, sh);

        // Label
        ctx.font = `bold ${Math.max(8, shipW * 0.028)}px 'Orbitron', monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = `rgba(0,255,136,${0.6 + 0.2 * pulse})`;
        ctx.fillText(sec.label, cx, cy - sh*0.15);

        // Stars
        if (p.stars) {
          ctx.font = `${Math.max(7, shipW * 0.022)}px sans-serif`;
          ctx.fillStyle = 'rgba(255,215,0,0.6)';
          ctx.fillText('✦'.repeat(p.stars) + '✧'.repeat(3 - p.stars), cx, cy + sh*0.3);
        }
      } else if (unlocked) {
        // --- AVAILABLE: pulsing cyan, interactive ---
        const intensity = hovered ? 1.6 : 1;

        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(sw, sh) * 0.8);
        glow.addColorStop(0, `rgba(0,240,255,${0.06 * pulse * intensity})`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(sx - sw*.2, sy - sh*.2, sw*1.4, sh*1.4);

        ctx.fillStyle = `rgba(0,240,255,${(hovered ? 0.08 : 0.03) * pulse})`;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = `rgba(0,240,255,${(hovered ? 0.6 : 0.25) * pulse})`;
        ctx.lineWidth = hovered ? 1.5 : 1;
        ctx.setLineDash(hovered ? [] : [3,3]);
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.setLineDash([]);

        // Label
        ctx.font = `bold ${Math.max(8, shipW * 0.028)}px 'Orbitron', monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = `rgba(0,240,255,${(hovered ? 0.9 : 0.45) * pulse})`;
        ctx.fillText(sec.label, cx, cy);

        // Hover tooltip — show level name below
        if (hovered) {
          const lv = Levels.get(sec.id);
          if (lv) {
            ctx.font = `${Math.max(7, shipW * 0.02)}px 'Exo 2', sans-serif`;
            ctx.fillStyle = 'rgba(0,240,255,0.5)';
            ctx.fillText(lv.icon + ' ' + lv.name, cx, cy + sh*0.85 + 8);
          }
        }
      } else {
        // --- LOCKED: very dim ---
        ctx.fillStyle = 'rgba(255,255,255,0.008)';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(sx, sy, sw, sh);

        ctx.font = `${Math.max(7, shipW * 0.022)}px 'Orbitron', monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillText(sec.label, cx, cy);
      }
    }

    ctx.restore();
  }

  // --- Story briefing ---
  function showStoryBriefing(idx) {
    const lv = Levels.get(idx);
    if (!lv) return;
    pendingLevel = idx;
    el.storyIcon.textContent = lv.icon;
    el.storyTitle.textContent = lv.name;
    el.storyText.textContent = lv.story || '';
    el.storyObj.textContent = 'OBJECTIVE: ' + formatObjective(lv) + '  ·  ' + lv.moves + ' MOVES';
    showModal(el.storyModal);
  }

  function formatObjective(lv) {
    const o = lv.obj;
    switch(o.type) {
      case 'score': return 'Score ' + o.target + ' points';
      case 'collect': return 'Collect ' + o.target + ' ' + (Grid.GEMS[o.gemType]?.name || '') + ' gems';
      case 'collect2': return 'Collect ' + o.targetA + ' ' + (Grid.GEMS[o.gemA]?.name||'') + ' + ' + o.targetB + ' ' + (Grid.GEMS[o.gemB]?.name||'');
      case 'specials': return 'Create ' + o.target + ' special gems';
      case 'specials_used': return 'Activate ' + o.target + ' special gems';
      case 'obstacles': return 'Clear all dark matter';
      case 'clear': return 'Clear ' + o.target + ' gems total';
    }
    return '';
  }

  // --- Build (for compatibility — now just counts & draws) ---
  function buildSystemGrid(progress, onPlay) {
    onPlayCb = onPlay;
    shipProgress = progress;
    let online = 0;
    for (let i = 0; i < Levels.count(); i++) if (progress[i]?.completed) online++;
    el.powerCount.textContent = online;
    drawShip(progress);
  }

  // --- HUD ---
  function updateHUD(system, score, moves) {
    el.hudSystem.textContent = system;
    el.hudScore.textContent = score;
    el.hudMoves.textContent = moves;
  }

  function updateObjective(text, pct) {
    el.objectiveText.textContent = text;
    el.objFill.style.width = Math.min(100, pct) + '%';
  }

  let comboTimer;
  function showCombo(n) {
    if (n < 2) { el.comboPopup.classList.add('hidden'); return; }
    el.comboPopup.textContent = n >= 4 ? '✦ MEGA ×' + n + ' ✦' : 'COMBO ×' + n;
    el.comboPopup.classList.remove('hidden');
    el.comboPopup.style.animation = 'none';
    void el.comboPopup.offsetWidth;
    el.comboPopup.style.animation = '';
    clearTimeout(comboTimer);
    comboTimer = setTimeout(() => el.comboPopup.classList.add('hidden'), 900);
  }

  function showLevelComplete(stars, score, movesLeft, levelIdx) {
    const lv = Levels.get(levelIdx);
    el.completeTitle.textContent = (lv ? lv.name : '') + ' — ONLINE';
    let statsHTML = `<div class="completion-stats">Score: ${score} · Moves left: ${movesLeft}</div>`;
    if (lv && lv.complete) statsHTML += `<p class="level-complete-story">${lv.complete}</p>`;
    el.completionStats.innerHTML = statsHTML;
    const starEls = el.starRating.querySelectorAll('.star');
    starEls.forEach((s, i) => s.classList.toggle('earned', i < stars));
    showModal(el.levelComplete);
  }

  function showLevelFailed() { showModal(el.levelFailed); }

  function showGameComplete(progress) {
    el.finalStars.innerHTML = '';
    for (let i = 0; i < Levels.count(); i++) {
      const p = progress[i] || {};
      const d = document.createElement('div'); d.className = 'final-level-star';
      d.innerHTML = `<div class="stars">${'✦'.repeat(p.stars||0)}${'✧'.repeat(3-(p.stars||0))}</div><div>${String(i+1).padStart(2,'0')}</div>`;
      el.finalStars.appendChild(d);
    }
    showModal(el.gameComplete);
  }

  function tickShipMap(progress) {
    if (screens.levelSelect.classList.contains('active')) drawShip(progress);
  }

  return { init, showScreen, buildSystemGrid, updateHUD, updateObjective,
    showCombo, showLevelComplete, showLevelFailed, showGameComplete,
    hideModal, showModal, tickShipMap, sizeShipCanvas, el: () => el };
})();
