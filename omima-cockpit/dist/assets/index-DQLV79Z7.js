const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./tauri-0y6qFUJ2.js","./core-DhEqZVGG.js"])))=>i.map(i=>d[i]);
(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const l of document.querySelectorAll('link[rel="modulepreload"]'))i(l);new MutationObserver(l=>{for(const p of l)if(p.type==="childList")for(const u of p.addedNodes)u.tagName==="LINK"&&u.rel==="modulepreload"&&i(u)}).observe(document,{childList:!0,subtree:!0});function a(l){const p={};return l.integrity&&(p.integrity=l.integrity),l.referrerPolicy&&(p.referrerPolicy=l.referrerPolicy),l.crossOrigin==="use-credentials"?p.credentials="include":l.crossOrigin==="anonymous"?p.credentials="omit":p.credentials="same-origin",p}function i(l){if(l.ep)return;l.ep=!0;const p=a(l);fetch(l.href,p)}})();function et(e,t){e.innerHTML=`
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
  `;const a=document.getElementById("enter-cue");let i=()=>{};const l=()=>{a.style.opacity="0",a.style.transition="opacity 0.5s",setTimeout(()=>{i(),t()},500)};return a.addEventListener("click",l,{once:!0}),i=Ht(),()=>{a.removeEventListener("click",l),i()}}function Ht(){const e=document.getElementById("globe-canvas"),t=e.getContext("2d");let a,i,l,p,u;function g(){const n=window.devicePixelRatio||1;a=window.innerWidth,i=window.innerHeight,e.width=a*n,e.height=i*n,e.style.width=a+"px",e.style.height=i+"px",t.setTransform(1,0,0,1,0,0),t.scale(n,n),l=a/2,p=i/2+Math.min(a,i)*.075,u=Math.min(a,i)*.118}g();let y=0,_=!0,M=0;const w=()=>{g(),me()};window.addEventListener("resize",w);const L=[];for(let n=0;n<96;n++)L.push({x:Math.random()*2e3-200,y:Math.random()*2e3-200,r:.25+Math.random()*1.05,alpha:.08+Math.random()*.34,twinklePhase:Math.random()*Math.PI*2,twinkleSpeed:3e-4+Math.random()*.002,color:Math.random()<.7?[180,210,230]:Math.random()<.5?[200,180,240]:[160,220,200]});function T(n){for(const o of L){const s=.55+.45*Math.sin(n*o.twinkleSpeed+o.twinklePhase),c=o.alpha*s;t.fillStyle=`rgba(${o.color[0]},${o.color[1]},${o.color[2]},${c.toFixed(3)})`,t.beginPath(),t.arc(o.x%a,o.y%i,o.r,0,Math.PI*2),t.fill(),o.r>.9&&s>.78&&(t.fillStyle=`rgba(${o.color[0]},${o.color[1]},${o.color[2]},${(c*.16).toFixed(3)})`,t.beginPath(),t.arc(o.x%a,o.y%i,o.r*2.2,0,Math.PI*2),t.fill())}}const x=[];function $(){return{x:Math.random()*a*1.2-a*.1,y:Math.random()*i*.4,vx:3+Math.random()*6,vy:1.5+Math.random()*4,life:0,maxLife:1.2+Math.random()*2,alpha:.4+Math.random()*.4,color:Math.random()<.5?[76,201,216]:[168,140,242],trailLen:30+Math.random()*40}}let K=performance.now();function Z(n){n-K>2500+Math.random()*6e3&&x.length<3&&(x.push($()),K=n);for(let o=x.length-1;o>=0;o--)x[o].life+=16.67,x[o].life>x[o].maxLife&&x.splice(o,1);for(const o of x)o.x+=o.vx,o.y+=o.vy}function ue(){for(const n of x){const o=n.life/n.maxLife,s=n.alpha*(1-o);if(s<=0)continue;const c=Math.sqrt(n.vx*n.vx+n.vy*n.vy),b=-n.vx/c,k=-n.vy/c;for(let E=0;E<12;E++){const I=E/12,R=s*(1-I)*(1-I);t.fillStyle=`rgba(${n.color[0]},${n.color[1]},${n.color[2]},${R.toFixed(3)})`,t.beginPath(),t.arc(n.x+b*I*n.trailLen,n.y+k*I*n.trailLen,1.5*(1-I),0,Math.PI*2),t.fill()}t.fillStyle=`rgba(255,255,255,${(s*.8).toFixed(3)})`,t.beginPath(),t.arc(n.x,n.y,2,0,Math.PI*2),t.fill()}}const Y=3600;let X=[],W=[];function le(n,o){const s=(o%(2*Math.PI)+2*Math.PI)%(2*Math.PI);let c=0;return n>.35&&n<1.25&&s>3.55&&s<5.65&&(c+=.92),n>.85&&n<1.35&&s>2.8&&s<3.55&&(c+=.7),n>.05&&n<.45&&s>4.45&&s<5.1&&(c+=.78),n>.95&&n<1.42&&s>5&&s<5.7&&(c+=.55),n>-.1&&n<.2&&s>4.7&&s<5.2&&(c+=.5),n>-.05&&n<.35&&s>4.6&&s<5.3&&(c+=.3),n>-1.05&&n<.15&&s>4.3&&s<5.5&&(c+=.88),n>-.6&&n<.05&&s>4.5&&s<5.2&&(c+=.85),n>-1.2&&n<-.85&&s>4.8&&s<5.4&&(c+=.6),n>.55&&n<1.2&&s>.1&&s<1.35&&(c+=.9),n>.45&&n<.75&&s>.9&&s<1.35&&(c+=.85),n>.9&&n<1.4&&s>.05&&s<.8&&(c+=.7),n>.8&&n<1&&s>.8&&s<1.05&&(c+=.75),n>.5&&n<.75&&s>.5&&s<.95&&(c+=.8),n>-.75&&n<.55&&s>.55&&s<2.3&&(c+=.9),n>.2&&n<.55&&s>.8&&s<2&&(c+=.85),n>-.3&&n<.25&&s>.65&&s<1.4&&(c+=.88),n>-.35&&n<.35&&s>1.3&&s<2.1&&(c+=.82),n>-1&&n<-.4&&s>1&&s<2&&(c+=.75),n>-.65&&n<-.35&&s>1.7&&s<2&&(c+=.45),n>.7&&n<1.42&&s>1.1&&s<3.8&&(c+=.88),n>.25&&n<.85&&s>1.7&&s<2.65&&(c+=.9),n>-.05&&n<.55&&s>1.55&&s<2.1&&(c+=.88),n>-.15&&n<.45&&s>2.1&&s<2.8&&(c+=.8),n>.45&&n<.75&&s>2.3&&s<2.6&&(c+=.65),n>.55&&n<.7&&s>2.2&&s<2.35&&(c+=.55),n>-.55&&n<.35&&s>2.3&&s<3.3&&(c+=.72),n>.15&&n<.55&&s>1.1&&s<1.65&&(c+=.7),n>.5&&n<.7&&s>.5&&s<.85&&(c+=.65),n>-.9&&n<-.2&&s>2.9&&s<3.85&&(c+=.82),n>-1.1&&n<-.7&&s>3.4&&s<3.7&&(c+=.4),n>-.35&&n<.05&&s>2.75&&s<3.2&&(c+=.4),n<-1.1&&n>-1.5&&(c+=.25),c+=.06,Math.min(c,1)}function me(){X=[],W=[];const n=Math.PI*(3-Math.sqrt(5)),o=Y*2;for(let s=0;s<o&&X.length<Y;s++){const c=1-s/(o-1)*2,b=Math.sqrt(1-c*c),k=n*s,E=Math.asin(c);Math.random()<le(E,k)&&(X.push({x3:Math.cos(k)*b,y3:c,z3:Math.sin(k)*b}),W.push(null))}for(;X.length<Y;){const s=Math.random()*2-1,c=Math.random()*Math.PI*2,b=Math.sqrt(Math.max(0,1-s*s));X.push({x3:Math.cos(c)*b,y3:s,z3:Math.sin(c)*b}),W.push(null)}Te()}function Se(n,o,s){const c=n,b=o+1,k=s;let E=0;const I=c+.38,R=I*I/(.38*.38)+b*b/(.42*.42)+k*k/(.35*.35),C=Math.abs(R-1);C<.35&&(E+=Math.max(0,1-C/.35)*.8);const D=c-.38,G=D*D/(.38*.38)+b*b/(.42*.42)+k*k/(.35*.35),ee=Math.abs(G-1);ee<.35&&(E+=Math.max(0,1-ee/.35)*.8);const z=b+.55,O=k-.3,Q=c*c/(.25*.25)+z*z/(.18*.18)+O*O/(.2*.2),V=Math.abs(Q-1);return V<.3&&(E+=Math.max(0,1-V/.3)*.5),Math.abs(c)<.08&&b>-.15&&b<.7&&(E*=.25),Math.min(1,E)}function Te(){const n=[];for(let c=0;c<Y*6&&n.length<Y;c++){const b=(Math.random()-.5)*2,k=Math.random()*1.6-.1,E=(Math.random()-.5)*1.6,I=Se(b,k,E);I>.15&&Math.random()<I&&n.push({x3:b,y3:k,z3:E})}Me(n);const o=X.map((c,b)=>({p:c,i:b})).sort((c,b)=>c.p.y3-b.p.y3),s=Math.min(n.length,Y);for(let c=0;c<Y;c++)if(c<s)W[o[c].i]=n[c];else{const b=o[c].p;W[o[c].i]={x3:b.x3*.6,y3:b.y3*.6+.7,z3:b.z3*.6}}}function Me(n){for(let o=n.length-1;o>0;o--){const s=Math.floor(Math.random()*(o+1));[n[o],n[s]]=[n[s],n[o]]}}function ce(n,o){const s=Math.cos(o),c=Math.sin(o);return{x3:n.x3*s-n.z3*c,y3:n.y3,z3:n.x3*c+n.z3*s}}const A={progress:0,timer:0,phase:"globe"};function Ie(n,o,s){const c=s,b=c<.5?4*c*c*c:1-Math.pow(-2*c+2,3)/2;return o?{x3:n.x3+(o.x3-n.x3)*b,y3:n.y3+(o.y3-n.y3)*b,z3:n.z3+(o.z3-n.z3)*b}:{x3:n.x3,y3:n.y3,z3:n.z3}}function Le(n){const o=n*12e-5;A.timer+=16.67,A.phase==="globe"&&A.timer>9e3?(A.phase="morphing",A.timer=0,A.progress=0):A.phase==="morphing"?(A.progress+=16.67/3800,A.progress>=1&&(A.progress=1,A.phase="brain",A.timer=0)):A.phase==="brain"&&A.timer>5e3?(A.phase="unmorphing",A.timer=0,A.progress=1):A.phase==="unmorphing"&&(A.progress-=16.67/3800,A.progress<=0&&(A.progress=0,A.phase="globe",A.timer=0));const s=A.progress,c=[];for(let b=0;b<Y;b++){const k=Ie(X[b],W[b],s),E=ce(k,o),I=Math.cos(.35),R=Math.sin(.35),C=E.y3*I-E.z3*R,D=E.y3*R+E.z3*I;c.push({sx:l+E.x3*u,sy:p+C*u,z:D,z3:D,isBrain:s>.5})}c.sort((b,k)=>b.z-k.z);for(const b of c){let k=(b.z3+1.4)/2.8;if(k=Math.max(0,Math.min(1,k)),k<.06)continue;const E=.045+k*.54,I=.45+k*.82;let R=96+k*42,C=176+k*38,D=218+k*28;if(s>.2){const G=(s-.2)/.8;R+=(155-R)*G*.4,C+=(120-C)*G*.4,D+=(230-D)*G*.4}t.fillStyle=`rgba(${Math.round(R)},${Math.round(C)},${Math.round(D)},${E.toFixed(3)})`,t.beginPath(),t.arc(b.sx,b.sy,I,0,Math.PI*2),t.fill()}}const N=[];let he=0;function $e(){for(let n=0;n<3;n++)N.length>=10&&N.shift(),N.push({startTime:performance.now()+n*240,duration:6600+n*500,baseRadius:u*1.02+n*u*.24,maxRadius:u*4.45+n*u*.34,amplitude:4.6+n*1.8,frequency:4+n,phaseOffset:n*1.7,drift:.55+n*.18,color:n===0?[146,120,242]:n===1?[100,212,198]:[125,220,154]});setTimeout(()=>{for(let n=0;n<2;n++)N.length>=10&&N.shift(),N.push({startTime:performance.now()+n*280,duration:7e3+n*400,baseRadius:u*1.16+n*u*.3,maxRadius:u*4.8+n*u*.26,amplitude:5.2+n*1.4,frequency:5+n,phaseOffset:2.5+n*1.4,drift:.72+n*.14,color:n===0?[100,212,198]:[146,120,242]})},900)}function xe(n){for(let o=N.length-1;o>=0;o--)n-N[o].startTime>N[o].duration&&N.splice(o,1);he+=16.67,he>2600&&N.length<7&&(he=0,$e());for(const o of N){const c=(n-o.startTime)/o.duration,b=Math.pow(c,.5),k=o.baseRadius+(o.maxRadius-o.baseRadius)*b,[E,I,R]=o.color;let C;if(c<.1?C=c/.1*.31:c<.36?C=.31:C=.31*(1-(c-.36)/.64),C=Math.max(0,C),C<=.01)continue;const D=Math.max(.24,.96-c*.54),G=300;let ee=null;for(let z=0;z<=G;z++){const O=z/G*Math.PI*2,Q=Math.sin(o.frequency*O+o.phaseOffset+c*7.8)*o.amplitude+Math.sin(o.frequency*.47*O-o.phaseOffset+c*4.1)*o.amplitude*.46+Math.sin(o.frequency*1.9*O+c*2.2)*o.amplitude*.16,V=k+Q,U={x:l+Math.cos(O)*V,y:p+Math.sin(O)*V};if(ee){const te=.54+.46*Math.sin(O*3+o.phaseOffset+c*5.2),de=.55+.45*Math.sin(O*11-o.phaseOffset*1.7+c*8.5),pe=Math.sin(O*7+o.phaseOffset+c*3.3),ie=C*te*de*(pe>-.72?1:.18);ie>.018&&(t.strokeStyle=`rgba(${E},${I},${R},${ie.toFixed(3)})`,t.lineWidth=D,t.beginPath(),t.moveTo(ee.x,ee.y),t.lineTo(U.x,U.y),t.stroke())}ee=U}if(c<.58){const z=C*.12*(1-c/.58);if(z>.01){t.strokeStyle=`rgba(${E},${I},${R},${z.toFixed(3)})`,t.lineWidth=Math.max(.18,D*.34),t.beginPath();for(let O=0;O<=G;O++){const Q=O/G*Math.PI*2,V=o.amplitude*.48*Math.sin(o.frequency*Q+o.phaseOffset+Math.PI+c*6.8),U=k*.94+V,te=l+Math.cos(Q)*U,de=p+Math.sin(Q)*U;O===0?t.moveTo(te,de):t.lineTo(te,de)}t.closePath(),t.stroke()}}}}function Ce(n){const o=1+Math.sin(n*.001)*.05,s=u*.2*o,c=t.createRadialGradient(l,p,s*.2,l,p,s*3);c.addColorStop(0,"rgba(146,120,242,0.052)"),c.addColorStop(.35,"rgba(100,212,198,0.018)"),c.addColorStop(.7,"rgba(146,120,242,0.003)"),c.addColorStop(1,"rgba(146,120,242,0)"),t.fillStyle=c,t.beginPath(),t.arc(l,p,s*3,0,Math.PI*2),t.fill();const b=t.createRadialGradient(l,p,0,l,p,s);b.addColorStop(0,"rgba(146,120,242,0.22)"),b.addColorStop(.5,"rgba(100,212,198,0.055)"),b.addColorStop(1,"rgba(100,212,198,0)"),t.fillStyle=b,t.beginPath(),t.arc(l,p,s,0,Math.PI*2),t.fill(),t.fillStyle="rgba(146,120,242,0.44)",t.beginPath(),t.arc(l,p,1.35,0,Math.PI*2),t.fill(),t.fillStyle="rgba(255,255,255,0.36)",t.beginPath(),t.arc(l,p,.55,0,Math.PI*2),t.fill()}const re=[];for(let n=0;n<24;n++)re.push({x:Math.random()*a,y:Math.random()*i,r:.5+Math.random()*1.2,vx:(Math.random()-.5)*.12,vy:(Math.random()-.5)*.12-.06,alpha:.035+Math.random()*.13,phase:Math.random()*Math.PI*2,color:Math.random()<.5?[76,201,216]:Math.random()<.5?[168,140,242]:[125,220,154]});function qe(n){for(const o of re){o.x+=o.vx,o.y+=o.vy,o.x<-20&&(o.x=a+20),o.x>a+20&&(o.x=-20),o.y<-20&&(o.y=i+20),o.y>i+20&&(o.y=-20);const s=o.alpha*(.5+.5*Math.sin(n*8e-4+o.phase));t.fillStyle=`rgba(${o.color[0]},${o.color[1]},${o.color[2]},${s.toFixed(3)})`,t.beginPath(),t.arc(o.x,o.y,o.r,0,Math.PI*2),t.fill()}}return me(),M=window.setTimeout(()=>{_&&$e()},900),function n(o){t.clearRect(0,0,a,i),T(o),Z(o),ue(),qe(o),xe(o),Le(o),Ce(o),_&&(y=requestAnimationFrame(n))}(performance.now()),()=>{_=!1,y&&cancelAnimationFrame(y),M&&clearTimeout(M),window.removeEventListener("resize",w)}}const xt="http://111.228.42.18:8000",Pt="http://111.228.42.18:8001";function qt(e,t,a){e.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.dash-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 44% 20%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 54%,var(--bg-1) 100%);position:relative;overflow:hidden}
