/* ============ canvasManager.js — viewport, zoom/pan, composite, overlay ============ */
const CanvasManager = (() => {
  let view=null, vctx=null;
  let docW=0, docH=0;
  let zoom=1, panX=0, panY=0;
  let guides=[]; // {axis:'v'|'h', pos}
  let snapEnabled=true;

  function init(canvas){ view=canvas; vctx=U.ctx2d(canvas,{alpha:false}); }
  function setDocSize(w,h){ docW=w;docH=h; }
  function resize(){ const r=view.parentElement.getBoundingClientRect();
    const dpr=Math.min(window.devicePixelRatio||1,2);
    view.width=r.width*dpr; view.height=r.height*dpr;
    view._dpr=dpr; render(); }

  /* coordinate transforms */
  function screenToDoc(sx,sy){ const r=view.getBoundingClientRect(),dpr=view._dpr||1;
    return { x:(sx-r.left)*dpr/zoom - panX, y:(sy-r.top)*dpr/zoom - panY }; }
  function docToScreen(dx,dy){ const r=view.getBoundingClientRect(),dpr=view._dpr||1;
    return { x:(dx+panX)*zoom/dpr + r.left, y:(dy+panY)*zoom/dpr + r.top }; }

  function setZoom(z,cx,cy){
    z=U.clamp(z,0.05,32);
    const before=screenToDoc(cx,cy);
    zoom=z;
    const after=screenToDoc(cx,cy);
    panX+=after.x-before.x; panY+=after.y-before.y;
    render(); _updZoomUI();
  }
  function zoomBy(f,cx,cy){ const r=view.getBoundingClientRect();
    setZoom(zoom*f, cx??(r.left+r.width/2), cy??(r.top+r.height/2)); }
  function fit(){ const r=view.parentElement.getBoundingClientRect();
    if(!docW)return; const z=Math.min(r.width/docW,r.height/docH)*0.92;
    zoom=z; panX=(r.width/view._dpr-docW)/2; panY=(r.height/view._dpr-docH)/2; render();_updZoomUI(); }
  function _updZoomUI(){ const el=document.getElementById('stZoom'); if(el)el.textContent=Math.round(zoom*100)+'%'; }

  /* main render: composite layers + checkerboard + selection ants + guides + tool overlay */
  function render(){
    if(!view)return;
    const dpr=view._dpr||1, W=view.width,H=view.height;
    vctx.setTransform(1,0,0,1,0,0);
    vctx.fillStyle='#1a1a1f'; vctx.fillRect(0,0,W,H);
    vctx.setTransform(dpr,0,0,dpr,0,0);
    vctx.translate(panX,panY); vctx.scale(zoom,zoom);

    // document area (checkerboard)
    _checker(vctx,docW,docH);
    // composite layers offscreen cho nhanh & đúng blend
    const comp=_getComp(); const cc=U.ctx2d(comp,{alpha:true});
    cc.clearRect(0,0,docW,docH);
    Layers.renderTo(cc,docW,docH);
    vctx.imageSmoothingEnabled = zoom>=0.4; // pixel-art khi zoom lớn? vẫn mượt; tắt smoothing khi >8x để thấy pixel
    if(zoom>=8)vctx.imageSmoothingEnabled=false;
    vctx.drawImage(comp,0,0);

    // active layer border
    const a=Layers.active();
    if(a){ vctx.strokeStyle='rgba(74,158,255,.6)';vctx.lineWidth=1/zoom;vctx.strokeRect(0,0,docW,docH); }

    // guides
    vctx.strokeStyle='rgba(120,200,255,.7)';vctx.lineWidth=1/zoom;
    for(const g of guides){ vctx.beginPath();
      if(g.axis==='v'){vctx.moveTo(g.pos,-1e5);vctx.lineTo(g.pos,1e5);} else {vctx.moveTo(-1e5,g.pos);vctx.lineTo(1e5,g.pos);}
      vctx.stroke(); }

    // selection marching ants
    _drawSelection(vctx);

    // tool overlay (crop box, transform handles, brush cursor...)
    if(Tools && Tools.drawOverlay) Tools.drawOverlay(vctx,zoom);
  }

  let _comp=null;
  function _getComp(){ if(!_comp||_comp.width!==docW||_comp.height!==docH){_comp=U.makeCanvas(docW,docH);} return _comp; }

  function _checker(ctx,w,h){ ctx.save();
    const s=10; for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s){ ctx.fillStyle=((x/s+y/s)%2)?'#cfcfcf':'#ffffff'; ctx.fillRect(x,y,s,s);} ctx.restore(); }

  let antOffset=0;
  function _drawSelection(ctx){
    if(!Selection.has())return;
    const b=Selection.bounds(); if(!b)return;
    // vẽ viền quanh các ô biên của mask (đơn giản: contour theo bbox + pattern)
    ctx.save();
    ctx.strokeStyle='#fff';ctx.lineWidth=1/zoom;ctx.setLineDash([4/zoom,4/zoom]);ctx.lineDashOffset=-antOffset/zoom;
    // dùng path từ bbox để nhẹ; với mask phức tạp ta scan biên
    _selectionOutline(ctx,b);
    ctx.strokeStyle='#000';ctx.lineDashOffset=(-antOffset+2)/zoom;
    _selectionOutline(ctx,b);
    ctx.restore();
  }
  function _selectionOutline(ctx,b){
    const m=Selection.get(),w=docW;
    ctx.beginPath();
    for(let y=b.y0;y<=b.y1;y++)for(let x=b.x0;x<=b.x1;x++){
      if(m[y*w+x]>0.5){
        if(x===0||m[y*w+x-1]<=0.5){ctx.moveTo(x,y);ctx.lineTo(x,y+1);}
        if(y===0||m[(y-1)*w+x]<=0.5){ctx.moveTo(x,y);ctx.lineTo(x+1,y);}
      }
    }
    ctx.stroke();
  }
  function startAnts(){ setInterval(()=>{antOffset=(antOffset+0.5)%8; if(Selection.has())render();},120); }

  /* guides API */
  function addGuide(axis,pos){ guides.push({axis,pos}); render(); }
  function clearGuides(){ guides=[]; render(); }
  function snap(v){ if(!snapEnabled)return v;
    for(const g of guides)if(Math.abs(g.pos-v)<6/zoom)return g.pos;
    return v; }
  function setSnap(b){snapEnabled=b;}

  function getState(){return{zoom,panX,panY,docW,docH};}
  function setPan(x,y){panX=x;panY=y;render();}

  const API={init,resize,setDocSize,screenToDoc,docToScreen,setZoom,zoomBy,fit,render,
          addGuide,clearGuides,snap,setSnap,getState,startAnts,setPan};
  Object.defineProperty(API,'state',{get:getState});
  Object.defineProperty(API,'zoom',{get:()=>zoom});
  return API;
})();
