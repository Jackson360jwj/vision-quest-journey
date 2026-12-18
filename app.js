/* Vision Quest: Journey. Each room is a 360 render; each film starts and ends on the exact view you are standing in. */
import * as THREE from 'three';
const $=i=>document.getElementById(i),stage=$('stage'),cv=$('gl'),V3=THREE.Vector3;
const FOV=60,ASPECT=16/9,rad=Math.PI/180;
const FLOW=[
 {id:'kitchen',name:'Kitchen',video:$('v0'),next:1,miss:'Just part of the kitchen. Keep looking.'},
 {id:'dealer',name:'Car showroom',video:$('v1'),next:2,miss:'Not that one. Keep looking.',seen:'car',seenMsg:'The car from the calendar. Now find what takes you further.'},
 {id:'barber',name:'Barber shop',video:$('v2'),next:0,miss:'Not that one. Keep looking.',seen:'clock',seenMsg:'The same clock. It already brought you here, so look for something else.'}];
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(FOV,ASPECT,.01,50);cam.rotation.order='YXZ';
const geo=new THREE.SphereGeometry(10,96,64);geo.scale(-1,1,1);geo.rotateY(-Math.PI/2);           /* picture centre faces -z */
const ball=new THREE.Mesh(geo,new THREE.MeshBasicMaterial());scene.add(ball);
const hotM=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),targets=new THREE.Group();targets.visible=false;scene.add(targets);
let rooms,room=0,state='intro',yaw=0,pitch=0,sound=true,hintUntil=0,laps=0;
const tex={};
const blender=(p,c)=>new V3(p[0]-c[0],p[2]-c[2],-(p[1]-c[1]));                                    /* room metres -> relative to the eye */
const angles=d=>({yaw:Math.atan2(-d.x,-d.z),pitch:Math.atan2(d.y,Math.hypot(d.x,d.z))});
function pano(i){const id=FLOW[i].id;return tex[id]||(tex[id]=new THREE.TextureLoader().loadAsync(`media/${id}.jpg`).then(t=>{t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;const m=renderer.capabilities.maxTextureSize;if(t.image.width>m){const c=document.createElement('canvas');c.width=m;c.height=m/2;c.getContext('2d').drawImage(t.image,0,0,m,m/2);t.image=c}return t}))}
function hotspot(i){const r=rooms[FLOW[i].id];return blender(r.hot.c,r.cam)}
function addTargets(i){targets.clear();const r=rooms[FLOW[i].id],h=r.hot,b=p=>blender(p,r.cam);let m;
 const disc=o=>{const x=new THREE.Mesh(new THREE.SphereGeometry(o.r*1.1,24,16),hotM);x.position.copy(b(o.c));return x};
 if(h.kind==='disc')m=disc(h);else{const g=new THREE.BufferGeometry().setFromPoints([0,1,2,0,2,3].map(k=>b(h.p[k])));m=new THREE.Mesh(g,hotM)}
 m.userData.hot=1;targets.add(m);const s=FLOW[i].seen;
 if(s==='clock'){m=disc(r.clock);m.userData.seen=1;targets.add(m)}
 else if(s){const [lo,hi]=r[s],A=b(lo),B=b(hi);m=new THREE.Mesh(new THREE.BoxGeometry(Math.abs(B.x-A.x)*.85,Math.abs(B.y-A.y),Math.abs(B.z-A.z)*.85),hotM);m.position.copy(A).add(B).multiplyScalar(.5);m.userData.seen=1;targets.add(m)}
 targets.updateMatrixWorld(true)}
async function enter(i,look){const t=await pano(i);room=i;ball.material.map=t;ball.material.needsUpdate=true;renderer.initTexture(t);addTargets(i);
 const r=rooms[FLOW[i].id];if(look){const a=angles(blender(r.start,r.cam));yaw=a.yaw;pitch=a.pitch}$('where').textContent=FLOW[i].name;
 FLOW.forEach((f,k)=>{if(k!==i&&k!==FLOW[i].next&&tex[f.id]){tex[f.id].then(x=>x.dispose())}});pano(FLOW[i].next).catch(()=>{delete tex[FLOW[FLOW[i].next].id]})}
