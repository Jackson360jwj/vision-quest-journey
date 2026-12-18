/* Vision Quest: Journey. Each room is a 360 render; each film starts and ends on the exact view you are standing in.
   No outside libraries: one small WebGL shader looks into the 360 picture. */
(function(){'use strict';
const $=i=>document.getElementById(i),stage=$('stage'),cv=$('gl'),FOV=60,ASPECT=16/9,rad=Math.PI/180;
const FLOW=[
 {id:'kitchen',name:'Kitchen',video:$('v0'),next:1,miss:'Just part of the kitchen. Keep looking.'},
 {id:'dealer',name:'Car showroom',video:$('v1'),next:2,miss:'Not that one. Keep looking.',seen:'car',seenMsg:'The car from the calendar. Now find what takes you further.'},
 {id:'barber',name:'Barber shop',video:$('v2'),next:0,miss:'Not that one. Keep looking.',seen:'clock',seenMsg:'The same clock. It already brought you here, so look for something else.'}];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
let rooms,room=0,state='intro',yaw=0,pitch=0,sound=true,hintUntil=0,fov=FOV*rad,aspect=ASPECT;
/* ---------- picture viewer ---------- */
let gl,loc,shown=null;
function glInit(){
 const o={antialias:false,alpha:false,depth:false,powerPreference:'high-performance'};gl=gl||cv.getContext('webgl2',o)||cv.getContext('webgl',o);if(!gl)throw new Error('3D graphics (WebGL) are turned off or not supported in this browser');
 const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error('Graphics setup failed: '+gl.getShaderInfoLog(x));return x};
 const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 n;void main(){n=p;gl_Position=vec4(p,0.,1.);}'));
 gl.attachShader(p,sh(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 n;uniform sampler2D t;uniform vec3 r,u,f;uniform vec2 k;void main(){vec3 d=normalize(f+r*n.x*k.x+u*n.y*k.y);gl_FragColor=vec4(texture2D(t,vec2(.5+atan(d.x,-d.z)/6.28318531,.5-asin(clamp(d.y,-1.,1.))/3.14159265)).rgb,1.);}'));
 gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw new Error('Graphics setup failed');gl.useProgram(p);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 loc={};['r','u','f','k'].forEach(x=>{loc[x]=gl.getUniformLocation(p,x)})}
function show(img){ /* put a picture on the card, dropping the previous one so tablets do not run out of memory */
 const m=gl.getParameter(gl.MAX_TEXTURE_SIZE);let s=img;if(img.naturalWidth>m){s=document.createElement('canvas');s.width=m;s.height=m/2;s.getContext('2d').drawImage(img,0,0,m,m/2)}
 const old=shown,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,s);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,window.WebGL2RenderingContext&&gl instanceof WebGL2RenderingContext?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 shown={t,img};if(old)gl.deleteTexture(old.t)}
cv.addEventListener('webglcontextlost',e=>e.preventDefault());
cv.addEventListener('webglcontextrestored',()=>{const i=shown&&shown.img;shown=null;glInit();size();if(i)show(i)});
function basis(){const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);return{f:[-sy*cp,sp,-cy*cp],r:[cy,0,-sy],u:[sy*sp,cp,cy*sp]}}
function draw(){if(!shown||gl.isContextLost())return;const b=basis(),k=Math.tan(fov/2);gl.uniform3fv(loc.r,b.r);gl.uniform3fv(loc.u,b.u);gl.uniform3fv(loc.f,b.f);gl.uniform2f(loc.k,k*aspect,k);gl.drawArrays(gl.TRIANGLES,0,3)}
function size(){const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(devicePixelRatio||1,2);if(!w||!h||!gl)return;cv.width=Math.round(w*d);cv.height=Math.round(h*d);gl.viewport(0,0,cv.width,cv.height);aspect=w/h;
 fov=aspect>ASPECT?2*Math.atan(Math.tan(FOV*rad/2)*ASPECT/aspect):FOV*rad;draw()}            /* same crop as object-fit: cover */
/* ---------- loading: a light picture first, the sharp one when it arrives ---------- */
const pics={};
function image(src,tries=3){return new Promise((ok,no)=>{const go=n=>{const i=new Image();i.decoding='async';let over=false;const stop=setTimeout(()=>fail(),25000);
  const fail=()=>{if(over)return;over=true;clearTimeout(stop);i.onload=i.onerror=null;if(n>1)setTimeout(()=>go(n-1),600);else no(new Error('Could not download '+src.split('?')[0].split('/').pop()+'. Check the internet connection'))};
  i.onload=()=>{if(over)return;over=true;clearTimeout(stop);ok(i)};i.onerror=fail;i.src=src+(n<3?'?try='+(4-n):'')};go(tries)})}
function pic(i,kind){const k=FLOW[i].id+kind;if(!pics[k]){pics[k]={p:image('media/'+k+'.jpg')};pics[k].p.then(x=>{pics[k].img=x},()=>{delete pics[k]})}return pics[k]}
async function enter(i,look){
 const big=pics[FLOW[i].id],im=big&&big.img||await pic(i,'_s').p;show(im);room=i;
 const r=rooms[FLOW[i].id];if(look){const a=angles(blender(r.start,r.cam));yaw=a.yaw;pitch=a.pitch}$('where').textContent=FLOW[i].name;draw();
 pic(i,'').p.then(x=>{if(room===i&&shown.img!==x){show(x);draw()}},()=>{}).then(()=>{if(room!==i)return;const n=FLOW[i].next;FLOW[i].video.preload='auto';pic(n,'_s').p.catch(()=>{});pic(n,'').p.catch(()=>{});
  Object.keys(pics).forEach(k=>{if(k!==FLOW[i].id&&k!==FLOW[n].id&&!k.endsWith('_s'))delete pics[k]})})}
/* ---------- where things are ---------- */
const blender=(p,c)=>[p[0]-c[0],p[2]-c[2],-(p[1]-c[1])];                                    /* room metres -> relative to the eye */
const angles=d=>({yaw:Math.atan2(-d[0],-d[2]),pitch:Math.atan2(d[1],Math.hypot(d[0],d[2]))});
const hotspot=i=>{const r=rooms[FLOW[i].id];return blender(r.hot.c,r.cam)};
function hitDisc(d,c,r){const t=dot(d,c);return t>0&&Math.sqrt(Math.max(0,dot(c,c)-t*t))<r?t:Infinity}
function hitQuad(d,q){const c=mul(q.reduce((a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]),.25),ux=sub(q[1],q[0]),uy=sub(q[3],q[0]),n=cross(ux,uy),k=dot(d,n);if(Math.abs(k)<1e-9)return Infinity;const t=dot(c,n)/k;if(t<=0)return Infinity;const p=sub(mul(d,t),c);
 return Math.abs(dot(p,ux)/dot(ux,ux))<.58&&Math.abs(dot(p,uy)/dot(uy,uy))<.58?t:Infinity}              /* a little wider than the object, for fingers */
function hitBox(d,A,B){let n=0,f=Infinity;for(let i=0;i<3;i++){const c=(A[i]+B[i])/2,h=Math.abs(A[i]-B[i])/2*(i===1?1:.85);let a=(c-h)/d[i],b=(c+h)/d[i];if(a>b)[a,b]=[b,a];n=Math.max(n,a);f=Math.min(f,b)}return n<=f?n:Infinity}
let tt;function toast(s){const e=$('toast');e.textContent=s;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2600)}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function turnTo(d,ms){const a=angles(d),y0=yaw,p0=pitch;let dy=((a.yaw-y0+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
 return new Promise(res=>{const t0=performance.now();(function f(){const t=Math.min(1,(performance.now()-t0)/ms),e=t*t*(3-2*t);yaw=y0+dy*e;pitch=p0+(a.pitch-p0)*e;if(t<1)requestAnimationFrame(f);else res()})()})}
async function play(i){
 state='film';hintUntil=0;$('toast').classList.remove('on');stage.classList.add('film');const f=FLOW[i],v=f.video;v.muted=!sound;v.preload='auto';
 let end,ended=false;const over=new Promise(r=>{end=()=>{ended=true;r()}});v.onended=v.onerror=end;$('skip').onclick=end;
 /* tablets only allow sound if play() happens inside the tap itself, so start now, hold on frame one, resume after the turn */
 let ok=true;try{v.currentTime=0}catch(_){}const prime=Promise.resolve(v.play()).then(()=>{v.pause();v.currentTime=0}).catch(()=>{ok=false});
 const slow=setTimeout(()=>{$('skip').hidden=false;toast('Loading the film')},1500),stuck=setTimeout(end,30000);
 await turnTo(hotspot(i),600);await Promise.race([prime,over]);clearTimeout(slow);$('toast').classList.remove('on');$('skip').hidden=false;
 if(!ended){if(!ok)v.muted=true;try{await Promise.race([v.play(),over]);if(!ended){v.classList.add('on');await Promise.race([wait(450),over])}}catch(e){console.warn('film did not start',e);end()}}
 clearTimeout(stuck);
 try{await enter(f.next,true)}catch(e){v.pause();v.classList.remove('on');$('skip').hidden=true;stage.classList.remove('film');state='look';toast('The next room did not load. Check the connection and tap again.');return}
 const watch=setInterval(()=>{if(v.paused&&!v.ended&&!document.hidden)v.play().catch(()=>end())},1500);await over;clearInterval(watch);
 v.pause();v.classList.remove('on');$('skip').hidden=true;await wait(320);stage.classList.remove('film');v.onended=v.onerror=null;
 if(f.next===0){state='done';$('done').hidden=false;$('again').focus()}else{state='look';toast(FLOW[f.next].id==='dealer'?'You followed the car to its showroom.':'You followed the clock to the barber shop.')}}
function tap(x,y){if(state!=='look')return;const s=cv.getBoundingClientRect(),b=basis(),k=Math.tan(fov/2),nx=((x-s.left)/s.width*2-1)*k*aspect,ny=(1-(y-s.top)/s.height*2)*k;let d=[0,1,2].map(i=>b.f[i]+b.r[i]*nx+b.u[i]*ny);d=mul(d,1/Math.hypot(d[0],d[1],d[2]));
 const f=FLOW[room],r=rooms[f.id],h=r.hot,at=p=>blender(p,r.cam),hot=h.kind==='disc'?hitDisc(d,at(h.c),h.r*1.1):hitQuad(d,h.p.map(at)),
  seen=f.seen==='clock'?hitDisc(d,at(r.clock.c),r.clock.r*1.1):f.seen?hitBox(d,at(r[f.seen][0]),at(r[f.seen][1])):Infinity;
 if(hot<Infinity&&hot<=seen)play(room);else toast(seen<Infinity?f.seenMsg:f.miss)}
let drag=null;
cv.addEventListener('pointerdown',e=>{if(state!=='look'||drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,m:0};try{cv.setPointerCapture(e.pointerId)}catch(_){ }cv.classList.add('drag')});
cv.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=fov/cv.clientHeight;drag.m+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;if(state!=='look')return;yaw+=dx*k;pitch=Math.max(-1.2,Math.min(1.2,pitch+dy*k))});
cv.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const t=drag.m<10;drag=null;cv.classList.remove('drag');if(t)tap(e.clientX,e.clientY)});
cv.addEventListener('pointercancel',()=>{drag=null;cv.classList.remove('drag')});
cv.addEventListener('keydown',e=>{if(state!=='look')return;const k=e.key;if(k==='ArrowLeft')yaw+=.1;else if(k==='ArrowRight')yaw-=.1;else if(k==='ArrowUp')pitch=Math.min(1.2,pitch+.08);else if(k==='ArrowDown')pitch=Math.max(-1.2,pitch-.08);else if(k==='Enter'){const r=cv.getBoundingClientRect();tap(r.left+r.width/2,r.top+r.height/2)}else return;e.preventDefault()});
if(window.ResizeObserver)new ResizeObserver(size).observe(stage);addEventListener('resize',size);
const local=p=>{const b=basis();return{x:dot(p,b.r),y:dot(p,b.u),z:dot(p,b.f)}};
function frame(){requestAnimationFrame(frame);if(document.querySelector('video.on'))return;draw();
 const el=$('ring'),on=state==='look'&&performance.now()<hintUntil;el.hidden=!on;if(!on)return;const w=stage.clientWidth,h=stage.clientHeight,q=local(hotspot(room)),k=Math.tan(fov/2);let x,y,edge=q.z<=0;
 if(!edge){x=(q.x/q.z/k/aspect+1)/2*w;y=(1-q.y/q.z/k)/2*h;edge=x<20||x>w-20||y<20||y>h-20}
 if(edge){x=q.x>=0?w-36:36;y=h/2}el.classList.toggle('edge',edge);el.style.left=x+'px';el.style.top=y+'px'}
