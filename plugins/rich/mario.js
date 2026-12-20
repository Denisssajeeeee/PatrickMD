import { AIRich } from '../../lib/messagebuilder.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const htmlPayload = String.raw`
<style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; -webkit-user-select: none; user-select: none; }
  html, body { margin: 0; padding: 0; width: 100%; overflow: hidden; background: transparent; font-family: Arial, sans-serif; touch-action: none; }
  .marioWrap { width: 100%; padding: 6px; margin: 0; overflow: hidden; border: 2px solid rgba(255,255,255,.7); border-radius: 18px; background: linear-gradient(145deg, #e52521, #a3120f); box-shadow: 0 0 0 1px rgba(0,0,0,.12), 0 4px 15px rgba(0,0,0,.22), inset 0 1px 0 rgba(255,255,255,.4); }
  .marioHeader { height: 42px; display: flex; align-items: center; justify-content: center; position: relative; overflow: hidden; border: 1px solid rgba(255,255,255,.45); border-radius: 13px 13px 9px 9px; margin-bottom: 5px; background: linear-gradient(180deg, #ff5a52, #d11a12); box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 2px 5px rgba(0,0,0,.15); }
  .marioHeaderTitle { color: #fff; font: bold 22px Arial, sans-serif; letter-spacing: 2px; text-shadow: 0 2px 0 #6e0a06, 0 3px 5px rgba(0,0,0,.35); }
  .marioHeaderTitle span { color: #ffe66a; }
  .marioGame { position: relative; width: 100%; height: 230px; overflow: hidden; border: 2px solid rgba(255,255,255,.75); border-radius: 14px; background: #5c94fc; box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 7px rgba(0,0,0,.2); }
  #marioCanvas { display: block; width: 100%; height: 100%; }
  .marioHUD { position: absolute; top: 6px; left: 0; right: 0; z-index: 5; display: flex; justify-content: space-between; padding: 0 10px; color: #fff; font: bold 11px monospace; text-shadow: 0 1px 3px rgba(0,0,0,.5); pointer-events: none; }
  .marioOverlay { position: absolute; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center; flex-direction: column; background: rgba(0,0,0,.45); }
  .marioOverlay.hide { display: none; }
  .marioTitle { color: #fff; font: bold 26px Arial, sans-serif; text-shadow: 0 2px 4px rgba(0,0,0,.5); margin-bottom: 4px; }
  .marioSub { color: #ffe66a; font: bold 11px monospace; text-shadow: 0 1px 3px rgba(0,0,0,.5); text-align: center; line-height: 1.5; }
  .marioBtn { margin-top: 10px; padding: 8px 20px; border: none; border-radius: 8px; background: #fff; color: #d11a12; font: bold 12px Arial, sans-serif; box-shadow: 0 2px 5px rgba(0,0,0,.2); }
  .marioControls { display: flex; justify-content: space-between; gap: 6px; margin-top: 5px; }
  .marioControls .left { display: flex; gap: 6px; }
  .marioControls button { height: 40px; min-width: 52px; border: 1px solid rgba(255,255,255,.42); border-radius: 10px; background: rgba(0,0,0,.45); color: #fff; font-size: 18px; }
  .marioControls button:active { background: rgba(255,255,255,.3); }
  .marioControls .jump { background: #e52521; min-width: 68px; font-weight: bold; font-size: 13px; }
  .marioFooter { height: 30px; display: flex; align-items: center; justify-content: space-between; padding: 0 9px; margin-top: 5px; border: 1px solid rgba(255,255,255,.42); border-radius: 9px; background: rgba(80,5,2,.6); color: #fff; font: bold 9px monospace; }
  .marioFooter b { color: #ffe66a; }
</style>

<div class="marioWrap">
  <div class="marioHeader"><div class="marioHeaderTitle">SUPER <span>MARIO</span></div></div>
  <div class="marioGame" id="marioGame">
    <div class="marioHUD"><span>🍄 <span id="marioLife">3</span> &nbsp; 🪙 <span id="marioCoin">0</span></span><span>SCORE <span id="marioScore">0</span></span><span>BEST <span id="marioBest">0</span></span></div>
    <canvas id="marioCanvas"></canvas>
    <div class="marioOverlay" id="marioStart">
      <div class="marioTitle">🍄 SUPER MARIO</div>
      <div class="marioSub">LARI • LOMPAT • INJEK MUSUH<br>AMBIL KOIN SAMPE BENDERA 🏁</div>
      <button class="marioBtn" id="marioStartBtn">▶ START GAME</button>
    </div>
    <div class="marioOverlay hide" id="marioOver">
      <div class="marioTitle" id="marioOverTitle">GAME OVER</div>
      <div class="marioSub" id="marioOverText">SCORE 0 • COIN 0</div>
      <button class="marioBtn" id="marioRestartBtn">🔄 PLAY AGAIN</button>
    </div>
  </div>
  <div class="marioControls">
    <div class="left"><button id="btnLeft">⬅️</button><button id="btnRight">➡️</button></div>
    <button class="jump" id="btnJump">⤴️ JUMP</button>
  </div>
  <div class="marioFooter"><span>🍄 DENNCODE</span><span>LEVEL 1 • WORLD 1-1</span></div>
</div>

<script>
(function(){
  const canvas = document.getElementById('marioCanvas');
  const ctx = canvas.getContext('2d');
  const game = document.getElementById('marioGame');
  const coinEl = document.getElementById('marioCoin');
  const scoreEl = document.getElementById('marioScore');
  const lifeEl = document.getElementById('marioLife');
  const bestEl = document.getElementById('marioBest');
  const startEl = document.getElementById('marioStart');
  const overEl = document.getElementById('marioOver');
  const overTitle = document.getElementById('marioOverTitle');
  const overText = document.getElementById('marioOverText');

  let W=0,H=0, running=false, camX=0;
  let player, coins, enemies, blocks, pipes, flag, clouds, score, coinCount, lives, best;
  let keys = { left:false, right:false };
  const GROUND = 195;
  const WORLD_W = 2200;

  try { best = parseInt(localStorage.getItem('mario_best')||'0')||0; } catch(e){ best=0; }

  function resize(){
    const r = game.getBoundingClientRect();
    W=r.width; H=r.height;
    const DPR = Math.min(window.devicePixelRatio||1,2);
    canvas.width=W*DPR; canvas.height=H*DPR;
    canvas.style.width=W+'px'; canvas.style.height=H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
    draw();
  }

  function reset(){
    score=0; coinCount=0; lives=3; camX=0;
    player={ x:40, y:GROUND-28, w:20, h:28, vx:0, vy:0, onGround:false, dir:1 };
    coins=[
      {x:220,y:130,taken:false},{x:250,y:130,taken:false},{x:280,y:130,taken:false},
      {x:520,y:100,taken:false},{x:550,y:100,taken:false},
      {x:850,y:130,taken:false},{x:880,y:130,taken:false},{x:910,y:130,taken:false},
      {x:1250,y:110,taken:false},{x:1280,y:110,taken:false},
      {x:1650,y:130,taken:false},{x:1680,y:130,taken:false},{x:1710,y:130,taken:false},
      {x:1980,y:130,taken:false}
    ];
    enemies=[
      {x:420,y:GROUND-18,w:22,h:18,vx:-0.8,alive:true},
      {x:700,y:GROUND-18,w:22,h:18,vx:-1,alive:true},
      {x:1100,y:GROUND-18,w:22,h:18,vx:-0.9,alive:true},
      {x:1450,y:GROUND-18,w:22,h:18,vx:-1.1,alive:true},
      {x:1800,y:GROUND-18,w:22,h:18,vx:-1,alive:true}
    ];
    blocks=[
      {x:200,y:150,w:28,h:22},{x:320,y:150,w:28,h:22},{x:500,y:120,w:28,h:22},
      {x:820,y:150,w:28,h:22},{x:1220,y:130,w:28,h:22},{x:1620,y:150,w:28,h:22}
    ];
    pipes=[
      {x:620,y:GROUND-45,w:42,h:45},
      {x:1000,y:GROUND-60,w:42,h:60},
      {x:1550,y:GROUND-38,w:42,h:38}
    ];
    flag={ x:2050, y:GROUND-110, w:10, h:110 };
    clouds=[{x:80,y:30},{x:350,y:50},{x:750,y:25},{x:1200,y:45},{x:1750,y:30}];
    startEl.classList.add('hide'); overEl.classList.add('hide');
    running=true; updateUI();
    requestAnimationFrame(loop);
  }

  function updateUI(){
    coinEl.textContent=coinCount; scoreEl.textContent=score; lifeEl.textContent=lives; bestEl.textContent=best;
  }

  function jump(){
    if(player.onGround){ player.vy=-11; player.onGround=false; }
  }

  function die(){
    lives--; updateUI();
    if(lives<=0){ finish(false); }
    else { player.x=Math.max(40,player.x-150); player.y=GROUND-28; player.vy=0; player.vx=0; }
  }

  function finish(win){
    running=false;
    if(win){
      score+=1000;
      if(score>best){ best=score; try{localStorage.setItem('mario_best',String(best));}catch(e){} }
      overTitle.textContent='🎉 YOU WIN!';
    } else {
      overTitle.textContent='💀 GAME OVER';
    }
    overText.textContent='SCORE '+score+' • COIN '+coinCount+' • BEST '+best;
    overEl.classList.remove('hide'); updateUI();
  }

  function loop(){
    if(!running) return;
    // move
    player.vx=0;
    if(keys.left){ player.vx=-2.6; player.dir=-1; }
    if(keys.right){ player.vx=2.6; player.dir=1; }
    player.x+=player.vx;
    player.vy+=0.55; player.y+=player.vy;
    player.onGround=false;

    if(player.x<0) player.x=0;
    if(player.x>WORLD_W-20) player.x=WORLD_W-20;

    // ground
    if(player.y+player.h>=GROUND){ player.y=GROUND-player.h; player.vy=0; player.onGround=true; }

    // blocks collision (stand on top)
    blocks.forEach(b=>{
      if(player.x+player.w>b.x && player.x<b.x+b.w && player.y+player.h>b.y && player.y+player.h<b.y+18 && player.vy>=0){
        player.y=b.y-player.h; player.vy=0; player.onGround=true;
      }
    });
    // pipes
    pipes.forEach(p=>{
      if(player.x+player.w>p.x && player.x<p.x+p.w && player.y+player.h>p.y && player.y+player.h<p.y+18 && player.vy>=0){
        player.y=p.y-player.h; player.vy=0; player.onGround=true;
      } else if(player.x+player.w>p.x+2 && player.x<p.x+p.w-2 && player.y+player.h>p.y+10 && player.y<p.y+p.h){
        if(player.vx>0) player.x=p.x-player.w; else if(player.vx<0) player.x=p.x+p.w;
      }
    });

    // coins
    coins.forEach(c=>{
      if(!c.taken && player.x+player.w>c.x && player.x<c.x+16 && player.y+player.h>c.y && player.y<c.y+16){
        c.taken=true; coinCount++; score+=100; updateUI();
      }
    });

    // enemies
    enemies.forEach(e=>{
      if(!e.alive) return;
      e.x+=e.vx;
      if(e.x<200) e.vx=Math.abs(e.vx);
      if(e.x>WORLD_W-50) e.vx=-Math.abs(e.vx);
      // hit player
      if(player.x+player.w>e.x && player.x<e.x+e.w && player.y+player.h>e.y && player.y<e.y+e.h){
        if(player.vy>2 && player.y+player.h < e.y+14){
          e.alive=false; player.vy=-7; score+=200; updateUI();
        } else { die(); }
      }
    });

    // flag
    if(player.x+player.w>flag.x){ finish(true); return; }

    // fall
    if(player.y>H+50){ die(); if(!running) return; }

    // camera follow
    camX = Math.max(0, Math.min(WORLD_W-W, player.x - W*0.35));
    draw();
    requestAnimationFrame(loop);
  }

  function draw(){
    if(!W) return;
    ctx.clearRect(0,0,W,H);
    // sky
    const g=ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'#5c94fc'); g.addColorStop(1,'#8ec9ff');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    // clouds
    ctx.fillStyle='rgba(255,255,255,.9)';
    clouds.forEach(c=>{ const cx=c.x-camX; if(cx<-80||cx>W+80) return; ctx.beginPath(); ctx.ellipse(cx,c.y,28,12,0,0,Math.PI*2); ctx.ellipse(cx+18,c.y+4,22,10,0,0,Math.PI*2); ctx.fill(); });
    // ground
    ctx.fillStyle='#c84c0c'; ctx.fillRect(0,GROUND,W,H-GROUND);
    ctx.fillStyle='#5aa832'; ctx.fillRect(0,GROUND,W,10);
    ctx.fillStyle='#8a5a2b';
    for(let x=-(camX%24); x<W; x+=24) ctx.fillRect(x,GROUND+18,12,3);
    // flag
    ctx.fillStyle='#2b2b2b'; ctx.fillRect(flag.x-camX, flag.y, 4, flag.h);
    ctx.fillStyle='#22c55e'; ctx.fillRect(flag.x-camX+4, flag.y, 28, 18);
    ctx.fillStyle='#fff'; ctx.font='bold 13px Arial'; ctx.fillText('🏁', flag.x-camX+6, flag.y+14);
    // pipes
    pipes.forEach(p=>{ const px=p.x-camX; if(px<-60||px>W+60) return; ctx.fillStyle='#22a33a'; ctx.fillRect(px,p.y,p.w,p.h); ctx.fillStyle='#2fbf4a'; ctx.fillRect(px-4,p.y,p.w+8,10); ctx.fillStyle='rgba(255,255,255,.25)'; ctx.fillRect(px+6,p.y+12,6,p.h-12); });
    // blocks
    blocks.forEach(b=>{ const bx=b.x-camX; if(bx<-40||bx>W+40) return; ctx.fillStyle='#f6a609'; ctx.fillRect(bx,b.y,b.w,b.h); ctx.fillStyle='#fff'; ctx.font='bold 14px Arial'; ctx.fillText('?', bx+8, b.y+16); });
    // coins
    coins.forEach(c=>{ if(c.taken) return; const cx=c.x-camX; if(cx<-20||cx>W+20) return; ctx.fillStyle='#ffd447'; ctx.beginPath(); ctx.ellipse(cx+8,c.y+8,7,9,0,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#ff9d00'; ctx.beginPath(); ctx.ellipse(cx+8,c.y+8,3,6,0,0,Math.PI*2); ctx.fill(); });
    // enemies (goomba)
    enemies.forEach(e=>{ if(!e.alive) return; const ex=e.x-camX; if(ex<-30||ex>W+30) return; ctx.fillStyle='#8b5a2b'; ctx.beginPath(); ctx.ellipse(ex+11,e.y+10,12,9,0,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(ex+7,e.y+7,3,0,Math.PI*2); ctx.arc(ex+15,e.y+7,3,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#000'; ctx.fillRect(ex+6,e.y+6,2,2); ctx.fillRect(ex+14,e.y+6,2,2); });
    // player
    if(!player) return;
    const px=player.x-camX, py=player.y;
    ctx.fillStyle='#e52521'; ctx.fillRect(px+2,py+10,16,12); // baju
    ctx.fillStyle='#2563eb'; ctx.fillRect(px+2,py+20,16,8); // celana
    ctx.fillStyle='#ffdbac'; ctx.fillRect(px+2,py,16,12); // muka
    ctx.fillStyle='#e52521'; ctx.fillRect(px,py-6,20,7); // topi
    ctx.fillStyle='#3b2314'; ctx.fillRect(px+4,py+8,12,3); // kumis
    ctx.fillStyle='#3b2314'; ctx.fillRect(px+3,py+28,6,4); ctx.fillRect(px+11,py+28,6,4); // sepatu
    // mata
    ctx.fillStyle='#000'; ctx.fillRect(player.dir===1?px+12:px+4, py+3, 3,3);
  }

  // controls
  function bindHold(el, key){
    el.addEventListener('pointerdown', e=>{ e.preventDefault(); keys[key]=true; });
    el.addEventListener('pointerup', ()=> keys[key]=false);
    el.addEventListener('pointerleave', ()=> keys[key]=false);
    el.addEventListener('pointercancel', ()=> keys[key]=false);
  }
  bindHold(document.getElementById('btnLeft'),'left');
  bindHold(document.getElementById('btnRight'),'right');
  document.getElementById('btnJump').addEventListener('pointerdown', e=>{ e.preventDefault(); jump(); });
  document.getElementById('marioStartBtn').addEventListener('click', reset);
  document.getElementById('marioRestartBtn').addEventListener('click', reset);
  document.addEventListener('keydown', e=>{
    if(e.code==='ArrowLeft') keys.left=true;
    if(e.code==='ArrowRight') keys.right=true;
    if(e.code==='Space'||e.code==='ArrowUp'){ e.preventDefault(); jump(); }
  });
  document.addEventListener('keyup', e=>{
    if(e.code==='ArrowLeft') keys.left=false;
    if(e.code==='ArrowRight') keys.right=false;
  });

  window.addEventListener('resize', resize);
  resize(); updateUI();
})();
</script>
`;

export default {
    command: ['supermario', 'mario'],
    category: 'rich',
    execute: async (denn, m) => {
        try {
            const rich = new AIRich(denn, {
                dynamic: true,
                unsupportedTypeAlert: false
            });
            rich.addSection({
                view_model: {
                    primitive: {
                        __typename: 'GenAIaeacdsnwHtmlPrimitive',
                        payload: htmlPayload,
                        trusted_sources: []
                    },
                    __typename: 'GenAISingleLayoutViewModel'
                }
            });
            await rich.send(m.chat, {
                quoted: m,
                includesUnifiedResponse: true,
                includesSubmessages: false,
                forwarded: true,
                notification: false
            });
            console.log('[Mario] Game berhasil dikirim!');
        } catch (err) {
            console.error('[Mario Error]', err);
            sendFakeQuoted(denn, m,
                `❌ *Gagal memuat game Mario:*\n${err.message}`,
                { title: 'Mario Gagal', body: 'Fitur HTML Rich tidak didukung' }
            );
        }
    }
};