let tt;function toast(s){const e=$('toast');e.textContent=s;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2600)}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function turnTo(d,ms){const a=angles(d),y0=yaw,p0=pitch;let dy=((a.yaw-y0+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
 return new Promise(res=>{const t0=performance.now();(function f(){const t=Math.min(1,(performance.now()-t0)/ms),e=t*t*(3-2*t);yaw=y0+dy*e;pitch=p0+(a.pitch-p0)*e;if(t<1)requestAnimationFrame(f);else res()})()})}
async function play(i){
 state='film';hintUntil=0;$('toast').classList.remove('on');stage.classList.add('film');const f=FLOW[i],v=f.video;v.muted=!sound;
 /* tablets only allow sound if play() happens inside the tap itself, so start now, hold on frame one, resume after the turn */
 let ok=true;v.currentTime=0;const prime=v.play().then(()=>{v.pause();v.currentTime=0}).catch(()=>{ok=false});
 await Promise.all([turnTo(hotspot(i),600),prime]);if(!ok)v.muted=true;
 let end;const over=new Promise(r=>{end=r});v.onended=v.onerror=end;$('skip').onclick=end;$('skip').hidden=false;
 try{await v.play();v.classList.add('on');await Promise.race([wait(450),over])}catch(e){console.warn('film did not start',e);end()}
 await enter(f.next,true);draw();await over;
 v.pause();v.classList.remove('on');$('skip').hidden=true;await wait(320);stage.classList.remove('film');v.onended=v.onerror=null;
 if(f.next===0){laps++;state='done';$('done').hidden=false;$('again').focus()}else{state='look';toast(FLOW[f.next].id==='dealer'?'You followed the car to its showroom.':'You followed the clock to the barber shop.')}}
const ray=new THREE.Raycaster();
function tap(x,y){if(state!=='look')return;const r=cv.getBoundingClientRect();cam.rotation.set(pitch,yaw,0);cam.updateMatrixWorld();ray.setFromCamera(new THREE.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),cam);
 const h=ray.intersectObjects(targets.children,false)[0],f=FLOW[room];if(h&&h.object.userData.hot)play(room);else toast(h?f.seenMsg:f.miss)}
let drag=null;
cv.addEventListener('pointerdown',e=>{if(state!=='look'||drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,m:0};try{cv.setPointerCapture(e.pointerId)}catch(_){ }cv.classList.add('drag')});
cv.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=cam.fov*rad/cv.clientHeight;drag.m+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;if(state!=='look')return;yaw+=dx*k;pitch=Math.max(-1.2,Math.min(1.2,pitch+dy*k))});
cv.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const t=drag.m<10;drag=null;cv.classList.remove('drag');if(t)tap(e.clientX,e.clientY)});
cv.addEventListener('pointercancel',()=>{drag=null;cv.classList.remove('drag')});
cv.addEventListener('keydown',e=>{if(state!=='look')return;const k=e.key;if(k==='ArrowLeft')yaw+=.1;else if(k==='ArrowRight')yaw-=.1;else if(k==='ArrowUp')pitch=Math.min(1.2,pitch+.08);else if(k==='ArrowDown')pitch=Math.max(-1.2,pitch-.08);else if(k==='Enter'){const r=cv.getBoundingClientRect();tap(r.left+r.width/2,r.top+r.height/2)}else return;e.preventDefault()});
function size(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);cam.aspect=w/h;
 cam.fov=cam.aspect>ASPECT?2*Math.atan(Math.tan(FOV*rad/2)*ASPECT/cam.aspect)/rad:FOV;cam.updateProjectionMatrix()}            /* same crop as object-fit: cover */
new ResizeObserver(size).observe(stage);size();
const q=new V3();
function draw(){cam.rotation.set(pitch,yaw,0);cam.updateMatrixWorld();renderer.render(scene,cam)}
function frame(){requestAnimationFrame(frame);if(state==='film'&&$('skip').hidden===false&&FLOW[room].video!==undefined&&document.querySelector('video.on'))return;draw();
 const el=$('ring'),on=state==='look'&&performance.now()<hintUntil;el.hidden=!on;if(!on)return;const w=stage.clientWidth,h=stage.clientHeight;q.copy(hotspot(room)).applyMatrix4(cam.matrixWorldInverse);let x,y,edge=q.z>=0;
 if(!edge){const p=q.clone().applyMatrix4(cam.projectionMatrix);x=(p.x+1)/2*w;y=(1-p.y)/2*h;edge=x<20||x>w-20||y<20||y>h-20}
 if(edge){const s=q.x>=0?1:-1;x=s>0?w-36:36;y=h/2}el.classList.toggle('edge',edge);el.style.left=x+'px';el.style.top=y+'px'}
$('hint').onclick=()=>{if(state!=='look')return;hintUntil=performance.now()+6000;q.copy(hotspot(room)).applyMatrix4(cam.matrixWorldInverse);if(q.z>=0||Math.abs(q.x/q.z)>Math.tan(cam.fov*rad/2)*cam.aspect)toast(q.x>=0?'Look to your right.':'Look to your left.')};
$('snd').onclick=()=>{sound=!sound;$('snd').textContent=sound?'Sound on':'Sound off';$('snd').setAttribute('aria-pressed',sound)};
$('go').onclick=()=>{$('intro').hidden=true;$('hud').hidden=false;state='look';cv.focus({preventScroll:true})};
$('again').onclick=()=>{$('done').hidden=true;state='look';cv.focus({preventScroll:true})};
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.__vq={look(y,p){yaw=y;pitch=p},aim(){const a=angles(hotspot(room));yaw=a.yaw;pitch=a.pitch},get s(){return{room:FLOW[room].id,state,yaw,pitch}}};
try{rooms=await(await fetch('rooms.json')).json();await enter(0,true);frame();$('go').disabled=false;$('go').textContent='Start'}
catch(e){console.error(e);$('go').textContent='Could not load. Refresh to try again.'}
