export function startSplash(container, onEnter) {
  container.innerHTML = `
    <div class="splash-cockpit-bg"></div>
    <div class="splash-glass-curtain"></div>
    <div class="splash-scan-field"></div>
    <canvas id="globe-canvas" style="position:fixed;inset:0;z-index:1;width:100%;height:100%;"></canvas>
    <div style="position:fixed;z-index:3;pointer-events:none;top:43%;left:50%;transform:translate(-50%,-50%);text-align:center;">
      <div class="splash-wordmark" style="font:720 54px/1.02 'Cabinet Grotesk','Inter','Noto Sans SC','Microsoft YaHei UI',sans-serif;color:#f4f5fb;text-shadow:0 0 30px rgba(146,120,242,0.20),0 0 92px rgba(100,212,198,0.08);animation:mi 1.5s ease-out both;">
        掌斡 <span style="color:#9278f2">omima</span>
      </div>
      <div style="font:520 12px 'Inter','Noto Sans SC','Microsoft YaHei UI',sans-serif;color:#9a9ca8;letter-spacing:0.18em;margin-top:14px;text-transform:uppercase;animation:mi 1.5s 0.3s ease-out both;">
        无人通信舰 · command vessel online
      </div>
    </div>
    <div id="status-strip" style="position:fixed;z-index:3;pointer-events:none;bottom:32px;right:36px;display:flex;flex-direction:column;gap:8px;align-items:flex-end;animation:mi 1.5s 0.6s ease-out both;">
      <span style="display:flex;align-items:center;gap:9px;font:430 13px 'Inter','Noto Sans SC',sans-serif;color:#9a9ca8;">
        <span style="width:5px;height:5px;border-radius:50%;background:#9278f2;box-shadow:0 0 8px #9278f2;"></span> 舱体玻璃幕唤醒
      </span>
      <span style="display:flex;align-items:center;gap:9px;font:430 13px 'Inter','Noto Sans SC',sans-serif;color:#9a9ca8;">
        <span style="width:5px;height:5px;border-radius:50%;background:#64d4c6;box-shadow:0 0 8px #64d4c6;"></span> 通信链路监听
      </span>
      <span style="display:flex;align-items:center;gap:9px;font:430 13px 'Inter','Noto Sans SC',sans-serif;color:#9a9ca8;">
        <span style="width:5px;height:5px;border-radius:50%;background:#d2aa62;box-shadow:0 0 8px #d2aa62;"></span> Gateway 证据湾校准
      </span>
    </div>
    <div id="enter-cue" style="position:fixed;bottom:36px;left:50%;transform:translateX(-50%);z-index:3;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:8px;opacity:0;animation:ci 1s 2s ease-out forwards;">
      <span style="font:680 10px 'Inter','Noto Sans SC',sans-serif;letter-spacing:0.22em;color:#a99afb;">进入掌斡</span>
      <div class="cue-ring" style="width:38px;height:38px;border-radius:50%;border:1px solid rgba(146,120,242,0.40);display:flex;align-items:center;justify-content:center;transition:all 0.4s;background:rgba(12,12,22,.42);backdrop-filter:blur(12px);">
        <span style="font-size:13px;color:#a99afb;transform:rotate(90deg);">→</span>
      </div>
    </div>
    <style>
      .splash-cockpit-bg{position:fixed;inset:-2%;pointer-events:none;z-index:0;background:linear-gradient(90deg,rgba(3,4,10,.86),rgba(8,8,18,.48) 36%,rgba(8,8,18,.16) 62%,rgba(3,4,10,.80)),url("/cockpit-map-no-seat.png") center/cover no-repeat;filter:saturate(.94) contrast(1.12) brightness(.82);transform:scale(1.025);animation:bgwake 1.8s ease-out both}
      .splash-glass-curtain{position:fixed;inset:0;z-index:2;pointer-events:none;background:linear-gradient(180deg,rgba(220,225,255,.20),rgba(146,120,242,.10) 38%,transparent 78%);animation:curtain 2.1s cubic-bezier(.22,.61,.36,1) .15s both}
      .splash-scan-field{position:fixed;inset:0;z-index:1;pointer-events:none;background:repeating-linear-gradient(105deg,transparent 0 20px,rgba(100,212,198,.055) 21px 22px,transparent 23px 48px);mask-image:radial-gradient(ellipse at 50% 48%,#000 0 48%,transparent 72%);animation:scanfield 10s linear infinite}
      @keyframes bgwake{from{opacity:0;filter:saturate(.4) contrast(.8) brightness(.34);transform:scale(1.06)}to{opacity:1;filter:saturate(.94) contrast(1.12) brightness(.82);transform:scale(1.025)}}
      @keyframes curtain{0%{transform:translateY(-100%);opacity:0}28%{opacity:1}100%{transform:translateY(100%);opacity:0}}
      @keyframes scanfield{from{background-position:0 0}to{background-position:260px 0}}
      @keyframes mi{0%{opacity:0;transform:translateY(14px)}100%{opacity:1;transform:translateY(0)}}
      @keyframes ci{0%{opacity:0;transform:translateX(-50%) translateY(8px)}100%{opacity:0.65;transform:translateX(-50%) translateY(0)}}
      .splash-wordmark span{font-weight:720}
      .cue-ring:hover{border-color:#9278f2!important;box-shadow:0 0 32px rgba(146,120,242,0.30),0 0 80px rgba(100,212,198,.08)}
      #enter-cue:hover{opacity:1!important}
    </style>
  `;

  // Click handler
  const cue = document.getElementById("enter-cue");
  let cleanupCanvas = () => {};
  const enter = () => {
    cue.style.opacity = "0";
    cue.style.transition = "opacity 0.5s";
    setTimeout(() => { cleanupCanvas(); onEnter(); }, 500);
  };
  cue.addEventListener("click", enter, { once: true });

  // Start canvas animation
  cleanupCanvas = initCanvas();
  return () => { cue.removeEventListener("click", enter); cleanupCanvas(); };
}

