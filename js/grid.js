/* Aurora-7 — Match-3 Grid Engine */
const Grid = (() => {
  const ROWS = 8, COLS = 7, NTYPES = 6;
  const GEMS = [
    { name:'Plasma', color:'#00f0ff', glow:'rgba(0,240,255,', shape:'eye' },
    { name:'Nebula', color:'#c06fff', glow:'rgba(192,111,255,', shape:'trinity' },
    { name:'Nova',   color:'#ffb830', glow:'rgba(255,184,48,', shape:'sigil' },
    { name:'Cryo',   color:'#30bbff', glow:'rgba(48,187,255,', shape:'crescent' },
    { name:'Ion',    color:'#ff45aa', glow:'rgba(255,69,170,', shape:'helix' },
    { name:'Photon', color:'#40ffa0', glow:'rgba(64,255,160,', shape:'shard' }
  ];
  const SP = { NONE:0, BEAM_H:1, BEAM_V:2, BLAST:3, NOVA:4, PULSE:5 };

  let grid = [], obstacles = [];
  let cellSz = 0, gx = 0, gy = 0;

  function mkGem(type, r, c) {
    return { type, row:r, col:c, special:SP.NONE,
      dx:0, dy:0, tx:0, ty:0, scale:1, alpha:1,
      removing:false, animating:false,
      ax:0, ay:0, bx:0, by:0, at:0, ad:0 };
  }

  function layout() {
    const w = window.innerWidth, h = window.innerHeight;
    const maxW = Math.min(w * 0.92, 400);
    cellSz = Math.floor(maxW / COLS);
    const gridW = cellSz * COLS, gridH = cellSz * ROWS;
    gx = Math.floor((w - gridW) / 2);
    gy = Math.floor(h * 0.52 - gridH / 2);
    gy = Math.max(gy, 90);
  }

  function pos(r, c) {
    return { x: gx + c * cellSz + cellSz / 2, y: gy + r * cellSz + cellSz / 2 };
  }

  function setPos(g) { const p = pos(g.row, g.col); g.tx = p.x; g.ty = p.y; g.dx = p.x; g.dy = p.y; }

  function isObs(r, c) { return obstacles.some(o => o.r === r && o.c === c && o.hp > 0); }
  function getObs(r, c) { return obstacles.find(o => o.r === r && o.c === c && o.hp > 0); }

  function wouldMatch(r, c, t) {
    if (c >= 2 && grid[r][c-1]?.type === t && grid[r][c-2]?.type === t) return true;
    if (r >= 2 && grid[r-1]?.[c]?.type === t && grid[r-2]?.[c]?.type === t) return true;
    // 2x2 check
    if (r >= 1 && c >= 1 && grid[r-1][c-1]?.type === t && grid[r-1][c]?.type === t && grid[r][c-1]?.type === t) return true;
    if (r >= 1 && c+1 < COLS && grid[r-1][c+1]?.type === t && grid[r-1][c]?.type === t && grid[r][c+1]?.type === t) return true;
    return false;
  }

  function init(obs) {
    obstacles = (obs || []).map(o => ({ ...o }));
    layout();
    grid = [];
    for (let r = 0; r < ROWS; r++) {
      grid[r] = [];
      for (let c = 0; c < COLS; c++) {
        if (isObs(r, c)) { grid[r][c] = null; continue; }
        let t;
        do { t = Math.floor(Math.random() * NTYPES); } while (wouldMatch(r, c, t));
        const g = mkGem(t, r, c); setPos(g); grid[r][c] = g;
      }
    }
  }

  function cellAt(x, y) {
    const c = Math.floor((x - gx) / cellSz), r = Math.floor((y - gy) / cellSz);
    return (r >= 0 && r < ROWS && c >= 0 && c < COLS) ? { r, c } : null;
  }

  function adj(r1, c1, r2, c2) { return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1; }

  function swap(r1, c1, r2, c2) {
    const a = grid[r1][c1], b = grid[r2][c2];
    if (!a || !b) return;
    grid[r1][c1] = b; grid[r2][c2] = a;
    a.row = r2; a.col = c2; b.row = r1; b.col = c1;
    const pa = pos(r2, c2), pb = pos(r1, c1);
    a.tx = pa.x; a.ty = pa.y; b.tx = pb.x; b.ty = pb.y;
  }

  function animTo(g, x, y, dur) {
    g.ax = g.dx; g.ay = g.dy; g.bx = x; g.by = y;
    g.at = performance.now(); g.ad = dur; g.animating = true;
  }

  function updateAnims() {
    const now = performance.now();
    let busy = false;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const g = grid[r][c]; if (!g || !g.animating) continue;
      const t = Math.min(1, (now - g.at) / g.ad);
      const e = 1 - (1 - t) * (1 - t); // easeOutQuad
      g.dx = g.ax + (g.bx - g.ax) * e;
      g.dy = g.ay + (g.by - g.ay) * e;
      if (t >= 1) { g.dx = g.bx; g.dy = g.by; g.animating = false; }
      else busy = true;
    }
    return busy;
  }

  function findMatches() {
    const matches = [];
    // Horizontal
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        const g = grid[r][c];
        if (!g || g.removing) { c++; continue; }
        let len = 1;
        while (c + len < COLS && grid[r][c+len] && !grid[r][c+len].removing && grid[r][c+len].type === g.type) len++;
        if (len >= 3) {
          const cells = [];
          for (let i = 0; i < len; i++) cells.push({ r, c: c + i });
          matches.push({ type: g.type, cells, dir: 'h', len });
        }
        c += Math.max(1, len);
      }
    }
    // Vertical
    for (let c = 0; c < COLS; c++) {
      let r = 0;
      while (r < ROWS) {
        const g = grid[r]?.[c];
        if (!g || g.removing) { r++; continue; }
        let len = 1;
        while (r + len < ROWS && grid[r+len]?.[c] && !grid[r+len][c].removing && grid[r+len][c].type === g.type) len++;
        if (len >= 3) {
          const cells = [];
          for (let i = 0; i < len; i++) cells.push({ r: r + i, c });
          matches.push({ type: g.type, cells, dir: 'v', len });
        }
        r += Math.max(1, len);
      }
    }
    // 2x2 blocks
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
      const g = grid[r][c];
      if (!g || g.removing) continue;
      const t = g.type;
      if (grid[r][c+1]?.type === t && !grid[r][c+1]?.removing &&
          grid[r+1][c]?.type === t && !grid[r+1][c]?.removing &&
          grid[r+1][c+1]?.type === t && !grid[r+1][c+1]?.removing) {
        // Check this 2x2 isn't entirely contained in an existing linear match
        const cells = [{r,c:c},{r,c:c+1},{r:r+1,c:c},{r:r+1,c:c+1}];
        matches.push({ type: t, cells, dir: 'block', len: 4 });
      }
    }
    return matches;
  }

  function getSpecials(matches) {
    const specials = [];
    const cellMap = {};
    for (const m of matches) for (const c of m.cells) {
      const k = c.r + ',' + c.c;
      cellMap[k] = (cellMap[k] || 0) + 1;
    }
    // L/T shapes (cell in multiple linear matches)
    for (const [k, cnt] of Object.entries(cellMap)) {
      if (cnt >= 2) {
        const [r, c] = k.split(',').map(Number);
        const g = grid[r][c];
        if (g) specials.push({ r, c, type: g.type, sp: SP.BLAST });
      }
    }
    for (const m of matches) {
      if (m.dir === 'block') {
        // 2x2 → PULSE gem at top-left of the block
        const cell = m.cells[0];
        if (!specials.some(s => s.r === cell.r && s.c === cell.c))
          specials.push({ r: cell.r, c: cell.c, type: m.type, sp: SP.PULSE });
      } else if (m.len >= 5) {
        const mid = m.cells[2];
        if (!specials.some(s => s.r === mid.r && s.c === mid.c))
          specials.push({ r: mid.r, c: mid.c, type: m.type, sp: SP.NOVA });
      } else if (m.len === 4) {
        const mid = m.cells[1];
        if (!specials.some(s => s.r === mid.r && s.c === mid.c)) {
          const sp = m.dir === 'h' ? SP.BEAM_V : SP.BEAM_H;
          specials.push({ r: mid.r, c: mid.c, type: m.type, sp });
        }
      }
    }
    return specials;
  }

  function markRemoved(matches) {
    const set = new Set();
    for (const m of matches) for (const c of m.cells) {
      const k = c.r + ',' + c.c;
      if (!set.has(k)) { set.add(k); const g = grid[c.r][c.c]; if (g) g.removing = true; }
      // Damage adjacent obstacles
      [[c.r-1,c.c],[c.r+1,c.c],[c.r,c.c-1],[c.r,c.c+1]].forEach(([nr,nc]) => {
        const ob = getObs(nr, nc);
        if (ob) { ob.hp--; if (ob.hp <= 0) obstacles = obstacles.filter(o => !(o.r===nr && o.c===nc && o.hp<=0)); }
      });
    }
    return set.size;
  }

  function activateSpecial(gem) {
    const affected = [];
    switch (gem.special) {
      case SP.BEAM_H:
        for (let c = 0; c < COLS; c++) if (grid[gem.row][c] && !grid[gem.row][c].removing) affected.push({r:gem.row,c});
        break;
      case SP.BEAM_V:
        for (let r = 0; r < ROWS; r++) if (grid[r][gem.col] && !grid[r][gem.col].removing) affected.push({r,c:gem.col});
        break;
      case SP.BLAST:
        for (let dr=-1;dr<=1;dr++) for (let dc=-1;dc<=1;dc++) {
          const r=gem.row+dr, c=gem.col+dc;
          if(r>=0&&r<ROWS&&c>=0&&c<COLS&&grid[r][c]&&!grid[r][c].removing) affected.push({r,c});
        }
        break;
      case SP.NOVA:
        for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++)
          if(grid[r][c]&&grid[r][c].type===gem.type&&!grid[r][c].removing) affected.push({r,c});
        break;
      case SP.PULSE:
        // Diamond shape — all cells within Manhattan distance 2
        for (let dr=-2;dr<=2;dr++) for (let dc=-2;dc<=2;dc++) {
          if (Math.abs(dr)+Math.abs(dc) > 2) continue;
          const r=gem.row+dr, c=gem.col+dc;
          if(r>=0&&r<ROWS&&c>=0&&c<COLS&&grid[r][c]&&!grid[r][c].removing) affected.push({r,c});
        }
        break;
    }
    return affected;
  }

  function gravity() {
    const falls = [];
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) if (grid[r][c]?.removing) grid[r][c] = null;
      let wr = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (isObs(r, c)) { wr = r - 1; continue; }
        if (grid[r][c]) {
          if (r !== wr) {
            falls.push({ gem: grid[r][c], from: r, to: wr });
            grid[wr][c] = grid[r][c]; grid[r][c] = null;
            grid[wr][c].row = wr; grid[wr][c].col = c;
          }
          wr--;
        }
      }
    }
    return falls;
  }

  function spawn() {
    const spawned = [];
    for (let c = 0; c < COLS; c++) {
      let si = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (isObs(r, c)) continue;
        if (!grid[r][c]) {
          const t = Math.floor(Math.random() * NTYPES);
          const g = mkGem(t, r, c);
          const p = pos(r, c); g.tx = p.x; g.ty = p.y;
          g.dx = p.x; g.dy = gy - (si + 1) * cellSz + cellSz / 2;
          grid[r][c] = g; spawned.push(g); si++;
        }
      }
    }
    return spawned;
  }

  function hasValidMoves() {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!grid[r][c]) continue;
      if (c + 1 < COLS && grid[r][c+1]) {
        swap(r,c,r,c+1); const m = findMatches(); swap(r,c,r,c+1);
        if (m.length > 0) return true;
      }
      if (r + 1 < ROWS && grid[r+1]?.[c]) {
        swap(r,c,r+1,c); const m = findMatches(); swap(r,c,r+1,c);
        if (m.length > 0) return true;
      }
    }
    return false;
  }

  function shuffle() {
    const gems = [];
    for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++) if (grid[r][c]) gems.push(grid[r][c]);
    // Fisher-Yates on types
    for (let i = gems.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [gems[i].type, gems[j].type] = [gems[j].type, gems[i].type];
      [gems[i].special, gems[j].special] = [gems[j].special, gems[i].special];
    }
  }

  function get(r, c) { return grid[r]?.[c]; }
  function getAll() { return grid; }

  return { ROWS, COLS, GEMS, SP, init, layout, pos, cellAt, adj, swap, animTo,
    updateAnims, findMatches, getSpecials, markRemoved, activateSpecial,
    gravity, spawn, hasValidMoves, shuffle, get, getAll, setPos,
    cellSz:()=>cellSz, gx:()=>gx, gy:()=>gy, obstacles:()=>obstacles, isObs };
})();
