(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const c of document.querySelectorAll('link[rel="modulepreload"]'))s(c);new MutationObserver(c=>{for(const d of c)if(d.type==="childList")for(const l of d.addedNodes)l.tagName==="LINK"&&l.rel==="modulepreload"&&s(l)}).observe(document,{childList:!0,subtree:!0});function a(c){const d={};return c.integrity&&(d.integrity=c.integrity),c.referrerPolicy&&(d.referrerPolicy=c.referrerPolicy),c.crossOrigin==="use-credentials"?d.credentials="include":c.crossOrigin==="anonymous"?d.credentials="omit":d.credentials="same-origin",d}function s(c){if(c.ep)return;c.ep=!0;const d=a(c);fetch(c.href,d)}})();const ht="modulepreload",mt=function(e){return"/"+e},We={},bt=function(t,a,s){let c=Promise.resolve();if(a&&a.length>0){document.getElementsByTagName("link");const l=document.querySelector("meta[property=csp-nonce]"),v=(l==null?void 0:l.nonce)||(l==null?void 0:l.getAttribute("nonce"));c=Promise.allSettled(a.map(y=>{if(y=mt(y),y in We)return;We[y]=!0;const _=y.endsWith(".css"),u=_?'[rel="stylesheet"]':"";if(document.querySelector(`link[href="${y}"]${u}`))return;const k=document.createElement("link");if(k.rel=_?"stylesheet":ht,_||(k.as="script"),k.crossOrigin="",k.href=y,v&&k.setAttribute("nonce",v),document.head.appendChild(k),_)return new Promise((B,z)=>{k.addEventListener("load",B),k.addEventListener("error",()=>z(new Error(`Unable to preload CSS for ${y}`)))})}))}function d(l){const v=new Event("vite:preloadError",{cancelable:!0});if(v.payload=l,window.dispatchEvent(v),!v.defaultPrevented)throw l}return c.then(l=>{for(const v of l||[])v.status==="rejected"&&d(v.reason);return t().catch(d)})};function vt(e,t){e.innerHTML=`
    <div style="position:fixed;inset:0;pointer-events:none;z-index:0;
      background:radial-gradient(ellipse 30% 24% at 50% 50%, rgba(146,120,242,0.085) 0%, transparent 64%),
                 radial-gradient(ellipse 22% 18% at 38% 48%, rgba(100,212,198,0.032) 0%, transparent 60%),
                 linear-gradient(145deg,#05050a 0%,#080817 54%,#06050d 100%);">
    </div>
    <canvas id="globe-canvas" style="position:fixed;inset:0;z-index:1;width:100%;height:100%;"></canvas>
    <div style="position:fixed;z-index:2;pointer-events:none;top:44.5%;left:50%;transform:translate(-50%,-50%);text-align:center;">
      <div class="splash-wordmark" style="font:640 46px/1.08 'Inter','Noto Sans SC','Microsoft YaHei UI',sans-serif;color:#f4f5fb;text-shadow:0 0 30px rgba(146,120,242,0.14),0 0 84px rgba(100,212,198,0.04);animation:mi 1.5s ease-out both;">
        掌斡 <span style="color:#9278f2">omima</span>
      </div>
      <div style="font:430 12px 'Inter','Noto Sans SC','Microsoft YaHei UI',sans-serif;color:#9a9ca8;letter-spacing:0.10em;margin-top:12px;animation:mi 1.5s 0.3s ease-out both;">
        omima中台 · 协作驾驶舱
      </div>
    </div>
    <div id="status-strip" style="position:fixed;z-index:2;pointer-events:none;bottom:32px;right:36px;display:flex;flex-direction:column;gap:8px;align-items:flex-end;animation:mi 1.5s 0.6s ease-out both;">
      <span style="display:flex;align-items:center;gap:9px;font:430 13px 'Inter','Noto Sans SC',sans-serif;color:#9a9ca8;">
        <span style="width:5px;height:5px;border-radius:50%;background:#9278f2;box-shadow:0 0 8px #9278f2;"></span> 掌斡初始化
      </span>
      <span style="display:flex;align-items:center;gap:9px;font:430 13px 'Inter','Noto Sans SC',sans-serif;color:#9a9ca8;">
        <span style="width:5px;height:5px;border-radius:50%;background:#64d4c6;box-shadow:0 0 8px #64d4c6;"></span> Agent 握手
      </span>
      <span style="display:flex;align-items:center;gap:9px;font:430 13px 'Inter','Noto Sans SC',sans-serif;color:#9a9ca8;">
        <span style="width:5px;height:5px;border-radius:50%;background:#d2aa62;box-shadow:0 0 8px #d2aa62;"></span> 铁律 / ILS 同步
      </span>
    </div>
    <div id="enter-cue" style="position:fixed;bottom:36px;left:50%;transform:translateX(-50%);z-index:2;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:8px;opacity:0;animation:ci 1s 2s ease-out forwards;">
      <span style="font:560 10px 'Inter','Noto Sans SC',sans-serif;letter-spacing:0.18em;color:#a99afb;">进入掌斡</span>
      <div class="cue-ring" style="width:34px;height:34px;border-radius:50%;border:1px solid rgba(146,120,242,0.34);display:flex;align-items:center;justify-content:center;transition:all 0.4s;background:rgba(12,12,22,.42);">
        <span style="font-size:13px;color:#a99afb;transform:rotate(90deg);">→</span>
      </div>
    </div>
    <style>
      @keyframes mi{0%{opacity:0;transform:translateY(14px)}100%{opacity:1;transform:translateY(0)}}
      @keyframes ci{0%{opacity:0;transform:translateX(-50%) translateY(8px)}100%{opacity:0.65;transform:translateX(-50%) translateY(0)}}
      .splash-wordmark span{font-weight:640}
      .cue-ring:hover{border-color:#9278f2!important;box-shadow:0 0 28px rgba(146,120,242,0.24)}
      #enter-cue:hover{opacity:1!important}
    </style>
  `;const a=document.getElementById("enter-cue");a.addEventListener("click",()=>{a.style.opacity="0",a.style.transition="opacity 0.5s",setTimeout(t,500)}),xt()}function xt(){const e=document.getElementById("globe-canvas"),t=e.getContext("2d");let a,s,c,d,l;function v(){const n=window.devicePixelRatio||1;a=window.innerWidth,s=window.innerHeight,e.width=a*n,e.height=s*n,e.style.width=a+"px",e.style.height=s+"px",t.setTransform(1,0,0,1,0,0),t.scale(n,n),c=a/2,d=s/2+Math.min(a,s)*.075,l=Math.min(a,s)*.118}v(),window.addEventListener("resize",v);const y=[];for(let n=0;n<96;n++)y.push({x:Math.random()*2e3-200,y:Math.random()*2e3-200,r:.25+Math.random()*1.05,alpha:.08+Math.random()*.34,twinklePhase:Math.random()*Math.PI*2,twinkleSpeed:3e-4+Math.random()*.002,color:Math.random()<.7?[180,210,230]:Math.random()<.5?[200,180,240]:[160,220,200]});function _(n){for(const i of y){const r=.55+.45*Math.sin(n*i.twinkleSpeed+i.twinklePhase),o=i.alpha*r;t.fillStyle=`rgba(${i.color[0]},${i.color[1]},${i.color[2]},${o.toFixed(3)})`,t.beginPath(),t.arc(i.x%a,i.y%s,i.r,0,Math.PI*2),t.fill(),i.r>.9&&r>.78&&(t.fillStyle=`rgba(${i.color[0]},${i.color[1]},${i.color[2]},${(o*.16).toFixed(3)})`,t.beginPath(),t.arc(i.x%a,i.y%s,i.r*2.2,0,Math.PI*2),t.fill())}}const u=[];function k(){return{x:Math.random()*a*1.2-a*.1,y:Math.random()*s*.4,vx:3+Math.random()*6,vy:1.5+Math.random()*4,life:0,maxLife:1.2+Math.random()*2,alpha:.4+Math.random()*.4,color:Math.random()<.5?[76,201,216]:[168,140,242],trailLen:30+Math.random()*40}}let B=performance.now();function z(n){n-B>2500+Math.random()*6e3&&u.length<3&&(u.push(k()),B=n);for(let i=u.length-1;i>=0;i--)u[i].life+=16.67,u[i].life>u[i].maxLife&&u.splice(i,1);for(const i of u)i.x+=i.vx,i.y+=i.vy}function A(){for(const n of u){const i=n.life/n.maxLife,r=n.alpha*(1-i);if(r<=0)continue;const o=Math.sqrt(n.vx*n.vx+n.vy*n.vy),p=-n.vx/o,g=-n.vy/o;for(let m=0;m<12;m++){const w=m/12,M=r*(1-w)*(1-w);t.fillStyle=`rgba(${n.color[0]},${n.color[1]},${n.color[2]},${M.toFixed(3)})`,t.beginPath(),t.arc(n.x+p*w*n.trailLen,n.y+g*w*n.trailLen,1.5*(1-w),0,Math.PI*2),t.fill()}t.fillStyle=`rgba(255,255,255,${(r*.8).toFixed(3)})`,t.beginPath(),t.arc(n.x,n.y,2,0,Math.PI*2),t.fill()}}const E=3600;let G=[],j=[];function ae(n,i){const r=(i%(2*Math.PI)+2*Math.PI)%(2*Math.PI);let o=0;return n>.35&&n<1.25&&r>3.55&&r<5.65&&(o+=.92),n>.85&&n<1.35&&r>2.8&&r<3.55&&(o+=.7),n>.05&&n<.45&&r>4.45&&r<5.1&&(o+=.78),n>.95&&n<1.42&&r>5&&r<5.7&&(o+=.55),n>-.1&&n<.2&&r>4.7&&r<5.2&&(o+=.5),n>-.05&&n<.35&&r>4.6&&r<5.3&&(o+=.3),n>-1.05&&n<.15&&r>4.3&&r<5.5&&(o+=.88),n>-.6&&n<.05&&r>4.5&&r<5.2&&(o+=.85),n>-1.2&&n<-.85&&r>4.8&&r<5.4&&(o+=.6),n>.55&&n<1.2&&r>.1&&r<1.35&&(o+=.9),n>.45&&n<.75&&r>.9&&r<1.35&&(o+=.85),n>.9&&n<1.4&&r>.05&&r<.8&&(o+=.7),n>.8&&n<1&&r>.8&&r<1.05&&(o+=.75),n>.5&&n<.75&&r>.5&&r<.95&&(o+=.8),n>-.75&&n<.55&&r>.55&&r<2.3&&(o+=.9),n>.2&&n<.55&&r>.8&&r<2&&(o+=.85),n>-.3&&n<.25&&r>.65&&r<1.4&&(o+=.88),n>-.35&&n<.35&&r>1.3&&r<2.1&&(o+=.82),n>-1&&n<-.4&&r>1&&r<2&&(o+=.75),n>-.65&&n<-.35&&r>1.7&&r<2&&(o+=.45),n>.7&&n<1.42&&r>1.1&&r<3.8&&(o+=.88),n>.25&&n<.85&&r>1.7&&r<2.65&&(o+=.9),n>-.05&&n<.55&&r>1.55&&r<2.1&&(o+=.88),n>-.15&&n<.45&&r>2.1&&r<2.8&&(o+=.8),n>.45&&n<.75&&r>2.3&&r<2.6&&(o+=.65),n>.55&&n<.7&&r>2.2&&r<2.35&&(o+=.55),n>-.55&&n<.35&&r>2.3&&r<3.3&&(o+=.72),n>.15&&n<.55&&r>1.1&&r<1.65&&(o+=.7),n>.5&&n<.7&&r>.5&&r<.85&&(o+=.65),n>-.9&&n<-.2&&r>2.9&&r<3.85&&(o+=.82),n>-1.1&&n<-.7&&r>3.4&&r<3.7&&(o+=.4),n>-.35&&n<.05&&r>2.75&&r<3.2&&(o+=.4),n<-1.1&&n>-1.5&&(o+=.25),o+=.06,Math.min(o,1)}function Y(){G=[],j=[];const n=Math.PI*(3-Math.sqrt(5)),i=E*2;for(let r=0;r<i&&G.length<E;r++){const o=1-r/(i-1)*2,p=Math.sqrt(1-o*o),g=n*r,m=Math.asin(o);Math.random()<ae(m,g)&&(G.push({x3:Math.cos(g)*p,y3:o,z3:Math.sin(g)*p}),j.push(null))}for(;G.length<E;){const r=Math.random()*2-1,o=Math.random()*Math.PI*2,p=Math.sqrt(Math.max(0,1-r*r));G.push({x3:Math.cos(o)*p,y3:r,z3:Math.sin(o)*p}),j.push(null)}ie()}function fe(n,i,r){const o=n,p=i+1,g=r;let m=0;const w=o+.38,M=w*w/(.38*.38)+p*p/(.42*.42)+g*g/(.35*.35),$=Math.abs(M-1);$<.35&&(m+=Math.max(0,1-$/.35)*.8);const L=o-.38,H=L*L/(.38*.38)+p*p/(.42*.42)+g*g/(.35*.35),K=Math.abs(H-1);K<.35&&(m+=Math.max(0,1-K/.35)*.8);const q=p+.55,I=g-.3,W=o*o/(.25*.25)+q*q/(.18*.18)+I*I/(.2*.2),D=Math.abs(W-1);return D<.3&&(m+=Math.max(0,1-D/.3)*.5),Math.abs(o)<.08&&p>-.15&&p<.7&&(m*=.25),Math.min(1,m)}function ie(){const n=[];for(let o=0;o<E*6&&n.length<E;o++){const p=(Math.random()-.5)*2,g=Math.random()*1.6-.1,m=(Math.random()-.5)*1.6,w=fe(p,g,m);w>.15&&Math.random()<w&&n.push({x3:p,y3:g,z3:m})}oe(n);const i=G.map((o,p)=>({p:o,i:p})).sort((o,p)=>o.p.y3-p.p.y3),r=Math.min(n.length,E);for(let o=0;o<E;o++)if(o<r)j[i[o].i]=n[o];else{const p=i[o].p;j[i[o].i]={x3:p.x3*.6,y3:p.y3*.6+.7,z3:p.z3*.6}}}function oe(n){for(let i=n.length-1;i>0;i--){const r=Math.floor(Math.random()*(i+1));[n[i],n[r]]=[n[r],n[i]]}}function Z(n,i){const r=Math.cos(i),o=Math.sin(i);return{x3:n.x3*r-n.z3*o,y3:n.y3,z3:n.x3*o+n.z3*r}}const b={progress:0,timer:0,phase:"globe"};function f(n,i,r){const o=r,p=o<.5?4*o*o*o:1-Math.pow(-2*o+2,3)/2;return i?{x3:n.x3+(i.x3-n.x3)*p,y3:n.y3+(i.y3-n.y3)*p,z3:n.z3+(i.z3-n.z3)*p}:{x3:n.x3,y3:n.y3,z3:n.z3}}function S(n){const i=n*12e-5;b.timer+=16.67,b.phase==="globe"&&b.timer>9e3?(b.phase="morphing",b.timer=0,b.progress=0):b.phase==="morphing"?(b.progress+=16.67/3800,b.progress>=1&&(b.progress=1,b.phase="brain",b.timer=0)):b.phase==="brain"&&b.timer>5e3?(b.phase="unmorphing",b.timer=0,b.progress=1):b.phase==="unmorphing"&&(b.progress-=16.67/3800,b.progress<=0&&(b.progress=0,b.phase="globe",b.timer=0));const r=b.progress,o=[];for(let p=0;p<E;p++){const g=f(G[p],j[p],r),m=Z(g,i),w=Math.cos(.35),M=Math.sin(.35),$=m.y3*w-m.z3*M,L=m.y3*M+m.z3*w;o.push({sx:c+m.x3*l,sy:d+$*l,z:L,z3:L,isBrain:r>.5})}o.sort((p,g)=>p.z-g.z);for(const p of o){let g=(p.z3+1.4)/2.8;if(g=Math.max(0,Math.min(1,g)),g<.06)continue;const m=.045+g*.54,w=.45+g*.82;let M=96+g*42,$=176+g*38,L=218+g*28;if(r>.2){const H=(r-.2)/.8;M+=(155-M)*H*.4,$+=(120-$)*H*.4,L+=(230-L)*H*.4}t.fillStyle=`rgba(${Math.round(M)},${Math.round($)},${Math.round(L)},${m.toFixed(3)})`,t.beginPath(),t.arc(p.sx,p.sy,w,0,Math.PI*2),t.fill()}}const h=[];let x=0;function R(){for(let n=0;n<3;n++)h.length>=10&&h.shift(),h.push({startTime:performance.now()+n*240,duration:6600+n*500,baseRadius:l*1.02+n*l*.24,maxRadius:l*4.45+n*l*.34,amplitude:4.6+n*1.8,frequency:4+n,phaseOffset:n*1.7,drift:.55+n*.18,color:n===0?[146,120,242]:n===1?[100,212,198]:[125,220,154]});setTimeout(()=>{for(let n=0;n<2;n++)h.length>=10&&h.shift(),h.push({startTime:performance.now()+n*280,duration:7e3+n*400,baseRadius:l*1.16+n*l*.3,maxRadius:l*4.8+n*l*.26,amplitude:5.2+n*1.4,frequency:5+n,phaseOffset:2.5+n*1.4,drift:.72+n*.14,color:n===0?[100,212,198]:[146,120,242]})},900)}function F(n){for(let i=h.length-1;i>=0;i--)n-h[i].startTime>h[i].duration&&h.splice(i,1);x+=16.67,x>2600&&h.length<7&&(x=0,R());for(const i of h){const o=(n-i.startTime)/i.duration,p=Math.pow(o,.5),g=i.baseRadius+(i.maxRadius-i.baseRadius)*p,[m,w,M]=i.color;let $;if(o<.1?$=o/.1*.31:o<.36?$=.31:$=.31*(1-(o-.36)/.64),$=Math.max(0,$),$<=.01)continue;const L=Math.max(.24,.96-o*.54),H=300;let K=null;for(let q=0;q<=H;q++){const I=q/H*Math.PI*2,W=Math.sin(i.frequency*I+i.phaseOffset+o*7.8)*i.amplitude+Math.sin(i.frequency*.47*I-i.phaseOffset+o*4.1)*i.amplitude*.46+Math.sin(i.frequency*1.9*I+o*2.2)*i.amplitude*.16,D=g+W,ue={x:c+Math.cos(I)*D,y:d+Math.sin(I)*D};if(K){const we=.54+.46*Math.sin(I*3+i.phaseOffset+o*5.2),ye=.55+.45*Math.sin(I*11-i.phaseOffset*1.7+o*8.5),ut=Math.sin(I*7+i.phaseOffset+o*3.3),qe=$*we*ye*(ut>-.72?1:.18);qe>.018&&(t.strokeStyle=`rgba(${m},${w},${M},${qe.toFixed(3)})`,t.lineWidth=L,t.beginPath(),t.moveTo(K.x,K.y),t.lineTo(ue.x,ue.y),t.stroke())}K=ue}if(o<.58){const q=$*.12*(1-o/.58);if(q>.01){t.strokeStyle=`rgba(${m},${w},${M},${q.toFixed(3)})`,t.lineWidth=Math.max(.18,L*.34),t.beginPath();for(let I=0;I<=H;I++){const W=I/H*Math.PI*2,D=i.amplitude*.48*Math.sin(i.frequency*W+i.phaseOffset+Math.PI+o*6.8),ue=g*.94+D,we=c+Math.cos(W)*ue,ye=d+Math.sin(W)*ue;I===0?t.moveTo(we,ye):t.lineTo(we,ye)}t.closePath(),t.stroke()}}}}function ee(n){const i=1+Math.sin(n*.001)*.05,r=l*.2*i,o=t.createRadialGradient(c,d,r*.2,c,d,r*3);o.addColorStop(0,"rgba(146,120,242,0.052)"),o.addColorStop(.35,"rgba(100,212,198,0.018)"),o.addColorStop(.7,"rgba(146,120,242,0.003)"),o.addColorStop(1,"rgba(146,120,242,0)"),t.fillStyle=o,t.beginPath(),t.arc(c,d,r*3,0,Math.PI*2),t.fill();const p=t.createRadialGradient(c,d,0,c,d,r);p.addColorStop(0,"rgba(146,120,242,0.22)"),p.addColorStop(.5,"rgba(100,212,198,0.055)"),p.addColorStop(1,"rgba(100,212,198,0)"),t.fillStyle=p,t.beginPath(),t.arc(c,d,r,0,Math.PI*2),t.fill(),t.fillStyle="rgba(146,120,242,0.44)",t.beginPath(),t.arc(c,d,1.35,0,Math.PI*2),t.fill(),t.fillStyle="rgba(255,255,255,0.36)",t.beginPath(),t.arc(c,d,.55,0,Math.PI*2),t.fill()}const C=[];for(let n=0;n<24;n++)C.push({x:Math.random()*a,y:Math.random()*s,r:.5+Math.random()*1.2,vx:(Math.random()-.5)*.12,vy:(Math.random()-.5)*.12-.06,alpha:.035+Math.random()*.13,phase:Math.random()*Math.PI*2,color:Math.random()<.5?[76,201,216]:Math.random()<.5?[168,140,242]:[125,220,154]});function U(n){for(const i of C){i.x+=i.vx,i.y+=i.vy,i.x<-20&&(i.x=a+20),i.x>a+20&&(i.x=-20),i.y<-20&&(i.y=s+20),i.y>s+20&&(i.y=-20);const r=i.alpha*(.5+.5*Math.sin(n*8e-4+i.phase));t.fillStyle=`rgba(${i.color[0]},${i.color[1]},${i.color[2]},${r.toFixed(3)})`,t.beginPath(),t.arc(i.x,i.y,i.r,0,Math.PI*2),t.fill()}}Y(),setTimeout(()=>R(),900),function n(i){t.clearRect(0,0,a,s),_(i),z(i),A(),U(i),F(i),S(i),ee(i),requestAnimationFrame(n)}(performance.now()),window.addEventListener("resize",()=>{v(),Y()})}function N(e,t,a,s){if(typeof t=="function"?e!==t||!s:!t.has(e))throw new TypeError("Cannot read private member from an object whose class did not declare it");return a==="m"?s:a==="a"?s.call(e):s?s.value:t.get(e)}function me(e,t,a,s,c){if(typeof t=="function"?e!==t||!0:!t.has(e))throw new TypeError("Cannot write private member to an object whose class did not declare it");return t.set(e,a),a}var le,J,he,ke,Se;const Pe="__TAURI_TO_IPC_KEY__";function He(e,t=!1){return window.__TAURI_INTERNALS__.transformCallback(e,t)}class at{constructor(t){le.set(this,void 0),J.set(this,0),he.set(this,[]),ke.set(this,void 0),me(this,le,t||(()=>{})),this.id=He(a=>{const s=a.index;if("end"in a){s==N(this,J,"f")?this.cleanupCallback():me(this,ke,s);return}const c=a.message;if(s==N(this,J,"f")){for(N(this,le,"f").call(this,c),me(this,J,N(this,J,"f")+1);N(this,J,"f")in N(this,he,"f");){const d=N(this,he,"f")[N(this,J,"f")];N(this,le,"f").call(this,d),delete N(this,he,"f")[N(this,J,"f")],me(this,J,N(this,J,"f")+1)}N(this,J,"f")===N(this,ke,"f")&&this.cleanupCallback()}else N(this,he,"f")[s]=c})}cleanupCallback(){window.__TAURI_INTERNALS__.unregisterCallback(this.id)}set onmessage(t){me(this,le,t)}get onmessage(){return N(this,le,"f")}[(le=new WeakMap,J=new WeakMap,he=new WeakMap,ke=new WeakMap,Pe)](){return`__CHANNEL__:${this.id}`}toJSON(){return this[Pe]()}}class Ne{constructor(t,a,s){this.plugin=t,this.event=a,this.channelId=s}async unregister(){return P(`plugin:${this.plugin}|remove_listener`,{event:this.event,channelId:this.channelId})}}async function wt(e,t,a){const s=new at(a);try{return await P(`plugin:${e}|register_listener`,{event:t,handler:s}),new Ne(e,t,s.id)}catch{return await P(`plugin:${e}|registerListener`,{event:t,handler:s}),new Ne(e,t,s.id)}}async function yt(e){return P(`plugin:${e}|check_permissions`)}async function kt(e){return P(`plugin:${e}|request_permissions`)}async function P(e,t={},a){return window.__TAURI_INTERNALS__.invoke(e,t,a)}function _t(e,t="asset"){return window.__TAURI_INTERNALS__.convertFileSrc(e,t)}class zt{get rid(){return N(this,Se,"f")}constructor(t){Se.set(this,void 0),me(this,Se,t)}async close(){return P("plugin:resources|close",{rid:this.rid})}}Se=new WeakMap;function St(){return!!(globalThis||window).isTauri}const $t=Object.freeze(Object.defineProperty({__proto__:null,Channel:at,PluginListener:Ne,Resource:zt,SERIALIZE_TO_IPC_FN:Pe,addPluginListener:wt,checkPermissions:yt,convertFileSrc:_t,invoke:P,isTauri:St,requestPermissions:kt,transformCallback:He},Symbol.toStringTag,{value:"Module"})),it="http://111.228.42.18:8000",It="http://111.228.42.18:8001";function At(e,t){e.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --ob1:#05050a;--ob2:#080817;--ob3:#11101d;--ob4:#151426;--ob5:#1b1930;
  --b1:rgba(196,199,211,.12);--b2:rgba(218,222,235,.22);--b3:rgba(232,235,244,.34);
  --t1:#f0f1f6;--t2:#a4a5b2;--t3:#696b78;
  --ac:#9278f2;--ac2:#6f5bd7;--cyan:#64d4c6;--gr:#79d69d;--am:#d2aa62;--er:#e56d67;
  --fs:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif;
  --fm:"SF Mono","Cascadia Code","Fira Code","Consolas",monospace;
}
.dash-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 44% 20%,rgba(111,91,215,.16),transparent 34%),linear-gradient(145deg,#05050a 0%,#080817 54%,#06050d 100%);position:relative;overflow:hidden}
.dash-page::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.022) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.022) 1px,transparent 1px);background-size:16px 16px,16px 16px,4px 4px,4px 4px;opacity:.82;pointer-events:none}
.dash-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:rgba(8,8,23,.78);position:relative;z-index:1}
.dash-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}
.dash-back{font:700 12px var(--fm);color:var(--t3)}
.dash-title{font-size:15px;font-weight:780;color:var(--t1)}
.dash-subtitle{font:650 11px var(--fm);color:var(--t3)}
.dash-meta{display:flex;gap:14px;align-items:center;font:650 11px var(--fm);color:var(--t3)}
.dash-dot{width:6px;height:6px;border-radius:999px;background:var(--cyan);box-shadow:0 0 10px rgba(100,212,198,.24)}
.dash-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:minmax(520px,1fr) 340px;gap:14px;padding:14px;overflow:hidden}
.dash-left,.dash-right{min-height:0;display:flex;flex-direction:column;gap:12px}
.dash-card{border:1px solid var(--b1);background:linear-gradient(180deg,rgba(24,22,40,.72),rgba(11,10,22,.66));box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 20px 60px rgba(0,0,0,.22);border-radius:14px;overflow:hidden}
.dash-card-head{height:42px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid var(--b1);background:rgba(255,255,255,.025)}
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
.flow-state{margin-top:12px;display:inline-flex;height:24px;align-items:center;padding:0 9px;border-radius:999px;border:1px solid rgba(146,120,242,.28);background:rgba(146,120,242,.12);color:#b8a8ff;font:750 11px var(--fm)}
.flow-state.ok{border-color:rgba(100,212,198,.28);background:rgba(100,212,198,.10);color:var(--cyan)}
.flow-state.warn{border-color:rgba(210,170,98,.30);background:rgba(210,170,98,.10);color:var(--am)}
.dash-list{padding:10px;display:flex;flex-direction:column;gap:8px;overflow:auto}
.dash-list::-webkit-scrollbar{width:3px}.dash-list::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.dash-row{min-height:50px;border:1px solid var(--b1);background:rgba(12,12,22,.54);border-radius:12px;padding:10px 11px;display:flex;align-items:center;gap:10px}
.row-light{width:7px;height:7px;border-radius:999px;background:var(--t3);flex-shrink:0}
.row-light.online,.row-light.done{background:var(--cyan);box-shadow:0 0 10px rgba(100,212,198,.22)}
.row-light.busy,.row-light.running{background:var(--am)}
.row-light.error,.row-light.failed{background:var(--er)}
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
</div>`,e.querySelector("#dash-back").addEventListener("click",()=>{e.innerHTML="",e._onBack&&e._onBack()}),e.querySelector("#btn-refresh").addEventListener("click",je),e.querySelector("#btn-timeline").addEventListener("click",()=>{e.innerHTML="",typeof t=="function"&&t()}),je()}async function Et(){try{return await P("fetch_orchestrator_data")}catch{try{const e=Array.isArray(window.__ZHANGWO_AGENTS)?window.__ZHANGWO_AGENTS:[],t=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(e.length||t.length)return{agents:e,tasks:t,devFallback:!0}}catch{}try{const e=await fetch(`${it}/agents`,{headers:{Accept:"application/json"}}),t=e.ok?await e.json():[];return{agents:Array.isArray(t)?t:(t==null?void 0:t.agents)||[],tasks:[],devFallback:!0}}catch{return{agents:[],tasks:[],devFallback:!0}}}}async function Mt(){const e=De(`${It}/boundary`),t=De(`${it}/boundary`),[a,s]=await Promise.allSettled([e,t]);return{gateway:Ge(a),orchestrator:Ge(s)}}async function De(e){const t=await fetch(e,{headers:{Accept:"application/json"}});if(!t.ok)throw new Error(`HTTP ${t.status}`);return await t.json()}function Ge(e){return e.status==="fulfilled"?{ok:!0,value:e.value}:{ok:!1,error:String(e.reason||"request failed")}}async function je(){const t=document.querySelector("#dash-clock");t&&(t.textContent=new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));try{const a=Mt(),s=await Et(),c=await a,d=Array.isArray(s==null?void 0:s.agents)?s.agents:[],l=Array.isArray(s==null?void 0:s.tasks)?s.tasks:[];try{window.__ZHANGWO_TASKS=l}catch{}const v=d.filter(u=>(u==null?void 0:u.status)!=="***REMOVED***d"),y=v.filter(u=>["online","healthy","busy","working","degraded"].includes(u.status)).length,_=l.filter(u=>!["done","complete","completed"].includes(String(u.status||""))).length;Q("#dash-agent-count",s!=null&&s.devFallback?"开发预览":`${v.length} Agent`),Q("#kpi-online",String(y)),Q("#kpi-online-sub",`${v.length} 个已注册`),Q("#kpi-tasks",String(l.length||_||0)),Q("#flow-agent-state",y>0?"运行中":"待命"),Tt(c),Ct(v),Lt(l,s==null?void 0:s.devFallback)}catch(a){Q("#dash-clock","连接异常"),ve("#agent-list","暂时无法读取 Agent"),ve("#task-list",String(a).slice(0,80))}}function Q(e,t){const a=document.querySelector(e);a&&(a.textContent=t)}function Ct(e){const t=document.querySelector("#agent-list");if(t){if(!e.length)return ve("#agent-list","暂无 Agent");t.innerHTML=e.slice(0,8).map(a=>{const s=nt(a.status),c=ge(a.name||a.id||"未命名"),d=ge(a.role||a.type||a.agent_type||"协作席位");return`<div class="dash-row"><span class="row-light ${s}"></span><div class="row-main"><div class="row-title">${c}</div><div class="row-sub">${d}</div></div><span class="row-tag">${rt(a.status)}</span></div>`}).join("")}}function Lt(e,t=!1){const a=document.querySelector("#task-list");if(a){if(t&&!e.length)return ve("#task-list","掌斡客户端内读取任务");if(!e.length)return ve("#task-list","暂无任务");a.innerHTML=e.slice(0,8).map(s=>{const c=nt(s.status),d=ge(s.title||s.name||s.id||"未命名任务"),l=ge(s.agent_id||s.created_by||s.id||"待分配");return`<div class="dash-row"><span class="row-light ${c}"></span><div class="row-main"><div class="row-title">${d}</div><div class="row-sub">${l}</div></div><span class="row-tag">${rt(s.status)}</span></div>`}).join("")}}function Tt(e){var _,u,k,B;const t=!!((_=e==null?void 0:e.gateway)!=null&&_.ok),a=!!((u=e==null?void 0:e.orchestrator)!=null&&u.ok),s=t&&a;Q("#boundary-state",s?"已发布":t||a?"部分发布":"待部署"),Q("#boundary-flow-note",s?"UAS 自有链路已核验":"等待服务器发布 /boundary"),Q("#flow-gateway-state",t?"已核验":"待部署"),Q("#flow-orc-state",a?"已核验":"待部署");const c=Fe(e==null?void 0:e.gateway,"Gateway /boundary"),d=Fe(e==null?void 0:e.orchestrator,"Orchestrator /boundary"),l=Ue((k=e==null?void 0:e.gateway)==null?void 0:k.value)||Ue((B=e==null?void 0:e.orchestrator)==null?void 0:B.value)||"外部参考隔离",v=[Ce("Gateway 边界",t,c),Ce("Orchestrator 边界",a,d),Ce("Lark CLI / 飞书云",!0,l)],y=document.querySelector("#boundary-list");y&&(y.innerHTML=v.join(""))}function Fe(e,t){var c,d;if(!(e!=null&&e.ok))return String((e==null?void 0:e.error)||t).slice(0,64);const a=((c=e.value)==null?void 0:c.component)||t,s=((d=e.value)==null?void 0:d.boundary_version)||"version?";return`${a} · ${s}`}function Ue(e){const a=(Array.isArray(e==null?void 0:e.external_references)?e.external_references:[]).find(s=>String((s==null?void 0:s.name)||"").includes("Lark")||String((s==null?void 0:s.name)||"").includes("飞书"));return a?a.relation==="reference_only"?"reference_only，不进入 UAS 链路":String(a.relation||"外部参考隔离"):""}function Ce(e,t,a){return`<div class="dash-row"><span class="row-light ${t?"online":"busy"}"></span><div class="row-main"><div class="row-title">${ge(e)}</div><div class="row-sub">${ge(a)}</div></div><span class="row-tag">${t?"通过":"待部署"}</span></div>`}function ve(e,t){const a=document.querySelector(e);a&&(a.innerHTML=`<div class="dash-row"><span class="row-light"></span><div class="row-main"><div class="row-title">${ge(t)}</div><div class="row-sub">等待同步</div></div></div>`)}function nt(e){const t=String(e||"").toLowerCase();return["online","healthy","done","complete","completed"].includes(t)?"online":["busy","working","running","doing","leased","pending"].includes(t)?"busy":["error","failed","fail"].includes(t)?"error":"offline"}function rt(e){const t=String(e||"").toLowerCase();return["online","healthy"].includes(t)?"在线":["busy","working","running","doing"].includes(t)?"运行":["done","complete","completed"].includes(t)?"完成":["pending","leased"].includes(t)?"待办":["error","failed","fail"].includes(t)?"异常":e?String(e):"离线"}function ge(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function Bt(e,t){let a=0;const s=4;let c=[],d=[];const l={local:{install_cli:!1,enable_dark_line:!1,workspace_root:""},remote:{ssh_configs:[]},ai:{local:{provider:"openai_compatible",model:"",api_key:"",base_url:"",temperature:.7,max_tokens:4096,extra:"{}"},remote:{provider:"openai_compatible",model:"",api_key:"",base_url:"",temperature:.7,max_tokens:4096,public_ip:"",hua_name:"",gateway_url:"",orchestrator_url:"",gateway_username:"",gateway_password:"",agent_name:"",agent_type:"reasonix",extra:"{}"}},scenarios:[]},v=[{title:"本地配置",icon:"💻",desc:"CLI 安装与暗线功能"},{title:"远程配置",icon:"🌐",desc:"SSH 连接与远程主机"},{title:"AI 配置",icon:"🧠",desc:"本地 & 远程 AI 引擎"},{title:"应用场景",icon:"🎯",desc:"你的使用场景偏好"}];e.innerHTML=`
<style>*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}
:root{--bg-deep:#060f17;--bg-base:#0b1922;--bg-panel:#10242f;--bg-raised:#152f3c;--text-main:#dfecf3;--text-muted:#7aa5b8;--text-dim:#4b6d7e;--accent:#4cc9d8;--accent-dim:rgba(76,201,216,0.12);--accent-mid:rgba(76,201,216,0.22);--green:#7ddc9a;--amber:#e8c36a;--red:#ef7d7d;--violet:#a88cf2;--glass-bg:rgba(16,36,47,0.58);--glass-bg-hi:rgba(21,47,60,0.62);--glass-border:rgba(76,201,216,0.10);--glass-border-lit:rgba(76,201,216,0.20);--glass-highlight:rgba(255,255,255,0.03);--font-sans:"Inter","Noto Sans SC","Segoe UI","Microsoft YaHei UI",system-ui,sans-serif;--font-mono:"JetBrains Mono","Cascadia Code","Fira Code",monospace;--radius-sm:10px;--radius-md:16px;--radius-lg:22px;--wiz-accent:#4cc9d8;--wiz-bg:rgba(12,28,38,0.92)}
html,body{height:100%;overflow:hidden;background:var(--bg-deep);font-family:var(--font-sans);color:var(--text-main);-webkit-font-smoothing:antialiased}
.ambient-wiz{position:fixed;inset:0;pointer-events:none;z-index:0;background:radial-gradient(ellipse 40% 35% at 50% 40%,rgba(76,201,216,0.05) 0%,transparent 60%),radial-gradient(ellipse 25% 40% at 75% 55%,rgba(168,140,242,0.03) 0%,transparent 55%)}
.grid-bg{position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.018;background-image:radial-gradient(circle,rgba(76,201,216,0.6) 0.5px,transparent 0.5px);background-size:42px 42px;mask-image:radial-gradient(ellipse 68% 52% at 50% 38%,black 22%,transparent 70%)}

.wiz-page{position:relative;z-index:1;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;padding:32px 32px 24px;gap:20px}

/* header */
.wiz-header{width:100%;max-width:800px;text-align:center}
.wiz-header .wordmark{font-size:22px;font-weight:700;letter-spacing:-0.01em}
.wiz-header .wordmark .accent{color:var(--accent)}
.wiz-header .lead{font-size:12px;color:var(--text-muted);margin-top:4px}

/* progress */
.progress-bar{width:100%;max-width:800px;display:flex;gap:0;position:relative}
.progress-bar .seg{flex:1;height:3px;background:var(--glass-border);border-radius:2px;transition:background 0.5s}
.progress-bar .seg.done{background:var(--accent);box-shadow:0 0 6px rgba(76,201,216,0.3)}
.progress-bar .seg.current{background:var(--accent-mid)}
.progress-steps{width:100%;max-width:800px;display:flex;justify-content:space-between;margin-top:-8px}
.progress-steps .ps{font-size:10px;color:var(--text-dim);text-align:center;width:80px;transition:color 0.3s}
.progress-steps .ps.active{color:var(--accent);font-weight:600}
.progress-steps .ps.done{color:var(--green)}
.progress-steps .ps .ps-icon{font-size:16px;display:block;margin-bottom:2px}

/* card */
.wiz-card{width:100%;max-width:800px;flex:1;min-height:0;background:var(--glass-bg);backdrop-filter:blur(18px) saturate(1.2);-webkit-backdrop-filter:blur(18px) saturate(1.2);border:1px solid var(--glass-border);border-radius:var(--radius-lg);box-shadow:0 4px 32px rgba(0,0,0,0.28),0 1px 0 var(--glass-highlight);padding:28px 32px;display:flex;flex-direction:column;gap:18px;overflow:hidden;position:relative}
.wiz-card::after{content:'';position:absolute;top:0;left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.06),transparent);pointer-events:none}
.wiz-card .step-title{font-size:15px;font-weight:600;color:var(--accent);display:flex;align-items:center;gap:8px}
.wiz-card .step-title .st-icon{font-size:20px}
.wiz-card .step-desc{font-size:11px;color:var(--text-dim);margin-top:-12px}