/* ============================================ */
/* CANVAS ANIMATION ENGINE                       */
/* ============================================ */
function initCanvas() {
  const canvas = document.getElementById("globe-canvas");
  const ctx = canvas.getContext("2d");

  let W, H, cx, cy, GLOBE_R;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    cx = W / 2;
    cy = H / 2 + Math.min(W, H) * 0.075;
    GLOBE_R = Math.min(W, H) * 0.118;
  }
  resize();
  let rafId = 0;
  let alive = true;
  let burstTimer = 0;
  const onResize = () => { resize(); generateGlobePoints(); };
  window.addEventListener("resize", onResize);

  // Stars
  const stars = [];
  for (let i = 0; i < 96; i++) {
    stars.push({
      x: Math.random() * 2000 - 200, y: Math.random() * 2000 - 200,
      r: 0.25 + Math.random() * 1.05, alpha: 0.08 + Math.random() * 0.34,
      twinklePhase: Math.random() * Math.PI * 2, twinkleSpeed: 0.0003 + Math.random() * 0.002,
      color: Math.random() < 0.7 ? [180,210,230] : (Math.random() < 0.5 ? [200,180,240] : [160,220,200])
    });
  }

  function drawStars(time) {
    for (const s of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * s.twinkleSpeed + s.twinklePhase);
      const a = s.alpha * twinkle;
      ctx.fillStyle = `rgba(${s.color[0]},${s.color[1]},${s.color[2]},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x % W, s.y % H, s.r, 0, Math.PI*2); ctx.fill();
      if (s.r > 0.9 && twinkle > 0.78) {
        ctx.fillStyle = `rgba(${s.color[0]},${s.color[1]},${s.color[2]},${(a*0.16).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x % W, s.y % H, s.r * 2.2, 0, Math.PI*2); ctx.fill();
      }
    }
  }

  // Meteors
  const meteors = [];
  function spawnMeteor() {
    return { x: Math.random()*W*1.2-W*0.1, y: Math.random()*H*0.4, vx: 3+Math.random()*6, vy: 1.5+Math.random()*4, life:0, maxLife:1.2+Math.random()*2, alpha:0.4+Math.random()*0.4, color:Math.random()<0.5?[76,201,216]:[168,140,242], trailLen:30+Math.random()*40 };
  }
  let lastMeteorTime = performance.now();

  function updateMeteors(now) {
    if (now - lastMeteorTime > 2500 + Math.random() * 6000 && meteors.length < 3) {
      meteors.push(spawnMeteor());
      lastMeteorTime = now;
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      meteors[i].life += 16.67;
      if (meteors[i].life > meteors[i].maxLife) meteors.splice(i, 1);
    }
    for (const m of meteors) { m.x += m.vx; m.y += m.vy; }
  }

  function drawMeteors() {
    for (const m of meteors) {
      const progress = m.life / m.maxLife;
      const a = m.alpha * (1 - progress);
      if (a <= 0) continue;
      const speed = Math.sqrt(m.vx*m.vx+m.vy*m.vy);
      const nx = -m.vx/speed, ny = -m.vy/speed;
      for (let s = 0; s < 12; s++) {
        const t = s/12;
        const segA = a*(1-t)*(1-t);
        ctx.fillStyle = `rgba(${m.color[0]},${m.color[1]},${m.color[2]},${segA.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(m.x+nx*t*m.trailLen, m.y+ny*t*m.trailLen, 1.5*(1-t), 0, Math.PI*2); ctx.fill();
      }
      ctx.fillStyle = `rgba(255,255,255,${(a*0.8).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(m.x, m.y, 2, 0, Math.PI*2); ctx.fill();
    }
  }

  // Globe points — high-res continent map
  const N_GLOBE = 3600;
  let globePoints = [];
  let brainTargets = [];

  function continentBias(lat, lon) {
    const l = ((lon % (2*Math.PI)) + 2*Math.PI) % (2*Math.PI);
    let score = 0;
    // North America
    if (lat>0.35&&lat<1.25&&l>3.55&&l<5.65) score+=0.92;
    if (lat>0.85&&lat<1.35&&l>2.8&&l<3.55) score+=0.7;
    if (lat>0.05&&lat<0.45&&l>4.45&&l<5.1) score+=0.78;
    if (lat>0.95&&lat<1.42&&l>5.0&&l<5.7) score+=0.55;
    if (lat>-0.1&&lat<0.2&&l>4.7&&l<5.2) score+=0.5;
    if (lat>-0.05&&lat<0.35&&l>4.6&&l<5.3) score+=0.3;
    // South America
    if (lat>-1.05&&lat<0.15&&l>4.3&&l<5.5) score+=0.88;
    if (lat>-0.6&&lat<0.05&&l>4.5&&l<5.2) score+=0.85;
    if (lat>-1.2&&lat<-0.85&&l>4.8&&l<5.4) score+=0.6;
    // Europe
    if (lat>0.55&&lat<1.2&&l>0.1&&l<1.35) score+=0.9;
    if (lat>0.45&&lat<0.75&&l>0.9&&l<1.35) score+=0.85;
    if (lat>0.9&&lat<1.4&&l>0.05&&l<0.8) score+=0.7;
    if (lat>0.8&&lat<1.0&&l>0.8&&l<1.05) score+=0.75;
    if (lat>0.5&&lat<0.75&&l>0.5&&l<0.95) score+=0.8;
    // Africa
    if (lat>-0.75&&lat<0.55&&l>0.55&&l<2.3) score+=0.9;
    if (lat>0.2&&lat<0.55&&l>0.8&&l<2.0) score+=0.85;
    if (lat>-0.3&&lat<0.25&&l>0.65&&l<1.4) score+=0.88;
    if (lat>-0.35&&lat<0.35&&l>1.3&&l<2.1) score+=0.82;
    if (lat>-1.0&&lat<-0.4&&l>1.0&&l<2.0) score+=0.75;
    if (lat>-0.65&&lat<-0.35&&l>1.7&&l<2.0) score+=0.45;
    // Asia
    if (lat>0.7&&lat<1.42&&l>1.1&&l<3.8) score+=0.88;
    if (lat>0.25&&lat<0.85&&l>1.7&&l<2.65) score+=0.9;
    if (lat>-0.05&&lat<0.55&&l>1.55&&l<2.1) score+=0.88;
    if (lat>-0.15&&lat<0.45&&l>2.1&&l<2.8) score+=0.8;
    if (lat>0.45&&lat<0.75&&l>2.3&&l<2.6) score+=0.65;
    if (lat>0.55&&lat<0.7&&l>2.2&&l<2.35) score+=0.55;
    if (lat>-0.55&&lat<0.35&&l>2.3&&l<3.3) score+=0.72;
    if (lat>0.15&&lat<0.55&&l>1.1&&l<1.65) score+=0.7;
    if (lat>0.5&&lat<0.7&&l>0.5&&l<0.85) score+=0.65;
    // Australia
    if (lat>-0.9&&lat<-0.2&&l>2.9&&l<3.85) score+=0.82;
    if (lat>-1.1&&lat<-0.7&&l>3.4&&l<3.7) score+=0.4;
    if (lat>-0.35&&lat<0.05&&l>2.75&&l<3.2) score+=0.4;
    // Antarctica rim
    if (lat<-1.1&&lat>-1.5) score+=0.25;
    score += 0.06;
    return Math.min(score, 1);
  }

  function generateGlobePoints() {
    globePoints = [];
    brainTargets = [];
    const phi = Math.PI * (3 - Math.sqrt(5));
    const total = N_GLOBE * 2;
    for (let i = 0; i < total && globePoints.length < N_GLOBE; i++) {
      const y = 1 - (i/(total-1))*2;
      const radiusAtY = Math.sqrt(1 - y*y);
      const theta = phi * i;
      const lat = Math.asin(y);
      if (Math.random() < continentBias(lat, theta)) {
        globePoints.push({ x3: Math.cos(theta)*radiusAtY, y3: y, z3: Math.sin(theta)*radiusAtY });
        brainTargets.push(null);
      }
    }
    while (globePoints.length < N_GLOBE) {
      const u = Math.random()*2-1, t = Math.random()*Math.PI*2;
      const r = Math.sqrt(Math.max(0, 1-u*u));
      globePoints.push({ x3: Math.cos(t)*r, y3: u, z3: Math.sin(t)*r });
      brainTargets.push(null);
    }
    generateBrainTargets();
  }

  function brainDensityField(x, y, z) {
    const bx = x, by = y + 1.0, bz = z;
    let density = 0;
    const lx = bx + 0.38;
    const lVal = (lx*lx)/(0.38*0.38) + (by*by)/(0.42*0.42) + (bz*bz)/(0.35*0.35);
    const lSurf = Math.abs(lVal - 1);
    if (lSurf < 0.35) density += Math.max(0, 1 - lSurf/0.35) * 0.8;
    const rx = bx - 0.38;
    const rVal = (rx*rx)/(0.38*0.38) + (by*by)/(0.42*0.42) + (bz*bz)/(0.35*0.35);
    const rSurf = Math.abs(rVal - 1);
    if (rSurf < 0.35) density += Math.max(0, 1 - rSurf/0.35) * 0.8;
    const cy2 = by + 0.55, cz = bz - 0.3;
    const cVal = (bx*bx)/(0.25*0.25) + (cy2*cy2)/(0.18*0.18) + (cz*cz)/(0.2*0.2);
    const cSurf = Math.abs(cVal - 1);
    if (cSurf < 0.3) density += Math.max(0, 1 - cSurf/0.3) * 0.5;
    if (Math.abs(bx) < 0.08 && by > -0.15 && by < 0.7) density *= 0.25;
    return Math.min(1, density);
  }

  function generateBrainTargets() {
    const brainSamples = [];
    for (let attempt = 0; attempt < N_GLOBE*6 && brainSamples.length < N_GLOBE; attempt++) {
      const sx = (Math.random()-0.5)*2, sy = Math.random()*1.6-0.1, sz = (Math.random()-0.5)*1.6;
      const dens = brainDensityField(sx, sy, sz);
      if (dens > 0.15 && Math.random() < dens) brainSamples.push({ x3: sx, y3: sy, z3: sz });
    }
    shuffle(brainSamples);
    const globeWithIdx = globePoints.map((p,i) => ({p,i})).sort((a,b) => a.p.y3 - b.p.y3);
    const used = Math.min(brainSamples.length, N_GLOBE);
    for (let i = 0; i < N_GLOBE; i++) {
      if (i < used) {
        brainTargets[globeWithIdx[i].i] = brainSamples[i];
      } else {
        const gp = globeWithIdx[i].p;
        brainTargets[globeWithIdx[i].i] = { x3: gp.x3*0.6, y3: gp.y3*0.6+0.7, z3: gp.z3*0.6 };
      }
    }
  }

  function shuffle(arr) {
    for (let i = arr.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function rotateY(p, angle) {
    const cosA = Math.cos(angle), sinA = Math.sin(angle);
    return { x3: p.x3*cosA - p.z3*sinA, y3: p.y3, z3: p.x3*sinA + p.z3*cosA };
  }

  // Morph state
  const morphState = { progress: 0, timer: 0, phase: "globe" };

  function getPointPosition(p, bt, mp) {
    const t = mp, eased = t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
    if (!bt) return { x3: p.x3, y3: p.y3, z3: p.z3 };
    return { x3: p.x3+(bt.x3-p.x3)*eased, y3: p.y3+(bt.y3-p.y3)*eased, z3: p.z3+(bt.z3-p.z3)*eased };
  }

  function drawGeoPoints(time) {
    const rotAngle = time * 0.00012;
    morphState.timer += 16.67;
    if (morphState.phase === "globe" && morphState.timer > 9000) { morphState.phase="morphing"; morphState.timer=0; morphState.progress=0; }
    else if (morphState.phase === "morphing") { morphState.progress += 16.67/3800; if (morphState.progress>=1) { morphState.progress=1; morphState.phase="brain"; morphState.timer=0; } }
    else if (morphState.phase === "brain" && morphState.timer > 5000) { morphState.phase="unmorphing"; morphState.timer=0; morphState.progress=1; }
    else if (morphState.phase === "unmorphing") { morphState.progress -= 16.67/3800; if (morphState.progress<=0) { morphState.progress=0; morphState.phase="globe"; morphState.timer=0; } }

    const mp = morphState.progress;
    const projected = [];
    for (let i = 0; i < N_GLOBE; i++) {
      const pos = getPointPosition(globePoints[i], brainTargets[i], mp);
      const r = rotateY(pos, rotAngle);
      const cosT = Math.cos(0.35), sinT = Math.sin(0.35);
      const y3_t = r.y3*cosT - r.z3*sinT;
      const z3_t = r.y3*sinT + r.z3*cosT;
      projected.push({ sx: cx+r.x3*GLOBE_R, sy: cy+y3_t*GLOBE_R, z: z3_t, z3: z3_t, isBrain: mp>0.5 });
    }
    projected.sort((a,b) => a.z - b.z);

    for (const pt of projected) {
      let zNorm = (pt.z3 + 1.4)/2.8;
      zNorm = Math.max(0, Math.min(1, zNorm));
      if (zNorm < 0.06) continue;
      const alpha = 0.045 + zNorm * 0.54;
      const size = 0.45 + zNorm * 0.82;
      let r = 96+zNorm*42, g = 176+zNorm*38, b = 218+zNorm*28;
      if (mp > 0.2) { const blend = (mp-0.2)/0.8; r += (155-r)*blend*0.4; g += (120-g)*blend*0.4; b += (230-b)*blend*0.4; }
      ctx.fillStyle = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy, size, 0, Math.PI*2); ctx.fill();
    }
  }

  // Waves
  const waves = [];
  let waveTimer = 0;

  function spawnWaveBurst() {
    for (let j = 0; j < 3; j++) {
      if (waves.length >= 10) waves.shift();
      waves.push({
        startTime: performance.now()+j*240,
        duration:6600+j*500,
        baseRadius:GLOBE_R*1.02+j*GLOBE_R*0.24,
        maxRadius:GLOBE_R*4.45+j*GLOBE_R*0.34,
        amplitude:4.6+j*1.8,
        frequency:4+j,
        phaseOffset:j*1.7,
        drift:0.55+j*0.18,
        color: j===0?[146,120,242]:j===1?[100,212,198]:[125,220,154]
      });
    }
    setTimeout(() => {
      for (let j = 0; j < 2; j++) {
        if (waves.length >= 10) waves.shift();
        waves.push({
          startTime: performance.now()+j*280,
          duration:7000+j*400,
          baseRadius:GLOBE_R*1.16+j*GLOBE_R*0.30,
          maxRadius:GLOBE_R*4.8+j*GLOBE_R*0.26,
          amplitude:5.2+j*1.4,
          frequency:5+j,
          phaseOffset:2.5+j*1.4,
          drift:0.72+j*0.14,
          color: j===0?[100,212,198]:[146,120,242]
        });
      }
    }, 900);
  }

  function drawWaves(now) {
    for (let i = waves.length-1; i >= 0; i--) { if (now - waves[i].startTime > waves[i].duration) waves.splice(i,1); }
    waveTimer += 16.67;
    if (waveTimer > 2600 && waves.length < 7) { waveTimer = 0; spawnWaveBurst(); }

    for (const w of waves) {
      const elapsed = now - w.startTime;
      const progress = elapsed / w.duration;
      const easedP = Math.pow(progress, 0.5);
      const currentR = w.baseRadius + (w.maxRadius - w.baseRadius) * easedP;
      const [cr, cg, cb] = w.color;
      let baseAlpha;
      if (progress < 0.10) baseAlpha = progress/0.10*0.31;
      else if (progress < 0.36) baseAlpha = 0.31;
      else baseAlpha = 0.31*(1-(progress-0.36)/0.64);
      baseAlpha = Math.max(0, baseAlpha);
      if (baseAlpha <= 0.01) continue;

      const lw = Math.max(0.24, 0.96 - progress*0.54);
      const steps = 300;
      let prev = null;
      for (let i = 0; i <= steps; i++) {
        const angle = (i/steps)*Math.PI*2;
        const ripple =
          Math.sin(w.frequency*angle + w.phaseOffset + progress*7.8) * w.amplitude +
          Math.sin((w.frequency*0.47)*angle - w.phaseOffset + progress*4.1) * w.amplitude*0.46 +
          Math.sin((w.frequency*1.9)*angle + progress*2.2) * w.amplitude*0.16;
        const rW = currentR + ripple;
        const point = { x: cx + Math.cos(angle)*rW, y: cy + Math.sin(angle)*rW };
        if (prev) {
          const angularFlow = 0.54 + 0.46*Math.sin(angle*3.0 + w.phaseOffset + progress*5.2);
          const fineBreak = 0.55 + 0.45*Math.sin(angle*11.0 - w.phaseOffset*1.7 + progress*8.5);
          const gap = Math.sin(angle*7.0 + w.phaseOffset + progress*3.3);
          const localAlpha = baseAlpha * angularFlow * fineBreak * (gap > -0.72 ? 1 : 0.18);
          if (localAlpha > 0.018) {
            ctx.strokeStyle = `rgba(${cr},${cg},${cb},${localAlpha.toFixed(3)})`;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(point.x, point.y);
            ctx.stroke();
          }
        }
        prev = point;
      }

      if (progress < 0.58) {
        const echoAlpha = baseAlpha*0.12*(1-progress/0.58);
        if (echoAlpha > 0.01) {
          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${echoAlpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(0.18, lw*0.34);
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const angle = (i/steps)*Math.PI*2;
            const wd2 = w.amplitude*0.48*Math.sin(w.frequency*angle + w.phaseOffset + Math.PI + progress*6.8);
            const rW2 = currentR*0.94 + wd2;
            const px2 = cx + Math.cos(angle)*rW2, py2 = cy + Math.sin(angle)*rW2;
            i === 0 ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    }
  }

  function drawCoreGlow(time) {
    const breathe = 1 + Math.sin(time*0.001)*0.05;
    const coreR = GLOBE_R*0.2*breathe;
    const glow = ctx.createRadialGradient(cx, cy, coreR*0.2, cx, cy, coreR*3);
    glow.addColorStop(0, "rgba(146,120,242,0.052)"); glow.addColorStop(0.35, "rgba(100,212,198,0.018)");
    glow.addColorStop(0.7, "rgba(146,120,242,0.003)"); glow.addColorStop(1, "rgba(146,120,242,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, coreR*3, 0, Math.PI*2); ctx.fill();
    const inner = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
    inner.addColorStop(0, "rgba(146,120,242,0.22)"); inner.addColorStop(0.5, "rgba(100,212,198,0.055)"); inner.addColorStop(1, "rgba(100,212,198,0)");
    ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "rgba(146,120,242,0.44)"; ctx.beginPath(); ctx.arc(cx, cy, 1.35, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.36)"; ctx.beginPath(); ctx.arc(cx, cy, 0.55, 0, Math.PI*2); ctx.fill();
  }

  // Float particles
  const floatParticles = [];
  for (let i = 0; i < 24; i++) {
    floatParticles.push({
      x: Math.random()*W, y: Math.random()*H, r: 0.5+Math.random()*1.2,
      vx: (Math.random()-0.5)*0.12, vy: (Math.random()-0.5)*0.12-0.06,
      alpha: 0.035+Math.random()*0.13, phase: Math.random()*Math.PI*2,
      color: Math.random()<0.5?[76,201,216]:(Math.random()<0.5?[168,140,242]:[125,220,154])
    });
  }

  function drawFloatParticles(time) {
    for (const fp of floatParticles) {
      fp.x += fp.vx; fp.y += fp.vy;
      if (fp.x<-20) fp.x=W+20; if (fp.x>W+20) fp.x=-20;
      if (fp.y<-20) fp.y=H+20; if (fp.y>H+20) fp.y=-20;
      const a = fp.alpha*(0.5+0.5*Math.sin(time*0.0008+fp.phase));
      ctx.fillStyle = `rgba(${fp.color[0]},${fp.color[1]},${fp.color[2]},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(fp.x, fp.y, fp.r, 0, Math.PI*2); ctx.fill();
    }
  }

  // Main loop
  generateGlobePoints();
  burstTimer = window.setTimeout(() => { if (alive) spawnWaveBurst(); }, 900);

  (function frame(now) {
    ctx.clearRect(0, 0, W, H);
    drawStars(now);
    updateMeteors(now);
    drawMeteors();
    drawFloatParticles(now);
    drawWaves(now);
    drawGeoPoints(now);
    drawCoreGlow(now);
    if (alive) rafId = requestAnimationFrame(frame);
  })(performance.now());

  return () => {
    alive = false;
    if (rafId) cancelAnimationFrame(rafId);
    if (burstTimer) clearTimeout(burstTimer);
    window.removeEventListener("resize", onResize);
  };
}