/* Low-pixel dot matrix — coarse 28px grid, brand-tinted 1px dots, masked to vignette. */
.dash-page::before{content:"";position:absolute;inset:0;background-image:radial-gradient(circle,rgba(168,154,251,.10) 1px,transparent 1.4px);background-size:28px 28px;background-position:0 0;-webkit-mask-image:radial-gradient(ellipse 80% 65% at 50% 30%,#000 25%,transparent 100%);mask-image:radial-gradient(ellipse 80% 65% at 50% 30%,#000 25%,transparent 100%);pointer-events:none;z-index:0}
.dash-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:var(--bg-translucent);position:relative;z-index:1}
.dash-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}
.dash-back{font:700 12px var(--fm);color:var(--t3)}
.dash-title{font-size:15px;font-weight:780;color:var(--t1)}
.dash-subtitle{font:650 11px var(--fm);color:var(--t3)}
.dash-meta{display:flex;gap:14px;align-items:center;font:650 11px var(--fm);color:var(--t3)}
.dash-dot{width:6px;height:6px;border-radius:999px;background:var(--ok);box-shadow:0 0 10px var(--ok-mid)}
.dash-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:minmax(520px,1fr) 340px;gap:14px;padding:14px;overflow:hidden}
.dash-left,.dash-right{min-height:0;display:flex;flex-direction:column;gap:12px}
.dash-card{position:relative;border:1px solid var(--b1);background:radial-gradient(circle,rgba(168,154,251,.045) 1px,transparent 1.4px) 0 0/14px 14px,linear-gradient(180deg,rgba(24,22,40,.72),rgba(11,10,22,.66));box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 20px 60px rgba(0,0,0,.22);border-radius:14px;overflow:hidden}
.dash-card::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,8,23,.30),transparent 30%,transparent 70%,rgba(8,8,23,.45));pointer-events:none;z-index:0}
.dash-card>*{position:relative;z-index:1}
.dash-card-head{height:42px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid var(--b1);background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0));position:relative;z-index:1}
.dash-card-title{font-size:13px;font-weight:760;color:var(--t1)}
.dash-card-note{font:650 11px var(--fm);color:var(--t3)}
.dash-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.dash-kpi{min-height:92px;padding:14px;border:1px solid var(--b1);background:rgba(14,13,28,.72);border-radius:14px}
.dash-kpi-label{font-size:12px;font-weight:700;color:var(--t2)}
.dash-kpi-value{margin-top:10px;font:760 26px/1 var(--fm);color:var(--t1)}
.dash-kpi-foot{margin-top:8px;font:650 11px var(--fm);color:var(--t3)}
.dash-map{flex:1;min-height:320px;position:relative}
.dash-flow{height:100%;padding:18px;display:grid;grid-template-columns:repeat(4,minmax(128px,1fr));gap:14px;align-content:center}
.flow-node{min-height:112px;border-radius:14px;border:1px solid var(--b2);background:linear-gradient(145deg,rgba(31,28,52,.86),rgba(13,12,26,.88));padding:14px;position:relative}
.flow-node::after{content:"";position:absolute;top:50%;right:-15px;width:15px;border-top:1px dashed rgba(232,235,244,.28)}
.flow-node:last-child::after{display:none}
.flow-index{font:800 10px var(--fm);color:var(--t3)}
.flow-title{margin-top:10px;font-size:15px;font-weight:780;color:var(--t1)}
.flow-state{margin-top:12px;display:inline-flex;height:24px;align-items:center;padding:0 9px;border-radius:999px;border:1px solid var(--ac-mid);background:var(--ac-soft);color:var(--ac-text);font:750 11px var(--fm)}
.flow-state.ok{border-color:var(--ok-mid);background:var(--ok-soft);color:var(--ok)}
.flow-state.warn{border-color:var(--warn-soft);background:var(--warn-soft);color:var(--warn)}
.dash-list{padding:10px;display:flex;flex-direction:column;gap:8px;overflow:auto}
.dash-list::-webkit-scrollbar{width:3px}.dash-list::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.dash-row{min-height:50px;border:1px solid var(--b1);background:rgba(12,12,22,.54);border-radius:12px;padding:10px 11px;display:flex;align-items:center;gap:10px}
.row-light{width:7px;height:7px;border-radius:999px;background:var(--t3);flex-shrink:0}
.row-light.online,.row-light.done{background:var(--ok);box-shadow:0 0 10px var(--ok-mid)}
.row-light.busy,.row-light.running{background:var(--warn)}
.row-light.error,.row-light.failed{background:var(--err)}
.row-main{min-width:0;flex:1}.row-title{font-size:13px;font-weight:720;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.row-sub{margin-top:3px;font:650 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row-tag{height:24px;display:inline-flex;align-items:center;padding:0 9px;border-radius:999px;border:1px solid var(--b1);color:var(--t2);font:750 11px var(--fm)}
.dash-actions{display:flex;gap:8px;padding:10px;border-top:1px solid var(--b1)}
.dash-btn{height:34px;padding:0 12px;border-radius:11px;border:1px solid var(--b1);background:rgba(12,12,22,.58);color:var(--t2);font:750 12px var(--fs);cursor:pointer}
.dash-btn:hover{border-color:rgba(146,120,242,.30);background:rgba(146,120,242,.12);color:var(--t1)}
@media(max-width:1100px){.dash-body{grid-template-columns:1fr}.dash-right{display:grid;grid-template-columns:1fr 1fr}.dash-kpis{grid-template-columns:repeat(2,1fr)}.dash-flow{grid-template-columns:repeat(2,1fr)}.flow-node::after{display:none}}
</style>
<div class="dash-page">
  <header class="dash-top">
    <div class="dash-brand" id="dash-back"><span class="dash-back">返回</span><span class="dash-title">掌斡运行看板</span><span class="dash-subtitle">omima中台</span></div>
    <div class="dash-meta"><span class="dash-dot"></span><span id="dash-clock">同步中</span><span id="dash-agent-count">0 Agent</span></div>
  </header>
  <main class="dash-body">
    <section class="dash-left">
      <div class="dash-kpis">
        <div class="dash-kpi"><div class="dash-kpi-label">在线 Agent</div><div class="dash-kpi-value" id="kpi-online">-</div><div class="dash-kpi-foot" id="kpi-online-sub">读取中</div></div>
        <div class="dash-kpi"><div class="dash-kpi-label">任务</div><div class="dash-kpi-value" id="kpi-tasks">-</div><div class="dash-kpi-foot">简单任务队列</div></div>
        <div class="dash-kpi"><div class="dash-kpi-label">铁律 / ILS</div><div class="dash-kpi-value" id="kpi-ils">同步</div><div class="dash-kpi-foot">约束与引导入口</div></div>
        <div class="dash-kpi"><div class="dash-kpi-label">mem-mcp</div><div class="dash-kpi-value" id="kpi-mem">预留</div><div class="dash-kpi-foot">上下文记忆入口</div></div>
      </div>
      <section class="dash-card dash-map">
        <div class="dash-card-head"><div class="dash-card-title">UAS 通信链路</div><div class="dash-card-note" id="boundary-flow-note">边界待同步</div></div>
        <div class="dash-flow">
          <div class="flow-node"><div class="flow-index">01 客户端</div><div class="flow-title">OB 操作台</div><span class="flow-state ok">已接入</span></div>
          <div class="flow-node"><div class="flow-index">02 入口</div><div class="flow-title">JD-ECS Gateway</div><span class="flow-state warn" id="flow-gateway-state">待核验</span></div>
          <div class="flow-node"><div class="flow-index">03 调度</div><div class="flow-title">Orchestrator</div><span class="flow-state warn" id="flow-orc-state">待核验</span></div>
          <div class="flow-node"><div class="flow-index">04 执行</div><div class="flow-title">Agent Runtime</div><span class="flow-state warn" id="flow-agent-state">待命</span></div>
        </div>
      </section>
    </section>
    <aside class="dash-right">
      <section class="dash-card" style="min-height:0;flex:1">
        <div class="dash-card-head"><div class="dash-card-title">Agent 状态</div><div class="dash-card-note" id="agent-note">实时</div></div>
        <div class="dash-list" id="agent-list"></div>
      </section>
      <section class="dash-card" style="min-height:148px;flex:0 0 148px">
        <div class="dash-card-head"><div class="dash-card-title">边界清单</div><div class="dash-card-note" id="boundary-state">待同步</div></div>
        <div class="dash-list" id="boundary-list"></div>
      </section>
      <section class="dash-card" style="min-height:0;flex:1">
        <div class="dash-card-head"><div class="dash-card-title">近期任务</div><div class="dash-card-note">轻量待办</div></div>
        <div class="dash-list" id="task-list"></div>
        <div class="dash-actions"><button class="dash-btn" id="btn-timeline">打开事件复盘</button><button class="dash-btn" id="btn-refresh">刷新</button></div>
      </section>
    </aside>
  </main>
</div>`,e.querySelector("#dash-back").addEventListener("click",()=>{e.innerHTML="",e._onBack&&e._onBack()}),e.querySelector("#btn-refresh").addEventListener("click",()=>nt(a)),e.querySelector("#btn-timeline").addEventListener("click",()=>{e.innerHTML="",typeof t=="function"&&t()}),nt(a)}async function Gt(e){if(e)try{return await e.fetchAgents()}catch{}try{const t=Array.isArray(window.__ZHANGWO_AGENTS)?window.__ZHANGWO_AGENTS:[],a=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(t.length||a.length)return{agents:t,tasks:a,devFallback:!0}}catch{}try{const t=await fetch(`${xt}/agents`,{headers:{Accept:"application/json"}}),a=t.ok?await t.json():[];return{agents:Array.isArray(a)?a:a?.agents||[],tasks:[],devFallback:!0}}catch{return{agents:[],tasks:[],devFallback:!0}}}async function Ut(e){if(e?.kind==="design-demo")return{gateway:{ok:!0,value:{state:"ready"}},orchestrator:{ok:!0,value:{state:"ready"}}};const t=tt(`${Pt}/boundary`),a=tt(`${xt}/boundary`),[i,l]=await Promise.allSettled([t,a]);return{gateway:at(i),orchestrator:at(l)}}async function tt(e){const t=await fetch(e,{headers:{Accept:"application/json"}});if(!t.ok)throw new Error(`HTTP ${t.status}`);return await t.json()}function at(e){return e.status==="fulfilled"?{ok:!0,value:e.value}:{ok:!1,error:String(e.reason||"request failed")}}async function nt(e){const a=document.querySelector("#dash-clock");a&&(a.textContent=new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));try{const i=Ut(e),l=await Gt(e),p=await i,u=Array.isArray(l?.agents)?l.agents:[],g=Array.isArray(l?.tasks)?l.tasks:[];try{window.__ZHANGWO_TASKS=g}catch{}const y=u.filter(w=>w?.status!=="***REMOVED***d"),_=y.filter(w=>["online","healthy","busy","working","degraded"].includes(w.status)).length,M=g.filter(w=>!["done","complete","completed"].includes(String(w.status||""))).length;J("#dash-agent-count",l?.devFallback?"开发预览":`${y.length} Agent`),J("#kpi-online",String(_)),J("#kpi-online-sub",`${y.length} 个已注册`),J("#kpi-tasks",String(g.length||M||0)),J("#flow-agent-state",_>0?"运行中":"待命"),Yt(p),Ft(y),jt(g,l?.devFallback)}catch(i){J("#dash-clock","连接异常"),Ee("#agent-list","暂时无法读取 Agent"),Ee("#task-list",String(i).slice(0,80))}}function J(e,t){const a=document.querySelector(e);a&&(a.textContent=t)}function Ft(e){const t=document.querySelector("#agent-list");if(t){if(!e.length)return Ee("#agent-list","暂无 Agent");t.innerHTML=e.slice(0,8).map(a=>{const i=vt(a.status),l=fe(a.name||a.id||"未命名"),p=fe(a.role||a.type||a.agent_type||"协作席位");return`<div class="dash-row"><span class="row-light ${i}"></span><div class="row-main"><div class="row-title">${l}</div><div class="row-sub">${p}</div></div><span class="row-tag">${yt(a.status)}</span></div>`}).join("")}}function jt(e,t=!1){const a=document.querySelector("#task-list");if(a){if(t&&!e.length)return Ee("#task-list","掌斡客户端内读取任务");if(!e.length)return Ee("#task-list","暂无任务");a.innerHTML=e.slice(0,8).map(i=>{const l=vt(i.status),p=fe(i.title||i.name||i.id||"未命名任务"),u=fe(i.agent_id||i.created_by||i.id||"待分配");return`<div class="dash-row"><span class="row-light ${l}"></span><div class="row-main"><div class="row-title">${p}</div><div class="row-sub">${u}</div></div><span class="row-tag">${yt(i.status)}</span></div>`}).join("")}}function Yt(e){const t=!!e?.gateway?.ok,a=!!e?.orchestrator?.ok,i=t&&a;J("#boundary-state",i?"已发布":t||a?"部分发布":"待部署"),J("#boundary-flow-note",i?"UAS 自有链路已核验":"等待服务器发布 /boundary"),J("#flow-gateway-state",t?"已核验":"待部署"),J("#flow-orc-state",a?"已核验":"待部署");const l=rt(e?.gateway,"Gateway /boundary"),p=rt(e?.orchestrator,"Orchestrator /boundary"),u=it(e?.gateway?.value)||it(e?.orchestrator?.value)||"外部参考隔离",g=[Fe("Gateway 边界",t,l),Fe("Orchestrator 边界",a,p),Fe("Lark CLI / 飞书云",!0,u)],y=document.querySelector("#boundary-list");y&&(y.innerHTML=g.join(""))}function rt(e,t){if(!e?.ok)return String(e?.error||t).slice(0,64);const a=e.value?.component||t,i=e.value?.boundary_version||"version?";return`${a} · ${i}`}function it(e){const a=(Array.isArray(e?.external_references)?e.external_references:[]).find(i=>String(i?.name||"").includes("Lark")||String(i?.name||"").includes("飞书"));return a?a.relation==="reference_only"?"reference_only，不进入 UAS 链路":String(a.relation||"外部参考隔离"):""}function Fe(e,t,a){return`<div class="dash-row"><span class="row-light ${t?"online":"busy"}"></span><div class="row-main"><div class="row-title">${fe(e)}</div><div class="row-sub">${fe(a)}</div></div><span class="row-tag">${t?"通过":"待部署"}</span></div>`}function Ee(e,t){const a=document.querySelector(e);a&&(a.innerHTML=`<div class="dash-row"><span class="row-light"></span><div class="row-main"><div class="row-title">${fe(t)}</div><div class="row-sub">等待同步</div></div></div>`)}function vt(e){const t=String(e||"").toLowerCase();return["online","healthy","done","complete","completed"].includes(t)?"online":["busy","working","running","doing","leased","pending"].includes(t)?"busy":["error","failed","fail"].includes(t)?"error":"offline"}function yt(e){const t=String(e||"").toLowerCase();return["online","healthy"].includes(t)?"在线":["busy","working","running","doing"].includes(t)?"运行":["done","complete","completed"].includes(t)?"完成":["pending","leased"].includes(t)?"待办":["error","failed","fail"].includes(t)?"异常":e?String(e):"离线"}function fe(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}const wt="http://111.228.42.18:8000";function Wt(e,t){let a=[],i=null;e.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.tl-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 43% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 54%,var(--bg-1) 100%);position:relative;overflow:hidden}
.tl-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:var(--bg-translucent);position:relative;z-index:1}
.tl-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}.tl-back{font:700 12px var(--fm);color:var(--t3)}.tl-title{font-family:var(--fd);font-size:15px;font-weight:780}.tl-subtitle{font:650 11px var(--fm);color:var(--t3)}
.tl-actions{display:flex;align-items:center;gap:8px}.tl-btn{height:32px;padding:0 12px;border-radius:var(--r-md);border:1px solid var(--b1);background:var(--bg-translucent-soft);color:var(--t2);font:750 12px var(--fs);cursor:pointer;transition:all var(--dur-fast) var(--ease)}
.tl-btn:hover{border-color:var(--ac-mid);background:var(--ac-soft);color:var(--t1)}
.tl-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:320px minmax(0,1fr);gap:0;overflow:hidden}
.tl-side{border-right:1px solid var(--b1);background:rgba(8,8,23,.58);display:flex;flex-direction:column;min-height:0}
.tl-search{padding:12px;border-bottom:1px solid var(--b1)}.tl-input{width:100%;height:34px;border-radius:var(--r-md);border:1px solid var(--b1);background:rgba(5,5,10,.72);color:var(--t1);padding:0 12px;outline:none;font:650 12px var(--fs);transition:border-color var(--dur-fast) var(--ease)}
.tl-task-list{flex:1;min-height:0;overflow:auto;padding:10px}.tl-task-list::-webkit-scrollbar,.tl-stream::-webkit-scrollbar{width:3px}.tl-task-list::-webkit-scrollbar-thumb,.tl-stream::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.tl-task{border:1px solid var(--b1);background:var(--bg-translucent-soft);border-radius:var(--r-md);padding:11px;margin-bottom:8px;cursor:pointer;transition:all var(--dur-fast) var(--ease)}
.tl-task:hover{border-color:var(--b2);background:rgba(24,22,40,.70)}
.tl-task.active{border-color:var(--ac-mid);background:var(--ac-soft)}
.tl-task-title{font-size:13px;font-weight:740;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tl-task-meta{margin-top:5px;font:650 11px var(--fm);color:var(--t3)}
.tl-main{min-width:0;display:flex;flex-direction:column;min-height:0}
.tl-head{height:58px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-bottom:1px solid var(--b1);background:rgba(8,8,23,.34)}
.tl-head-title{font-family:var(--fd);font-size:14px;font-weight:760}.tl-head-note{margin-top:4px;font:650 11px var(--fm);color:var(--t3)}
.tl-stream{flex:1;min-height:0;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px}
.tl-event{display:grid;grid-template-columns:90px 1fr;gap:14px;border:1px solid var(--b1);background:linear-gradient(180deg,rgba(24,22,40,.66),rgba(11,10,22,.58));border-radius:var(--r-md);padding:13px 14px}
.tl-time{font:700 11px var(--fm);color:var(--t3);padding-top:2px}.tl-event-title{font-size:13px;font-weight:760;color:var(--t1)}.tl-event-body{margin-top:6px;font-size:12px;line-height:1.65;color:var(--t2);word-break:break-word}.tl-event-tool{border-color:var(--warn-soft)}.tl-event-thinking{border-color:var(--ac-mid)}.tl-event-final{border-color:var(--ok-mid)}
.tl-pill{display:inline-flex;height:22px;align-items:center;padding:0 8px;border-radius:var(--r-pill);border:1px solid var(--b1);font:750 10px var(--fm);color:var(--t3);margin-right:7px}.tl-pill.thinking{color:var(--ac-bright);border-color:var(--ac-mid);background:var(--ac-soft)}.tl-pill.tool{color:var(--warn);border-color:var(--warn-soft);background:var(--warn-soft)}.tl-pill.final{color:var(--ok-text);border-color:var(--ok-mid);background:var(--ok-soft)}
.tl-empty{height:100%;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--t3);font:650 13px var(--fs)}
@media(max-width:980px){.tl-body{grid-template-columns:1fr}.tl-side{display:none}.tl-event{grid-template-columns:1fr}}
</style>
<div class="tl-page">
  <header class="tl-top">
    <div class="tl-brand" id="tl-back"><span class="tl-back">返回</span><span class="tl-title">事件复盘</span><span class="tl-subtitle">经验、证据、回放</span></div>
    <div class="tl-actions"><button class="tl-btn" id="tl-refresh">刷新</button></div>
  </header>
  <main class="tl-body">
    <aside class="tl-side">
      <div class="tl-search"><input class="tl-input" id="tl-search" placeholder="搜索任务"></div>
      <div class="tl-task-list" id="tl-task-list"></div>
    </aside>
    <section class="tl-main">
      <div class="tl-head"><div><div class="tl-head-title" id="tl-current-title">选择任务查看复盘</div><div class="tl-head-note" id="tl-current-note">AI 推理、工具调用、最终输出会分层展示</div></div></div>
      <div class="tl-stream" id="tl-stream"><div class="tl-empty">正在读取任务与事件</div></div>
    </section>
  </main>
</div>`;const l=e.querySelector("#tl-back"),p=e.querySelector("#tl-refresh"),u=e.querySelector("#tl-search");l.addEventListener("click",()=>{typeof e._onTimelineBack=="function"?e._onTimelineBack():typeof e._onBack=="function"&&e._onBack()}),p.addEventListener("click",g),u.addEventListener("input",y),g();async function g(){try{const w=await Vt(t);a=Array.isArray(w?.tasks)?w.tasks:[],y(),a.length&&!i&&_(a[0]),a.length||ot("暂无任务可复盘")}catch(w){ot(`读取失败：${String(w).slice(0,80)}`)}}function y(){const w=e.querySelector("#tl-task-list"),L=(u.value||"").toLowerCase(),T=a.filter(x=>String(x.title||x.name||x.id||"").toLowerCase().includes(L));w.innerHTML=T.length?T.slice(0,40).map(x=>`<div class="tl-task${i?.id===x.id?" active":""}" data-id="${ae(x.id||"")}"><div class="tl-task-title">${ae(x.title||x.name||x.id||"未命名任务")}</div><div class="tl-task-meta">${ae(x.status||"未知")} · ${ae(x.agent_id||x.created_by||"待分配")}</div></div>`).join(""):'<div class="tl-empty" style="height:160px">没有匹配任务</div>',w.querySelectorAll(".tl-task").forEach(x=>{x.addEventListener("click",()=>{const $=a.find(K=>String(K.id)===x.dataset.id);$&&_($)})})}async function _(w){i=w,y(),e.querySelector("#tl-current-title").textContent=w.title||w.name||w.id||"未命名任务",e.querySelector("#tl-current-note").textContent=`${w.status||"未知状态"} · ${w.agent_id||w.created_by||"待分配"}`,e.querySelector("#tl-stream").innerHTML='<div class="tl-empty">正在读取事件</div>';const L=await Kt(w,t);M(L,w)}function M(w,L){const T=e.querySelector("#tl-stream"),x=Zt(w,L);T.innerHTML=x.map($=>{const K=$.tone||"thinking";return`<article class="tl-event tl-event-${K}">
        <div class="tl-time">${ae($.time)}</div>
        <div>
          <span class="tl-pill ${K}">${ae($.label)}</span>
          <div class="tl-event-title">${ae($.title)}</div>
          <div class="tl-event-body">${ae($.body)}</div>
        </div>
      </article>`}).join("")}}async function Vt(e){if(e)try{return await e.fetchAgents()}catch{}try{const t=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(t.length)return{tasks:t,devFallback:!0}}catch{}try{const t=await fetch(`${wt}/tasks`,{headers:{Accept:"application/json"}}),a=t.ok?await t.json():[];return{tasks:Array.isArray(a)?a:a?.tasks||[],devFallback:!0}}catch{return{tasks:[],devFallback:!0}}}async function Kt(e,t){if(!e?.id)return[];if(t?.kind==="design-demo"&&typeof t.fetchTaskEvents=="function")try{return await t.fetchTaskEvents(e)}catch{}try{const a=await fetch(`${wt}/events?task_id=${encodeURIComponent(e.id)}`,{headers:{Accept:"application/json"}});if(!a.ok)return[];const i=await a.json();return Array.isArray(i)?i:i?.events||[]}catch{return[]}}function Zt(e,t){return e?.length?e.slice(-80).map(a=>{const i=String(a.type||a.event_type||"event").toLowerCase(),l=i.includes("tool")?"tool":i.includes("finish")||i.includes("done")||i.includes("complete")?"final":"thinking";return{tone:l,label:l==="tool"?"工具":l==="final"?"结论":"过程",title:Qt(i),body:a.message||a.text||a.summary||JSON.stringify(a.payload||a.data||a).slice(0,300),time:Jt(a.ts||a.time||a.created_at)}}):[{tone:"thinking",label:"过程",title:"任务已进入复盘视图",body:t?.title||t?.id||"当前任务暂无事件流。",time:"现在"},{tone:"tool",label:"证据",title:"事件记录未返回",body:"后续接入 Gateway / Orchestrator 事件后，这里会展示工具调用、证据、门禁与回放记录。",time:"待同步"},{tone:"final",label:"结论",title:"等待最终输出",body:"最终结论会和过程、工具记录分层展示，避免大信息量时混在一起。",time:"待同步"}]}function Qt(e){return e.includes("tool")?"工具调用":e.includes("gate")?"铁律 / ILS 门禁":e.includes("rag")||e.includes("memory")?"记忆命中":e.includes("complete")||e.includes("done")||e.includes("finish")?"最终输出":e.includes("error")||e.includes("fail")?"异常":"推理过程"}function Jt(e){if(!e)return"--:--";const t=new Date(e);return Number.isNaN(t.getTime())?String(e).slice(0,12):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function ot(e){const t=document.querySelector("#tl-stream");t&&(t.innerHTML=`<div class="tl-empty">${ae(e)}</div>`)}function ae(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}let H=null,st=null,lt=!1,ct=!1,Xt=null;const ne=new Map,be=new Map,We=new Set,Ve=new Set,Ke=new Set;function ge(e){try{console.log("[chat]",String(e))}catch{}}function ea(e){if(!(!e||!e.event_id))try{localStorage.setItem("OMIMA_CHAT_LAST_EVENT_ID",String(e.event_id))}catch{}}function dt(e){return e?e.accepted===!0||e.status==="accepted"||e.status==="sent"?typeof e.delivered_to_connections=="number"?e.delivered_to_connections>0:e.target_connected!==!1:!1:!0}function Pe(e){if(e?.kind){_t(e);return}ea(e);const t=e.conv_id||"";if(ge(`routeChatEvent conv=${t} hasListener=${ne.has(t)} keys=[${[...ne.keys()].join(",")}]`),t&&ne.has(t)){ne.get(t)(e);return}if(t){const a=be.get(t)||[];a.push(e),be.set(t,a),ge(`queued event without active listener conv=${t}`),console.warn("[CHAT] queued event without active listener",{convId:t,from:e.from_agent_id||e.from})}else ge("dropped event without conv_id"),console.warn("[CHAT] dropped event without conv_id",e)}function kt(e){return e?{...e,text:e.text||e.content||"",from_agent_id:e.from_agent_id||e.from_agent||"",target_agent_id:e.target_agent_id||e.to_agent||"",conv_id:e.conv_id||"",type:"chat"}:null}function _t(e){if(e?.kind){if(e.kind==="message"){const t=kt(e.data);if(!t)return;for(const a of We)a(t);if(t.conv_id)Pe(t);else for(const a of ne.values())a(t);return}if(e.kind==="status"){for(const t of Ve)t(e.data||{});return}if(e.kind==="workflow")for(const t of Ke)t(e.data||{})}}let je=!1;async function ta(e={}){if(je)return;let t="";try{t=localStorage.getItem("OMIMA_CHAT_LAST_EVENT_ID")||""}catch{}if(t&&H){je=!0;try{const a=await H.gatewayReplay({since_event_id:t}),i=Array.isArray(a?.events)?a.events:[];for(const l of i)(l?.type||"")==="chat"&&Pe(l);i.length&&ge(`replayed chat events count=${i.length} since=${t}`)}catch(a){ge(`chat replay failed since=${t} err=${a}`),console.warn("[CHAT] replay failed",a)}finally{je=!1}}}function pt(e){const t=be.get(e);if(!(!t||t.length===0)){be.delete(e);for(const a of t)Pe(a)}}async function Xe(){if(lt||ct)return!0;if(!H)return!1;if(typeof H.chatStreamListen=="function")try{return Xt=await H.chatStreamListen(e=>{_t(e)}),ct=!0,ge("ensureChatReceive: OB chat stream active"),!0}catch(e){console.warn("[CHAT] OB chat stream failed, fallback to Gateway WS",e)}return await H.gatewayListen(e=>{Pe(e)}),lt=!0,ge("ensureChatReceive: transport WS path active"),!0}async function aa(e){return e&&(H=e),await At(),Xe()}async function na(e=3e3){if(se.state==="ready")return!0;if(!await Xe())return!1;const a=Date.now()+e;for(;Date.now()<a;){if(se.state==="ready")return!0;await new Promise(i=>setTimeout(i,100))}return!1}let se={state:"init"},gt=!1;function Et(){const e=document.getElementById("ch-ws-status");if(!e)return;const t=se.state;let a="",i="连接中";t==="ready"?(a="connected",i="在线"):t==="connected"?(a="connecting",i="握手中"):t==="error"?(a="error",i=se.has_token?"连接失败":"未登录"):t==="disconnected"?(a="disconnected",i="重连中"):t==="connecting"&&(a="connecting",i=(se.has_token,"连接中")),e.className="ch-ws-pill"+(a?" "+a:"");const l=e.querySelector(".ws-label");l&&(l.textContent=i),e.title=se.err||""}async function At(){gt||H&&(gt=!0,await H.gatewayStatusListen(e=>{se=e||{},Et(),se.state==="ready"&&ta()}))}function ra(e){if(!e)return"";let t=F(e);return t=t.replace(/```(\w*)\n([\s\S]*?)```/g,(a,i,l)=>{const p=ia(l.trim(),i||"");return`<pre class="md-code-block"><code class="md-code${i?" lang-"+F(i):""}">${p}</code></pre>`}),t=t.replace(/`([^`]+)`/g,'<code class="md-inline-code">$1</code>'),t=t.replace(/\*\*\*(.+?)\*\*\*/g,"<strong><em>$1</em></strong>"),t=t.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>"),t=t.replace(/\*(.+?)\*/g,"<em>$1</em>"),t=t.replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener" class="md-link">$1</a>'),t=t.replace(/^### (.+)$/gm,'<h4 class="md-h4">$1</h4>'),t=t.replace(/^## (.+)$/gm,'<h3 class="md-h3">$1</h3>'),t=t.replace(/^# (.+)$/gm,'<h2 class="md-h2">$1</h2>'),t=t.replace(/^[*-] (.+)$/gm,'<li class="md-li">$1</li>'),t=t.replace(/((?:<li class="md-li">.*<\/li>\n?)+)/g,'<ul class="md-ul">$1</ul>'),t=t.replace(/^&gt; (.+)$/gm,'<blockquote class="md-blockquote">$1</blockquote>'),t=t.replace(/^(---|\*\*\*)$/gm,'<hr class="md-hr">'),t=t.replace(/\n/g,"<br>"),t}function ia(e,t){let a=e;a=a.replace(/(&quot;(?:[^&]|&(?!quot;))*&quot;)/g,'<span class="syn-string">$1</span>'),a=a.replace(/(&#39;(?:[^&]|&(?!#39;))*&#39;)/g,'<span class="syn-string">$1</span>'),a=a.replace(/(`[^`]*`)/g,'<span class="syn-string">$1</span>'),t==="python"||t==="py"||t==="sh"||t==="bash"||t==="yaml"||t==="yml"?a=a.replace(/(#.*)/g,'<span class="syn-comment">$1</span>'):(a=a.replace(/(\/\/.*)/g,'<span class="syn-comment">$1</span>'),a=a.replace(/(\/\*[\s\S]*?\*\/)/g,'<span class="syn-comment">$1</span>'));const i="\\b(?:function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|async|await|try|catch|throw|import|export|default|from|true|false|null|undefined|def|class|import|from|return|if|elif|else|for|while|in|is|not|and|or|True|False|None|with|as|yield|raise|except|finally|pass|print|echo|exit|source|export|local)\\b";return a=a.replace(new RegExp(i,"g"),'<span class="syn-keyword">$&</span>'),a=a.replace(/\b(\d+\.?\d*)\b/g,'<span class="syn-number">$1</span>'),a}function F(e){return e?String(e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"):""}const ft=["#4cc9d8","#a78bfa","#34d399","#fbbf24","#f87171","#60a5fa"];function St(e){let t=0;for(let a=0;a<e.length;a++)t=e.charCodeAt(a)+((t<<5)-t);return ft[Math.abs(t)%ft.length]}function ut(e){return St(e)}function oa(e){return St(e)}function sa(e){if(!e)return new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"});const t=new Date(e);return isNaN(t.getTime())?new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function la(e,t,a){let i=[],l=null,p=!1,u=0,g=null,y=null;const _=new Map,M=new Set,w=`
<style>
.chat-shell{height:100%;display:flex;flex-direction:column;background:radial-gradient(circle at 55% 18%,rgba(111,91,215,.16),transparent 36%),linear-gradient(180deg,#080817 0%,#070713 58%,#06050d 100%);color:#f0f1f6}
/* Topbar — refined: top accent line + display title + better status pill + icon buttons */
.chat-topbar{position:relative;height:60px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 18px;border-bottom:1px solid rgba(196,199,211,.10);background:linear-gradient(180deg,rgba(15,14,30,.78),rgba(10,10,24,.55));flex-shrink:0;backdrop-filter:blur(10px) saturate(1.2);-webkit-backdrop-filter:blur(10px) saturate(1.2)}
.chat-topbar::after{content:"";position:absolute;left:18px;right:18px;top:0;height:1px;background:linear-gradient(90deg,transparent,var(--ac-mid) 50%,transparent);opacity:.6}
.chat-peer{display:flex;align-items:center;gap:11px;min-width:0}
.chat-peer-avatar{width:34px;height:34px;border-radius:10px;display:none;align-items:center;justify-content:center;font-weight:760;font-size:12px;letter-spacing:.02em;flex-shrink:0;background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),inset 0 -1px 0 rgba(0,0,0,.20);position:relative}
.chat-peer-avatar::after{content:"";position:absolute;inset:-3px;border-radius:12px;border:1px solid var(--ac-mid);opacity:0;transition:opacity var(--dur-base) var(--ease)}
.chat-peer-avatar.has-agent{display:flex}
.chat-peer-avatar.has-agent::after{opacity:.7}
.chat-peer-title{font-family:var(--fd);font-size:15px;font-weight:700;letter-spacing:-.01em;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.1}
.chat-peer-meta{display:inline-flex;align-items:center;gap:6px;margin-top:3px;font:600 10.5px var(--fm);color:var(--t3);letter-spacing:.02em}
.chat-peer-meta .meta-sep{width:2px;height:2px;border-radius:50%;background:var(--t3);opacity:.6}
.chat-peer-meta .meta-status{color:var(--ok-text)}
.chat-top-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.ch-ws-pill{height:24px;display:inline-flex;align-items:center;gap:6px;padding:0 10px;border-radius:999px;border:1px solid rgba(196,199,211,.13);background:rgba(12,12,24,.56);color:var(--t2);font:700 10.5px var(--fm);letter-spacing:.02em;transition:all var(--dur-fast) var(--ease)}
.ch-ws-pill .ws-dot{width:6px;height:6px;border-radius:999px;background:var(--t3);box-shadow:0 0 0 0 transparent}
.ch-ws-pill.connected{border-color:var(--ok-mid);background:var(--ok-soft);color:var(--ok)}
.ch-ws-pill.connected .ws-dot{background:var(--ok);box-shadow:0 0 6px var(--ok)}
.ch-ws-pill.error{border-color:var(--err-soft);background:var(--err-soft);color:var(--err)}
.ch-ws-pill.error .ws-dot{background:var(--err)}
.ch-ws-pill.disconnected{border-color:var(--warn-soft);background:var(--warn-soft);color:var(--warn)}
.ch-ws-pill.disconnected .ws-dot{background:var(--warn)}
.ch-icon-btn{width:30px;height:30px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--t3);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all var(--dur-fast) var(--ease)}
.ch-icon-btn:hover{background:var(--ac-soft);color:var(--ac-bright);border-color:var(--ac-mid)}
.ch-icon-btn:active{transform:translateY(0.5px)}
.chat-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 16px}.chat-scroll::-webkit-scrollbar{width:4px}.chat-scroll::-webkit-scrollbar-thumb{background:rgba(196,199,211,.12);border-radius:2px}.chat-thread{max-width:860px;margin:0 auto;min-height:100%;display:flex;flex-direction:column}.chat-empty{margin:auto;color:var(--t3);text-align:center;font-size:14px}.chat-empty-title{color:var(--t1);font-family:var(--fd);font-size:16px;font-weight:600;margin-bottom:6px;letter-spacing:-.01em}
@keyframes msg-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:translateY(0)}}.msg-in{animation:msg-in .16s ease-out}.ch-row{display:flex;gap:10px;margin-top:14px;align-items:flex-start}.ch-row.user{justify-content:flex-end}.ch-row.agent{justify-content:flex-start}.ch-row.compact{margin-top:5px}.ch-avatar{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:760;font-size:10px;flex-shrink:0;background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}.ch-message{max-width:min(660px,78%);display:flex;flex-direction:column}.ch-row.user .ch-message{align-items:flex-end}.ch-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:600 11px var(--font-mono);color:#696b78}.ch-row.user .ch-meta{flex-direction:row-reverse}.ch-name{color:#a4a5b2}.ch-bubble{border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.65;word-break:break-word;border:1px solid transparent}.ch-row.user .ch-bubble{background:radial-gradient(circle,rgba(168,154,251,.06) 1px,transparent 1.4px) 0 0/12px 12px,rgba(146,120,242,.13);border-color:rgba(146,120,242,.26);color:#f0f1f6;border-top-right-radius:3px}.ch-row.agent .ch-bubble{background:radial-gradient(circle,rgba(196,199,211,.04) 1px,transparent 1.4px) 0 0/12px 12px,rgba(207,211,221,.050);border-color:rgba(207,211,211,.10);color:#d9dbe5;border-top-left-radius:3px}
.ch-typing-dots span{display:inline-block;width:5px;height:5px;border-radius:50%;background:#64d4c6;margin:0 2px;animation:type-dot 1.4s infinite}@keyframes type-dot{0%,60%,100%{opacity:.25;transform:scale(.8)}30%{opacity:1;transform:scale(1.15)}}.ch-typing-dots span:nth-child(2){animation-delay:.2s}.ch-typing-dots span:nth-child(3){animation-delay:.4s}
.ch-bubble .md-code-block{background:rgba(6,6,15,.70);border:1px solid rgba(196,199,211,.14);border-left:2px solid rgba(100,212,198,.24);border-radius:7px;padding:10px 12px;margin:8px 0;overflow-x:auto;font-family:var(--font-mono);font-size:12px;line-height:1.6;white-space:pre}.ch-bubble .md-inline-code{background:rgba(6,6,15,.60);border:1px solid rgba(196,199,211,.12);border-radius:4px;padding:1px 5px;font-family:var(--font-mono);font-size:12px;color:#d2aa62}.ch-bubble .md-link{color:#64d4c6;text-decoration:none}.ch-bubble .md-link:hover{text-decoration:underline}.ch-bubble .md-h2{font-size:14px;font-weight:750;color:#f0f1f6;margin:10px 0 4px}.ch-bubble .md-h3{font-size:13.5px;font-weight:700;margin:8px 0 3px}.ch-bubble .md-ul{margin:4px 0;padding-left:18px}.ch-bubble .md-li{margin:2px 0}.ch-bubble .md-blockquote{border-left:2px solid rgba(100,212,198,.24);padding:3px 10px;margin:6px 0;color:#a4a5b2}.ch-bubble strong{font-weight:750}.ch-bubble em{font-style:italic;opacity:.85}.syn-keyword{color:#9278f2}.syn-string{color:#79d69d}.syn-comment{opacity:.4;font-style:italic}.syn-number{color:#d2aa62}
.ch-msg-status{margin-top:4px;font:700 11px var(--font-mono)}.ch-msg-status.sending{color:#696b78}.ch-msg-status.delivered{color:#79d69d}.ch-msg-status.failed{color:#e56d67;cursor:pointer}.ch-retry-btn{text-decoration:underline;cursor:pointer;margin-left:6px}
#ch-new-msg-banner{display:none;max-width:860px;margin:0 auto 8px;padding:6px 14px;border-radius:999px;border:1px solid rgba(100,212,198,.18);background:rgba(100,212,198,.06);color:#64d4c6;text-align:center;font-size:12px;font-weight:700;cursor:pointer}#ch-new-msg-banner.visible{display:block}
/* Composer — Trae-style: pill with [+] tools, input, [model] [mic] [send] */
.chat-input-wrap{flex-shrink:0;padding:12px 16px 14px;border-top:1px solid rgba(196,199,211,.10);background:linear-gradient(180deg,rgba(8,8,19,.40),rgba(8,8,19,.85))}
.chat-input-inner{max-width:860px;margin:0 auto;display:flex;align-items:flex-end;gap:6px;border:1px solid rgba(196,199,211,.14);background:rgba(15,14,30,.92);border-radius:24px;padding:8px 8px 8px 8px;transition:border-color var(--dur-fast) var(--ease),box-shadow var(--dur-fast) var(--ease);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 6px 24px rgba(0,0,0,.30)}
.chat-input-inner:focus-within{border-color:var(--ac-mid);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 6px 24px rgba(0,0,0,.30),0 0 0 3px var(--ac-soft)}
.ch-tool{width:34px;height:34px;border-radius:10px;border:0;background:transparent;color:var(--t3);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:all var(--dur-fast) var(--ease)}
.ch-tool:hover{background:var(--ac-soft);color:var(--ac-bright)}
.ch-tool:active{transform:translateY(.5px)}
.ch-model{height:30px;padding:0 11px;border-radius:15px;border:1px solid var(--b1);background:transparent;color:var(--t2);font:600 11px var(--fm);letter-spacing:.01em;display:inline-flex;align-items:center;gap:5px;cursor:pointer;flex-shrink:0;transition:all var(--dur-fast) var(--ease)}
.ch-model:hover{background:var(--ac-soft);border-color:var(--ac-mid);color:var(--ac-bright)}
.ch-model .caret{width:8px;height:8px;display:inline-flex;align-items:center;justify-content:center;opacity:.6}
#ch-input{flex:1;min-height:24px;max-height:140px;background:transparent;border:0;outline:0;resize:none;color:var(--t1);font-size:14px;line-height:1.55;font-family:var(--fs);padding:7px 6px}
#ch-input::placeholder{color:var(--t3)}
.chat-send{width:36px;height:36px;border-radius:50%;border:0;background:linear-gradient(180deg,#9e86f3,#6b54c8);color:#fff;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all var(--dur-fast) var(--ease);box-shadow:0 0 0 1px rgba(255,255,255,.05) inset,0 4px 14px rgba(146,120,242,.35)}
.chat-send:hover{filter:brightness(1.10);box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 4px 18px rgba(146,120,242,.5)}
.chat-send:active{transform:translateY(.5px)}
.chat-send:***REMOVED***d{opacity:.3;cursor:not-allowed;box-shadow:0 0 0 1px rgba(255,255,255,.05) inset}
.ch-workflow-line{margin:6px 0 8px 46px;color:var(--t3);font:600 11px var(--fm);opacity:.86;letter-spacing:.01em}
.ch-workflow-line::before{content:"";display:inline-block;width:5px;height:5px;margin-right:7px;border-radius:999px;background:var(--ac);box-shadow:0 0 8px var(--ac-soft);vertical-align:1px}
@media(max-width:760px){.chat-topbar{padding:0 14px}.chat-scroll{padding:14px}.chat-input-wrap{padding:8px 12px 12px}.ch-message{max-width:86%}.ch-model .caret{display:none}}

/* OB M1 final: chat-primary communication radio */
.chat-shell{position:relative;overflow:hidden;background:linear-gradient(180deg,rgba(8,8,19,.78),rgba(7,7,15,.90)),radial-gradient(circle at 56% 0%,rgba(146,120,242,.18),transparent 34%)}
.chat-shell::before{content:"";position:absolute;left:18px;right:18px;top:0;height:42px;border-top:1px solid rgba(146,120,242,.36);background:linear-gradient(180deg,rgba(146,120,242,.10),transparent);pointer-events:none;animation:chat-glass-drop .42s var(--ease) both}
.chat-topbar{height:68px;margin:14px 16px 0;border:1px solid rgba(196,199,211,.13);border-radius:16px;background:linear-gradient(180deg,rgba(19,18,36,.74),rgba(10,10,24,.52));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 18px 46px rgba(0,0,0,.22)}
.chat-topbar::after{left:18px;right:18px;opacity:.78}.chat-peer-title{font-size:17px}.chat-peer-title::before{content:"RADIO";display:block;margin-bottom:3px;font:700 10px var(--fm);letter-spacing:.18em;color:var(--ac-text);text-transform:uppercase}.chat-peer-meta{min-height:14px}.chat-peer-meta::before{content:"agent / base / task-thread";color:var(--t3)}
.chat-scroll{padding:18px 18px 10px}.chat-thread{max-width:980px}.ch-row{animation:msg-in .18s var(--ease) both}.ch-message{max-width:min(740px,80%)}
.ch-row.agent .ch-bubble{background:rgba(13,14,25,.62);border-color:rgba(196,199,211,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.055)}
.ch-row.user .ch-bubble{background:linear-gradient(180deg,rgba(146,120,242,.20),rgba(146,120,242,.11));border-color:rgba(146,120,242,.30);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.chat-input-wrap{padding:12px 18px 18px;background:linear-gradient(180deg,transparent,rgba(5,5,12,.72) 32%,rgba(5,5,12,.92));border-top:0}.chat-input-wrap::before{content:"";display:block;max-width:980px;height:1px;margin:0 auto 10px;background:linear-gradient(90deg,transparent,rgba(146,120,242,.34),transparent)}
.chat-input-inner{max-width:980px;gap:9px;border-radius:16px;border-color:rgba(146,120,242,.24);background:rgba(11,11,23,.82);backdrop-filter:blur(18px) saturate(1.18);-webkit-backdrop-filter:blur(18px) saturate(1.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.09),inset 0 -1px 0 rgba(0,0,0,.22),0 18px 48px rgba(0,0,0,.32)}
.chat-input-inner::before{content:"command rail";align-self:stretch;display:flex;align-items:center;padding:0 8px 0 2px;border-right:1px solid var(--b1);font:700 10px var(--fm);letter-spacing:.14em;text-transform:uppercase;color:var(--t3)}
#ch-input{min-height:38px;font-size:14px}.ch-send{height:38px;min-width:64px;border-radius:12px}.ch-msg-status{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:4px 8px;border:1px solid var(--b1);border-radius:999px;background:rgba(12,12,22,.42);font:700 10px var(--fm);letter-spacing:.02em}.ch-msg-status.accepted,.ch-msg-status.delivered{color:var(--ac-text);border-color:var(--ac-mid);background:var(--ac-soft)}.ch-msg-status.acked{color:var(--ok);border-color:var(--ok-mid);background:var(--ok-soft)}.ch-msg-status.failed{color:var(--t3);border-color:var(--b2);background:rgba(255,255,255,.035)}.ch-retry-btn{color:var(--t2);text-decoration:none;border-bottom:1px solid var(--b2);margin-left:4px}.ch-workflow-line{max-width:980px;margin:8px auto 8px 46px;color:rgba(164,165,178,.72);font:600 11px var(--fm);letter-spacing:.02em}.ch-workflow-line::before{background:var(--t3);box-shadow:none}.chat-empty{border:1px solid var(--b1);border-radius:16px;padding:28px;background:rgba(8,8,23,.42);backdrop-filter:blur(12px)}
@keyframes chat-glass-drop{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:760px){.chat-topbar{margin:10px 10px 0;height:64px}.chat-input-inner::before{display:none}.chat-thread{max-width:100%}.ch-message{max-width:88%}}
@media (prefers-reduced-motion: reduce){.chat-shell::before,.ch-row{animation-duration:0.001ms!important;animation-iteration-count:1!important}}

</style>

<div class="chat-shell">
  <header class="chat-topbar">
    <div class="chat-peer">
      <div id="ch-header-avatar" class="chat-peer-avatar"></div>
      <div class="min-w-0">
        <div class="chat-peer-title" id="ch-title">选择 Agent 开始对话</div>
        <div class="chat-peer-meta" id="ch-header-meta">
          <span class="meta-status" id="ch-meta-status">未选择</span>
          <span class="meta-sep"></span>
          <span id="ch-meta-sub">选择后查看模型与状态</span>
        </div>
      </div>
    </div>
    <div class="chat-top-actions">
      <span id="ch-ws-status" class="ch-ws-pill">
        <span class="ws-dot"></span>
        <span class="ws-label">连接中</span>
      </span>
      <button id="ch-close" class="chat-close" aria-label="关闭">×</button>
    </div>
  </header>

  <div class="ch-command-island" id="ch-command-island" data-state="idle"><i></i><strong id="ch-command-title">ROUTE IDLE</strong><span id="ch-command-meta">select target to arm the vessel bus</span></div>
  <div class="ch-route-pulse" id="ch-route-pulse" aria-hidden="true"><span></span></div>
  <aside class="ch-sidecar ch-target" id="ch-target-bay"><div class="ch-bay-kicker">TARGET BAY</div><strong>No target selected</strong><span>Waiting for Agent link</span><div class="ch-bay-grid"><i>STATUS</i><b>STANDBY</b><i>ROUTE</i><b>LOCAL</b></div></aside>
  <aside class="ch-sidecar ch-evidence" id="ch-evidence-bay" data-state="idle"><div class="ch-bay-kicker">EVIDENCE BAY</div><strong id="ch-evidence-summary">WAITING FOR ROUTE</strong><span>Gateway receipt stream</span><div class="ch-bay-grid"><i>EVENT</i><b id="ch-ev-event">-</b><i>ROUTE</i><b id="ch-ev-route">-</b><i>LINK</i><b id="ch-ev-connected">-</b><i>DELIVERED</i><b id="ch-ev-delivered">-</b></div></aside>

  <div class="chat-scroll" id="ch-messages">
    <div class="chat-thread" id="ch-thread">
      <div class="chat-empty">
        <div class="chat-empty-title">请选择一个 Agent</div>
        <div>进入对话后，消息会在这里显示。</div>
      </div>
    </div>
  </div>

  <div id="ch-new-msg-banner">有新消息</div>

  <div id="ch-input-area" class="chat-input-wrap" style="display:none">
    <div class="chat-input-inner">
      <textarea id="ch-input" rows="1" placeholder="发送消息"></textarea>
      <button id="ch-send" class="chat-send" aria-label="发送">↑</button>
    </div>
  </div>
</div>
`;e.innerHTML=w,At(),Et();const L=document.getElementById("ch-messages"),T=document.getElementById("ch-thread"),x=document.getElementById("ch-input"),$=document.getElementById("ch-send"),K=document.getElementById("ch-title"),Z=document.getElementById("ch-header-avatar"),ue=document.getElementById("ch-header-meta"),Y=document.getElementById("ch-input-area"),X=document.getElementById("ch-close"),W=document.getElementById("ch-new-msg-banner"),le=document.getElementById("ch-target-bay"),me=document.getElementById("ch-evidence-bay"),Se=document.getElementById("ch-command-island"),Te=document.getElementById("ch-command-title"),Me=document.getElementById("ch-command-meta"),ce=document.getElementById("ch-route-pulse"),A=document.getElementById("ch-evidence-summary"),Ie=document.getElementById("ch-ev-event"),Le=document.getElementById("ch-ev-route"),N=document.getElementById("ch-ev-connected"),he=document.getElementById("ch-ev-delivered");function $e(r="idle",d={}){const f=d.route||g?.app_id||g?.consumer_id||"gateway/local",m=d.event_id?`event ${d.event_id}`:"no event yet",h=r==="sending"||r==="retrying"?"routing":r==="hard-fail"?"offline":r==="idle"?"idle":"ready";Se&&(Se.dataset.state=h),ce&&(ce.dataset.state=h,(r==="accepted"||r==="delivered"||r==="acked")&&(ce.classList.remove("is-firing"),ce.offsetWidth,ce.classList.add("is-firing"))),me&&(me.dataset.state=h),Te&&(Te.textContent=r==="sending"?"ROUTE FIRING":r==="retrying"?"ROUTE RETRY":r==="accepted"?"GATEWAY LOCKED":r==="acked"?"AGENT RETURN":r==="delivered"?"DELIVERY CONFIRMED":r==="soft-fail"?"AUTO RECOVERY":r==="hard-fail"?"GATEWAY BREAK":"ROUTE IDLE"),Me&&(Me.textContent=`${f} / ${m}`),document?.body?.dataset&&(document.body.dataset.obSignal=h==="routing"?"routing":h==="offline"?"offline":"ready")}function xe(r={},d="idle"){$e(d,r),A&&(A.textContent=d==="idle"?"WAITING FOR ROUTE":`STATUS ${d}`),Ie&&(Ie.textContent=r.event_id?String(r.event_id):"-"),Le&&(Le.textContent=r.route?String(r.route):"-"),N&&(N.textContent=typeof r.target_connected=="boolean"?String(r.target_connected):"-"),he&&(he.textContent=typeof r.delivered_to_connections=="number"?String(r.delivered_to_connections):"-")}function Ce(r=null){if(!le)return;if(!r){le.dataset.state="idle",le.innerHTML='<div class="ch-bay-kicker">TARGET BAY</div><strong>No target selected</strong><span>Waiting for Agent link</span><div class="ch-bay-grid"><i>STATUS</i><b>STANDBY</b><i>ROUTE</i><b>LOCAL</b></div>';return}const d=F(r.name||r.id||"Agent"),f=F(r.status||"unknown"),m=F(r.role||r.type||r.agent_type||"agent"),h=F(r.app_id||r.consumer_id||String(r.id||"local").slice(-8));le.innerHTML=`<div class="ch-bay-kicker">TARGET BAY</div><strong>${d}</strong><span>${m}</span><div class="ch-bay-grid"><i>STATUS</i><b>${f}</b><i>ROUTE</i><b>${h}</b><i>THREAD</i><b>LIVE</b></div>`,le.dataset.state=f==="offline"?"offline":"ready"}function re(r){r?L.scrollTo({top:L.scrollHeight,behavior:"smooth"}):L.scrollTop=L.scrollHeight,p=!1,u=0,o()}function qe(){p=L.scrollHeight-L.scrollTop-L.clientHeight>80,p||(u=0,o())}function n(){W.classList.add("visible"),u++,W.textContent=`${u} 条新消息`}function o(){W.classList.remove("visible"),u=0}function s(r){const d=g||{};return r||d.id||d.name||""}function c(){const r=g||{};return r.app_id||r.consumer_id||""}function b(r){return!r||!g?!0:[g.id,g.name,g.app_id,g.consumer_id].filter(Boolean).includes(r)}function k(r){return r?r.direction==="received"?r.from_agent_id||r.from_agent||r.from||"":r.target_agent_id||r.to_agent||"":""}function E(r){const d=k(r);return!d||b(d)}function I(){l||!g?.id||(l=`backend_${g.id}`,ne.set(l,Oe))}L.addEventListener("scroll",qe),W.addEventListener("click",()=>re(!0)),x.addEventListener("input",()=>{x.style.height="auto",x.style.height=Math.min(x.scrollHeight,120)+"px"});function R(r,d,f,m,h={}){const v=r==="user",B=d||(v?"你":"Agent"),ve=B.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||B.slice(0,2),Ue=oa(B),Be=document.createElement("div");Be.className=`ch-msg-row ch-row ${v?"user":"agent"} msg-in${h.consecutive?" compact":""}`;const zt=!v&&!h.consecutive?`<div class="ch-avatar" style="background:${Ue}"><span>${F(ve)}</span></div>`:"",Nt=h.consecutive?"":`
      <div class="ch-meta">
        <span class="ch-name">${F(B)}</span>
        <time>${sa(m)}</time>
      </div>`,Dt=v?F(f):ra(f);let Re="";if(v&&h.status){const ye=h.msgId?`id="status-${h.msgId}"`:"";h.status==="sending"?Re=`<div><span ${ye} class="ch-msg-status sending">发送中</span></div>`:h.status==="delivered"?Re=`<div><span ${ye} class="ch-msg-status delivered">已送达</span></div>`:h.status==="failed"&&(Re=`<div><span ${ye} class="ch-msg-status failed">发送失败<span class="ch-retry-btn" data-msg-id="${h.msgId||""}">重发</span></span></div>`)}return Be.innerHTML=`${zt}<div class="ch-message">${Nt}<div class="ch-bubble">${Dt}</div>${Re}</div>`,h.status==="failed"&&h.msgId&&Be.querySelector(".ch-retry-btn")?.addEventListener("click",ye=>{ye.stopPropagation(),de(h.msgId,h.rawText||f)}),Be}function C(r,d={}){i.push({role:"user",text:r,time:Date.now(),_msgId:d.msgId}),te();const f=R("user","你",r,Date.now(),{consecutive:!1,status:d.status||"delivered",msgId:d.msgId,rawText:r});return T.appendChild(f),p?n():re(!1),f}function D(r,d={}){const f=d.name||g?.name||"Agent",m=d.time||Date.now(),h=d.consecutive!==void 0?d.consecutive:y===l;i.push({role:"agent",text:r,name:f,time:m}),te(),z();const v=R("agent",f,r,m,{consecutive:h});return T.appendChild(v),y=l,p?n():re(!1),v}function G(r){te(),z();const d=g?.name||"Agent",f=d.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||d.slice(0,2),m=ut(d),h=document.createElement("div");h.className="ch-row agent msg-in",h.id="ch-typing-indicator",h.innerHTML=`
      <div class="ch-avatar" style="background:${m}"><span>${F(f)}</span></div>
      <div class="ch-message">
        <div class="ch-bubble"><div class="ch-typing-dots"><span></span><span></span><span></span></div></div>
      </div>`,T.appendChild(h),p||re(!1)}function ee(r){if(!r)return;te(),z();const d=document.createElement("div");d.className="ch-workflow-line",d.textContent=String(r),T.appendChild(d),p||re(!1)}function z(){const r=document.getElementById("ch-typing-indicator");r&&r.remove()}function O(r){const d=Number(r?.message_id||0),f=_.get(d);if(!f){setTimeout(()=>U(),100);return}ie(f,r.status||"accepted",r||{})}function Q(r){r?.text&&ee(r.text)}function V(r){if(!r?.id||r.direction!=="sent"||!E(r))return;const d=Number(r.id);let f=_.get(d);!f&&!M.has(d)&&(I(),f=`backend_${d}`,_.set(d,f),M.add(d),C(r.text||r.content||"",{msgId:f,status:"sending"})),f&&ie(f,r.status||"accepted",r)}async function U(){if(!(!H||typeof H.fetchChatMessages!="function"))try{const r=await H.fetchChatMessages(),d=Array.isArray(r?.messages)?r.messages:[];for(const f of d){const m=kt(f);!m||!m.id||(m.direction==="sent"?V(m):Oe(m))}}catch(r){console.warn("[CHAT] fetch backend messages failed",r)}}function te(){const r=T.querySelector(".chat-empty");r&&r.remove()}function de(r,d){const f=document.getElementById(`status-${r}`);if(f){const m=f.closest(".ch-msg-row");m&&m.remove()}i=i.filter(m=>!(m.role==="user"&&m._msgId===r)),pe(d,s(g?.id))}async function pe(r,d){if(!d)return;const f="m_"+Date.now()+"_"+Math.random().toString(36).slice(2,6);C(r,{msgId:f,status:"sending"}),x.value="",x.style.height="auto",$.***REMOVED***d=!0,await Xe()&&G();try{const h=l||"conv_"+Date.now();l||(l=h),ne.set(h,B=>{Oe(B)}),pt(h),await na()||console.warn("[CHAT] Gateway receive WS is not confirmed connected; sending anyway",{convId:h});let v=await H.gatewaySend({from:st||"omima-cockpit",target_agent_id:d,text:r,conv_id:h});if(!dt(v)){const B=c();B&&B!==d&&(ie(f,"retrying",v||{}),v=await H.gatewaySend({from:st||"omima-cockpit",target_agent_id:B,text:r,conv_id:h}))}if(!dt(v))throw new Error(`Gateway delivery failed: ${JSON.stringify(v)}`);if(v?.event_id)try{localStorage.setItem("OMIMA_CHAT_LAST_SENT_EVENT_ID",String(v.event_id))}catch{}v?.message_id&&_.set(Number(v.message_id),f),ie(f,v?.status||"accepted",v||{}),setTimeout(()=>U(),800),setTimeout(()=>U(),2500),setTimeout(()=>U(),7e3)}catch(h){console.error("[CHAT] send failed:",h),ie(f,"failed"),z()}finally{$.***REMOVED***d=!1}}function ie(r,d,f={}){const m=document.getElementById(`status-${r}`);if(!m)return;m.className=`ch-msg-status ${d}`;const h=[];f.event_id&&h.push(`event ${f.event_id}`),f.route&&h.push(`route ${f.route}`),typeof f.target_connected=="boolean"&&h.push(`connected ${f.target_connected}`),typeof f.delivered_to_connections=="number"&&h.push(`delivered ${f.delivered_to_connections}`),m.title=h.join(" / "),xe(f,d);const v=()=>{if(m.querySelector(".ch-telemetry")?.remove(),!h.length)return;const B=document.createElement("span");B.className="ch-telemetry",B.innerHTML=h.map(ve=>`<span>${F(ve)}</span>`).join(""),m.appendChild(B)};if(d==="sending")m.textContent="正在路由",v();else if(d==="retrying")m.textContent="Route retrying",v();else if(d==="accepted")m.textContent="Gateway 已接收",v();else if(d==="acked")m.textContent="Agent 已回执",v(),z();else if(d==="delivered")m.textContent="已送达",v();else if(d==="failed"){const ve=m.closest(".ch-msg-row")?.querySelector(".ch-bubble")?.textContent||"";m.innerHTML=`发送失败 <span class="ch-retry-btn" data-msg-id="${r}">重试</span>`,m.querySelector(".ch-retry-btn")?.addEventListener("click",Ue=>{Ue.stopPropagation(),de(r,ve)})}}function Oe(r){if(r.id&&M.has(Number(r.id))||!E(r))return;r.conv_id||I();const d=r.conv_id||l||"";if(d!==l){const m=be.get(d)||[];m.push(r),be.set(d,m),console.warn("[CHAT] queued event for inactive conversation",{convId:d,activeConvId:l});return}if(z(),r.direction==="sent")return;r.id&&M.add(Number(r.id));const f=y===l;D(r.text||r.content||"",{name:r.from_agent_id||r.from||"Agent",time:r.ts||r.timestamp||Date.now(),consecutive:f})}x.addEventListener("keydown",r=>{if(r.key==="Enter"&&!r.shiftKey){r.preventDefault();const d=x.value.trim();d&&g&&pe(d,s(g.id))}}),$.addEventListener("click",()=>{const r=x.value.trim();r&&g&&pe(r,s(g.id))}),We.add(V),Ve.add(O),Ke.add(Q);function Ge(r){try{if(!r)return;const d="omima_chat_v2_"+r;localStorage.setItem(d,JSON.stringify({convId:l,history:i,lastAgentConvId:y}))}catch{}}function Rt(r){try{const d="omima_chat_v2_"+r,f=localStorage.getItem(d);if(!f)return;const m=JSON.parse(f);if(l=m.convId||null,i=m.history||[],y=m.lastAgentConvId||null,l&&(ne.set(l,Oe),pt(l)),i.length>0){T.innerHTML="";let h=null;for(const v of i)if(v.role==="user"){const B=R("user","你",v.text,v.time,{status:"delivered",msgId:v._msgId,rawText:v.text});T.appendChild(B)}else if(v.role==="agent"){const B=R("agent",v.name||"Agent",v.text,v.time,{consecutive:h===l});T.appendChild(B),h=l}}L.scrollTop=L.scrollHeight,p=!1,u=0,o()}catch{}}return{selectAgent(r){g&&g.id&&Ge(g.id),g=r,l=null,y=null;const d=r.name||r.id,f=d.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||d.slice(0,2),m=ut(d);if(Z&&(Z.style.display="flex",Z.style.background=m,Z.textContent=f),K.textContent=d||"RADIO",ue){const h=r.role||r.type||"",v=String(r.id||"").slice(-8);ue.textContent=`${h||"agent"} / route:${r.app_id||r.consumer_id||v||"local"} / task-thread:live`}Y.style.display="block",x.placeholder="发送消息",Ce(r),xe({},"idle"),T.innerHTML=`<div class="chat-empty command-empty"><div class="chat-empty-title">${F(d)}</div><div>中央通信主屏待命。消息、Gateway 回执和恢复动作会进入这条通信轨道。</div><div class="command-empty-grid"><span>LISTENING</span><span>ROUTE IDLE</span><span>EVIDENCE READY</span></div></div>`,Rt(r.id),U(),x.focus(),new URLSearchParams(location.search).get("design")==="v2"&&!window.__OB_V21_DEMO_SENT&&(window.__OB_V21_DEMO_SENT=!0,setTimeout(()=>pe("Launch V2.1 command-vessel check",s(r.id)),900))},clearAgent(){g&&g.id&&Ge(g.id),g=null,l=null,y=null,Z&&(Z.style.display="none",Z.style.background="",Z.textContent=""),K.textContent="选择 Agent 开始对话",ue&&(ue.textContent=""),Ce(null),xe({},"idle"),Y.style.display="none"},sendMessage(r,d){if(!d&&g&&(d=s(g.id)),!!d)return pe(r,d)},onClose(r){g&&g.id&&Ge(g.id),X.addEventListener("click",()=>{l&&ne.delete(l),We.delete(V),Ve.delete(O),Ke.delete(Q),typeof r=="function"&&r()})}}}const Tt=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\r
  <defs>\r
    <linearGradient id="g5" x1="0" y1="0" x2="1" y2="1">\r
      <stop offset="0%" stop-color="#ec4899"/>\r
      <stop offset="50%" stop-color="#8b5cf6"/>\r
      <stop offset="100%" stop-color="#3b82f6"/>\r
    </linearGradient>\r
    <linearGradient id="g5r" x1="1" y1="1" x2="0" y2="0">\r
      <stop offset="0%" stop-color="#3b82f6"/>\r
      <stop offset="50%" stop-color="#8b5cf6"/>\r
      <stop offset="100%" stop-color="#ec4899"/>\r
    </linearGradient>\r
    <filter id="shadow5">\r
      <feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#8b5cf6" flood-opacity="0.4"/>\r
    </filter>\r
  </defs>\r
\r
  <style>\r
    @keyframes pulse {\r
      0%,100% { opacity:0.4; r:190 }\r
      50% { opacity:0.7; r:198 }\r
    }\r
    @keyframes spin {\r
      0% { transform:rotate(0deg); transform-origin:256px 256px }\r
      100% { transform:rotate(360deg); transform-origin:256px 256px }\r
    }\r
    @keyframes spin-reverse {\r
      0% { transform:rotate(360deg); transform-origin:256px 256px }\r
      100% { transform:rotate(0deg); transform-origin:256px 256px }\r
    }\r
    @keyframes orb-breathe {\r
      0%,100% { r:55 }\r
      50% { r:62 }\r
    }\r
    @keyframes highlight {\r
      0%,100% { opacity:0.2; cx:236; cy:238 }\r
      50% { opacity:0.4; cx:240; cy:235 }\r
    }\r
    @keyframes float1 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(4px,-6px) }\r
      50% { transform:translate(8px,0) }\r
      75% { transform:translate(2px,4px) }\r
    }\r
    @keyframes float2 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(-6px,-4px) }\r
      50% { transform:translate(-8px,2px) }\r
      75% { transform:translate(-2px,6px) }\r
    }\r
    @keyframes float3 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(6px,4px) }\r
      50% { transform:translate(4px,-6px) }\r
      75% { transform:translate(-2px,-2px) }\r
    }\r
    @keyframes float4 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(-4px,6px) }\r
      50% { transform:translate(-6px,-2px) }\r
      75% { transform:translate(4px,-4px) }\r
    }\r
    @keyframes path-dash {\r
      0% { stroke-dashoffset:120 }\r
      100% { stroke-dashoffset:0 }\r
    }\r
    .ring-outer { animation: pulse 3s ease-in-out infinite; }\r
    .ring-mid   { animation: spin 12s linear infinite; }\r
    .ring-mid2  { animation: spin-reverse 8s linear infinite; }\r
    .orb        { animation: orb-breathe 2s ease-in-out infinite; }\r
    .hl         { animation: highlight 2s ease-in-out infinite; }\r
    .n1 { animation: float1 4s ease-in-out infinite; }\r
    .n2 { animation: float2 3.5s ease-in-out infinite; }\r
    .n3 { animation: float3 4.5s ease-in-out infinite; }\r
    .n4 { animation: float4 3.8s ease-in-out infinite; }\r
    .arc { stroke-dasharray:120; animation: path-dash 3s linear infinite; }\r
  </style>\r
\r
  <!-- Outer ring -->\r
  <circle cx="256" cy="256" r="190" fill="#1e1b4b" stroke="url(#g5)" stroke-width="12" filter="url(#shadow5)" class="ring-outer"/>\r
  <!-- Inner gradient rings -->\r
  <circle cx="256" cy="256" r="130" fill="none" stroke="url(#g5)" stroke-width="24" opacity="0.5" class="ring-mid"/>\r
  <circle cx="256" cy="256" r="160" fill="none" stroke="url(#g5r)" stroke-width="3" opacity="0.3" stroke-dasharray="30 20" class="ring-mid2"/>\r
  <!-- Center orb -->\r
  <circle cx="256" cy="256" r="55" fill="url(#g5)" class="orb"/>\r
  <circle cx="236" cy="238" r="16" fill="#fff" opacity="0.3" class="hl"/>\r
  <!-- Floating nodes -->\r
  <g class="n1"><circle cx="386" cy="156" r="20" fill="#ec4899" opacity="0.8"/></g>\r
  <g class="n2"><circle cx="126" cy="156" r="20" fill="#3b82f6" opacity="0.8"/></g>\r
  <g class="n3"><circle cx="386" cy="356" r="20" fill="#8b5cf6" opacity="0.8"/></g>\r
  <g class="n4"><circle cx="126" cy="356" r="20" fill="#ec4899" opacity="0.6"/></g>\r
  <!-- Arcs with dash animation -->\r
  <path d="M366,176 Q316,140 256,236" fill="none" stroke="url(#g5)" stroke-width="4" opacity="0.4" class="arc"/>\r
  <path d="M146,176 Q196,140 256,236" fill="none" stroke="url(#g5r)" stroke-width="4" opacity="0.4" class="arc" style="animation-delay:0.5s"/>\r
  <path d="M366,336 Q316,372 256,276" fill="none" stroke="url(#g5)" stroke-width="4" opacity="0.4" class="arc" style="animation-delay:1s"/>\r
  <path d="M146,336 Q196,372 256,276" fill="none" stroke="url(#g5r)" stroke-width="4" opacity="0.4" class="arc" style="animation-delay:1.5s"/>\r
</svg>\r
`;function ht(e,{onSuccess:t,login:a}){e.innerHTML=`
<style>
.login-shell{height:100%;position:relative;display:grid;grid-template-columns:minmax(280px,.9fr) minmax(360px,520px);align-items:center;gap:clamp(24px,5vw,86px);padding:clamp(28px,6vw,86px);overflow:hidden;background:linear-gradient(90deg,rgba(3,4,10,.86),rgba(8,8,18,.48) 34%,rgba(8,8,18,.20) 66%,rgba(3,4,10,.82)),url('/cockpit-map-no-seat.png') center/cover no-repeat;color:var(--t1);font-family:var(--fs)}
.login-shell::before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(90deg,rgba(205,211,255,.035) 0 1px,transparent 1px 76px),repeating-linear-gradient(0deg,rgba(205,211,255,.025) 0 1px,transparent 1px 42px),linear-gradient(115deg,rgba(255,255,255,.06),transparent 24%,rgba(100,212,198,.045) 68%,transparent);mask-image:radial-gradient(ellipse 74% 62% at 58% 54%,#000 18%,transparent 82%);opacity:.50}
.login-shell::after{content:"";position:absolute;left:6%;right:6%;bottom:9%;height:1px;pointer-events:none;background:linear-gradient(90deg,transparent,rgba(100,212,198,.30),rgba(146,120,242,.22),transparent);box-shadow:0 0 38px rgba(100,212,198,.10);animation:login-route 4.8s var(--ease) infinite}
.login-copy{position:relative;z-index:1;max-width:560px;padding-bottom:9vh}.login-kicker{color:var(--vessel-cyan);font:900 11px var(--fm);letter-spacing:.18em;text-transform:uppercase;margin-bottom:18px}.login-headline{font-family:var(--fd);font-size:clamp(34px,5vw,68px);font-weight:820;line-height:.95;letter-spacing:-.055em;color:var(--t1);max-width:9ch}.login-desc{margin-top:18px;max-width:46ch;color:rgba(205,211,255,.70);font:600 14px/1.75 var(--fs)}.login-rail{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:26px;max-width:440px}.login-rail span{height:30px;display:grid;place-items:center;border:1px solid rgba(205,211,255,.11);border-radius:999px;background:rgba(255,255,255,.026);color:rgba(205,211,255,.68);font:850 9px var(--fm);letter-spacing:.12em}
.login-card{position:relative;z-index:1;width:100%;max-width:calc(100vw - 32px);border:1px solid rgba(205,211,255,.14);border-radius:30px;background:linear-gradient(145deg,rgba(14,14,32,.66),rgba(6,7,16,.40));padding:34px 32px 30px;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 32px 96px rgba(0,0,0,.36);backdrop-filter:blur(22px) saturate(1.16);-webkit-backdrop-filter:blur(22px) saturate(1.16);overflow:hidden}.login-card::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,rgba(255,255,255,.09),transparent 34%,rgba(146,120,242,.08)),linear-gradient(90deg,rgba(100,212,198,.11),transparent 28%,rgba(146,120,242,.12));mix-blend-mode:screen;opacity:.42}.login-card>*{position:relative;z-index:1}
.login-brand{display:flex;align-items:center;gap:10px;margin-bottom:24px}.login-logo{width:28px;height:28px;display:flex;align-items:center}.login-logo svg{width:28px;height:28px}.login-title{font-family:var(--fd);font-size:18px;font-weight:750;color:var(--t1);letter-spacing:-.01em}.login-tag{font:600 10px var(--fm);color:var(--t3);letter-spacing:.06em;text-transform:uppercase}.login-field{margin-bottom:16px}.login-label{display:block;font:650 11px var(--fs);color:var(--t2);margin-bottom:6px}.login-input{width:100%;height:42px;padding:0 14px;border-radius:14px;border:1px solid rgba(205,211,255,.13);background:rgba(5,5,10,.56);color:var(--t1);font:650 13px var(--fs);outline:none;transition:border-color var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}.login-input::placeholder{color:var(--t3)}.login-input:focus-visible{border-color:var(--ac);box-shadow:0 0 0 3px var(--ac-soft);outline-offset:0;background:rgba(5,5,10,.70)}
.login-error{padding:10px 14px;border-radius:var(--r-sm);font:600 11px var(--fs);margin-bottom:16px;display:none}.login-error.is-err{display:block;background:var(--err-soft);border:1px solid var(--err-soft);color:var(--err)}.login-error.is-cooldown{display:block;background:var(--warn-soft);border:1px solid var(--warn-soft);color:var(--warn)}.login-actions{display:flex;justify-content:flex-end}.login-btn{height:38px;padding:0 20px;border-radius:14px;border:1px solid var(--ac-mid);background:var(--ac-soft);color:var(--ac-bright);font:700 13px var(--fs);cursor:pointer;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}.login-btn:hover{background:var(--ac-mid);color:var(--t1)}.login-btn:active{transform:translateY(1px)}.login-btn[***REMOVED***d]{opacity:.4;pointer-events:none}.login-spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:login-spin .7s linear infinite;display:inline-block;vertical-align:middle;margin-right:6px}@keyframes login-spin{to{transform:rotate(360deg)}}@keyframes login-route{0%,100%{transform:translateX(-1.5%);opacity:.34}50%{transform:translateX(1.8%);opacity:.82}}@media(prefers-reduced-motion:reduce){.login-spin,.login-shell::after{animation-duration:.001ms!important;animation-iteration-count:1!important}}@media(max-width:860px){.login-shell{grid-template-columns:1fr;padding:28px}.login-copy{padding-bottom:0}.login-headline{font-size:36px}.login-rail{grid-template-columns:1fr}.login-shell::after{display:none}}
</style>
<div class="login-shell">
  <section class="login-copy" aria-hidden="true">
    <div class="login-kicker">ACCESS AIRLOCK</div>
    <div class="login-headline">Command vessel handoff</div>
    <p class="login-desc">&#x8FDB;&#x5165; OB &#x63A7;&#x5236;&#x8231;&#x524D;&#x5148;&#x9501;&#x5B9A;&#x64CD;&#x4F5C;&#x5458;&#x8EAB;&#x4EFD;&#x3002;&#x8BA4;&#x8BC1;&#x901A;&#x8FC7;&#x540E;&#xFF0C;Agent &#x901A;&#x4FE1;&#x3001;Gateway &#x56DE;&#x6267;&#x548C;&#x4E8B;&#x4EF6;&#x590D;&#x76D8;&#x4F1A;&#x63A5;&#x5165;&#x540C;&#x4E00;&#x6761;&#x8230;&#x5185;&#x94FE;&#x8DEF;&#x3002;</p>
    <div class="login-rail"><span>AUTH LINK</span><span>ROUTE SAFE</span><span>EVIDENCE LOCK</span></div>
  </section>
  <form class="login-card" id="login-form" autocomplete="off">
    <div class="login-brand">
      <span class="login-logo">${Tt}</span>
      <div>
        <div class="login-title">掌斡</div>
        <div class="login-tag">omima中台 · 操作员登录</div>
      </div>
    </div>
    <div id="login-error" class="login-error"></div>
    <div class="login-field">
      <label class="login-label" for="login-pwd">操作密码</label>
      <input class="login-input" id="login-pwd" type="password" placeholder="输入 OB 操作员密码" autocomplete="current-password" />
    </div>
    <div class="login-actions">
      <button class="login-btn" id="login-submit" type="submit">登入控制台</button>
    </div>
  </form>
</div>`;const i=e.querySelector("#login-form"),l=e.querySelector("#login-pwd"),p=e.querySelector("#login-submit"),u=e.querySelector("#login-error");function g(y,_){u.textContent=y,u.className=`login-error is-${_}`}i.addEventListener("submit",async y=>{y.preventDefault();const _=l.value.trim();if(!_){g("请输入密码","err");return}p.***REMOVED***d=!0,p.innerHTML='<span class="login-spin"></span>验证中',u.className="login-error";try{const M=await a(_);if(M.ok){u.className="login-error",typeof t=="function"&&t();return}M.status===401?g("密码错误","err"):M.status===429?g("尝试次数过多，请等待 60 秒后再试","cooldown"):g(M.error||`服务器错误 (${M.status})`,"err")}catch{g("无法连接到 OB 后端","err")}finally{p.***REMOVED***d=!1,p.textContent="登入控制台"}}),requestAnimationFrame(()=>l.focus())}const ca="modulepreload",da=function(e,t){return new URL(e,t).href},bt={},Ye=function(t,a,i){let l=Promise.resolve();if(a&&a.length>0){const u=document.getElementsByTagName("link"),g=document.querySelector("meta[property=csp-nonce]"),y=g?.nonce||g?.getAttribute("nonce");l=Promise.allSettled(a.map(_=>{if(_=da(_,i),_ in bt)return;bt[_]=!0;const M=_.endsWith(".css"),w=M?'[rel="stylesheet"]':"";if(!!i)for(let x=u.length-1;x>=0;x--){const $=u[x];if($.href===_&&(!M||$.rel==="stylesheet"))return}else if(document.querySelector(`link[href="${_}"]${w}`))return;const T=document.createElement("link");if(T.rel=M?"stylesheet":ca,M||(T.as="script"),T.crossOrigin="",T.href=_,y&&T.setAttribute("nonce",y),document.head.appendChild(T),M)return new Promise((x,$)=>{T.addEventListener("load",x),T.addEventListener("error",()=>$(new Error(`Unable to preload CSS for ${_}`)))})}))}function p(u){const g=new Event("vite:preloadError",{cancelable:!0});if(g.payload=u,window.dispatchEvent(g),!g.defaultPrevented)throw u}return l.then(u=>{for(const g of u||[])g.status==="rejected"&&p(g.reason);return t().catch(p)})};async function pa(){try{await Ye(()=>import("./core-DhEqZVGG.js"),[],import.meta.url);const{createTauriTransport:e}=await Ye(async()=>{const{createTauriTransport:t}=await import("./tauri-0y6qFUJ2.js");return{createTauriTransport:t}},__vite__mapDeps([0,1]),import.meta.url);return e()}catch{const{createHttpTransport:e}=await Ye(async()=>{const{createHttpTransport:t}=await import("./http-DIwJLN7S.js");return{createHttpTransport:t}},[],import.meta.url);return e()}}const Mt="omima_ios_pwa_hint_dismissed_v1";function ga(){if(typeof navigator>"u")return!1;const e=navigator.userAgent||"";return!!(/iPad|iPhone|iPod/.test(e)||e.includes("Mac")&&navigator.maxTouchPoints>1)}function fa(){if(typeof window>"u")return!1;if(navigator.standalone===!0)return!0;try{return window.matchMedia("(display-mode: standalone)").matches}catch{return!1}}function ua(){try{return sessionStorage.getItem(Mt)==="1"}catch{return!1}}function ha(){try{sessionStorage.setItem(Mt,"1")}catch{}}function ba(e){if(!ga()||!fa()||e&&e.kind==="tauri"||ua())return;const t=document.createElement("div");t.className="ios-pwa-hint",t.setAttribute("role","status"),t.innerHTML=`
    <style>
      .ios-pwa-hint {
        position: fixed; left: 12px; right: 12px; bottom: 12px; z-index: 9999;
        background: rgba(8,8,23,.94); color: var(--t1, #dfecf3);
        border: 1px solid rgba(232,195,106,.55);
        border-radius: 12px; padding: 10px 14px;
        display: flex; gap: 10px; align-items: center;
        font: 600 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 12px 32px rgba(0,0,0,.45);
        backdrop-filter: blur(6px);
      }
      .ios-pwa-hint .dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #e8c36a; flex-shrink: 0;
        box-shadow: 0 0 8px rgba(232,195,106,.55);
      }
      .ios-pwa-hint .body { flex: 1; min-width: 0; }
      .ios-pwa-hint .title { font-size: 12px; font-weight: 700; color: #e8c36a; margin-bottom: 2px; }
      .ios-pwa-hint .msg { font-size: 11px; color: #b8c5cd; }
      .ios-pwa-hint button {
        flex-shrink: 0; background: transparent; border: 1px solid rgba(255,255,255,.18);
        color: #b8c5cd; font: 600 11px inherit; padding: 4px 10px;
        border-radius: 6px; cursor: pointer;
      }
    </style>
    <span class="dot" aria-hidden="true"></span>
    <div class="body">
      <div class="title">iOS PWA 后台限制</div>
      <div class="msg">切到后台后约 30 秒会冻结进程，Agent 推送的消息会丢失。保持掌斡前台运行，或使用桌面 Tauri 版。</div>
    </div>
    <button type="button" aria-label="关闭提示">知道了</button>
  `,t.querySelector("button").addEventListener("click",()=>{ha(),t.remove()}),document.body.appendChild(t)}window.__OB_BOOT_STAGE="main-loaded";const oe=document.getElementById("app");let S=null,P=null,Ae=null,j=null,q=null,ze=null,Ne=null,ke=null,De=null,Ze=null,Qe=null,Je=null;function It(){try{return new URLSearchParams(location.search).get("design")==="v2"}catch{return!1}}function ma(e){return(String(e||"").replace(/[^一-龥a-zA-Z0-9]/g,"").slice(0,2)||String(e||"?").slice(0,2)).toUpperCase()}const xa={C2:"合同与法律事务",R2:"软件研发",R4:"架构设计",R5:"运维部署","scc-jd-ecs":"服务器管理",老何:"架构/服务器"};function Lt(e){const t=String(e?.name||"");return e?.status!=="***REMOVED***d"&&t!=="test-onboard"&&t!=="O4"}function _e(e){return e==="online"||e==="healthy"?"online":e==="busy"||e==="working"||e==="degraded"?"busy":"offline"}async function va(){if(!S)return[];try{const t=(await S.fetchAgents())?.agents;if(Array.isArray(t))return t;if(t&&typeof t=="object")return Object.values(t)}catch(e){console.warn("[main] fetchAgents failed",e),q&&(q.innerHTML='<p class="ob-list-empty">Agent list unavailable / check OB connection</p>')}return[]}async function ya(){if(!S||typeof S.fetchSystemLamp!="function")return null;try{return await S.fetchSystemLamp()}catch{return null}}function $t(e,t=[]){if(!ze||!Ne)return;if(!e){const l=(t||[]).filter(Lt),p=l.filter(g=>_e(g.status)!=="offline").length,u=p>0?"ready":"offline";ze.className="ob-conn-dot"+(p>0?" green":l.length>0?" amber":" red"),Ne.textContent=l.length?`${p} / ${l.length}`:"offline",ke&&(ke.title="OB aggregate lamp unavailable / using agent list fallback"),document.body.dataset.obSignal=u,mt(u,p>0?"COMMAND VESSEL READY":"LINK OFFLINE",l.length?`${p} / ${l.length} agents / fallback scan`:"no visible agents");return}const a=e.state||"red",i=a==="green"?"ready":a==="yellow"?"routing":"offline";if(document.body.dataset.obSignal=i,ze.className=`ob-conn-dot ${a==="green"?"green":a==="yellow"?"amber":"red"}`,Ne.textContent=`${e.ready_agents||0} / ${e.total_agents||0}`,ke){const l=Array.isArray(e.next_actions)?e.next_actions.join(" / "):"";ke.title=[e.label,e.reason,l].filter(Boolean).join(" ? ")}mt(i,i==="ready"?"GATEWAY CARRIER STABLE":i==="routing"?"ROUTE REBUILDING":"VESSEL RECOVERY MODE",`${e.ready_agents||0} / ${e.total_agents||0} agents / ${e.reason||e.label||"lamp sync"}`)}function mt(e,t,a){Ze&&(Ze.dataset.state=e||"offline",Qe&&(Qe.textContent=t||"COMMAND VESSEL READY"),Je&&(Je.textContent=a||"waiting for gateway telemetry"))}function wa(e){if(!q)return;const t=(e||[]).filter(Lt);try{window.__ZHANGWO_AGENTS=t}catch{}if(t.filter(i=>_e(i.status)!=="offline").length,$t(null,t),t.length===0){q.innerHTML='<p class="ob-list-empty">暂无 Agent</p>';return}const a=[...t].sort((i,l)=>{const p=_e(i.status)!=="offline",u=_e(l.status)!=="offline";return p===u?0:p?-1:1});q.innerHTML="";for(const i of a){const l=_e(i.status),p=l!=="offline",u=ma(i.name||""),g=xa[i.name]||i.role||i.type||"",y=document.createElement("div");y.className=`ob-item${p?" can-click":" dim"}${Ae===i.id?" selected":""}`,y.dataset.id=i.id,y.innerHTML=`
      <div class="ob-av-wrap">
        <div class="ob-av${p?" on":" off"}">${u}</div>
        <span class="ob-av-badge ${l}"></span>
      </div>
      <div class="ob-item-info">
        <div class="ob-item-name">${i.name||"未命名"}</div>
        ${g?`<div class="ob-item-role">${g}</div>`:""}
      </div>`,p&&y.addEventListener("click",()=>Ct(i)),q.appendChild(y)}}function ka(){const e=async()=>{try{const[t,a]=await Promise.all([va(),ya()]);wa(t),a&&$t(a,t)}catch(t){console.warn("[main] poll failed",t),q&&(q.innerHTML='<p class="ob-list-empty">OB connection unavailable / retry later</p>')}};e(),setInterval(e,5e3)}function Ct(e){Ae=e.id,q?.querySelectorAll(".ob-item").forEach(t=>t.classList.toggle("selected",t.dataset.id===e.id)),P||(j.innerHTML="",P=la(j),P.onClose(()=>He())),P.selectAgent(e)}function He(){if(Ae=null,P?.clearAgent)try{P.clearAgent()}catch{}P=null,q?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),j&&(j.innerHTML=`
    <div class="ob-welcome">
      <div class="ob-welcome-ico" aria-hidden="true"><span></span><i></i><b></b></div>
      <p class="ob-welcome-text">通信主屏待命</p>
      <p class="ob-welcome-hint">选择左侧 Agent 后，消息、回执和证据流会接入中央航道</p>
      <div class="ob-welcome-status" aria-hidden="true"><span>AGENT BUS</span><span>GATEWAY</span><span>EVIDENCE</span></div>
    </div>`)}function _a(){if(P?.clearAgent)try{P.clearAgent()}catch{}P=null,Ae=null,q?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),j.innerHTML="",j._onBack=He,qt(j,()=>Ot(),S)}function Ot(){if(P?.clearAgent)try{P.clearAgent()}catch{}P=null,Ae=null,q?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),j.innerHTML="",j._onTimelineBack=He,j._onBack=He,Wt(j,S)}function Ea(){oe.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body,#app{height:100%;overflow:hidden}
.ob-shell{display:flex;height:100%;background:radial-gradient(circle at 42% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 48%,var(--bg-1) 100%);color:var(--t1);font-family:var(--fs);-webkit-font-smoothing:antialiased}
.ob-sidebar{width:260px;flex-shrink:0;display:flex;flex-direction:column;background:var(--bg-translucent);border-right:1px solid var(--b1);position:relative}
.ob-brand{height:52px;padding:0 14px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--b1);background:rgba(7,7,14,.72);flex-shrink:0;position:relative;z-index:1}
.ob-logo{width:22px;height:22px;display:flex;align-items:center;flex-shrink:0}.ob-logo svg{width:22px;height:22px}
.ob-brand-name{font-size:14px;font-weight:750;letter-spacing:-.01em;color:var(--t1)}
.ob-brand-tag{font:600 10px var(--fm);color:var(--t2)}
.ob-conn{margin-left:auto;display:flex;align-items:center;gap:4px}
.ob-conn-dot{width:6px;height:6px;border-radius:999px;background:var(--t3);flex-shrink:0}
.ob-conn-dot.green{background:var(--ok);box-shadow:0 0 10px var(--ok-soft)}.ob-conn-dot.amber{background:var(--warn)}.ob-conn-dot.red{background:var(--err)}
.ob-conn-txt{font:600 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;max-width:52px;text-overflow:ellipsis}
.ob-agent-scroll{flex:1;min-height:0;overflow-y:auto;padding:8px;position:relative;z-index:1}
.ob-agent-scroll::-webkit-scrollbar{width:3px}
.ob-agent-scroll::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.ob-list-empty{padding:20px 14px;color:var(--t2);font-size:12px;text-align:center;line-height:1.6}
.ob-item{display:flex;align-items:center;gap:9px;padding:8px 10px;position:relative;transition:background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease);user-select:none;border:1px solid transparent;border-radius:var(--r-md);background:rgba(12,12,22,.24);margin-bottom:6px}
.ob-item.can-click{cursor:pointer}
.ob-item.can-click:hover{background:rgba(24,22,40,.72);border-color:var(--b1)}
.ob-item.selected{background:var(--ac-soft);border-color:var(--ac-mid)}
.ob-item.selected::before{content:'';position:absolute;left:4px;top:9px;bottom:9px;width:3px;background:var(--ac);border-radius:999px}
.ob-av-wrap{position:relative;flex-shrink:0}
.ob-av{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:760;font-size:11px;letter-spacing:.02em;flex-shrink:0;transition:background var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.ob-av.on{background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),inset 0 -1px 0 rgba(0,0,0,.20)}
.ob-av.off{background:rgba(255,255,255,.035);color:var(--t3);box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
.ob-item.selected .ob-av.on{background:var(--ac-mid);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 0 12px var(--ac-soft)}
.ob-av-badge{position:absolute;bottom:-1px;right:-1px;width:9px;height:9px;border-radius:999px;border:2px solid var(--bg-2)}
.ob-av-badge.online{background:var(--ok)}.ob-av-badge.busy{background:var(--warn)}.ob-av-badge.offline{background:var(--t3)}
.ob-item-info{flex:1;min-width:0}
.ob-item-name{font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--t1)}
.ob-item-role{font-size:11px;color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.ob-item.dim .ob-av{opacity:.3}.ob-item.dim .ob-item-name,.ob-item.dim .ob-item-role{color:var(--t3)}
.ob-sidebar-nav{flex-shrink:0;border-top:1px solid var(--b1);padding:8px;position:relative;z-index:1;background:rgba(8,8,23,.70)}
.ob-nav-btn{width:100%;height:34px;padding:0 10px;border-radius:var(--r-md);border:1px solid var(--b1);background:rgba(12,12,22,.42);color:var(--t2);font:650 12px var(--fs);cursor:pointer;display:flex;align-items:center;gap:7px;transition:all var(--dur-fast) var(--ease);margin-top:6px}
.ob-nav-btn:hover{background:var(--ac-soft);border-color:var(--ac-mid);color:var(--t1)}
.ob-main{flex:1;min-width:0;display:flex;flex-direction:column;background:radial-gradient(circle at 52% 34%,var(--ac-soft),transparent 28%)}
.ob-welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:13px;text-align:center;padding:40px}
.ob-welcome-ico{position:relative;width:68px;height:44px;display:grid;place-items:center;margin-bottom:2px;color:var(--ac-text);opacity:.92}
.ob-welcome-ico span{position:absolute;width:52px;height:28px;border:1px solid rgba(100,212,198,.34);border-radius:999px;background:linear-gradient(90deg,rgba(100,212,198,.06),rgba(205,211,255,.045));box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.ob-welcome-ico i{position:absolute;width:7px;height:7px;border-radius:50%;background:var(--vessel-cyan);box-shadow:0 0 16px rgba(100,212,198,.36);animation:ob-breathe 2.8s var(--ease) infinite}
.ob-welcome-ico b{position:absolute;left:7px;right:7px;height:1px;background:linear-gradient(90deg,transparent,rgba(100,212,198,.50),rgba(205,211,255,.34),transparent);transform:skewY(-8deg)}
.ob-welcome-text{font-family:var(--fd);font-size:17px;font-weight:720;color:var(--t1);letter-spacing:-0.015em}
.ob-welcome-hint{max-width:430px;font:600 12px/1.65 var(--fs);color:var(--t2);letter-spacing:0}
.ob-welcome-status{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:6px}
.ob-welcome-status span{height:28px;display:grid;place-items:center;padding:0 12px;border:1px solid rgba(205,211,255,.11);border-radius:999px;color:rgba(164,165,178,.72);background:rgba(255,255,255,.025);font:900 9px var(--fm);letter-spacing:.14em}
.ob-spin{width:20px;height:20px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:ob-spin .7s linear infinite;margin:16px auto}
@keyframes ob-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.ob-spin{animation-duration:1.5s}}

/* OB M1 final: unmanned communication cockpit shell */
.ob-shell{position:relative;overflow:hidden;background:radial-gradient(circle at 42% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 48%,var(--bg-1) 100%)}
.ob-shell::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,5,10,.62),rgba(8,8,18,.44) 30%,rgba(8,8,18,.20) 62%,rgba(5,5,10,.58)),url('/cockpit-map-no-seat.png') center/cover no-repeat;opacity:.72;filter:saturate(.92) contrast(1.06) brightness(1.16);transform:scale(1.02);pointer-events:none}
.ob-shell::after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 62% 12%,rgba(146,120,242,.16),transparent 26%),radial-gradient(circle at 74% 78%,rgba(146,120,242,.10),transparent 32%);pointer-events:none}
.ob-sidebar{background:rgba(12,12,24,.84);border-right:1px solid rgba(196,199,211,.20);z-index:1;backdrop-filter:blur(14px) saturate(1.08);-webkit-backdrop-filter:blur(14px) saturate(1.08);box-shadow:inset -1px 0 0 rgba(255,255,255,.065)}
.ob-brand{height:56px;background:linear-gradient(180deg,rgba(14,13,29,.82),rgba(8,8,23,.58))}
.ob-brand-tag{letter-spacing:.06em;text-transform:uppercase;color:var(--t3)}
.ob-conn{height:24px;padding:0 8px;gap:6px;border:1px solid var(--b1);border-radius:999px;background:rgba(12,12,22,.50)}
.ob-conn-dot{width:7px;height:7px}.ob-conn-dot.green{animation:ob-breathe 2.8s var(--ease) infinite}.ob-conn-txt{max-width:64px;color:var(--t2)}
.ob-item{background:rgba(12,12,22,.36);box-shadow:inset 0 1px 0 rgba(255,255,255,.035)}
.ob-main{position:relative;z-index:1;background:linear-gradient(180deg,rgba(8,8,20,.08),rgba(8,8,20,.24))}
.ob-welcome{animation:ob-panel-settle .36s var(--ease) both}.ob-welcome::before{content:"COMMAND CHANNEL";font:800 10px var(--fm);letter-spacing:.16em;color:var(--ac-text);padding:7px 12px;border:1px solid rgba(100,212,198,.26);border-radius:999px;background:rgba(12,12,22,.44);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
@keyframes ob-panel-settle{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
@keyframes ob-breathe{0%,100%{opacity:.72;transform:scale(.92)}50%{opacity:1;transform:scale(1.08)}}
@media (prefers-reduced-motion: reduce){.ob-welcome,.ob-conn-dot.green{animation-duration:0.001ms!important;animation-iteration-count:1!important}}

</style>
<div class="ob-shell">
  <div class="ob-scene-layer" aria-hidden="true"><div class="ob-depth-grid"></div><div class="ob-signal-field"></div><div class="ob-route-beam"></div><div class="ob-orbit-field"></div><div class="ob-noise-field"></div><div class="ob-wake-curtain"></div></div>
  <div class="ob-vessel-hud" aria-hidden="true"><div class="hud-spine hud-left"></div><div class="hud-spine hud-right"></div><div class="hud-island" id="ob-vessel-state"><i></i><strong id="ob-vessel-title">COMMAND VESSEL READY</strong><span id="ob-vessel-meta">waiting for gateway telemetry</span></div><div class="hud-console"><span>ROUTE BUS</span><span>GATEWAY</span><span>EVIDENCE BAY</span></div></div>
  <div class="ob-quality-dock" id="ob-quality-dock" aria-label="visual quality"><button data-quality="quiet">QUIET</button><button data-quality="standard">STD</button><button data-quality="immersive">IMM</button></div>
  <aside class="ob-sidebar">
    <div class="ob-brand">
      <span class="ob-logo">${Tt}</span>
      <span class="ob-brand-name">掌斡</span>
      <span class="ob-brand-tag">omima中台</span>
      <div class="ob-conn" id="ob-lamp">
        <span class="ob-conn-dot" id="ob-dot"></span>
        <span class="ob-conn-txt" id="ob-conn-txt"></span>
      </div>
    </div>
    <div class="ob-agent-scroll" id="ob-agent-list">
      <div><div class="ob-spin"></div></div>
    </div>
    <div class="ob-sidebar-nav">
      <button class="ob-nav-btn" id="ob-btn-dash">运行看板</button>
      <button class="ob-nav-btn" id="ob-btn-tl">事件复盘</button>
    </div>
  </aside>
  <div class="ob-main" id="ob-main">
    <div class="ob-welcome">
      <div class="ob-welcome-ico" aria-hidden="true"><span></span><i></i><b></b></div>
      <p class="ob-welcome-text">通信主屏待命</p>
      <p class="ob-welcome-hint">选择左侧 Agent 后，消息、回执和证据流会接入中央航道</p>
      <div class="ob-welcome-status" aria-hidden="true"><span>AGENT BUS</span><span>GATEWAY</span><span>EVIDENCE</span></div>
    </div>
  </div>
</div>`,j=document.getElementById("ob-main"),q=document.getElementById("ob-agent-list"),ze=document.getElementById("ob-dot"),Ne=document.getElementById("ob-conn-txt"),ke=document.getElementById("ob-lamp"),De=document.getElementById("ob-quality-dock"),Ze=document.getElementById("ob-vessel-state"),Qe=document.getElementById("ob-vessel-title"),Je=document.getElementById("ob-vessel-meta"),Sa(),Ta(),document.getElementById("ob-btn-dash").addEventListener("click",_a),document.getElementById("ob-btn-tl").addEventListener("click",Ot),Aa()}function Aa(){if(!It())return;const e={id:"r2-demo",name:"软件研发 Agent",role:"software",status:"online",app_id:"gateway/chat"};setTimeout(()=>Ct(e),350)}function Sa(){const e=(()=>{try{return localStorage.getItem("OMIMA_VISUAL_QUALITY")||"immersive"}catch{return"immersive"}})(),t=["quiet","standard","immersive"].includes(e)?e:"immersive";document.body.dataset.obQuality=t,De&&De.querySelectorAll("button").forEach(a=>{a.classList.toggle("active",a.dataset.quality===t),a.addEventListener("click",()=>{const i=a.dataset.quality||"immersive";document.body.dataset.obQuality=i;try{localStorage.setItem("OMIMA_VISUAL_QUALITY",i)}catch{}De.querySelectorAll("button").forEach(l=>l.classList.toggle("active",l===a))})})}function Ta(){const e=()=>document.body.classList.toggle("ob-render-sleep",document.hidden);document.removeEventListener("visibilitychange",e),document.addEventListener("visibilitychange",e),e()}async function Ma(){if(!S)return;let e=null;try{e=await S.loadConfig()}catch{}const t=e?.ai?.remote?.gateway_password||"",a=e?.ai?.remote?.gateway_username||"admin";if(t)for(let i=1;i<=5;i++)try{await S.loginGateway({username:a,password:t});break}catch{await new Promise(l=>setTimeout(l,i*1e3))}try{await aa(S)}catch{}}async function Bt(){if(window.__OB_BOOT_STAGE="boot-start",It()){S=Ia(),sessionStorage.setItem("OMIMA_BOOT_RITUAL_DONE","1"),await we();return}if(new URLSearchParams(location.search).has("auditSplash")&&!(()=>{try{return sessionStorage.getItem("OMIMA_BOOT_RITUAL_DONE")==="1"}catch{return!1}})()){et(oe,()=>{sessionStorage.setItem("OMIMA_BOOT_RITUAL_DONE","1"),Bt()});return}try{S=await pa(),window.__OB_BOOT_STAGE=`transport:${S?.kind||"unknown"}`}catch(a){console.warn("[boot] detectTransport failed:",a),S=null}S&&typeof S.setOnAuthExpired=="function"&&S.setOnAuthExpired(()=>{console.warn("[main] auth expired — showing login"),oe.innerHTML="",ht(oe,{onSuccess:we,login:S.login.bind(S)})});let e=!1;if(S&&typeof S.probeAuth=="function")try{e=!!(await S.probeAuth())?.needsAuth}catch{}if(e){window.__OB_BOOT_STAGE="login-required",ht(oe,{onSuccess:we,login:S.login.bind(S)});return}if(!(()=>{try{return sessionStorage.getItem("OMIMA_BOOT_RITUAL_DONE")==="1"}catch{return!1}})()){et(oe,()=>{try{sessionStorage.setItem("OMIMA_BOOT_RITUAL_DONE","1")}catch{}we()});return}await we()}function Ia(){const e=[{id:"r2-demo",name:"软件研发 Agent",role:"software",status:"online",app_id:"gateway/chat"},{id:"r5-demo",name:"运维部署 Agent",role:"ops",status:"busy",app_id:"gateway/deploy"},{id:"c2-demo",name:"合同审阅 Agent",role:"legal",status:"online",app_id:"gateway/review"}],t=[{id:"ob-v23-route-proof",title:"通信舰 V2.3 运行态验收",status:"working",agent_id:"r2-demo"},{id:"ob-gateway-evidence",title:"Gateway 回执与证据湾校准",status:"review",agent_id:"r5-demo"},{id:"ob-design-boundary",title:"MineRadio 迁移边界复核",status:"complete",agent_id:"c2-demo"}];return{kind:"design-demo",async fetchAgents(){return{agents:e,tasks:t}},async fetchSystemLamp(){return{state:"green",label:"Gateway ready",ready_agents:7,total_agents:9,reason:"design demo"}},async loadConfig(){return{}},async loginGateway(){return{ok:!0}},gatewayStatusListen(a){return a({state:"ready",has_token:!0}),()=>{}},gatewayListen(a){return setTimeout(()=>a({type:"chat",from_agent_id:"软件研发 Agent",text:"V2.3 指挥舰通信链路已上线。目标舱、证据湾和 Gateway 回执正在同步。",conv_id:"backend_r2-demo",ts:Date.now()}),900),()=>{}},async gatewaySend({text:a,conv_id:i}){return{accepted:!0,status:"accepted",event_id:Math.floor(1800+Math.random()*900),route:"gateway/chat",target_connected:!0,delivered_to_connections:1,conv_id:i,echo:a}},async gatewayReplay(){return[]},async fetchChatMessages(){return[]},async fetchTaskEvents(a){return[{type:"route",message:`${a.title||a.id} / route bus armed`,ts:Date.now()-9e4},{type:"tool",message:"Gateway accepted event and evidence rail updated",ts:Date.now()-52e3},{type:"complete",message:"Command screen, target bay, evidence bay verified in cockpit runtime",ts:Date.now()-12e3}]},async probeAuth(){return{needsAuth:!1}},setOnAuthExpired(){}}}async function we(){oe.innerHTML="",Ea(),ka();try{S&&await Ma()}catch(e){console.warn("[boot] gateway boot failed",e)}try{ba(S)}catch{}window.__OB_BOOT_STAGE="shell-ready"}Bt().catch(e=>{console.error("[boot] fatal",e),oe.innerHTML='<div style="padding:24px;color:#f0f1f6;background:#171724;height:100%;font-family:Segoe UI,system-ui">OB boot failed / check client logs and retry</div>'});
