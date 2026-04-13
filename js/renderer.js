/* Aurora-7 Background Renderer */
const Renderer = (() => {
  let canvas, ctx, stars = [], time = 0;
  function init(c) {
    canvas = c; ctx = canvas.getContext('2d'); resize(); genStars(); return ctx;
  }
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr; canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); genStars();
  }
  function genStars() {
    stars = [];
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = 0; i < 150; i++) {
      stars.push({ x: Math.random()*w, y: Math.random()*h, r: Math.random()*1.2+.2, a: Math.random()*.6+.2, ts: Math.random()*.025+.005, tp: Math.random()*6.28 });
    }
  }
  function frame(t) {
    time = t || 0;
    const w = window.innerWidth, h = window.innerHeight;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#030014'); bg.addColorStop(.5, '#0a0025'); bg.addColorStop(1, '#050018');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // Nebula
    const nebulae = [[.25,.3,.35,'rgba(139,92,246,.025)'],[.7,.6,.3,'rgba(0,240,255,.02)'],[.5,.8,.25,'rgba(255,0,212,.015)']];
    for (const [nx,ny,nr,nc] of nebulae) {
      const x = (nx+Math.sin(time*.0001)*.02)*w, y = (ny+Math.cos(time*.00012)*.02)*h, r = nr*Math.max(w,h);
      const g = ctx.createRadialGradient(x,y,0,x,y,r); g.addColorStop(0, nc); g.addColorStop(1, 'transparent');
      ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
    }
    for (const s of stars) {
      const tw = .5+.5*Math.sin(s.tp + time*s.ts);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI*2);
      ctx.fillStyle = `rgba(220,230,255,${s.a*tw})`; ctx.fill();
    }
  }
  return { init, resize, frame };
})();
