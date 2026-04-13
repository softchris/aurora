/* Aurora-7 — Main Game */
const Game = (() => {
  let bgCanvas, bgCtx, canvas, ctx;
  let state = 'title'; // title|levelSelect|idle|selected|swapping|resolving|swapback|done|failed
  let lvlIdx = -1, level = null, progress = {};
  let score = 0, moves = 0, combo = 0;
  let selR = -1, selC = -1;
  let swR1, swC1, swR2, swC2;
  let phaseTimer = 0, phase = '';
  let collected = {}, specialsCreated = 0, specialsUsed = 0, gemsCleared = 0;
  let touchStart = null;

  // Timing constants (ms)
  const T_SWAP = 180, T_MATCH = 280, T_FALL = 220;

  function init() {
    bgCanvas = document.getElementById('bgCanvas');
    canvas = document.getElementById('gameCanvas');
    bgCtx = Renderer.init(bgCanvas);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Effects.init(canvas, ctx);

    loadProgress();
    UI.init({
      onScreenChange: s => {
        state = s === 'levelSelect' ? 'levelSelect' : s === 'title' ? 'title' : state;
        if (s === 'levelSelect') UI.buildSystemGrid(progress, startLevel);
      },
      onBack: () => { state = 'levelSelect'; },
      onRestart: () => startLevel(lvlIdx),
      onNext: () => {
        UI.hideModal(document.getElementById('levelComplete'));
        if (lvlIdx + 1 < Levels.count()) startLevel(lvlIdx + 1);
        else UI.showGameComplete(progress);
      },
      onPlay: startLevel
    });
    UI.buildSystemGrid(progress, startLevel);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', onResize);
    requestAnimationFrame(loop);
  }

  function save() { try { localStorage.setItem('aurora7', JSON.stringify(progress)); } catch(e){} }
  function loadProgress() { try { const d = localStorage.getItem('aurora7'); if(d) progress = JSON.parse(d); } catch(e){ progress={}; } }

  // --- Level ---
  function startLevel(i) {
    lvlIdx = i; level = Levels.get(i); if (!level) return;
    score = 0; moves = level.moves; combo = 0;
    collected = {}; specialsCreated = 0; specialsUsed = 0; gemsCleared = 0;
    selR = selC = -1; state = 'idle'; phase = '';
    Grid.init(level.obs);
    UI.showScreen('gameHud');
    UI.updateHUD(level.name, score, moves);
    updateObj();
  }

  // --- Objectives ---
  function objText() {
    const o = level.obj;
    switch(o.type) {
      case 'score': return `Score ${o.target}`;
      case 'collect': return `${Grid.GEMS[o.gemType].name}: ${collected[o.gemType]||0}/${o.target}`;
      case 'collect2': return `${Grid.GEMS[o.gemA].name}: ${collected[o.gemA]||0}/${o.targetA}  ${Grid.GEMS[o.gemB].name}: ${collected[o.gemB]||0}/${o.targetB}`;
      case 'specials': return `Specials: ${specialsCreated}/${o.target}`;
      case 'specials_used': return `Specials used: ${specialsUsed}/${o.target}`;
      case 'obstacles': return `Obstacles: ${Grid.obstacles().length} left`;
      case 'clear': return `Cleared: ${gemsCleared}/${o.target}`;
    }
    return '';
  }
  function objPct() {
    const o = level.obj;
    switch(o.type) {
      case 'score': return (score / o.target) * 100;
      case 'collect': return ((collected[o.gemType]||0) / o.target) * 100;
      case 'collect2': {
        const a = Math.min(1, (collected[o.gemA]||0)/o.targetA);
        const b = Math.min(1, (collected[o.gemB]||0)/o.targetB);
        return ((a+b)/2)*100;
      }
      case 'specials': return (specialsCreated / o.target) * 100;
      case 'specials_used': return (specialsUsed / o.target) * 100;
      case 'obstacles': return level.obs.length > 0 ? ((level.obs.length - Grid.obstacles().length) / level.obs.length) * 100 : 100;
      case 'clear': return (gemsCleared / o.target) * 100;
    }
    return 0;
  }
  function objMet() { return objPct() >= 100; }
  function updateObj() { UI.updateObjective(objText(), objPct()); }

  // --- Input ---
  function onPointerDown(e) {
    if (state !== 'idle' && state !== 'selected') return;
    const cell = Grid.cellAt(e.clientX, e.clientY);
    if (!cell || Grid.isObs(cell.r, cell.c) || !Grid.get(cell.r, cell.c)) return;
    touchStart = { x: e.clientX, y: e.clientY, r: cell.r, c: cell.c };

    if (state === 'idle') {
      selR = cell.r; selC = cell.c; state = 'selected';
      Audio.playSwap();
    } else if (state === 'selected') {
      if (cell.r === selR && cell.c === selC) { selR = selC = -1; state = 'idle'; return; }
      if (Grid.adj(selR, selC, cell.r, cell.c)) {
        trySwap(selR, selC, cell.r, cell.c);
      } else {
        selR = cell.r; selC = cell.c;
      }
    }
  }

  function onPointerMove(e) {
    if (!touchStart || state !== 'selected') return;
    const dx = e.clientX - touchStart.x, dy = e.clientY - touchStart.y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    if (dist > Grid.cellSz() * 0.35) {
      // Swipe detected
      let dr = 0, dc = 0;
      if (Math.abs(dx) > Math.abs(dy)) dc = dx > 0 ? 1 : -1;
      else dr = dy > 0 ? 1 : -1;
      const tr = touchStart.r + dr, tc = touchStart.c + dc;
      if (tr >= 0 && tr < Grid.ROWS && tc >= 0 && tc < Grid.COLS && Grid.get(tr, tc)) {
        selR = touchStart.r; selC = touchStart.c;
        trySwap(selR, selC, tr, tc);
      }
      touchStart = null;
    }
  }

  function onPointerUp() { touchStart = null; }

  function trySwap(r1, c1, r2, c2) {
    swR1=r1; swC1=c1; swR2=r2; swC2=c2;
    state = 'swapping'; phaseTimer = performance.now();
    // Check if either gem is special — activate on swap
    const g1 = Grid.get(r1,c1), g2 = Grid.get(r2,c2);
    Grid.swap(r1,c1,r2,c2);
    Grid.animTo(g1, g1.tx, g1.ty, T_SWAP);
    Grid.animTo(g2, g2.tx, g2.ty, T_SWAP);
    Audio.playSwap();
  }

  // --- Resolve cascade ---
  function startResolve() {
    const matches = Grid.findMatches();
    if (matches.length === 0) {
      // Check for special activation from swap
      state = 'idle';
      selR = selC = -1;
      checkEndConditions();
      return;
    }
    combo++;
    UI.showCombo(combo);

    // Check for specials in matched gems
    let extraCells = [];
    for (const m of matches) for (const c of m.cells) {
      const g = Grid.get(c.r, c.c);
      if (g && g.special !== Grid.SP.NONE) {
        const af = Grid.activateSpecial(g);
        g.special = Grid.SP.NONE; // clear so it doesn't fire again
        extraCells.push(...af);
        specialsUsed++;
        Audio.playSpecial();
        const p = Grid.pos(g.row, g.col);
        Effects.ripple(p.x, p.y, (Grid.GEMS[g.type] || Grid.GEMS[0]).color);
      }
    }
    if (extraCells.length > 0) {
      matches.push({ type: -1, cells: extraCells, dir: 'x', len: extraCells.length });
    }

    // Determine specials to create (only from real matches, not special activations)
    const realMatches = matches.filter(m => m.type >= 0);
    const specials = Grid.getSpecials(realMatches);
    specialsCreated += specials.length;

    // Track stats
    const removed = Grid.markRemoved(matches);
    for (const m of matches) {
      if (m.type < 0) continue;
      for (const c of m.cells) {
        const g = Grid.get(c.r, c.c);
        if (g) { collected[g.type] = (collected[g.type]||0) + 1; }
      }
    }
    gemsCleared += removed;
    score += removed * 10 * combo;

    // Particle effects for each removed gem
    for (let r = 0; r < Grid.ROWS; r++) for (let c = 0; c < Grid.COLS; c++) {
      const g = Grid.get(r,c);
      if (g && g.removing) {
        const p = Grid.pos(r,c);
        Effects.burst(p.x, p.y, Grid.GEMS[g.type >= 0 ? g.type : 0].color, 6);
      }
    }
    Audio.playMatch(combo);

    // Apply specials — create new special gems
    for (const sp of specials) {
      const g = Grid.get(sp.r, sp.c);
      if (g) { g.removing = false; g.special = sp.sp; g.type = sp.type; }
    }

    state = 'resolving'; phase = 'removing'; phaseTimer = performance.now();
    UI.updateHUD(level.name, score, moves);
    updateObj();
  }

  function updateResolve() {
    const now = performance.now();
    if (phase === 'removing') {
      // Shrink removing gems
      for (let r = 0; r < Grid.ROWS; r++) for (let c = 0; c < Grid.COLS; c++) {
        const g = Grid.get(r,c);
        if (g && g.removing) {
          const t = Math.min(1, (now - phaseTimer) / T_MATCH);
          g.scale = 1 - t; g.alpha = 1 - t;
        }
      }
      if (now - phaseTimer >= T_MATCH) {
        // Gravity
        const falls = Grid.gravity();
        for (const f of falls) {
          const p = Grid.pos(f.to, f.gem.col);
          Grid.animTo(f.gem, p.x, p.y, T_FALL);
        }
        const spawned = Grid.spawn();
        for (const g of spawned) {
          Grid.animTo(g, g.tx, g.ty, T_FALL + 60);
        }
        phase = 'falling'; phaseTimer = now;
      }
    } else if (phase === 'falling') {
      Grid.updateAnims();
      if (now - phaseTimer >= T_FALL + 100) {
        // Check for cascading matches (safety limit at 20)
        const m = combo < 20 ? Grid.findMatches() : [];
        if (m.length > 0) {
          combo++;
          UI.showCombo(combo);

          // Handle specials in cascading matches
          let extraCells = [];
          for (const match of m) for (const c of match.cells) {
            const g = Grid.get(c.r, c.c);
            if (g && g.special !== Grid.SP.NONE) {
              extraCells.push(...Grid.activateSpecial(g));
              g.special = Grid.SP.NONE;
              specialsUsed++;
              Audio.playSpecial();
              const p = Grid.pos(g.row, g.col);
              Effects.ripple(p.x, p.y, (Grid.GEMS[g.type] || Grid.GEMS[0]).color);
            }
          }
          if (extraCells.length > 0) m.push({ type:-1, cells:extraCells, dir:'x', len:extraCells.length });

          const realM = m.filter(match => match.type >= 0);
          const specials = Grid.getSpecials(realM);
          specialsCreated += specials.length;
          const removed = Grid.markRemoved(m);
          for (const match of m) {
            if (match.type < 0) continue;
            for (const c of match.cells) {
              const g = Grid.get(c.r, c.c);
              if (g) collected[g.type] = (collected[g.type]||0) + 1;
            }
          }
          gemsCleared += removed;
          score += removed * 10 * combo;
          for (let r = 0; r < Grid.ROWS; r++) for (let c = 0; c < Grid.COLS; c++) {
            const g = Grid.get(r,c);
            if (g && g.removing) { const p = Grid.pos(r,c); Effects.burst(p.x, p.y, Grid.GEMS[g.type>=0?g.type:0].color, 6); }
          }
          for (const sp of specials) {
            const g = Grid.get(sp.r, sp.c);
            if (g) { g.removing = false; g.special = sp.sp; g.type = sp.type; }
          }
          Audio.playMatch(combo);
          UI.updateHUD(level.name, score, moves);
          updateObj();
          phase = 'removing'; phaseTimer = now;
        } else {
          // No more matches — back to idle
          combo = 0;
          state = 'idle'; selR = selC = -1;
          checkEndConditions();
        }
      }
    }
  }

  function checkEndConditions() {
    if (objMet()) {
      state = 'done';
      const movesLeft = moves;
      let stars = 1;
      if (movesLeft >= level.moves * 0.5) stars = 3;
      else if (movesLeft >= level.moves * 0.2) stars = 2;
      const existing = progress[lvlIdx];
      if (!existing || (stars > (existing.stars||0))) {
        progress[lvlIdx] = { completed:true, stars, score };
      } else { progress[lvlIdx].completed = true; }
      save();
      Audio.playWin();
      Effects.ripple(window.innerWidth/2, window.innerHeight/2, '#00ff88');
      setTimeout(() => UI.showLevelComplete(stars, score, movesLeft, lvlIdx), 800);
    } else if (moves <= 0) {
      state = 'failed';
      Audio.playFail();
      setTimeout(() => UI.showLevelFailed(), 600);
    } else {
      // Check deadlock
      if (!Grid.hasValidMoves()) {
        Grid.shuffle();
        // Re-position all gems
        for (let r = 0; r < Grid.ROWS; r++) for (let c = 0; c < Grid.COLS; c++) {
          const g = Grid.get(r,c);
          if (g) { const p = Grid.pos(r,c); Grid.animTo(g, p.x, p.y, 300); }
        }
      }
    }
    updateObj();
  }

  // --- Resize ---
  function onResize() {
    Renderer.resize();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Grid.layout();
    Effects.resize();
    UI.sizeShipCanvas();
    for (let r = 0; r < Grid.ROWS; r++) for (let c = 0; c < Grid.COLS; c++) {
      const g = Grid.get(r,c);
      if (g) Grid.setPos(g);
    }
  }

  // --- Game Loop ---
  function loop(t) {
    Renderer.frame(t);

    // Clear game canvas
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (state === 'swapping' || state === 'swapback') {
      const busy = Grid.updateAnims();
      if (!busy) {
        if (state === 'swapping') {
          const m = Grid.findMatches();
          if (m.length > 0) {
            moves--;
            UI.updateHUD(level.name, score, moves);
            combo = 0;
            startResolve();
          } else {
            // No match — swap back
            state = 'swapback'; phaseTimer = performance.now();
            Grid.swap(swR1,swC1,swR2,swC2);
            const g1 = Grid.get(swR1,swC1), g2 = Grid.get(swR2,swC2);
            Grid.animTo(g1, g1.tx, g1.ty, T_SWAP);
            Grid.animTo(g2, g2.tx, g2.ty, T_SWAP);
            Audio.playBad();
          }
        } else {
          state = 'idle'; selR = selC = -1;
        }
      }
    }

    if (state === 'resolving') updateResolve();
    if (state !== 'title' && state !== 'levelSelect') {
      Grid.updateAnims();
      drawGrid(t);
    }

    // Animate ship map when on level select
    if (state === 'levelSelect') UI.tickShipMap(progress);

    Effects.update();
    Effects.draw();

    requestAnimationFrame(loop);
  }

  // --- Rendering ---
  function drawGrid(time) {
    const cs = Grid.cellSz(), gxv = Grid.gx(), gyv = Grid.gy();

    // Grid background — darker for contrast
    ctx.fillStyle = 'rgba(2,1,12,0.55)';
    ctx.fillRect(gxv - 3, gyv - 3, cs * Grid.COLS + 6, cs * Grid.ROWS + 6);

    // Subtle cell grid lines
    ctx.strokeStyle = 'rgba(0,240,255,0.04)';
    ctx.lineWidth = 0.5;
    for (let r = 0; r <= Grid.ROWS; r++) {
      ctx.beginPath(); ctx.moveTo(gxv, gyv + r * cs); ctx.lineTo(gxv + Grid.COLS * cs, gyv + r * cs); ctx.stroke();
    }
    for (let c = 0; c <= Grid.COLS; c++) {
      ctx.beginPath(); ctx.moveTo(gxv + c * cs, gyv); ctx.lineTo(gxv + c * cs, gyv + Grid.ROWS * cs); ctx.stroke();
    }

    // Grid border glow
    ctx.strokeStyle = 'rgba(0,240,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(gxv - 1, gyv - 1, cs * Grid.COLS + 2, cs * Grid.ROWS + 2);

    // Draw obstacles
    for (const ob of Grid.obstacles()) {
      const x = gxv + ob.c * cs + cs/2, y = gyv + ob.r * cs + cs/2;
      const sz = cs * 0.42;
      // Dark matter core
      const dg = ctx.createRadialGradient(x, y, 0, x, y, sz);
      dg.addColorStop(0, 'rgba(40,10,60,0.9)');
      dg.addColorStop(1, 'rgba(10,2,20,0.6)');
      ctx.fillStyle = dg;
      ctx.fillRect(x-sz, y-sz, sz*2, sz*2);
      // Crackling border
      ctx.strokeStyle = ob.hp >= 3 ? 'rgba(255,34,68,0.6)' : ob.hp >= 2 ? 'rgba(255,102,68,0.5)' : 'rgba(255,170,68,0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      ctx.strokeRect(x-sz, y-sz, sz*2, sz*2);
      ctx.setLineDash([]);
      // HP pips
      for (let i = 0; i < ob.hp; i++) {
        ctx.beginPath();
        ctx.arc(x - (ob.hp-1)*3.5 + i*7, y + sz + 5, 1.5, 0, Math.PI*2);
        ctx.fillStyle = 'rgba(255,102,68,0.7)'; ctx.fill();
      }
    }

    // Draw gems — glowy alien energy constructs
    for (let r = 0; r < Grid.ROWS; r++) for (let c = 0; c < Grid.COLS; c++) {
      const g = Grid.get(r, c);
      if (!g) continue;
      const x = g.dx || g.tx, y = g.dy || g.ty;
      const info = Grid.GEMS[g.type >= 0 ? g.type : 0];
      const sz = cs * 0.34 * g.scale;
      if (sz < 0.5) continue;
      const alpha = g.alpha;
      const pulse = 0.85 + 0.15 * Math.sin(time * 0.003 + r * 0.7 + c * 1.1);

      // === BLOOM (large soft glow behind everything) ===
      const bloom = ctx.createRadialGradient(x, y, 0, x, y, sz * 2.8);
      bloom.addColorStop(0, info.glow + '0.18)');
      bloom.addColorStop(0.4, info.glow + '0.06)');
      bloom.addColorStop(1, 'transparent');
      ctx.globalAlpha = alpha * pulse;
      ctx.fillStyle = bloom;
      ctx.beginPath(); ctx.arc(x, y, sz * 2.8, 0, Math.PI*2); ctx.fill();

      // === SELECTION RING ===
      if (r === selR && c === selC && state === 'selected') {
        ctx.beginPath(); ctx.arc(x, y, cs * 0.44, 0, Math.PI*2);
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 0.008);
        ctx.stroke();
        // Orbiting dots
        for (let i = 0; i < 3; i++) {
          const a = time * 0.004 + i * Math.PI * 2 / 3;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * cs * 0.44, y + Math.sin(a) * cs * 0.44, 1.5, 0, Math.PI*2);
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.7; ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // === OUTER GLOW RING (soft halo) ===
      ctx.beginPath(); ctx.arc(x, y, sz * 1.5, 0, Math.PI*2);
      ctx.strokeStyle = info.glow + '0.1)';
      ctx.lineWidth = sz * 0.4;
      ctx.globalAlpha = alpha * pulse * 0.5;
      ctx.stroke();

      // === SHAPE (stroke-based, glowing lines) ===
      ctx.globalAlpha = alpha;

      // Layer 1: thick soft glow stroke
      ctx.lineWidth = sz * 0.35;
      ctx.strokeStyle = info.glow + '0.22)';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      drawAlienShape(ctx, x, y, sz * pulse, info.shape, time, false);

      // Layer 2: medium bright stroke
      ctx.lineWidth = sz * 0.15;
      ctx.strokeStyle = info.color;
      ctx.globalAlpha = alpha * 0.75;
      drawAlienShape(ctx, x, y, sz * pulse, info.shape, time, false);

      // Layer 3: thin white core stroke
      ctx.lineWidth = sz * 0.06;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.globalAlpha = alpha * 0.7;
      drawAlienShape(ctx, x, y, sz * pulse, info.shape, time, false);

      // Layer 4: subtle fill
      ctx.fillStyle = info.glow + '0.07)';
      ctx.globalAlpha = alpha * 0.5;
      drawAlienShape(ctx, x, y, sz * pulse * 0.9, info.shape, time, true);

      // === CENTER DOT (bright core — tinted) ===
      ctx.globalAlpha = alpha * 0.85;
      const cg = ctx.createRadialGradient(x, y, 0, x, y, sz * 0.3);
      cg.addColorStop(0, 'rgba(255,255,255,0.85)');
      cg.addColorStop(0.5, info.glow + '0.35)');
      cg.addColorStop(1, 'transparent');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(x, y, sz * 0.3, 0, Math.PI*2); ctx.fill();

      ctx.globalAlpha = 1;

      // === SPECIAL INDICATOR ===
      if (g.special !== Grid.SP.NONE) {
        drawSpecial(ctx, x, y, sz, g.special, time);
      }
    }
  }

  // Alien glyph shapes — all drawn as paths, used for both stroke and fill
  function drawAlienShape(ctx, x, y, sz, shape, time, doFill) {
    ctx.beginPath();
    switch (shape) {
      case 'eye': {
        // Vesica piscis / alien eye
        const ew = sz * 1.1, eh = sz * 0.55;
        ctx.moveTo(x - ew, y);
        ctx.quadraticCurveTo(x, y - eh * 1.8, x + ew, y);
        ctx.quadraticCurveTo(x, y + eh * 1.8, x - ew, y);
        ctx.closePath();
        if (doFill) { ctx.fill(); break; }
        ctx.stroke();
        // Inner pupil
        ctx.beginPath(); ctx.arc(x, y, sz * 0.25, 0, Math.PI*2);
        ctx.stroke();
        break;
      }
      case 'trinity': {
        // Three dots connected by lines forming a triangle
        const r = sz * 0.7;
        const pts = [];
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI/2 + i * Math.PI * 2/3;
          pts.push({ x: x + Math.cos(a)*r, y: y + Math.sin(a)*r });
        }
        // Triangle
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.lineTo(pts[2].x, pts[2].y);
        ctx.closePath();
        if (doFill) { ctx.fill(); break; }
        ctx.stroke();
        // Node dots at vertices
        for (const p of pts) {
          ctx.beginPath(); ctx.arc(p.x, p.y, sz*0.12, 0, Math.PI*2); ctx.stroke();
        }
        // Inner inverted triangle
        ctx.beginPath();
        const ir = sz * 0.25;
        for (let i = 0; i < 3; i++) {
          const a = Math.PI/2 + i * Math.PI * 2/3;
          const px = x + Math.cos(a)*ir, py = y + Math.sin(a)*ir;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
        break;
      }
      case 'sigil': {
        // Angular alien rune — zigzag circuit
        const s = sz * 0.85;
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s*0.5, y - s*0.35);
        ctx.lineTo(x + s*0.2, y);
        ctx.lineTo(x + s*0.7, y + s*0.35);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s*0.5, y + s*0.35);
        ctx.lineTo(x - s*0.2, y);
        ctx.lineTo(x - s*0.7, y - s*0.35);
        ctx.closePath();
        if (doFill) { ctx.fill(); break; }
        ctx.stroke();
        // Center cross
        ctx.beginPath();
        ctx.moveTo(x - s*0.2, y); ctx.lineTo(x + s*0.2, y);
        ctx.moveTo(x, y - s*0.2); ctx.lineTo(x, y + s*0.2);
        ctx.stroke();
        break;
      }
      case 'crescent': {
        // Moon crescent
        const r1 = sz * 0.85;
        ctx.arc(x, y, r1, 0, Math.PI*2);
        if (doFill) { ctx.fill(); break; }
        ctx.stroke();
        // Cut-out arc (draw second arc to create crescent illusion)
        ctx.beginPath();
        ctx.arc(x + sz*0.35, y - sz*0.15, r1*0.75, 0, Math.PI*2);
        ctx.stroke();
        // Small dot
        ctx.beginPath(); ctx.arc(x - sz*0.3, y + sz*0.1, sz*0.1, 0, Math.PI*2); ctx.stroke();
        break;
      }
      case 'helix': {
        // Double helix / DNA strand
        const h = sz * 0.9;
        const w = sz * 0.45;
        // Strand 1
        ctx.moveTo(x - w, y - h);
        ctx.bezierCurveTo(x + w*2, y - h*0.33, x - w*2, y + h*0.33, x + w, y + h);
        if (doFill) { ctx.fill(); break; }
        ctx.stroke();
        // Strand 2
        ctx.beginPath();
        ctx.moveTo(x + w, y - h);
        ctx.bezierCurveTo(x - w*2, y - h*0.33, x + w*2, y + h*0.33, x - w, y + h);
        ctx.stroke();
        // Cross rungs
        for (let i = 0; i < 3; i++) {
          const t = (i + 0.5) / 3;
          const ry = y - h + t * h * 2;
          ctx.beginPath();
          ctx.moveTo(x - w*0.5, ry); ctx.lineTo(x + w*0.5, ry);
          ctx.stroke();
        }
        break;
      }
      case 'shard': {
        // Asymmetric crystal / alien mineral
        const s = sz * 0.9;
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s*0.65, y - s*0.2);
        ctx.lineTo(x + s*0.45, y + s*0.6);
        ctx.lineTo(x - s*0.15, y + s);
        ctx.lineTo(x - s*0.7, y + s*0.3);
        ctx.lineTo(x - s*0.55, y - s*0.4);
        ctx.closePath();
        if (doFill) { ctx.fill(); break; }
        ctx.stroke();
        // Internal fracture lines
        ctx.beginPath();
        ctx.moveTo(x, y - s); ctx.lineTo(x - s*0.1, y + s*0.3);
        ctx.moveTo(x + s*0.65, y - s*0.2); ctx.lineTo(x - s*0.1, y + s*0.3);
        ctx.moveTo(x - s*0.1, y + s*0.3); ctx.lineTo(x - s*0.15, y + s);
        ctx.stroke();
        break;
      }
    }
  }

  function drawSpecial(ctx, x, y, sz, sp, t) {
    ctx.save();
    const pulse = 0.6 + 0.4 * Math.sin(t * 0.006);
    ctx.globalAlpha = pulse;
    switch(sp) {
      case Grid.SP.BEAM_H: {
        // Horizontal energy beam lines
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x-sz*1.5,y); ctx.lineTo(x+sz*1.5,y); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,240,255,0.4)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x-sz*1.3,y); ctx.lineTo(x+sz*1.3,y); ctx.stroke();
        // Arrow tips
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = pulse * 0.8;
        ctx.beginPath(); ctx.moveTo(x-sz*1.5,y); ctx.lineTo(x-sz*1.2,y-3); ctx.lineTo(x-sz*1.2,y+3); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x+sz*1.5,y); ctx.lineTo(x+sz*1.2,y-3); ctx.lineTo(x+sz*1.2,y+3); ctx.fill();
        break;
      }
      case Grid.SP.BEAM_V: {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x,y-sz*1.5); ctx.lineTo(x,y+sz*1.5); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,240,255,0.4)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x,y-sz*1.3); ctx.lineTo(x,y+sz*1.3); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = pulse * 0.8;
        ctx.beginPath(); ctx.moveTo(x,y-sz*1.5); ctx.lineTo(x-3,y-sz*1.2); ctx.lineTo(x+3,y-sz*1.2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x,y+sz*1.5); ctx.lineTo(x-3,y+sz*1.2); ctx.lineTo(x+3,y+sz*1.2); ctx.fill();
        break;
      }
      case Grid.SP.BLAST: {
        // Concentric shockwave rings
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x,y,sz*1.3,0,Math.PI*2); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,240,255,0.3)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x,y,sz*1.1,0,Math.PI*2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.arc(x,y,sz*0.7,0,Math.PI*2); ctx.stroke();
        break;
      }
      case Grid.SP.NOVA: {
        // Orbiting particles — more dramatic
        for (let i = 0; i < 6; i++) {
          const a = t * 0.004 + i * Math.PI/3;
          const or = sz * (1.0 + 0.2 * Math.sin(t*0.007+i));
          const px = x + Math.cos(a)*or, py = y + Math.sin(a)*or;
          const pg = ctx.createRadialGradient(px, py, 0, px, py, 3);
          pg.addColorStop(0, 'rgba(255,255,255,0.9)');
          pg.addColorStop(1, 'rgba(0,240,255,0)');
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI*2); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, sz*0.5+Math.sin(t*0.005)*sz*0.1, 0, Math.PI*2); ctx.stroke();
        break;
      }
      case Grid.SP.PULSE: {
        // Diamond shockwave rings expanding and contracting
        const pr = sz * (1.0 + 0.3 * Math.sin(t * 0.005));
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        // Diamond outline
        ctx.beginPath();
        ctx.moveTo(x, y - pr*1.3); ctx.lineTo(x + pr*1.3, y);
        ctx.lineTo(x, y + pr*1.3); ctx.lineTo(x - pr*1.3, y);
        ctx.closePath(); ctx.stroke();
        // Inner diamond
        ctx.strokeStyle = 'rgba(0,240,255,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y - pr*0.7); ctx.lineTo(x + pr*0.7, y);
        ctx.lineTo(x, y + pr*0.7); ctx.lineTo(x - pr*0.7, y);
        ctx.closePath(); ctx.stroke();
        // Corner dots
        const corners = [[0,-1],[1,0],[0,1],[-1,0]];
        for (const [dx,dy] of corners) {
          ctx.beginPath(); ctx.arc(x+dx*pr*1.3, y+dy*pr*1.3, 2, 0, Math.PI*2);
          ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
        }
        break;
      }
    }
    ctx.restore();
  }

  document.addEventListener('DOMContentLoaded', init);
  return { init };
})();