$('hint').onclick=()=>{if(state!=='look')return;hintUntil=performance.now()+6000;const q=local(hotspot(room));if(q.z<=0||Math.abs(q.x/q.z)>Math.tan(fov/2)*aspect)toast(q.x>=0?'Look to your right.':'Look to your left.')};
$('snd').onclick=()=>{sound=!sound;$('snd').textContent=sound?'Sound on':'Sound off';$('snd').setAttribute('aria-pressed',sound)};
$('go').onclick=()=>{$('intro').hidden=true;$('hud').hidden=false;state='look';cv.focus({preventScroll:true})};
$('again').onclick=()=>{$('done').hidden=true;state='look';cv.focus({preventScroll:true})};
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.__vq={look(y,p){yaw=y;pitch=p},aim(){const a=angles(hotspot(room));yaw=a.yaw;pitch=a.pitch},get s(){return{room:FLOW[room].id,state,yaw,pitch}}};
(async()=>{try{glInit();size();const g=await Promise.all([fetch('rooms.json?v=2').then(r=>{if(!r.ok)throw new Error('Room data did not download ('+r.status+')');return r.json()}),pic(0,'_s').p]);rooms=g[0];await enter(0,true);frame();
 $('go').disabled=false;$('go').textContent='Start';window.vqReady=performance.now();$('why').hidden=true}catch(e){console.error(e);window.vqFail(e.message||String(e))}})()})();