.wiz-card .scroll-body{flex:1;overflow-y:auto;padding-right:4px;display:flex;flex-direction:column;gap:14px}
.wiz-card .scroll-body::-webkit-scrollbar{width:3px}
.wiz-card .scroll-body::-webkit-scrollbar-thumb{background:var(--glass-border-lit);border-radius:3px}

/* form elements */
.wiz-label{font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-dim)}
.wiz-input{width:100%;padding:10px 12px;background:var(--bg-deep);border:1px solid var(--glass-border);border-radius:var(--radius-sm);color:var(--text-main);font-family:var(--font-sans);font-size:12px;outline:none}
.wiz-input:focus{border-color:var(--accent-mid);box-shadow:0 0 8px rgba(76,201,216,0.08)}
.wiz-input.mono{font-family:var(--font-mono);font-size:11px}
.wiz-textarea{width:100%;min-height:80px;padding:10px 12px;background:var(--bg-deep);border:1px solid var(--glass-border);border-radius:var(--radius-sm);color:var(--text-main);font-family:var(--font-mono);font-size:11px;outline:none;resize:vertical}
.wiz-textarea:focus{border-color:var(--accent-mid);box-shadow:0 0 8px rgba(76,201,216,0.08)}
.wiz-select{width:100%;padding:10px 12px;background:var(--bg-deep);border:1px solid var(--glass-border);border-radius:var(--radius-sm);color:var(--text-main);font-family:var(--font-sans);font-size:12px;outline:none;cursor:pointer}
.wiz-select:focus{border-color:var(--accent-mid)}
.wiz-row{display:flex;gap:12px}
.wiz-row .wiz-col{flex:1;display:flex;flex-direction:column;gap:5px}

