/* Aurora-7 Effects */
const Effects = (() => {
  const particles = [], ripples = [], motes = [];
  let canvas, ctx;
  function init(c, cx) { canvas = c; ctx = cx; for (let i = 0; i < 20; i++) motes.push(mkMote()); }
  function mkMote() {
    return { x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight,
      vx: (Math.random() - .5) * .2, vy: (Math.random() - .5) * .2,
      r: Math.random() * 1.2 + .3, a: Math.random() * .3 + .05,
      p: Math.random() * 6.28, ps: Math.random() * .015 + .005,
      color: ['#00f0ff','#8b5cf6','#ff00d4','#ffd700'][Math.floor(Math.random()*4)] };
  }
  function burst(x, y, color, n) {
    n = n || 10;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI*2*i)/n + (Math.random()-.5)*.4, s = Math.random()*3+1;
      particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, life: 1, decay: Math.random()*.015+.01, r: Math.random()*2+.5, color });
    }
  }
  function ripple(x, y, color) {
    ripples.push({ x, y, radius: 0, speed: 3.5, life: 1, decay: .015, color: color || '#00f0ff' });
  }
  function update() {
    const w = window.innerWidth, h = window.innerHeight;
    for (const m of motes) { m.x += m.vx; m.y += m.vy; m.p += m.ps; if (m.x < -5) m.x = w+5; if (m.x > w+5) m.x = -5; if (m.y < -5) m.y = h+5; if (m.y > h+5) m.y = -5; }
    for (let i = particles.length-1; i >= 0; i--) { const p = particles[i]; p.x += p.vx; p.y += p.vy; p.vx *= .97; p.vy *= .97; p.life -= p.decay; if (p.life <= 0) particles.splice(i, 1); }
    for (let i = ripples.length-1; i >= 0; i--) { const r = ripples[i]; r.radius += r.speed; r.life -= r.decay; if (r.life <= 0) ripples.splice(i, 1); }
  }
  function draw() {
    for (const m of motes) {
      const a = m.a * (.5 + .5 * Math.sin(m.p));
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI*2); ctx.fillStyle = m.color; ctx.globalAlpha = a; ctx.fill();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r*3, 0, Math.PI*2); ctx.globalAlpha = a*.12; ctx.fill(); ctx.globalAlpha = 1;
    }
    for (const p of particles) {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r*p.life, 0, Math.PI*2); ctx.fillStyle = p.color; ctx.globalAlpha = p.life*.8; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r*p.life*2.5, 0, Math.PI*2); ctx.globalAlpha = p.life*.12; ctx.fill(); ctx.globalAlpha = 1;
    }
    for (const r of ripples) {
      ctx.beginPath(); ctx.arc(r.x, r.y, r.radius, 0, Math.PI*2); ctx.strokeStyle = r.color; ctx.lineWidth = 1.5; ctx.globalAlpha = r.life*.35; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  function resize() { for (const m of motes) { if(m.x>window.innerWidth) m.x=Math.random()*window.innerWidth; if(m.y>window.innerHeight) m.y=Math.random()*window.innerHeight; } }
  return { init, burst, ripple, update, draw, resize };
})();
