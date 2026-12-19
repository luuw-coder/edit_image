/* ============ tools.js — công cụ vẽ, chọn, biến đổi, text, shape... ============ */
const Tools = (() => {
  let current='move';
  const settings={
    brush:{size:24,hardness:.6,opacity:1,smoothing:true},
    pencil:{size:6},
    eraser:{size:30,hardness:.5},
    gradient:{type:'linear'},
    fill:{tolerance:.25,contiguous:true},
    wand:{tolerance:.25,contiguous:true},
    text:{font:'Arial',size:48,color:null,bold:false,italic:false},
    shape:{radius:12,fill:true,stroke:false,lineWidth:4,sides:6},
    line:{width:4},
    clone:{size:40},
    smudge:{size:30,strength:.5},
    crop:{ratio:'free'},
    snap:true,
  };
  let color='#ff5a5f';
  let recent=[];

  /* state tương tác */
  let drawing=false, startPt=null, lastPt=null, pts=[], polyPts=[];
  let clipSample=null; // for clone
  let transform=null;  // {canvas,x,y,w,h,angle,scaleX,scaleY,handle}
  let cropBox=null;
  let moveDrag=null;

  function setColor(c){ color=c; addRecent(c); }
  function getColor(){ return color; }
  function addRecent(c){ recent=[c,...recent.filter(x=>x!==c)].slice(0,10); renderRecent(); }
  function renderRecent(){ const el=document.getElementById('recentSwatches'); if(!el)return;
    el.innerHTML=''; recent.forEach(c=>{const d=document.createElement('div');d.className='sw';d.style.background=c;
      d.onclick=()=>{setColor(c);document.getElementById('fgColor').value=c;};el.appendChild(d);}); }

  function set(t){ current=t; document.querySelectorAll('.tool').forEach(b=>b.classList.toggle('active',b.dataset.tool===t));
    buildOptions(t); CanvasManager.render(); }
  function get(){return current;}

  /* ---------- pointer events ---------- */
  function onDown(e){
    const p=CanvasManager.screenToDoc(e.clientX,e.clientY);
    startPt=p; lastPt=p; drawing=true; pts=[p];
    const L=Layers.active();
    switch(current){
      case 'brush':case 'pencil':case 'eraser':case 'smudge': _strokeStart(p,L); break;
      case 'clone':
        if(e.ctrlKey||e.altKey){ clipSample={x:p.x,y:p.y}; U.toast('Đã lấy mẫu Clone'); drawing=false; }
        else _cloneStroke(p,L); break;
      case 'fill': _fillAt(p,L); drawing=false; break;
      case 'eyedropper': _pick(p); drawing=false; break;
      case 'wand': _wandSelect(p,L); drawing=false; break;
      case 'text': _placeText(p,L); drawing=false; break;
      case 'polygon': polyPts.push(p); break;
      case 'transform': _transformDown(p); break;
      case 'crop': _cropDown(p); break;
      case 'move': moveDrag={sx:p.x,sy:p.y,layer:L}; break;
      default: break;
    }
  }
  function onMove(e){
    const p=CanvasManager.screenToDoc(e.clientX,e.clientY);
    App.updateCoords(p);
    if(!drawing){ if(current==='transform')_transformHover(p); return; }
    switch(current){
      case 'brush':case 'pencil':case 'eraser':case 'smudge': _strokeMove(p); break;
      case 'clone': _cloneStroke(p,Layers.active()); break;
      case 'rectselect':case 'ellipseselect':case 'gradient':case 'line':case 'shape':
        pts=[startPt,p]; CanvasManager.render(); break;
      case 'lasso': pts.push(p); CanvasManager.render(); break;
      case 'move': _moveLayer(p); break;
      case 'crop': _cropMove(p); break;
      case 'transform': _transformMove(p); break;
      default: break;
    }
    lastPt=p;
  }
  function onUp(e){
    if(!drawing)return; drawing=false;
    const p=CanvasManager.screenToDoc(e.clientX,e.clientY);
    const L=Layers.active();
    switch(current){
      case 'brush':case 'pencil':case 'eraser':case 'smudge':case 'clone':
        _strokeEnd(); App.commit(); break;
      case 'rectselect': { const r=_normRect(startPt,p); Selection.rect(r.x,r.y,r.w,r.h,e.shiftKey); CanvasManager.render(); break; }
      case 'ellipseselect': { const r=_normRect(startPt,p); Selection.ellipse(r.x+r.w/2,r.y+r.h/2,r.w/2,r.h/2,e.shiftKey); CanvasManager.render(); break; }
      case 'lasso': if(pts.length>2)Selection.polygon(pts,e.shiftKey); pts=[]; CanvasManager.render(); break;
      case 'gradient': _applyGradient(L,startPt,p); App.commit(); break;
      case 'line': _applyLine(L,startPt,p); App.commit(); break;
      case 'shape': _applyShape(L,startPt,p); App.commit(); break;
      case 'crop': _cropApply(); break;
      default: break;
    }
    moveDrag=null;
  }
  function onClick(e){ // dblclick commit polygon
    if(current==='polygon'){ if(polyPts.length>=3 && e.detail===2){ Selection.polygon(polyPts); polyPts=[]; CanvasManager.render(); } }
  }

  /* ---------- strokes (brush/pencil/eraser/smudge) ---------- */
  let strokeCanvas=null,strokeCtx=null;
  function _strokeStart(p,L){ if(!L)return;
    strokeCanvas=U.cloneCanvas(L.canvas); strokeCtx=U.ctx2d(strokeCanvas,{alpha:true});
    _paintDot(p); }
  function _paintDot(p){ const s=settings[current]||{}; const size=s.size||settings.brush.size;
    strokeCtx.save();
    if(current==='eraser'){strokeCtx.globalCompositeOperation='destination-out';}
    strokeCtx.globalAlpha=current==='eraser'?1:(s.opacity??1);
    strokeCtx.lineCap='round';strokeCtx.lineJoin='round';strokeCtx.lineWidth=size;
    const hard=s.hardness??1;
    strokeCtx.strokeStyle=(current==='eraser')?'#000':color;
    if(hard<1&&current!=='pencil'){ strokeCtx.shadowColor=strokeCtx.strokeStyle;strokeCtx.shadowBlur=size*(1-hard)*0.9; }
    strokeCtx.beginPath();strokeCtx.arc(p.x,p.y,size/2,0,7);strokeCtx.fill();
    strokeCtx.restore();
    _commitStroke(Layers.active());
  }
  function _strokeMove(p){ if(!strokeCtx)return; const L=Layers.active();if(!L)return;
    if(current==='smudge'){ _smudgeTo(lastPt,p,L); return; }
    const s=settings[current]||{}; const size=s.size||settings.brush.size;
    strokeCtx.save();
    if(current==='eraser')strokeCtx.globalCompositeOperation='destination-out';
    strokeCtx.globalAlpha=current==='eraser'?1:(s.opacity??1);
    strokeCtx.lineCap='round';strokeCtx.lineJoin='round';strokeCtx.lineWidth=size;
    const hard=s.hardness??1;
    strokeCtx.strokeStyle=(current==='eraser')?'#000':color;
    if(hard<1&&current!=='pencil'){strokeCtx.shadowColor=strokeCtx.strokeStyle;strokeCtx.shadowBlur=size*(1-hard)*0.9;}
    strokeCtx.beginPath();strokeCtx.moveTo(lastPt.x,lastPt.y);
    // smoothing: quadratic qua trung điểm
    if(s.smoothing&&pts.length>1){const prev=pts[pts.length-2];strokeCtx.quadraticCurveTo(prev.x,prev.y,(prev.x+p.x)/2,(prev.y+p.y)/2);}
    strokeCtx.lineTo(p.x,p.y);strokeCtx.stroke();strokeCtx.restore();
    pts.push(p);
    _commitStroke(L);
  }
  function _commitStroke(L){ if(!L)return; L.ctx.clearRect(0,0,L.canvas.width,L.canvas.height); L.ctx.drawImage(strokeCanvas,0,0); CanvasManager.render(); }
  function _strokeEnd(){ strokeCanvas=null;strokeCtx=null; }

  function _smudgeTo(a,b,L){
    const s=settings.smudge; const rad=s.size/2;
    const steps=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)|0);
    const src=L.canvas;
    for(let i=0;i<=steps;i++){ const t=i/steps,x=U.lerp(a.x,b.x,t),y=U.lerp(a.y,b.y,t);
      const patch=U.makeCanvas(rad*2,rad*2);const px=U.ctx2d(patch,{alpha:true});
      px.drawImage(src,x-rad,y-rad,rad*2,rad*2,0,0,rad*2,rad*2);
      L.ctx.save();L.ctx.globalAlpha=s.strength;L.ctx.drawImage(patch,x-rad,y-rad);L.ctx.restore();
    }
    CanvasManager.render();
  }

  /* ---------- clone ---------- */
  function _cloneStroke(p,L){ if(!L||!clipSample)return;
    const s=settings.clone,rad=s.size/2;
    const sx=clipSample.x,sy=clipSample.y;
    L.ctx.save();L.ctx.beginPath();L.ctx.arc(p.x,p.y,rad,0,7);L.ctx.clip();
    L.ctx.drawImage(L.canvas,sx-rad,sy-rad,rad*2,rad*2,p.x-rad,p.y-rad,rad*2,rad*2);
    L.ctx.restore(); CanvasManager.render();
    clipSample={x:sx+(p.x-lastPt.x),y:sy+(p.y-lastPt.y)};
  }

  /* ---------- fill bucket (scanline flood trên layer) ---------- */
  function _fillAt(p,L){ if(!L)return;
    const w=L.canvas.width,h=L.canvas.height;
    let id=U.ctx2d(L.canvas).getImageData(0,0,w,h);
    const x=p.x|0,y=p.y|0; if(x<0||y<0||x>=w||y>=h)return;
    const si=(y*w+x)*4,d=id.data,tr=d[si],tg=d[si+1],tb=d[si+2];
    const col=U.hexToRgb(color);
    if(tr===col.r&&tg===col.g&&tb===col.b)return;
    const tol=settings.fill.tolerance*441.673;
    const seen=new Uint8Array(w*h),st=[y*w+x];seen[y*w+x]=1;
    while(st.length){const q=st.pop(),i=q*4;
      if(U.colorDist(d[i],d[i+1],d[i+2],tr,tg,tb)<=tol){
        d[i]=col.r;d[i+1]=col.g;d[i+2]=col.b;d[i+3]=255;
        const qx=q%w,qy=(q/w)|0;
        if(qx>0&&!seen[q-1]){seen[q-1]=1;st.push(q-1);}
        if(qx<w-1&&!seen[q+1]){seen[q+1]=1;st.push(q+1);}
        if(qy>0&&!seen[q-w]){seen[q-w]=1;st.push(q-w);}
        if(qy<h-1&&!seen[q+w]){seen[q+w]=1;st.push(q+w);}
      }}
    // tôn trọng selection
    if(Selection.has()){ const sel=Selection.applyToCanvas(_idToCanvas(id,w,h)); L.ctx.clearRect(0,0,w,h);
      const orig=U.cloneCanvas(L.canvas); /* giữ ngoài vùng chọn */
      const tmp=U.cloneCanvas(orig);const tx=U.ctx2d(tmp);tx.globalCompositeOperation='source-over';tx.drawImage(sel,0,0);
      // chỉ ghi vào trong selection
      const masked=Selection.applyToCanvas(sel);
      L.ctx.drawImage(orig,0,0);L.ctx.save();L.ctx.globalCompositeOperation='source-over';L.ctx.drawImage(masked,0,0);L.ctx.restore();
    } else { U.ctx2d(L.canvas).putImageData(id,0,0); }
    CanvasManager.render(); App.commit();
  }
  function _idToCanvas(id,w,h){const c=U.makeCanvas(w,h);U.ctx2d(c).putImageData(id,0,0);return c;}

  /* ---------- gradient / line / shape ---------- */
  function _applyGradient(L,a,b){ if(!L)return;
    const g=settings.gradient.type==='radial'
      ? L.ctx.createRadialGradient(a.x,a.y,0,a.x,a.y,Math.hypot(b.x-a.x,b.y-a.y))
      : L.ctx.createLinearGradient(a.x,a.y,b.x,b.y);
    g.addColorStop(0,color);g.addColorStop(1,'rgba(255,255,255,0)');
    _drawOnSel(L,ctx=>{ctx.fillStyle=g;ctx.fillRect(Math.min(a.x,b.x)-1,Math.min(a.y,b.y)-1,Math.abs(b.x-a.x)+2,Math.abs(b.y-a.y)+2);});
  }
  function _applyLine(L,a,b){ if(!L)return;
    _drawOnSel(L,ctx=>{ctx.strokeStyle=color;ctx.lineWidth=settings.line.width;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();});
  }
  function _applyShape(L,a,b){ if(!L)return; const r=_normRect(a,b);
    _drawOnSel(L,ctx=>{
      if(current==='polygon'){ const cx=r.x+r.w/2,cy=r.y+r.h/2,rad=Math.min(r.w,r.h)/2,n=settings.shape.sides;
        ctx.beginPath();for(let i=0;i<n;i++){const ang=-Math.PI/2+i*2*Math.PI/n;const x=cx+Math.cos(ang)*rad,y=cy+Math.sin(ang)*rad;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();
      } else U.roundRectPath(ctx,r.x,r.y,r.w,r.h,settings.shape.radius);
      if(settings.shape.fill){ctx.fillStyle=color;ctx.fill();}
      if(settings.shape.stroke){ctx.strokeStyle=color;ctx.lineWidth=settings.shape.lineWidth;ctx.stroke();}
    });
  }
  /* vẽ lên layer nhưng giới hạn trong selection nếu có */
  function _drawOnSel(L,draw){
    const tmp=U.cloneCanvas(L.canvas);const tx=U.ctx2d(tmp,{alpha:true});
    draw(tx);
    if(Selection.has()){ const m=Selection.applyToCanvas(tmp); L.ctx.clearRect(0,0,L.canvas.width,L.canvas.height); L.ctx.drawImage(m,0,0); }
    else { L.ctx.clearRect(0,0,L.canvas.width,L.canvas.height); L.ctx.drawImage(tmp,0,0); }
  }

  /* ---------- eyedropper ---------- */
  function _pick(p){
    const comp=_composite(); const id=U.ctx2d(comp).getImageData(p.x|0,p.y|0,1,1).data;
    if(id[3]===0)return; const hex=U.rgbToHex(id[0],id[1],id[2]);
    setColor(hex); document.getElementById('fgColor').value=hex; U.toast('Đã hút màu '+hex);
  }
  function _composite(){ const c=U.makeCanvas(CanvasManager.state.docW,CanvasManager.state.docH);
    Layers.renderTo(U.ctx2d(c,{alpha:true}),c.width,c.height); return c; }

  /* ---------- wand ---------- */
  function _wandSelect(p,L){ if(!L)return;
    const id=U.ctx2d(L.canvas).getImageData(0,0,L.canvas.width,L.canvas.height);
    Selection.wand(id,p.x,p.y,settings.wand.tolerance,settings.wand.contiguous,event&&event.shiftKey);
    CanvasManager.render();
  }

  /* ---------- text ---------- */
  function _placeText(p,L){ if(!L)return;
    const txt=prompt('Nhập văn bản:','Hello'); if(!txt)return;
    const t=settings.text; const font=`${t.italic?'italic ':''}${t.bold?'bold ':''}${t.size}px ${t.font}`;
    _drawOnSel(L,ctx=>{ctx.font=font;ctx.fillStyle=t.color||color;ctx.textBaseline='top';
      const lines=txt.split('\n');lines.forEach((ln,i)=>ctx.fillText(ln,p.x,p.y+i*t.size*1.2));});
    CanvasManager.render(); App.commit();
  }

  /* ---------- move layer ---------- */
  function _moveLayer(p){ if(!moveDrag||!moveDrag.layer)return;
    const L=moveDrag.layer; const dx=p.x-moveDrag.sx,dy=p.y-moveDrag.sy;
    if(Math.abs(dx)<1&&Math.abs(dy)<1)return;
    const snap=CanvasManager.snap;
    const ndx=snap?snap(moveDrag.sx+dx)-(moveDrag.sx):(dx); // đơn giản: không snap offset
    const tmp=U.cloneCanvas(L.canvas);L.ctx.clearRect(0,0,L.canvas.width,L.canvas.height);
    L.ctx.drawImage(tmp,dx,dy); moveDrag.sx=p.x;moveDrag.sy=p.y; CanvasManager.render();
  }

  /* ---------- crop ---------- */
  function _cropDown(p){ cropBox={x0:p.x,y0:p.y,x1:p.x,y1:p.y}; }
  function _cropMove(p){ if(cropBox){cropBox.x1=p.x;cropBox.y1=p.y;
    if(settings.crop.ratio!=='free'){const [rw,rh]=settings.crop.ratio.split(':').map(Number);
      const w=cropBox.x1-cropBox.x0;cropBox.y1=cropBox.y0+w*rh/rw;} CanvasManager.render(); } }
  function _cropApply(){ if(!cropBox)return; const r=_normRect({x:cropBox.x0,y:cropBox.y0},{x:cropBox.x1,y:cropBox.y1});
    if(r.w<2||r.h<2){cropBox=null;CanvasManager.render();return;}
    App.resizeDocument(Math.round(r.x),Math.round(r.y),Math.round(r.w),Math.round(r.h));
    cropBox=null; }

  /* ---------- transform (rotate/flip/scale) ---------- */
  function _ensureTransform(){ const L=Layers.active();if(!L)return null;
    if(!transform)transform={canvas:U.cloneCanvas(L.canvas),x:0,y:0,w:L.canvas.width,h:L.canvas.height,angle:0};
    return transform; }
  function _transformDown(p){ const t=_ensureTransform();if(!t)return;
    t.handle=_hitHandle(p,t); t.grab={px:p.x,py:p.y,ox:t.x,oy:t.y,oangle:t.angle}; }
  function _transformHover(p){ const t=_ensureTransform();if(!t)return; }
  function _transformMove(p){ const t=transform;if(!t||!t.handle)return;
    if(t.handle==='rot'){ const cx=t.x+t.w/2,cy=t.y+t.h/2; t.angle=Math.atan2(p.y-cy,p.x-cx); }
    else if(t.handle.startsWith('c')){ const dx=p.x-t.grab.px,dy=p.y-t.grab.py; t.x=t.grab.ox+dx;t.y=t.grab.oy+dy; }
    else { // corner scale
      const dx=p.x-t.grab.px,dy=p.y-t.grab.py; t.w=Math.max(10,t.w+dx);t.h=Math.max(10,t.h+dy); }
    CanvasManager.render();
  }
  function _hitHandle(p,t){ const hx=[t.x,t.x+t.w],hy=[t.y,t.y+t.h];
    for(const x of hx)for(const y of hy)if(Math.hypot(p.x-x,p.y-y)<12/CanvasManager.zoom)return 'scale';
    if(Math.hypot(p.x-(t.x+t.w/2),p.y-(t.y-20))<12/CanvasManager.zoom)return 'rot';
    return 'move'; }
  function applyTransformCommit(){ const t=transform,L=Layers.active();if(!t||!L)return;
    const out=U.makeCanvas(L.canvas.width,L.canvas.height),cx=U.ctx2d(out,{alpha:true});
    cx.translate(t.x+t.w/2,t.y+t.h/2);cx.rotate(t.angle);cx.scale(t.w/L.canvas.width,t.h/L.canvas.height);
    cx.drawImage(t.canvas,-L.canvas.width/2,-L.canvas.height/2);
    L.ctx.clearRect(0,0,L.canvas.width,L.canvas.height);L.ctx.drawImage(out,0,0);
    transform=null;CanvasManager.render();App.commit(); }
  function rotate(deg){ const t=_ensureTransform();if(t){t.angle+=deg*Math.PI/180;CanvasManager.render();} }
  function flip(axis){ const t=_ensureTransform();if(!t)return;
    const f=U.cloneCanvas(t.canvas),fx=U.ctx2d(f);fx.clearRect(0,0,f.width,f.height);
    fx.save();if(axis==='h'){fx.translate(f.width,0);fx.scale(-1,1);}else{fx.translate(0,f.height);fx.scale(1,-1);}
    fx.drawImage(t.canvas,0,0);fx.restore();t.canvas=f;CanvasManager.render(); }
  function cancelTransform(){transform=null;CanvasManager.render();}

  /* ---------- overlay drawing cho crop/transform/selection-shapes ---------- */
  function drawOverlay(ctx,zoom){
    ctx.save();
    // marquee preview
    if(drawing&&(current==='rectselect'||current==='line'||current==='shape'||current==='gradient')){
      ctx.strokeStyle='#fff';ctx.setLineDash([4/zoom,4/zoom]);ctx.lineWidth=1/zoom;
      const r=_normRect(pts[0],pts[1]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);
    }
    if(drawing&&current==='lasso'&&pts.length>1){ ctx.strokeStyle='#fff';ctx.lineWidth=1/zoom;ctx.beginPath();
      ctx.moveTo(pts[0].x,pts[0].y);for(const q of pts)ctx.lineTo(q.x,q.y);ctx.stroke(); }
    if(current==='polygon'&&polyPts.length){ ctx.strokeStyle='#4a9eff';ctx.lineWidth=1/zoom;ctx.beginPath();
      ctx.moveTo(polyPts[0].x,polyPts[0].y);for(const q of polyPts)ctx.lineTo(q.x,q.y);ctx.stroke(); }
    // crop box + rule-of-thirds grid
    if(cropBox){ const r=_normRect({x:cropBox.x0,y:cropBox.y0},{x:cropBox.x1,y:cropBox.y1});
      ctx.fillStyle='rgba(0,0,0,.5)';ctx.fillRect(0,0,CanvasManager.state.docW,CanvasManager.state.docH);
      ctx.clearRect?null:null;
      ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();
      ctx.drawImage(CanvasManager._snapshot?CanvasManager._snapshot():_composite(),0,0);ctx.restore();
      ctx.strokeStyle='#fff';ctx.lineWidth=1/zoom;ctx.strokeRect(r.x,r.y,r.w,r.h);
      ctx.strokeStyle='rgba(255,255,255,.4)';
      for(let i=1;i<3;i++){ctx.beginPath();ctx.moveTo(r.x+r.w*i/3,r.y);ctx.lineTo(r.x+r.w*i/3,r.y+r.h);ctx.stroke();
        ctx.beginPath();ctx.moveTo(r.x,r.y+r.h*i/3);ctx.lineTo(r.x+r.w,r.y+r.h*i/3);ctx.stroke();}
    }
    // transform handles
    if(transform){ const t=transform;ctx.strokeStyle='#4a9eff';ctx.lineWidth=1/zoom;
      ctx.save();ctx.translate(t.x+t.w/2,t.y+t.h/2);ctx.rotate(t.angle);ctx.translate(-(t.x+t.w/2),-(t.y+t.h/2));
      ctx.strokeRect(t.x,t.y,t.w,t.h);
      ctx.fillStyle='#fff';const hs=6/zoom;
      [[t.x,t.y],[t.x+t.w,t.y],[t.x,t.y+t.h],[t.x+t.w,t.y+t.h]].forEach(([x,y])=>ctx.fillRect(x-hs,y-hs,hs*2,hs*2));
      ctx.beginPath();ctx.moveTo(t.x+t.w/2,t.y);ctx.lineTo(t.x+t.w/2,t.y-20);ctx.stroke();
      ctx.beginPath();ctx.arc(t.x+t.w/2,t.y-20,hs,0,7);ctx.fillStyle='#4a9eff';ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------- helpers ---------- */
  function _normRect(a,b){ return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}; }

  /* ---------- options bar builder ---------- */
  function buildOptions(t){
    const box=document.getElementById('optContainer'); const title=document.getElementById('optToolName');
    const names={move:'Di chuyển',rectselect:'Chọn chữ nhật',ellipseselect:'Chọn elip',lasso:'Lasso',wand:'Magic Wand',
      brush:'Cọ vẽ',pencil:'Bút',eraser:'Tẩy',fill:'Tô màu',gradient:'Chuyển sắc',smudge:'Nhòe nét',clone:'Nhân bản',
      text:'Chữ',line:'Đường thẳng',shape:'Hình chữ nhật',polygon:'Đa giác',eyedropper:'Hút màu',crop:'Cắt ảnh',transform:'Biến đổi',hand:'Pan'};
    title.textContent=names[t]||t; box.innerHTML='';
    const mk=(html,onset)=>{box.insertAdjacentHTML('beforeend',html);};
    if(['brush','eraser','clone','smudge'].includes(t)){
      const s=settings[t];
      box.innerHTML+=`<label>Kích thước <input type="range" min="1" max="200" value="${s.size}" data-k="size"><span>${s.size}px</span></label>`;
      if(s.hardness!==undefined)box.innerHTML+=`<label>Độ cứng <input type="range" min="0" max="100" value="${(s.hardness*100)|0}" data-k="hardness"></label>`;
      if(s.opacity!==undefined)box.innerHTML+=`<label>Đậm nhạt <input type="range" min="1" max="100" value="${(s.opacity*100)|0}" data-k="opacity"></label>`;
      if(s.strength!==undefined)box.innerHTML+=`<label>Cường độ <input type="range" min="1" max="100" value="${(s.strength*100)|0}" data-k="strength"></label>`;
    }
    if(t==='wand'||t==='fill'){ const s=settings[t];
      box.innerHTML+=`<label>Tolerance <input type="range" min="1" max="100" value="${(s.tolerance*100)|0}" data-k="tolerance"></label>`;
      if(t==='wand')box.innerHTML+=`<label class="chk"><input type="checkbox" ${s.contiguous?'checked':''} data-k="contiguous"> Liên tục</label>`;
    }
    if(t==='gradient')box.innerHTML+=`<label>Kiểu <select data-k="type"><option value="linear"${settings.gradient.type==='linear'?' selected':''}>Linear</option><option value="radial"${settings.gradient.type==='radial'?' selected':''}>Radial</option></select></label>`;
    if(t==='text'){const s=settings.text;
      box.innerHTML+=`<label>Font <select data-k="font">${['Arial','Georgia','Courier New','Impact','Times New Roman','Verdana'].map(f=>`<option${f===s.font?' selected':''}>${f}</option>`).join('')}</select></label>
        <label>Cỡ <input type="number" min="6" max="400" value="${s.size}" data-k="size" style="width:60px"></label>
        <label><input type="checkbox" ${s.bold?'checked':''} data-k="bold"> B</label>
        <label><input type="checkbox" ${s.italic?'checked':''} data-k="italic"> I</label>`;
    }
    if(t==='shape')box.innerHTML+=`<label>Bo góc <input type="range" min="0" max="100" value="${settings.shape.radius}" data-k="radius"></label>
      <label><input type="checkbox" ${settings.shape.fill?'checked':''} data-k="fill"> Tô</label>
      <label><input type="checkbox" ${settings.shape.stroke?'checked':''} data-k="stroke"> Viền</label>`;
    if(t==='polygon')box.innerHTML+=`<label>Số cạnh <input type="number" min="3" max="12" value="${settings.shape.sides}" data-k="sides" style="width:56px"></label>`;
    if(t==='line')box.innerHTML+=`<label>Nét <input type="range" min="1" max="60" value="${settings.line.width}" data-k="width"></label>`;
    if(t==='crop'){box.innerHTML+=`<label>Tỉ lệ <select data-k="ratio">
      <option value="free">Tự do</option><option value="1:1">1:1</option><option value="16:9">16:9</option>
      <option value="4:3">4:3</option><option value="3:2">3:2</option><option value="9:16">9:16</option></select></label>
      <button id="cropOk">Áp dụng Crop</button>`;}
    if(t==='transform'){box.innerHTML+=`<button data-act="rot90">↻ 90°</button><button data-act="rot-90">↺ 90°</button>
      <button data-act="flipH">⇋ Lật ngang</button><button data-act="flipV">⇵ Lật dọc</button>
      <button data-act="apply" class="primary">✔ Áp dụng</button><button data-act="cancel">✕ Hủy</button>`;}
    if(t==='move'){box.innerHTML+=`<label><input type="checkbox" ${settings.snap?'checked':''} data-k="snap"> Snap guides</label>
      <button data-act="addGuideV">+ Guide dọc</button><button data-act="addGuideH">+ Guide ngang</button><button data-act="clearGuides">Xóa guides</button>`;}

    // wire inputs
    box.querySelectorAll('[data-k]').forEach(inp=>{
      inp.oninput=inp.onchange=()=>{
        const k=inp.dataset.k; let v=inp.value;
        if(inp.type==='checkbox')v=inp.checked;
        if(inp.type==='range')v=parseFloat(inp.value);
        if(k==='size'&&['wand','fill'].includes(t)){}
        if(['tolerance','hardness','opacity','strength'].includes(k))v=v/100;
        if(settings[t])settings[t][k]=v;
        if(k==='snap')settings.snap=v, CanvasManager.setSnap(v);
        if(inp.nextElementSibling&&inp.nextElementSibling.tagName==='SPAN')inp.nextElementSibling.textContent=inp.value+'px';
      };
    });
    box.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
      const a=b.dataset.act;
      if(a==='rot90')rotate(90); if(a==='rot-90')rotate(-90);
      if(a==='flipH')flip('h'); if(a==='flipV')flip('v');
      if(a==='apply')applyTransformCommit(); if(a==='cancel')cancelTransform();
      if(a==='addGuideV')CanvasManager.addGuide('v',CanvasManager.state.docW/2);
      if(a==='addGuideH')CanvasManager.addGuide('h',CanvasManager.state.docH/2);
      if(a==='clearGuides')CanvasManager.clearGuides();
    });
    const ok=document.getElementById('cropOk'); if(ok)ok.onclick=_cropApply;
  }

  function deleteSelection(){ const L=Layers.active();if(!L)return;
    if(Selection.has()){ const tmp=U.cloneCanvas(L.canvas);const m=Selection.get();
      const id=U.ctx2d(L.canvas).getImageData(0,0,L.canvas.width,L.canvas.height),d=id.data;
      for(let p=0;p<m.length;p++)if(m[p]>0.5)d[p*4+3]=0;
      U.ctx2d(L.canvas).putImageData(id,0,0);CanvasManager.render();App.commit(); }
    else { L.ctx.clearRect(0,0,L.canvas.width,L.canvas.height);CanvasManager.render();App.commit(); }
  }

  return { set,get,onDown,onMove,onUp,onClick,drawOverlay,setColor,getColor,addRecent,renderRecent,
           deleteSelection,buildOptions,settings, getColor(){return color;} ,
           applyTransformCommit,rotate,flip,cancelTransform };
})();