/* toggle */
.wiz-toggle-row{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:var(--glass-bg-hi);border:1px solid var(--glass-border);border-radius:var(--radius-sm)}
.wiz-toggle-row .t-info{display:flex;flex-direction:column;gap:2px}
.wiz-toggle-row .t-label{font-size:13px;font-weight:500}
.wiz-toggle-row .t-desc{font-size:10px;color:var(--text-dim)}
.wiz-switch{position:relative;width:46px;height:26px;flex-shrink:0}
.wiz-switch input{opacity:0;width:0;height:0}
.wiz-switch .slider{position:absolute;cursor:pointer;inset:0;background:var(--glass-bg-hi);border:1px solid var(--glass-border);border-radius:13px;transition:0.3s}
.wiz-switch .slider::before{content:'';position:absolute;height:18px;width:18px;left:3px;bottom:3px;background:var(--text-dim);border-radius:50%;transition:0.3s}
.wiz-switch input:checked+.slider{background:rgba(76,201,216,0.2);border-color:var(--accent-mid)}
.wiz-switch input:checked+.slider::before{background:var(--accent);transform:translateX(20px);box-shadow:0 0 8px rgba(76,201,216,0.4)}

/* SSH host card */
.ssh-card{background:var(--glass-bg-hi);border:1px solid var(--glass-border);border-radius:var(--radius-sm);padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.ssh-card .ssh-header{display:flex;align-items:center;justify-content:space-between}
.ssh-card .ssh-label{font-size:12px;font-weight:600;color:var(--accent)}
.ssh-card .ssh-remove{font-size:10px;color:var(--red);cursor:pointer;padding:2px 8px;border:1px solid rgba(239,125,125,0.2);border-radius:4px;background:transparent;font-family:var(--font-sans)}
.ssh-card .ssh-remove:hover{background:rgba(239,125,125,0.1)}
.ssh-card .ssh-test{font-size:10px;color:var(--accent);cursor:pointer;padding:2px 8px;border:1px solid rgba(76,201,216,0.2);border-radius:4px;background:transparent;font-family:var(--font-sans)}
.ssh-card .ssh-test:hover{background:rgba(76,201,216,0.1)}
.ssh-card .ssh-test:***REMOVED***d{opacity:0.4;cursor:not-allowed}

/* scenario chips */
.chips-grid{display:flex;flex-wrap:wrap;gap:8px}
.chip{font-size:12px;padding:8px 16px;border-radius:var(--radius-sm);border:1px solid var(--glass-border-lit);background:var(--glass-bg-hi);color:var(--text-muted);cursor:pointer;transition:all 0.25s;user-select:none;font-family:var(--font-sans)}
.chip:hover{border-color:var(--accent-mid);color:var(--accent)}
.chip.selected{border-color:var(--accent);background:var(--accent-dim);color:var(--accent);box-shadow:0 0 10px rgba(76,201,216,0.1)}

/* scenario prompt */
.scenario-prompt{font-size:12px;color:var(--text-dim);line-height:1.8;background:var(--glass-bg-hi);border:1px solid var(--glass-border);border-radius:var(--radius-sm);padding:16px 18px}
.scenario-prompt em{color:var(--accent);font-style:normal}

/* natural-language hint */
.nl-hint{font-size:10px;color:var(--text-dim);text-align:center;padding-top:8px;border-top:1px solid var(--glass-border);margin-top:4px;line-height:1.6}

/* footer */
.wiz-footer{width:100%;max-width:800px;height:48px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:0 4px}
.wiz-btn{padding:10px 24px;border-radius:var(--radius-sm);font-size:13px;font-weight:600;cursor:pointer;font-family:var(--font-sans);border:1px solid var(--glass-border-lit);background:var(--glass-bg-hi);color:var(--text-muted);transition:all 0.25s;white-space:nowrap}
.wiz-btn:hover{background:var(--accent-dim);border-color:var(--accent-mid);color:var(--accent)}
.wiz-btn.primary{background:rgba(76,201,216,0.13);border-color:var(--accent-mid);color:var(--accent);box-shadow:0 0 12px rgba(76,201,216,0.06)}
.wiz-btn.primary:hover{background:rgba(76,201,216,0.20);box-shadow:0 0 24px rgba(76,201,216,0.14)}
.wiz-btn.primary:***REMOVED***d{opacity:0.35;cursor:not-allowed;box-shadow:none}
.wiz-footer .step-indicator{font-size:11px;color:var(--text-dim);font-family:var(--font-mono)}
</style>
<div class="ambient-wiz"></div><div class="grid-bg"></div>
<div class="wiz-page">
  <div class="wiz-header">
    <div class="wordmark">Omima <span class="accent">Beside</span></div>
    <div class="lead">首次设置向导 — 约 3 分钟完成配置</div>
  </div>
  <div class="progress-bar" id="progress-bar">
    ${[0,1,2,3].map(()=>'<div class="seg"></div>').join("")}
  </div>
  <div class="progress-steps" id="progress-steps">
    ${v.map((f,S)=>'<div class="ps" data-si="'+S+'"><span class="ps-icon">'+f.icon+"</span>"+f.title+"</div>").join("")}
  </div>
  <div class="wiz-card" id="wiz-card"></div>
  <div class="wiz-footer">
    <button class="wiz-btn" id="wiz-prev">← 上一步</button>
    <span class="step-indicator" id="step-indicator">1 / 4</span>
    <button class="wiz-btn primary" id="wiz-next">下一步 →</button>
  </div>
</div>
`;const y=document.getElementById("wiz-card"),_=document.getElementById("wiz-prev"),u=document.getElementById("wiz-next"),k=document.getElementById("step-indicator"),B=document.getElementById("progress-bar"),z=document.getElementById("progress-steps");function A(){B.querySelectorAll(".seg").forEach((h,x)=>{h.className="seg",x<a&&h.classList.add("done"),x===a&&h.classList.add("current")}),z.querySelectorAll(".ps").forEach((h,x)=>{h.className="ps",x<a&&h.classList.add("done"),x===a&&h.classList.add("active")}),k.textContent=a+1+" / "+s}function E(){switch(A(),_.style.visibility=a===0?"hidden":"visible",u.textContent=a===s-1?"✓ 完成":"下一步 →",a){case 0:G();break;case 1:j();break;case 2:ae();break;case 3:fe();break}}function G(){y.innerHTML=`
      <div class="step-title"><span class="st-icon">💻</span> 本地配置</div>
      <div class="step-desc">配置本地 CLI 工具链与暗线（全面加密通信）功能</div>
      <div class="scroll-body">
        <div class="wiz-toggle-row">
          <div class="t-info"><span class="t-label">安装 CLI 工具链</span><span class="t-desc">安装 omima CLI 到本地，启用命令行全面控制能力</span></div>
          <label class="wiz-switch"><input type="checkbox" id="loc-install-cli" ${l.local.install_cli?"checked":""}><span class="slider"></span></label>
        </div>
        <div class="wiz-toggle-row">
          <div class="t-info"><span class="t-label">启用暗线功能</span><span class="t-desc">端到端加密通信隧道，Agent 间全链路保密（安装后默认开启）</span></div>
          <label class="wiz-switch"><input type="checkbox" id="loc-dark-line" ${l.local.enable_dark_line?"checked":""}><span class="slider"></span></label>
        </div>
        <div id="dark-line-extra" style="display:${l.local.enable_dark_line?"":"none"};display:flex;flex-direction:column;gap:14px">
          <div style="font-size:11px;color:var(--text-dim);line-height:1.6;background:rgba(168,140,242,0.06);border:1px solid rgba(168,140,242,0.12);border-radius:var(--radius-sm);padding:12px 14px">
            <span style="color:var(--violet);font-weight:600">🔐 暗线功能说明</span><br>
            暗线 = All-Dark Communication Layer。启动后：<br>
            • 所有 Agent 间 WebSocket 流量走端到端加密<br>
            • Gateway 不可解密通信内容<br>
            • Orchestrator 调度指令签名验证<br>
            • 本地 workspace 文件访问审计日志（仅本地可见）<br>
            <span style="color:var(--amber)">⚠ 暗线与 CLI 绑定，未安装 CLI 则暗线功能不可用</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">工作区根路径</span>
          <input class="wiz-input mono" id="loc-workspace" value="${b(l.local.workspace_root)}" placeholder="D:\\ua-workspaces（留空使用默认）">
        </div>
        <div class="nl-hint">💡 装好 AI + CLI 后，说一句「帮我换工作区到 xxx」就能改。</div>
      </div>
    `,document.getElementById("loc-install-cli").addEventListener("change",f=>{l.local.install_cli=f.target.checked,f.target.checked||(l.local.enable_dark_line=!1,document.getElementById("loc-dark-line").checked=!1)}),document.getElementById("loc-dark-line").addEventListener("change",f=>{l.local.enable_dark_line=f.target.checked;const S=document.getElementById("dark-line-extra");S&&(S.style.display=f.target.checked?"":"none"),f.target.checked&&(l.local.install_cli=!0,document.getElementById("loc-install-cli").checked=!0)})}function j(){const f=c.map((h,x)=>`
      <div class="ssh-card" data-si="${x}">
        <div class="ssh-header">
          <span class="ssh-label">🖥 Host: ${Z(h.host||"(new)")}</span>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="ssh-test" data-si="${x}" title="测试 TCP 连通性">Test</button>
            <span class="ssh-test-result" data-si="${x}" style="font-size:10px;font-family:var(--font-mono);color:var(--text-dim)"></span>
            <button class="ssh-remove" data-si="${x}">移除</button>
          </div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Host 别名</span><input class="wiz-input" data-fi="host" data-si="${x}" value="${b(h.host)}" placeholder="my-server"></div>
          <div class="wiz-col"><span class="wiz-label">主机名 / IP</span><input class="wiz-input mono" data-fi="hostname" data-si="${x}" value="${b(h.hostname)}" placeholder="192.168.1.100"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">用户名</span><input class="wiz-input" data-fi="user" data-si="${x}" value="${b(h.user)}" placeholder="root"></div>
          <div class="wiz-col"><span class="wiz-label">端口</span><input class="wiz-input mono" data-fi="port" data-si="${x}" value="${h.port||22}" placeholder="22" type="number" min="1" max="65535"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">身份文件路径</span>
          <input class="wiz-input mono" data-fi="identity_file" data-si="${x}" value="${b(h.identity_file)}" placeholder="~/.ssh/id_ed25519">
        </div>
      </div>
    `).join("");y.innerHTML=`
      <div class="step-title"><span class="st-icon">🌐</span> 远程配置</div>
      <div class="step-desc">配置 SSH 远程主机连接（等同于 ~/.ssh/config 内容）</div>
      <div class="scroll-body">
        <div id="ssh-list">${f||'<div style="font-size:11px;color:var(--text-dim);text-align:center;padding:20px">暂无远程主机 — 点击「添加主机」开始</div>'}</div>
        <button class="wiz-btn" id="ssh-add" style="align-self:flex-start">＋ 添加主机</button>
        <div class="nl-hint">💡 接上 AI 后，说「加一台 Tokyo 的机器」就能注册远程 Agent。</div>
      </div>
    `;function S(){y.querySelectorAll(".wiz-input").forEach(h=>{h.addEventListener("input",()=>{const x=parseInt(h.dataset.si),R=h.dataset.fi;!isNaN(x)&&c[x]&&(c[x][R]=R==="port"?parseInt(h.value)||22:h.value)})}),y.querySelectorAll(".ssh-remove").forEach(h=>{h.addEventListener("click",()=>{const x=parseInt(h.dataset.si);c.splice(x,1),j()})}),y.querySelectorAll(".ssh-test").forEach(h=>{h.addEventListener("click",async()=>{const x=parseInt(h.dataset.si),R=c[x]||{},F=R.hostname||"",ee=R.port||22,C=y.querySelector(`.ssh-test-result[data-si="${x}"]`);if(!F){C&&(C.textContent="请先填主机名");return}h.***REMOVED***d=!0,C&&(C.textContent="…",C.style.color="var(--text-dim)");try{const U=await P("test_ssh_connection",{hostname:F,port:ee});C&&(C.textContent=U,C.style.color=U.startsWith("✓")?"var(--green)":"var(--red)")}catch{C&&(C.textContent="✗ error",C.style.color="var(--red)")}h.***REMOVED***d=!1})})}document.getElementById("ssh-add").addEventListener("click",()=>{c.push({host:"",hostname:"",user:"",port:22,identity_file:""}),j()}),S()}function ae(){const f=l.ai;y.innerHTML=`
      <div class="step-title"><span class="st-icon">🧠</span> AI 引擎配置</div>
      <div class="step-desc">配置本地 AI 和远程 AI 引擎参数</div>
      <div class="scroll-body">
        <!-- Local AI -->
        <div style="font-size:12px;font-weight:600;color:var(--green);display:flex;align-items:center;gap:6px"><span style="font-size:14px">🖥</span> 本地 AI（个人使用）</div>
        <div style="font-size:10px;color:var(--text-dim);margin-top:-10px">参考 Hermes / Opencode setting.yaml 配置格式</div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Provider</span>
            <select class="wiz-select" id="lai-provider">
              <option value="openai_compatible" ${f.local.provider==="openai_compatible"?"selected":""}>OpenAI Compatible</option>
              <option value="deepseek" ${f.local.provider==="deepseek"?"selected":""}>DeepSeek</option>
              <option value="siliconflow" ${f.local.provider==="siliconflow"?"selected":""}>SiliconFlow</option>
              <option value="groq" ${f.local.provider==="groq"?"selected":""}>Groq</option>
              <option value="anthropic" ${f.local.provider==="anthropic"?"selected":""}>Anthropic</option>
              <option value="openai" ${f.local.provider==="openai"?"selected":""}>OpenAI</option>
            </select>
          </div>
          <div class="wiz-col"><span class="wiz-label">Model</span><input class="wiz-input mono" id="lai-model" value="${b(f.local.model)}" placeholder="deepseek-chat"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">API Key</span><input class="wiz-input mono" id="lai-apikey" value="${b(f.local.api_key)}" type="password" placeholder="sk-..."></div>
          <div class="wiz-col"><span class="wiz-label">Base URL</span><input class="wiz-input mono" id="lai-baseurl" value="${b(f.local.base_url)}" placeholder="https://api.deepseek.com/v1"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Temperature</span><input class="wiz-input mono" id="lai-temp" value="${f.local.temperature}" type="number" min="0" max="2" step="0.1"></div>
          <div class="wiz-col"><span class="wiz-label">Max Tokens</span><input class="wiz-input mono" id="lai-maxtok" value="${f.local.max_tokens}" type="number" min="256" max="131072" step="256"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">Extra JSON（可选，合并到 setting）</span>
          <textarea class="wiz-textarea" id="lai-extra" placeholder='{"max_retries": 3, "timeout_ms": 120000}'>${Z(f.local.extra)}</textarea>
        </div>

        <div style="height:1px;background:var(--glass-border);margin:4px 0"></div>

        <!-- Remote AI -->
        <div style="font-size:12px;font-weight:600;color:var(--accent);display:flex;align-items:center;gap:6px"><span style="font-size:14px">☁️</span> 远程 AI（UAS Agent 注册）</div>
        <div style="font-size:10px;color:var(--text-dim);margin-top:-10px">远程 Agent 注册到 UAS 编排器所需的额外参数</div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Provider</span>
            <select class="wiz-select" id="rai-provider">
              <option value="openai_compatible" ${f.remote.provider==="openai_compatible"?"selected":""}>OpenAI Compatible</option>
              <option value="deepseek" ${f.remote.provider==="deepseek"?"selected":""}>DeepSeek</option>
              <option value="siliconflow" ${f.remote.provider==="siliconflow"?"selected":""}>SiliconFlow</option>
              <option value="groq" ${f.remote.provider==="groq"?"selected":""}>Groq</option>
              <option value="anthropic" ${f.remote.provider==="anthropic"?"selected":""}>Anthropic</option>
            </select>
          </div>
          <div class="wiz-col"><span class="wiz-label">Model</span><input class="wiz-input mono" id="rai-model" value="${b(f.remote.model)}" placeholder="deepseek-chat"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">API Key</span><input class="wiz-input mono" id="rai-apikey" value="${b(f.remote.api_key)}" type="password" placeholder="sk-..."></div>
          <div class="wiz-col"><span class="wiz-label">Base URL</span><input class="wiz-input mono" id="rai-baseurl" value="${b(f.remote.base_url)}" placeholder="https://api.deepseek.com/v1"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Temperature</span><input class="wiz-input mono" id="rai-temp" value="${f.remote.temperature}" type="number" min="0" max="2" step="0.1"></div>
          <div class="wiz-col"><span class="wiz-label">Max Tokens</span><input class="wiz-input mono" id="rai-maxtok" value="${f.remote.max_tokens}" type="number" min="256" max="131072" step="256"></div>
        </div>

        <div style="font-size:11px;font-weight:600;color:var(--violet);margin-top:4px">🔗 UAS 注册参数（远程 Agent 接入必填）</div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">公网 IP</span><input class="wiz-input mono" id="rai-ip" value="${b(f.remote.public_ip)}" placeholder="123.45.67.89"></div>
          <div class="wiz-col"><span class="wiz-label">花名</span><input class="wiz-input mono" id="rai-hua" value="${b(f.remote.hua_name)}" placeholder="老三 / 老何 / SCC"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Agent 名称</span><input class="wiz-input mono" id="rai-agentname" value="${b(f.remote.agent_name)}" placeholder="老三"></div>
          <div class="wiz-col"><span class="wiz-label">Agent 类型</span>
            <select class="wiz-select" id="rai-agenttype">
              <option value="reasonix" ${f.remote.agent_type==="reasonix"?"selected":""}>Reasonix</option>
              <option value="claude_code" ${f.remote.agent_type==="claude_code"?"selected":""}>Claude Code</option>
              <option value="opencode" ${f.remote.agent_type==="opencode"?"selected":""}>Opencode</option>
              <option value="hermes" ${f.remote.agent_type==="hermes"?"selected":""}>Hermes</option>
            </select>
          </div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Gateway URL</span><input class="wiz-input mono" id="rai-gateway" value="${b(f.remote.gateway_url)}" placeholder="ws://111.228.42.18:8001"></div>
          <div class="wiz-col"><span class="wiz-label">Orchestrator URL</span><input class="wiz-input mono" id="rai-orch" value="${b(f.remote.orchestrator_url)}" placeholder="http://111.228.42.18:8000"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Gateway 用户名</span><input class="wiz-input mono" id="rai-gwuser" value="${b(f.remote.gateway_username)}" placeholder="admin"></div>
          <div class="wiz-col"><span class="wiz-label">Gateway 密码</span><input class="wiz-input mono" id="rai-gwpass" value="${b(f.remote.gateway_password)}" type="password" placeholder="****"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">Extra JSON（可选）</span>
          <textarea class="wiz-textarea" id="rai-extra" placeholder='{"skill_path": "/path/to/SKILL.md"}'>${Z(f.remote.extra)}</textarea>
        </div>
        <div class="nl-hint">💡 接上 AI 后，说「把模型换到 Groq llama」就能切引擎。</div>
      </div>
    `}const Y=[{id:"weekly-report",icon:"📋",label:"创作工作周报",prompt:"你可以提供：本周完成事项、下周计划、遇到的问题、需要的资源支持"},{id:"short-video",icon:"🎬",label:"创作短视频",prompt:"你可以提供：视频主题、目标受众、时长要求、参考风格、关键信息点"},{id:"make-software",icon:"⚙️",label:"制作软件",prompt:"你可以提供：功能需求、技术栈偏好、目标平台、UI 参考、时间节点"},{id:"fix-code",icon:"🔧",label:"修正代码",prompt:"你可以提供：出错的代码片段、报错信息、期望行为、运行环境"},{id:"mini-program",icon:"📱",label:"写个小程序",prompt:"你可以提供：小程序类型（微信/支付宝）、核心功能、UI 参考、后端需求"},{id:"online-store",icon:"🛒",label:"验证开网店的想法",prompt:"你可以提供：产品品类、目标市场、预算范围、竞争对手参考、已有资源"},{id:"startup",icon:"🚀",label:"创业规划",prompt:"你可以提供：创业方向、团队情况、资金现状、目标里程碑、最担心的风险"},{id:"anniversary",icon:"💝",label:"记住纪念日并到期提醒",prompt:"你可以提供：纪念日名称、日期、提醒提前天数、庆祝方式偏好"},{id:"api-expiry",icon:"🔑",label:"记住免费 API 及期限",prompt:"你可以提供：API 名称（如 Groq）、获取日期、免费期限、API Key（加密存储）"},{id:"carrier-pwd",icon:"📞",label:"记住运营商密码",prompt:"你可以提供：运营商名称、账号、密码（加密存储）、套餐到期日"},{id:"doc-proofread",icon:"📝",label:"文档校对与润色",prompt:"你可以提供：原始文档、目标语气、字数限制、需要保留的关键信息"},{id:"data-analyze",icon:"📊",label:"数据分析",prompt:"你可以提供：数据文件（CSV/Excel）、分析目标、关心的维度、输出格式"},{id:"schedule-planner",icon:"🗓",label:"日程规划",prompt:"你可以提供：待办事项、优先级、时间约束、参与人、偏好时段"},{id:"knowledge-qa",icon:"📚",label:"知识问答",prompt:"你可以提供：问题领域、具体问题、已有知识、期望答案深度"},{id:"creative-write",icon:"✨",label:"创意写作",prompt:"你可以提供：文体类型、主题、字数、风格参考、关键元素"},{id:"translate",icon:"🌍",label:"翻译润色",prompt:"你可以提供：原文、目标语言、风格要求（正式/口语）、术语表"}];function fe(){const f=Y.map(h=>`<span class="chip${d.includes(h.id)?" selected":""}" data-sid="${h.id}">${h.icon} ${h.label}</span>`).join(""),S=Y.filter(h=>d.includes(h.id)).map(h=>`<div style="margin-bottom:10px"><em>${h.icon} ${h.label}：</em>${h.prompt}</div>`).join("");y.innerHTML=`
      <div class="step-title"><span class="st-icon">🎯</span> 应用场景配置</div>
      <div class="step-desc">选择你常用的场景，Omima Beside 会针对性优化工作流</div>
      <div class="scroll-body">
        <div style="font-size:11px;color:var(--text-muted)">点击选择你最常用的场景（可多选）</div>
        <div class="chips-grid" id="chips-grid">${f}</div>
        ${S?`
        <div style="font-size:11px;font-weight:600;color:var(--accent);margin-top:8px">💡 已选场景引导</div>
        <div class="scenario-prompt">${S}</div>
        `:'<div style="font-size:11px;color:var(--text-dim);text-align:center;padding:24px">👆 上方点击选择你感兴趣的场景，查看引导提示</div>'}
        <div style="font-size:10px;color:var(--text-dim);line-height:1.7;margin-top:4px">
          <span style="color:var(--violet)">💬 你的专属 AI 助手已就绪。</span> 选好场景后，Omima Beside 会在对应模式下启动最佳 Agent 组合，自动匹配任务类型与你选择的偏好。你可以随时说：<br>
          "老三，帮我写周报" / "老何，review 这段代码" / "上春茶，帮我想个创意"
        </div>
        <div class="nl-hint">💡 随时说「我改主意了，新的场景是 xxx」就能调整偏好。</div>

        <div style="background:rgba(125,220,154,0.05);border:1px solid rgba(125,220,154,0.15);border-radius:var(--radius-sm);padding:14px 16px;margin-top:8px">
          <div style="font-size:12px;font-weight:600;color:var(--green);margin-bottom:6px">✨ 这是你最后一次填表单</div>
          <div style="font-size:11px;color:var(--text-muted);line-height:1.7">
            一旦本地 AI 和 CLI 就绪，<span style="color:var(--accent)">自然语言就是你唯一的配置界面</span>。<br><br>
            想改任何设置？直接说话：<br>
            <span style="color:var(--text-dim)">"加一台新加坡服务器"</span>　→　SSH config 自动写入<br>
            <span style="color:var(--text-dim)">"把 AI 换成 Groq，模型 llama-3.3-70b"</span>　→　引擎切换<br>
            <span style="color:var(--text-dim)">"记住我妈生日，提前三天提醒"</span>　→　场景自动注册<br>
            <span style="color:var(--text-dim)">"帮我把工作区改到 D:\\projects"</span>　→　路径更新<br><br>
            表单只是初始布线。从点击「完成」那一刻起，对话即配置。
          </div>
        </div>
      </div>
    `,document.querySelectorAll("#chips-grid .chip").forEach(h=>{h.addEventListener("click",()=>{const x=h.dataset.sid;d.includes(x)?d=d.filter(R=>R!==x):d.push(x),fe()})})}function ie(){var f,S,h,x,R,F,ee,C,U,n,i,r,o,p,g,m,w,M,$,L,H,K,q,I,W;switch(a){case 0:{l.local.install_cli=((f=document.getElementById("loc-install-cli"))==null?void 0:f.checked)||!1,l.local.enable_dark_line=((S=document.getElementById("loc-dark-line"))==null?void 0:S.checked)||!1,l.local.workspace_root=((h=document.getElementById("loc-workspace"))==null?void 0:h.value)||"";break}case 1:{l.remote.ssh_configs=[...c];break}case 2:{l.ai.local.provider=((x=document.getElementById("lai-provider"))==null?void 0:x.value)||"openai_compatible",l.ai.local.model=((R=document.getElementById("lai-model"))==null?void 0:R.value)||"",l.ai.local.api_key=((F=document.getElementById("lai-apikey"))==null?void 0:F.value)||"",l.ai.local.base_url=((ee=document.getElementById("lai-baseurl"))==null?void 0:ee.value)||"",l.ai.local.temperature=parseFloat((C=document.getElementById("lai-temp"))==null?void 0:C.value)||.7,l.ai.local.max_tokens=parseInt((U=document.getElementById("lai-maxtok"))==null?void 0:U.value)||4096,l.ai.local.extra=((n=document.getElementById("lai-extra"))==null?void 0:n.value)||"{}",l.ai.remote.provider=((i=document.getElementById("rai-provider"))==null?void 0:i.value)||"openai_compatible",l.ai.remote.model=((r=document.getElementById("rai-model"))==null?void 0:r.value)||"",l.ai.remote.api_key=((o=document.getElementById("rai-apikey"))==null?void 0:o.value)||"",l.ai.remote.base_url=((p=document.getElementById("rai-baseurl"))==null?void 0:p.value)||"",l.ai.remote.temperature=parseFloat((g=document.getElementById("rai-temp"))==null?void 0:g.value)||.7,l.ai.remote.max_tokens=parseInt((m=document.getElementById("rai-maxtok"))==null?void 0:m.value)||4096,l.ai.remote.public_ip=((w=document.getElementById("rai-ip"))==null?void 0:w.value)||"",l.ai.remote.hua_name=((M=document.getElementById("rai-hua"))==null?void 0:M.value)||"",l.ai.remote.gateway_url=(($=document.getElementById("rai-gateway"))==null?void 0:$.value)||"",l.ai.remote.orchestrator_url=((L=document.getElementById("rai-orch"))==null?void 0:L.value)||"",l.ai.remote.gateway_username=((H=document.getElementById("rai-gwuser"))==null?void 0:H.value)||"",l.ai.remote.gateway_password=((K=document.getElementById("rai-gwpass"))==null?void 0:K.value)||"",l.ai.remote.agent_name=((q=document.getElementById("rai-agentname"))==null?void 0:q.value)||"",l.ai.remote.agent_type=((I=document.getElementById("rai-agenttype"))==null?void 0:I.value)||"reasonix",l.ai.remote.extra=((W=document.getElementById("rai-extra"))==null?void 0:W.value)||"{}";break}case 3:{l.scenarios=[...d];break}}}async function oe(){ie();const f={local:l.local,remote:{ssh_configs:l.remote.ssh_configs},ai:{local:{...l.ai.local},remote:{...l.ai.remote}},scenarios:l.scenarios};try{await P("save_config",{config:f});const S=l.ai.remote.orchestrator_url;S&&await P("set_orchestrator_url",{url:S}).catch(()=>{}),l.local.install_cli&&localStorage.setItem("omima_cli_pending_install","1")}catch(S){console.error("Wizard: save failed",S)}typeof t=="function"&&t()}_.addEventListener("click",()=>{ie(),a>0&&(a--,E())}),u.addEventListener("click",()=>{ie(),a<s-1?(a++,E()):oe()}),document.addEventListener("keydown",function(S){S.key==="Enter"&&!S.target.closest("textarea")&&(S.preventDefault(),u.click())}),E();function Z(f){return f?String(f).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"):""}function b(f){return f?String(f).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;"):""}}const st="http://111.228.42.18:8000";function Pt(e){let t=[],a=null;e.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --ob1:#05050a;--ob2:#080817;--ob3:#11101d;--ob4:#151426;--ob5:#1b1930;
  --b1:rgba(196,199,211,.12);--b2:rgba(218,222,235,.22);
  --t1:#f0f1f6;--t2:#a4a5b2;--t3:#696b78;
  --ac:#9278f2;--cyan:#64d4c6;--gr:#79d69d;--am:#d2aa62;--er:#e56d67;
  --fs:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif;
  --fm:"SF Mono","Cascadia Code","Fira Code","Consolas",monospace;
}
.tl-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 43% 18%,rgba(111,91,215,.15),transparent 34%),linear-gradient(145deg,#05050a 0%,#080817 54%,#06050d 100%);position:relative;overflow:hidden}
.tl-page::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.022) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.022) 1px,transparent 1px);background-size:16px 16px,16px 16px,4px 4px,4px 4px;opacity:.82;pointer-events:none}
.tl-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:rgba(8,8,23,.78);position:relative;z-index:1}
.tl-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}.tl-back{font:700 12px var(--fm);color:var(--t3)}.tl-title{font-size:15px;font-weight:780}.tl-subtitle{font:650 11px var(--fm);color:var(--t3)}
.tl-actions{display:flex;align-items:center;gap:8px}.tl-btn{height:32px;padding:0 12px;border-radius:11px;border:1px solid var(--b1);background:rgba(12,12,22,.58);color:var(--t2);font:750 12px var(--fs);cursor:pointer}.tl-btn:hover{border-color:rgba(146,120,242,.30);background:rgba(146,120,242,.12);color:var(--t1)}
.tl-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:320px minmax(0,1fr);gap:0;overflow:hidden}
.tl-side{border-right:1px solid var(--b1);background:rgba(8,8,23,.58);display:flex;flex-direction:column;min-height:0}
.tl-search{padding:12px;border-bottom:1px solid var(--b1)}.tl-input{width:100%;height:34px;border-radius:11px;border:1px solid var(--b1);background:rgba(5,5,10,.72);color:var(--t1);padding:0 12px;outline:none;font:650 12px var(--fs)}.tl-input:focus{border-color:rgba(146,120,242,.42);box-shadow:0 0 0 3px rgba(146,120,242,.10)}
.tl-task-list{flex:1;min-height:0;overflow:auto;padding:10px}.tl-task-list::-webkit-scrollbar,.tl-stream::-webkit-scrollbar{width:3px}.tl-task-list::-webkit-scrollbar-thumb,.tl-stream::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.tl-task{border:1px solid var(--b1);background:rgba(12,12,22,.52);border-radius:12px;padding:11px;margin-bottom:8px;cursor:pointer}.tl-task:hover{border-color:var(--b2);background:rgba(24,22,40,.70)}.tl-task.active{border-color:rgba(146,120,242,.36);background:rgba(146,120,242,.12)}
.tl-task-title{font-size:13px;font-weight:740;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tl-task-meta{margin-top:5px;font:650 11px var(--fm);color:var(--t3)}
.tl-main{min-width:0;display:flex;flex-direction:column;min-height:0}
.tl-head{height:58px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-bottom:1px solid var(--b1);background:rgba(8,8,23,.34)}
.tl-head-title{font-size:14px;font-weight:760}.tl-head-note{margin-top:4px;font:650 11px var(--fm);color:var(--t3)}
.tl-stream{flex:1;min-height:0;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px}
.tl-event{display:grid;grid-template-columns:90px 1fr;gap:14px;border:1px solid var(--b1);background:linear-gradient(180deg,rgba(24,22,40,.66),rgba(11,10,22,.58));border-radius:14px;padding:13px 14px}
.tl-time{font:700 11px var(--fm);color:var(--t3);padding-top:2px}.tl-event-title{font-size:13px;font-weight:760;color:var(--t1)}.tl-event-body{margin-top:6px;font-size:12px;line-height:1.65;color:var(--t2);word-break:break-word}.tl-event-tool{border-color:rgba(210,170,98,.22)}.tl-event-thinking{border-color:rgba(146,120,242,.24)}.tl-event-final{border-color:rgba(100,212,198,.24)}
.tl-pill{display:inline-flex;height:22px;align-items:center;padding:0 8px;border-radius:999px;border:1px solid var(--b1);font:750 10px var(--fm);color:var(--t3);margin-right:7px}.tl-pill.thinking{color:#b8a8ff;border-color:rgba(146,120,242,.28);background:rgba(146,120,242,.09)}.tl-pill.tool{color:var(--am);border-color:rgba(210,170,98,.28);background:rgba(210,170,98,.09)}.tl-pill.final{color:var(--cyan);border-color:rgba(100,212,198,.28);background:rgba(100,212,198,.09)}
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
</div>`;const s=e.querySelector("#tl-back"),c=e.querySelector("#tl-refresh"),d=e.querySelector("#tl-search");s.addEventListener("click",()=>{typeof e._onTimelineBack=="function"?e._onTimelineBack():typeof e._onBack=="function"&&e._onBack()}),c.addEventListener("click",l),d.addEventListener("input",v),l();async function l(){try{const u=await Nt();t=Array.isArray(u==null?void 0:u.tasks)?u.tasks:[],v(),t.length&&!a&&y(t[0]),t.length||Ke("暂无任务可复盘")}catch(u){Ke(`读取失败：${String(u).slice(0,80)}`)}}function v(){const u=e.querySelector("#tl-task-list"),k=(d.value||"").toLowerCase(),B=t.filter(z=>String(z.title||z.name||z.id||"").toLowerCase().includes(k));u.innerHTML=B.length?B.slice(0,40).map(z=>`<div class="tl-task${(a==null?void 0:a.id)===z.id?" active":""}" data-id="${te(z.id||"")}"><div class="tl-task-title">${te(z.title||z.name||z.id||"未命名任务")}</div><div class="tl-task-meta">${te(z.status||"未知")} · ${te(z.agent_id||z.created_by||"待分配")}</div></div>`).join(""):'<div class="tl-empty" style="height:160px">没有匹配任务</div>',u.querySelectorAll(".tl-task").forEach(z=>{z.addEventListener("click",()=>{const A=t.find(E=>String(E.id)===z.dataset.id);A&&y(A)})})}async function y(u){a=u,v(),e.querySelector("#tl-current-title").textContent=u.title||u.name||u.id||"未命名任务",e.querySelector("#tl-current-note").textContent=`${u.status||"未知状态"} · ${u.agent_id||u.created_by||"待分配"}`,e.querySelector("#tl-stream").innerHTML='<div class="tl-empty">正在读取事件</div>';const k=await Ot(u);_(k,u)}function _(u,k){const B=e.querySelector("#tl-stream"),z=Rt(u,k);B.innerHTML=z.map(A=>{const E=A.tone||"thinking";return`<article class="tl-event tl-event-${E}">
        <div class="tl-time">${te(A.time)}</div>
        <div>
          <span class="tl-pill ${E}">${te(A.label)}</span>
          <div class="tl-event-title">${te(A.title)}</div>
          <div class="tl-event-body">${te(A.body)}</div>
        </div>
      </article>`}).join("")}}async function Nt(){try{return await P("fetch_orchestrator_data")}catch{try{const e=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(e.length)return{tasks:e,devFallback:!0}}catch{}try{const e=await fetch(`${st}/tasks`,{headers:{Accept:"application/json"}}),t=e.ok?await e.json():[];return{tasks:Array.isArray(t)?t:(t==null?void 0:t.tasks)||[],devFallback:!0}}catch{return{tasks:[],devFallback:!0}}}}async function Ot(e){if(!(e!=null&&e.id))return[];try{const t=await fetch(`${st}/events?task_id=${encodeURIComponent(e.id)}`,{headers:{Accept:"application/json"}});if(!t.ok)return[];const a=await t.json();return Array.isArray(a)?a:(a==null?void 0:a.events)||[]}catch{return[]}}function Rt(e,t){return e!=null&&e.length?e.slice(-80).map(a=>{const s=String(a.type||a.event_type||"event").toLowerCase(),c=s.includes("tool")?"tool":s.includes("finish")||s.includes("done")||s.includes("complete")?"final":"thinking";return{tone:c,label:c==="tool"?"工具":c==="final"?"结论":"过程",title:Ht(s),body:a.message||a.text||a.summary||JSON.stringify(a.payload||a.data||a).slice(0,300),time:qt(a.ts||a.time||a.created_at)}}):[{tone:"thinking",label:"过程",title:"任务已进入复盘视图",body:(t==null?void 0:t.title)||(t==null?void 0:t.id)||"当前任务暂无事件流。",time:"现在"},{tone:"tool",label:"证据",title:"事件记录未返回",body:"后续接入 Gateway / Orchestrator 事件后，这里会展示工具调用、证据、门禁与回放记录。",time:"待同步"},{tone:"final",label:"结论",title:"等待最终输出",body:"最终结论会和过程、工具记录分层展示，避免大信息量时混在一起。",time:"待同步"}]}function Ht(e){return e.includes("tool")?"工具调用":e.includes("gate")?"铁律 / ILS 门禁":e.includes("rag")||e.includes("memory")?"记忆命中":e.includes("complete")||e.includes("done")||e.includes("finish")?"最终输出":e.includes("error")||e.includes("fail")?"异常":"推理过程"}function qt(e){if(!e)return"--:--";const t=new Date(e);return Number.isNaN(t.getTime())?String(e).slice(0,12):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function Ke(e){const t=document.querySelector("#tl-stream");t&&(t.innerHTML=`<div class="tl-empty">${te(e)}</div>`)}function te(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}var Je;(function(e){e.WINDOW_RESIZED="tauri://resize",e.WINDOW_MOVED="tauri://move",e.WINDOW_CLOSE_REQUESTED="tauri://close-requested",e.WINDOW_DESTROYED="tauri://destroyed",e.WINDOW_FOCUS="tauri://focus",e.WINDOW_BLUR="tauri://blur",e.WINDOW_SCALE_FACTOR_CHANGED="tauri://scale-change",e.WINDOW_THEME_CHANGED="tauri://theme-changed",e.WINDOW_CREATED="tauri://window-created",e.WINDOW_SUSPENDED="tauri://suspended",e.WINDOW_RESUMED="tauri://resumed",e.WEBVIEW_CREATED="tauri://webview-created",e.DRAG_ENTER="tauri://drag-enter",e.DRAG_OVER="tauri://drag-over",e.DRAG_DROP="tauri://drag-drop",e.DRAG_LEAVE="tauri://drag-leave"})(Je||(Je={}));async function Wt(e,t){window.__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener(e,t),await P("plugin:event|unlisten",{event:e,eventId:t})}async function ot(e,t,a){var s;const c=(s=void 0)!==null&&s!==void 0?s:{kind:"Any"};return P("plugin:event|listen",{event:e,target:c,handler:He(t)}).then(d=>async()=>Wt(e,d))}const lt="http://111.228.42.18:8001";let X=null,_e=null,ne=null,Ve=!1,Ie=!1;const de=new Map,be=new Map;function se(e){try{P("gw_log",{msg:String(e)})}catch{}}function Dt(e){if(!(!e||!e.event_id))try{localStorage.setItem("OMIMA_CHAT_LAST_EVENT_ID",String(e.event_id))}catch{}}function Gt(e){if(!(!X||X.readyState!==WebSocket.OPEN||!(e!=null&&e.event_id)))try{X.send(JSON.stringify({type:"event:ack",event_key:"chat",event_id:e.event_id,status:"ack",ts:new Date().toISOString()}))}catch(t){console.warn("[GW-dev] ack failed",t)}}function jt(e){if(!(!X||X.readyState!==WebSocket.OPEN||!(e!=null&&e.connection_id)))try{X.send(JSON.stringify({type:"client.ready",connection_id:e.connection_id,ts:new Date().toISOString()})),Ie=!0,ct({useRustReplay:!1})}catch(t){console.warn("[GW-dev] client.ready failed",t)}}function Ft(e){return e?e.accepted===!0||e.status==="accepted"||e.status==="sent"?typeof e.delivered_to_connections=="number"?e.delivered_to_connections>0:e.target_connected!==!1:!1:!0}function Ae(e){Dt(e),Gt(e);const t=e.conv_id||"";if(se(`routeChatEvent conv=${t} hasListener=${de.has(t)} keys=[${[...de.keys()].join(",")}]`),t&&de.has(t)){de.get(t)(e);return}if(t){const a=be.get(t)||[];a.push(e),be.set(t,a),se(`queued event without active listener conv=${t}`),console.warn("[CHAT] queued event without active listener",{convId:t,from:e.from_agent_id||e.from})}else se("dropped event without conv_id"),console.warn("[CHAT] dropped event without conv_id",e)}let Le=!1;async function ct({useRustReplay:e=!1}={}){if(Le)return;let t="";try{t=localStorage.getItem("OMIMA_CHAT_LAST_EVENT_ID")||""}catch{}if(t){Le=!0;try{let a;if(e)a=await P("replay_gateway_chat_events",{since_event_id:t});else{const c=new URLSearchParams({event_key:"chat",since_event_id:t}),d=await fetch(`${lt}/events/replay?${c.toString()}`);if(!d.ok)throw new Error(`HTTP ${d.status}`);a=await d.json()}const s=Array.isArray(a==null?void 0:a.events)?a.events:[];for(const c of s)((c==null?void 0:c.type)||"")==="chat"&&Ae(c);s.length&&se(`replayed chat events count=${s.length} since=${t}`)}catch(a){se(`chat replay failed since=${t} err=${a}`),console.warn("[CHAT] replay failed",a)}finally{Le=!1}}}function Ye(e){const t=be.get(e);if(!(!t||t.length===0)){be.delete(e);for(const a of t)Ae(a)}}async function Me(){if(Ve)return!0;try{return await P("listen_gateway_ws",{token:_e||""}),await ot("chat-message",c=>{se("tauriListen chat-message FIRED"),Ae(c.payload||c)}),Ve=!0,se("ensureChatReceive: Rust WS path active (listener registered)"),console.log("[GW-Rust] WS listener active"),!0}catch(c){se(`ensureChatReceive: Rust path THREW ${c} → browser fallback`),console.warn("[GW] Tauri WS unavailable, falling back to browser WS:",c)}if(X&&X.readyState===WebSocket.OPEN)return!0;try{const c=localStorage.getItem("OMIMA_CLIENT_APP_ID");if(c){const d=JSON.parse(c);ne=d.app_id,_e=d.token||null}else ne="omima-cockpit"}catch{ne="omima-cockpit"}const e=new URLSearchParams;ne&&e.set("app_id",ne),_e&&e.set("token",_e);const t=e.toString(),a=`ws://111.228.42.18:8001/ws${t?"?"+t:""}`,s=new WebSocket(a);return X=s,s.onopen=()=>console.log("[GW-dev] WS connected"),s.onclose=()=>{X=null,Ie=!1,setTimeout(Me,3e3)},s.onerror=c=>console.warn("[GW-dev] WS error",c),s.onmessage=c=>{let d;try{d=JSON.parse(c.data)}catch{return}(d.type||"")==="server:welcome"&&jt(d),(d.type||"")==="chat"&&Ae(d)},new Promise(c=>{s.onopen=async()=>{console.log("[GW-dev] WS connected"),c(!0)},s.onerror=()=>c(!1)})}async function Ut(){return await pt(),Me()}async function Kt(e=3e3){if(Ie||re.state==="ready")return!0;if(!await Me())return!1;const a=Date.now()+e;for(;Date.now()<a;){if(Ie||re.state==="ready")return!0;await new Promise(s=>setTimeout(s,100))}return!1}let re={state:"init"},Ze=!1;function dt(){const e=document.getElementById("ch-ws-status");if(!e)return;const t=re.state;let a="",s="连接中";t==="ready"?(a="connected",s="在线"):t==="connected"?(a="connecting",s="握手中"):t==="error"?(a="error",s=re.has_token?"连接失败":"未登录"):t==="disconnected"?(a="disconnected",s="重连中"):t==="connecting"&&(a="connecting",s=(re.has_token,"连接中")),e.className="ch-ws-pill"+(a?" "+a:"");const c=e.querySelector(".ws-label");c&&(c.textContent=s),e.title=re.err||""}async function pt(){if(!Ze){Ze=!0;try{await ot("gw-ws-status",e=>{re=e.payload||e||{},dt(),re.state==="ready"&&ct({useRustReplay:!0})})}catch{}}}function Jt(e){if(!e)return"";let t=ce(e);return t=t.replace(/```(\w*)\n([\s\S]*?)```/g,(a,s,c)=>{const d=Vt(c.trim(),s||"");return`<pre class="md-code-block"><code class="md-code${s?" lang-"+ce(s):""}">${d}</code></pre>`}),t=t.replace(/`([^`]+)`/g,'<code class="md-inline-code">$1</code>'),t=t.replace(/\*\*\*(.+?)\*\*\*/g,"<strong><em>$1</em></strong>"),t=t.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>"),t=t.replace(/\*(.+?)\*/g,"<em>$1</em>"),t=t.replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener" class="md-link">$1</a>'),t=t.replace(/^### (.+)$/gm,'<h4 class="md-h4">$1</h4>'),t=t.replace(/^## (.+)$/gm,'<h3 class="md-h3">$1</h3>'),t=t.replace(/^# (.+)$/gm,'<h2 class="md-h2">$1</h2>'),t=t.replace(/^[*-] (.+)$/gm,'<li class="md-li">$1</li>'),t=t.replace(/((?:<li class="md-li">.*<\/li>\n?)+)/g,'<ul class="md-ul">$1</ul>'),t=t.replace(/^&gt; (.+)$/gm,'<blockquote class="md-blockquote">$1</blockquote>'),t=t.replace(/^(---|\*\*\*)$/gm,'<hr class="md-hr">'),t=t.replace(/\n/g,"<br>"),t}function Vt(e,t){let a=e;a=a.replace(/(&quot;(?:[^&]|&(?!quot;))*&quot;)/g,'<span class="syn-string">$1</span>'),a=a.replace(/(&#39;(?:[^&]|&(?!#39;))*&#39;)/g,'<span class="syn-string">$1</span>'),a=a.replace(/(`[^`]*`)/g,'<span class="syn-string">$1</span>'),t==="python"||t==="py"||t==="sh"||t==="bash"||t==="yaml"||t==="yml"?a=a.replace(/(#.*)/g,'<span class="syn-comment">$1</span>'):(a=a.replace(/(\/\/.*)/g,'<span class="syn-comment">$1</span>'),a=a.replace(/(\/\*[\s\S]*?\*\/)/g,'<span class="syn-comment">$1</span>'));const s="\\b(?:function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|async|await|try|catch|throw|import|export|default|from|true|false|null|undefined|def|class|import|from|return|if|elif|else|for|while|in|is|not|and|or|True|False|None|with|as|yield|raise|except|finally|pass|print|echo|exit|source|export|local)\\b";return a=a.replace(new RegExp(s,"g"),'<span class="syn-keyword">$&</span>'),a=a.replace(/\b(\d+\.?\d*)\b/g,'<span class="syn-number">$1</span>'),a}function ce(e){return e?String(e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"):""}const Qe=["#4cc9d8","#a78bfa","#34d399","#fbbf24","#f87171","#60a5fa"];function gt(e){let t=0;for(let a=0;a<e.length;a++)t=e.charCodeAt(a)+((t<<5)-t);return Qe[Math.abs(t)%Qe.length]}function Xe(e){return gt(e)}function Yt(e){return gt(e)}function Zt(e){if(!e)return new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"});const t=new Date(e);return isNaN(t.getTime())?new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function Qt(e,t){let a=[],s=null,c=!1,d=0,l=null,v=null;const y=`
<style>
.chat-shell{height:100%;display:flex;flex-direction:column;background:radial-gradient(circle at 55% 18%,rgba(111,91,215,.16),transparent 36%),linear-gradient(180deg,#080817 0%,#070713 58%,#06050d 100%);color:#f0f1f6}
.chat-topbar{height:52px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 16px;border-bottom:1px solid rgba(196,199,211,.10);background:rgba(10,10,24,.62);flex-shrink:0}
.chat-peer{display:flex;align-items:center;gap:10px;min-width:0}.chat-peer-avatar{width:34px;height:34px;border-radius:10px;display:none;align-items:center;justify-content:center;color:white;font-weight:750;font-size:12px;flex-shrink:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}.chat-peer-title{font-size:14px;font-weight:700;color:#f0f1f6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.chat-peer-meta{margin-top:2px;font:600 11px var(--font-mono);color:#696b78}
.chat-top-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}.ch-ws-pill{height:24px;display:inline-flex;align-items:center;gap:6px;padding:0 9px;border-radius:999px;border:1px solid rgba(196,199,211,.13);background:rgba(12,12,24,.56);color:#a4a5b2;font:700 11px var(--font-mono)}.ch-ws-pill .ws-dot{width:6px;height:6px;border-radius:999px;background:#696b78}.ch-ws-pill.connected{border-color:rgba(100,212,198,.20);background:rgba(100,212,198,.06);color:#64d4c6}.ch-ws-pill.connected .ws-dot{background:#64d4c6}.ch-ws-pill.error{border-color:rgba(229,109,103,.22);background:rgba(229,109,103,.07);color:#e56d67}.ch-ws-pill.error .ws-dot{background:#e56d67}.ch-ws-pill.disconnected{border-color:rgba(210,170,98,.24);background:rgba(210,170,98,.07);color:#d2aa62}.ch-ws-pill.disconnected .ws-dot{background:#d2aa62}
.chat-close{width:28px;height:28px;border-radius:8px;border:1px solid rgba(196,199,211,.12);background:transparent;color:#696b78;cursor:pointer;font-size:15px;transition:all .12s}.chat-close:hover{color:#f0f1f6;border-color:rgba(196,199,211,.22);background:rgba(12,12,24,.55)}
.chat-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 16px}.chat-scroll::-webkit-scrollbar{width:4px}.chat-scroll::-webkit-scrollbar-thumb{background:rgba(196,199,211,.12);border-radius:2px}.chat-thread{max-width:860px;margin:0 auto;min-height:100%;display:flex;flex-direction:column}.chat-empty{margin:auto;color:#696b78;text-align:center;font-size:14px}.chat-empty-title{color:#a4a5b2;font-size:15px;font-weight:700;margin-bottom:6px}
@keyframes msg-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:translateY(0)}}.msg-in{animation:msg-in .16s ease-out}.ch-row{display:flex;gap:10px;margin-top:14px;align-items:flex-start}.ch-row.user{justify-content:flex-end}.ch-row.agent{justify-content:flex-start}.ch-row.compact{margin-top:5px}.ch-avatar{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:white;font-weight:750;font-size:10px;flex-shrink:0}.ch-message{max-width:min(660px,78%);display:flex;flex-direction:column}.ch-row.user .ch-message{align-items:flex-end}.ch-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:600 11px var(--font-mono);color:#696b78}.ch-row.user .ch-meta{flex-direction:row-reverse}.ch-name{color:#a4a5b2}.ch-bubble{border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.65;word-break:break-word;border:1px solid transparent}.ch-row.user .ch-bubble{background:rgba(146,120,242,.13);border-color:rgba(146,120,242,.26);color:#f0f1f6;border-top-right-radius:3px}.ch-row.agent .ch-bubble{background:rgba(207,211,221,.050);border-color:rgba(207,211,221,.10);color:#d9dbe5;border-top-left-radius:3px}
.ch-typing-dots span{display:inline-block;width:5px;height:5px;border-radius:50%;background:#64d4c6;margin:0 2px;animation:type-dot 1.4s infinite}@keyframes type-dot{0%,60%,100%{opacity:.25;transform:scale(.8)}30%{opacity:1;transform:scale(1.15)}}.ch-typing-dots span:nth-child(2){animation-delay:.2s}.ch-typing-dots span:nth-child(3){animation-delay:.4s}
.ch-bubble .md-code-block{background:rgba(6,6,15,.70);border:1px solid rgba(196,199,211,.14);border-left:2px solid rgba(100,212,198,.24);border-radius:7px;padding:10px 12px;margin:8px 0;overflow-x:auto;font-family:var(--font-mono);font-size:12px;line-height:1.6;white-space:pre}.ch-bubble .md-inline-code{background:rgba(6,6,15,.60);border:1px solid rgba(196,199,211,.12);border-radius:4px;padding:1px 5px;font-family:var(--font-mono);font-size:12px;color:#d2aa62}.ch-bubble .md-link{color:#64d4c6;text-decoration:none}.ch-bubble .md-link:hover{text-decoration:underline}.ch-bubble .md-h2{font-size:14px;font-weight:750;color:#f0f1f6;margin:10px 0 4px}.ch-bubble .md-h3{font-size:13.5px;font-weight:700;margin:8px 0 3px}.ch-bubble .md-ul{margin:4px 0;padding-left:18px}.ch-bubble .md-li{margin:2px 0}.ch-bubble .md-blockquote{border-left:2px solid rgba(100,212,198,.24);padding:3px 10px;margin:6px 0;color:#a4a5b2}.ch-bubble strong{font-weight:750}.ch-bubble em{font-style:italic;opacity:.85}.syn-keyword{color:#9278f2}.syn-string{color:#79d69d}.syn-comment{opacity:.4;font-style:italic}.syn-number{color:#d2aa62}
.ch-msg-status{margin-top:4px;font:700 11px var(--font-mono)}.ch-msg-status.sending{color:#696b78}.ch-msg-status.delivered{color:#79d69d}.ch-msg-status.failed{color:#e56d67;cursor:pointer}.ch-retry-btn{text-decoration:underline;cursor:pointer;margin-left:6px}
#ch-new-msg-banner{display:none;max-width:860px;margin:0 auto 8px;padding:6px 14px;border-radius:999px;border:1px solid rgba(100,212,198,.18);background:rgba(100,212,198,.06);color:#64d4c6;text-align:center;font-size:12px;font-weight:700;cursor:pointer}#ch-new-msg-banner.visible{display:block}
.chat-input-wrap{flex-shrink:0;padding:10px 12px 12px;border-top:1px solid rgba(196,199,211,.10);background:rgba(8,8,19,.70)}.chat-input-inner{max-width:860px;margin:0 auto;display:flex;align-items:flex-end;gap:10px;border:1px solid rgba(146,120,242,.78);background:rgba(25,23,40,.94);border-radius:14px;padding:9px 10px 9px 14px;transition:border-color .15s;box-shadow:0 0 0 1px rgba(255,255,255,.035) inset,0 0 24px rgba(146,120,242,.14)}.chat-input-inner:focus-within{border-color:rgba(146,120,242,.95)}#ch-input{flex:1;min-height:24px;max-height:120px;background:transparent;border:0;outline:0;resize:none;color:#f1f1f6;font-size:14px;line-height:1.55;font-family:var(--font-sans)}#ch-input::placeholder{color:#a4a5b2}.chat-send{width:32px;height:32px;border-radius:8px;border:0;background:linear-gradient(180deg,#9e86f3,#735fc6);color:white;font-size:17px;font-weight:800;cursor:pointer;flex-shrink:0;transition:all .12s}.chat-send:hover{filter:brightness(1.08)}.chat-send:***REMOVED***d{opacity:.3;cursor:not-allowed}
@media(max-width:760px){.chat-topbar{padding:0 14px}.chat-scroll{padding:14px}.chat-input-wrap{padding:8px 14px 14px}.ch-message{max-width:86%}}
</style>

<div class="chat-shell">
  <header class="chat-topbar">
    <div class="chat-peer">
      <div id="ch-header-avatar" class="chat-peer-avatar"></div>
      <div class="min-w-0">
        <div class="chat-peer-title" id="ch-title">选择 Agent 开始对话</div>
        <div class="chat-peer-meta" id="ch-header-meta"></div>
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
`;e.innerHTML=y,pt(),dt();const _=document.getElementById("ch-messages"),u=document.getElementById("ch-thread"),k=document.getElementById("ch-input"),B=document.getElementById("ch-send"),z=document.getElementById("ch-title"),A=document.getElementById("ch-header-avatar"),E=document.getElementById("ch-header-meta"),G=document.getElementById("ch-input-area"),j=document.getElementById("ch-close"),ae=document.getElementById("ch-new-msg-banner");function Y(i){i?_.scrollTo({top:_.scrollHeight,behavior:"smooth"}):_.scrollTop=_.scrollHeight,c=!1,d=0,oe()}function fe(){c=_.scrollHeight-_.scrollTop-_.clientHeight>80,c||(d=0,oe())}function ie(){ae.classList.add("visible"),d++,ae.textContent=`${d} 条新消息`}function oe(){ae.classList.remove("visible"),d=0}_.addEventListener("scroll",fe),ae.addEventListener("click",()=>Y(!0)),k.addEventListener("input",()=>{k.style.height="auto",k.style.height=Math.min(k.scrollHeight,120)+"px"});function Z(i,r,o,p,g={}){var W;const m=i==="user",w=r||(m?"你":"Agent"),M=w.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||w.slice(0,2),$=Yt(w),L=document.createElement("div");L.className=`ch-msg-row ch-row ${m?"user":"agent"} msg-in${g.consecutive?" compact":""}`;const H=!m&&!g.consecutive?`<div class="ch-avatar" style="background:${$}"><span>${ce(M)}</span></div>`:"",K=g.consecutive?"":`
      <div class="ch-meta">
        <span class="ch-name">${ce(w)}</span>
        <time>${Zt(p)}</time>
      </div>`,q=m?ce(o):Jt(o);let I="";if(m&&g.status){const D=g.msgId?`id="status-${g.msgId}"`:"";g.status==="sending"?I=`<div><span ${D} class="ch-msg-status sending">发送中</span></div>`:g.status==="delivered"?I=`<div><span ${D} class="ch-msg-status delivered">已送达</span></div>`:g.status==="failed"&&(I=`<div><span ${D} class="ch-msg-status failed">发送失败<span class="ch-retry-btn" data-msg-id="${g.msgId||""}">重发</span></span></div>`)}return L.innerHTML=`${H}<div class="ch-message">${K}<div class="ch-bubble">${q}</div>${I}</div>`,g.status==="failed"&&g.msgId&&((W=L.querySelector(".ch-retry-btn"))==null||W.addEventListener("click",D=>{D.stopPropagation(),R(g.msgId,g.rawText||o)})),L}function b(i,r={}){a.push({role:"user",text:i,time:Date.now(),_msgId:r.msgId}),x();const o=Z("user","你",i,Date.now(),{consecutive:!1,status:r.status||"delivered",msgId:r.msgId,rawText:i});return u.appendChild(o),c?ie():Y(!1),o}function f(i,r={}){const o=r.name||(l==null?void 0:l.name)||"Agent",p=r.time||Date.now(),g=r.consecutive!==void 0?r.consecutive:v===s;a.push({role:"agent",text:i,name:o,time:p}),x(),h();const m=Z("agent",o,i,p,{consecutive:g});return u.appendChild(m),v=s,c?ie():Y(!1),m}function S(i){x(),h();const r=(l==null?void 0:l.name)||"Agent",o=r.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||r.slice(0,2),p=Xe(r),g=document.createElement("div");g.className="ch-row agent msg-in",g.id="ch-typing-indicator",g.innerHTML=`
      <div class="ch-avatar" style="background:${p}"><span>${ce(o)}</span></div>
      <div class="ch-message">
        <div class="ch-bubble"><div class="ch-typing-dots"><span></span><span></span><span></span></div></div>
      </div>`,u.appendChild(g),c||Y(!1)}function h(){const i=document.getElementById("ch-typing-indicator");i&&i.remove()}function x(){const i=u.querySelector(".chat-empty");i&&i.remove()}function R(i,r){const o=document.getElementById(`status-${i}`);if(o){const p=o.closest(".ch-msg-row");p&&p.remove()}a=a.filter(p=>!(p.role==="user"&&p._msgId===i)),F(r,l==null?void 0:l.id)}async function F(i,r){if(!r)return;const o="m_"+Date.now()+"_"+Math.random().toString(36).slice(2,6);b(i,{msgId:o,status:"sending"}),k.value="",k.style.height="auto",B.***REMOVED***d=!0,await Me()&&S();try{const g=s||"conv_"+Date.now();s||(s=g),de.set(g,w=>{C(w)}),Ye(g),await Kt()||console.warn("[CHAT] Gateway receive WS is not confirmed connected; sending anyway",{convId:g});let m=null;try{m=await P("send_gateway_chat",{from:ne||"omima-cockpit",target_agent_id:r,text:i,conv_id:g})}catch{const M=`cmsg_${Date.now()}_${Math.random().toString(36).slice(2,10)}`,$=await fetch(`${lt}/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event_type:"chat.message.created",client_message_id:M,from:ne||"omima-cockpit",target_agent_id:r,text:i,conv_id:g,source:{kind:"ob",client_id:ne||"omima-cockpit"},target:{kind:"agent",agent_id:r},delivery:{attempt:1,requires_ack:!0}})});if(!$.ok)throw new Error(`HTTP ${$.status}`);m=await $.json().catch(()=>null)}if(!Ft(m))throw new Error(`Gateway delivery failed: ${JSON.stringify(m)}`);if(m!=null&&m.event_id)try{localStorage.setItem("OMIMA_CHAT_LAST_SENT_EVENT_ID",String(m.event_id))}catch{}ee(o,"delivered")}catch(g){console.error("[CHAT] send failed:",g),ee(o,"failed"),h()}finally{B.***REMOVED***d=!1}}function ee(i,r){var p,g;const o=document.getElementById(`status-${i}`);if(o){if(o.className=`ch-msg-status ${r}`,r==="sending")o.textContent="发送中";else if(r==="delivered")o.textContent="已送达";else if(r==="failed"){const m=o.closest(".ch-msg-row"),w=((p=m==null?void 0:m.querySelector(".ch-bubble"))==null?void 0:p.textContent)||"";o.innerHTML=`发送失败<span class="ch-retry-btn" data-msg-id="${i}">重发</span>`,(g=o.querySelector(".ch-retry-btn"))==null||g.addEventListener("click",M=>{M.stopPropagation(),R(i,w)})}}}function C(i){const r=i.conv_id||"";if(r!==s){const p=be.get(r)||[];p.push(i),be.set(r,p),console.warn("[CHAT] queued event for inactive conversation",{convId:r,activeConvId:s});return}h();const o=v===s;f(i.text||"",{name:i.from_agent_id||i.from||"Agent",time:i.ts||Date.now(),consecutive:o})}k.addEventListener("keydown",i=>{if(i.key==="Enter"&&!i.shiftKey){i.preventDefault();const r=k.value.trim();r&&l&&F(r,l.id)}}),B.addEventListener("click",()=>{const i=k.value.trim();i&&l&&F(i,l.id)});function U(i){try{if(!i)return;const r="omima_chat_v2_"+i;localStorage.setItem(r,JSON.stringify({convId:s,history:a,lastAgentConvId:v}))}catch{}}function n(i){try{const r="omima_chat_v2_"+i,o=localStorage.getItem(r);if(!o)return;const p=JSON.parse(o);if(s=p.convId||null,a=p.history||[],v=p.lastAgentConvId||null,s&&(de.set(s,C),Ye(s)),a.length>0){u.innerHTML="";let g=null;for(const m of a)if(m.role==="user"){const w=Z("user","你",m.text,m.time,{status:"delivered",msgId:m._msgId,rawText:m.text});u.appendChild(w)}else if(m.role==="agent"){const w=Z("agent",m.name||"Agent",m.text,m.time,{consecutive:g===s});u.appendChild(w),g=s}}_.scrollTop=_.scrollHeight,c=!1,d=0,oe()}catch{}}return{selectAgent(i){l&&l.id&&U(l.id),l=i,s=null,v=null;const r=i.name||i.id,o=r.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||r.slice(0,2),p=Xe(r);if(A&&(A.style.display="flex",A.style.background=p,A.textContent=o),z.textContent=r,E){const g=i.role||i.type||"",m=String(i.id||"").slice(-8);E.textContent=g||`#${m}`}G.style.display="block",k.placeholder="发送消息",u.innerHTML=`<div class="chat-empty"><div class="chat-empty-title">${ce(r)}</div><div>可以开始对话了。</div></div>`,n(i.id),k.focus()},clearAgent(){l&&l.id&&U(l.id),l=null,s=null,v=null,A&&(A.style.display="none",A.style.background="",A.textContent=""),z.textContent="选择 Agent 开始对话",E&&(E.textContent=""),G.style.display="none"},sendMessage(i,r){if(!r&&l&&(r=l.id),!!r)return F(i,r)},onClose(i){l&&l.id&&U(l.id),j.addEventListener("click",()=>{s&&de.delete(s),typeof i=="function"&&i()})}}}const Xt=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\r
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
`,ea="http://111.228.42.18:8000",$e=document.getElementById("app");let pe=null,T=null,xe=null,V=null,O=null,Oe=null,Re=null;const et=["#4cc9d8","#6ee7ad","#f87171","#60a5fa","#f2c96d"];function ta(e){let t=0;for(let a=0;a<String(e).length;a++)t=String(e).charCodeAt(a)+((t<<5)-t);return et[Math.abs(t)%et.length]}function aa(e){return(String(e||"").replace(/[^一-龥a-zA-Z0-9]/g,"").slice(0,2)||String(e||"?").slice(0,2)).toUpperCase()}const ia={C2:"合同与法律事务",R2:"软件研发",R4:"架构设计",R5:"运维部署","scc-jd-ecs":"服务器管理",老何:"架构/服务器"};function na(e){const t=String((e==null?void 0:e.name)||"");return(e==null?void 0:e.status)!=="***REMOVED***d"&&t!=="test-onboard"&&t!=="O4"}function ze(e){return e==="online"||e==="healthy"?"online":e==="busy"||e==="working"||e==="degraded"?"busy":"offline"}async function ra(){try{if(pe)try{return(await pe("fetch_orchestrator_data")).agents||[]}catch{}const e=await fetch(`${ea}/agents`,{headers:{Accept:"application/json"},mode:"cors",credentials:"omit"});if(!e.ok)return[];const t=await e.json();return Array.isArray(t)?t:(t==null?void 0:t.agents)??[]}catch{return[]}}function sa(e){if(!O)return;const t=(e||[]).filter(na);try{window.__ZHANGWO_AGENTS=t}catch{}const a=t.filter(c=>ze(c.status)!=="offline").length;if(Oe&&(Oe.className="ob-conn-dot"+(a>0?" green":t.length>0?" amber":"")),Re&&(Re.textContent=t.length?`${a} / ${t.length}`:""),t.length===0){O.innerHTML='<p class="ob-list-empty">暂无 Agent</p>';return}const s=[...t].sort((c,d)=>{const l=ze(c.status)!=="offline",v=ze(d.status)!=="offline";return l===v?0:l?-1:1});O.innerHTML="";for(const c of s){const d=ze(c.status),l=d!=="offline",v=l?ta(c.name||c.id||""):"#2d3748",y=aa(c.name||""),_=ia[c.name]||c.role||c.type||"",u=document.createElement("div");u.className=`ob-item${l?" can-click":" dim"}${xe===c.id?" selected":""}`,u.dataset.id=c.id,u.innerHTML=`
      <div class="ob-av-wrap">
        <div class="ob-av" style="background:${v}">${y}</div>
        <span class="ob-av-badge ${d}"></span>
      </div>
      <div class="ob-item-info">
        <div class="ob-item-name">${c.name||"未命名"}</div>
        ${_?`<div class="ob-item-role">${_}</div>`:""}
      </div>`,l&&u.addEventListener("click",()=>oa(c)),O.appendChild(u)}}function Te(){const e=async()=>sa(await ra());e(),setInterval(e,5e3)}function oa(e){xe=e.id,O==null||O.querySelectorAll(".ob-item").forEach(t=>t.classList.toggle("selected",t.dataset.id===e.id)),T||(V.innerHTML="",T=Qt(V),T.onClose(()=>Ee())),T.selectAgent(e)}function Ee(){if(xe=null,T!=null&&T.clearAgent)try{T.clearAgent()}catch{}T=null,O==null||O.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),V&&(V.innerHTML=`
    <div class="ob-welcome">
      <div class="ob-welcome-ico">⚡</div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">在线 Agent 可直接发消息</p>
    </div>`)}function la(){if(T!=null&&T.clearAgent)try{T.clearAgent()}catch{}T=null,xe=null,O==null||O.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),V.innerHTML="",V._onBack=Ee,At(V,()=>ft())}function ft(){if(T!=null&&T.clearAgent)try{T.clearAgent()}catch{}T=null,xe=null,O==null||O.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),V.innerHTML="",V._onTimelineBack=Ee,V._onBack=Ee,Pt(V)}function Be(){$e.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --ob1:#05050a;--ob2:#080817;--ob3:#11101d;--ob5:#181628;
  --b1:rgba(196,199,211,.12);--b2:rgba(218,222,235,.22);
  --t1:#f0f1f6;--t2:#a4a5b2;--t3:#696b78;
  --ac:#9278f2;--cyan:#64d4c6;--gr:#79d69d;--am:#d2aa62;--er:#e56d67;
  --fs:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  --fm:"SF Mono","Cascadia Code","Fira Code","Consolas",monospace;
}
html,body,#app{height:100%;overflow:hidden}
.ob-shell{display:flex;height:100%;background:radial-gradient(circle at 42% 18%,rgba(111,91,215,.18),transparent 34%),linear-gradient(145deg,#05050a 0%,#080817 48%,#06050d 100%);color:var(--t1);font-family:var(--fs);-webkit-font-smoothing:antialiased}
/* sidebar */
.ob-sidebar{width:260px;flex-shrink:0;display:flex;flex-direction:column;background:rgba(8,8,23,.78);border-right:1px solid var(--b1);position:relative}
.ob-sidebar::before{content:'';position:absolute;inset:52px 0 0;background-image:linear-gradient(rgba(194,198,208,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.045) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.020) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.020) 1px,transparent 1px);background-size:16px 16px,16px 16px,4px 4px,4px 4px;pointer-events:none;opacity:.55}
.ob-brand{height:52px;padding:0 14px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--b1);background:rgba(7,7,14,.72);flex-shrink:0;position:relative;z-index:1}
.ob-logo{width:22px;height:22px;display:flex;align-items:center;flex-shrink:0}.ob-logo svg{width:22px;height:22px}
.ob-brand-name{font-size:14px;font-weight:750;letter-spacing:-.01em;color:var(--t1)}
.ob-brand-tag{font:600 10px var(--fm);color:var(--t2)}
.ob-conn{margin-left:auto;display:flex;align-items:center;gap:4px}
.ob-conn-dot{width:6px;height:6px;border-radius:999px;background:var(--t3);flex-shrink:0}
.ob-conn-dot.green{background:var(--cyan);box-shadow:0 0 10px rgba(100,212,198,.24)}.ob-conn-dot.amber{background:var(--am)}
.ob-conn-txt{font:600 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;max-width:52px;text-overflow:ellipsis}
.ob-agent-scroll{flex:1;min-height:0;overflow-y:auto;padding:8px;position:relative;z-index:1}
.ob-agent-scroll::-webkit-scrollbar{width:3px}
.ob-agent-scroll::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.ob-list-empty{padding:20px 14px;color:var(--t3);font-size:12px;text-align:center}
.ob-item{display:flex;align-items:center;gap:9px;padding:8px 10px;position:relative;transition:background .12s,border-color .12s;user-select:none;border:1px solid transparent;border-radius:12px;background:rgba(12,12,22,.24);margin-bottom:6px}
.ob-item.can-click{cursor:pointer}
.ob-item.can-click:hover{background:rgba(24,22,40,.72);border-color:var(--b1)}
.ob-item.selected{background:rgba(146,120,242,.13);border-color:rgba(146,120,242,.30)}
.ob-item.selected::before{content:'';position:absolute;left:4px;top:9px;bottom:9px;width:3px;background:var(--ac);border-radius:999px}
.ob-av-wrap{position:relative;flex-shrink:0}
.ob-av{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:750;font-size:11px;box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}
.ob-av-badge{position:absolute;bottom:-1px;right:-1px;width:9px;height:9px;border-radius:999px;border:2px solid #080817}
.ob-av-badge.online{background:var(--cyan)}.ob-av-badge.busy{background:var(--am)}.ob-av-badge.offline{background:var(--t3)}
.ob-item-info{flex:1;min-width:0}
.ob-item-name{font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--t1)}
.ob-item-role{font-size:11px;color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.ob-item.dim .ob-av{opacity:.3}.ob-item.dim .ob-item-name,.ob-item.dim .ob-item-role{color:var(--t3)}
.ob-sidebar-nav{flex-shrink:0;border-top:1px solid var(--b1);padding:8px;position:relative;z-index:1;background:rgba(8,8,23,.70)}
.ob-nav-btn{width:100%;height:34px;padding:0 10px;border-radius:11px;border:1px solid var(--b1);background:rgba(12,12,22,.42);color:var(--t2);font:650 12px var(--fs);cursor:pointer;display:flex;align-items:center;gap:7px;transition:all .12s;margin-top:6px}
.ob-nav-btn:hover{background:rgba(146,120,242,.12);border-color:rgba(146,120,242,.25);color:var(--t1)}
/* main */
.ob-main{flex:1;min-width:0;display:flex;flex-direction:column;background-image:linear-gradient(rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.022) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.022) 1px,transparent 1px),radial-gradient(circle at 52% 34%,rgba(111,91,215,.12),transparent 28%);background-size:16px 16px,16px 16px,4px 4px,4px 4px,auto;background-color:transparent}
.ob-welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center}
.ob-welcome-ico{font-size:32px;color:var(--ac);opacity:.65}
.ob-welcome-text{font-size:14px;color:var(--t2)}
.ob-welcome-hint{font:600 11px var(--fm);color:var(--t3)}
.ob-spin{width:20px;height:20px;border-radius:50%;border:2px solid rgba(76,201,216,.15);border-top-color:var(--ac);animation:ob-spin .7s linear infinite;margin:16px auto}
@keyframes ob-spin{to{transform:rotate(360deg)}}
</style>
<div class="ob-shell">
  <aside class="ob-sidebar">
    <div class="ob-brand">
      <span class="ob-logo">${Xt}</span>
      <span class="ob-brand-name">掌斡</span>
      <span class="ob-brand-tag">omima中台</span>
      <div class="ob-conn">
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
      <div class="ob-welcome-ico">⚡</div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">左侧是工作区，右侧会进入任务发布与聊天流</p>
    </div>
  </div>
</div>`,V=document.getElementById("ob-main"),O=document.getElementById("ob-agent-list"),Oe=document.getElementById("ob-dot"),Re=document.getElementById("ob-conn-txt"),document.getElementById("ob-btn-dash").addEventListener("click",la),document.getElementById("ob-btn-tl").addEventListener("click",ft)}async function tt(){var s,c,d,l;if(!pe)return;let e=null;try{e=await pe("load_config")}catch{}const t=((c=(s=e==null?void 0:e.ai)==null?void 0:s.remote)==null?void 0:c.gateway_password)||"",a=((l=(d=e==null?void 0:e.ai)==null?void 0:d.remote)==null?void 0:l.gateway_username)||"admin";if(t)for(let v=1;v<=5;v++)try{await pe("login_gateway",{username:a,password:t});break}catch{await new Promise(y=>setTimeout(y,v*1e3))}try{await Ut()}catch{}}vt($e,async()=>{try{pe=(await bt(()=>Promise.resolve().then(()=>$t),void 0)).invoke,await pe("check_config_exists")?(await tt(),Be(),Te()):($e.innerHTML="",Bt($e,async()=>{await tt(),Be(),Te()}))}catch(e){console.warn("[boot]",e),Be(),Te()}});
