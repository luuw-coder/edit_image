/* ============ app.js — điều phối chính, UI, phím tắt, modal ============ */
const App = (() => {
  const $=U.$; let spaceDown=false, lastPan=null;

  function init(){
    CanvasManager.init($('#view'));
    window.addEventListener('resize',()=>CanvasManager.resize());
    bindTopbar(); bindToolbox(); bindCanvasEvents(); bindLayerPanel();
    bindStyles(); bindShortcuts(); bindModals();
    Tools.buildOptions('move'); Tools.renderRecent();
    History.onRestore(state=>restoreState(state));
    restoreDraftOrWelcome();
    CanvasManager.startAnts();
  }

  /* ---------- document lifecycle ---------- */
  function newDoc(w,h,bg){
    Layers.reset(); Layers.setDocSize(w,h); Selection.init(w,h);
    CanvasManager.setDocSize(w,h); $('#emptyHint').classList.add('hidden');
    const base=Layers.add('Background',false);
    if(bg==='white'){base.ctx.fillStyle='#fff';base.ctx.fillRect(0,0,w,h);}
    else if(bg==='black'){base.ctx.fillStyle='#000';base.ctx.fillRect(0,0,w,h);}
    Layers.add('Layer 1');
    CanvasManager.resize(); CanvasManager.fit(); renderLayerList(); commit(true);
    U.toast(`Đã tạo canvas ${w}×${h}`);
  }
  function openImage(img){
    const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
    // giới hạn để không quá nặng
    const maxSide=4096; let sw=w,sh=h;
    if(Math.max(w,h)>maxSide){const f=maxSide/Math.max(w,h);sw=Math.round(w*f);sh=Math.round(h*f);}
    Layers.reset(); Layers.setDocSize(sw,sh); Selection.init(sw,sh); CanvasManager.setDocSize(sw,sh);
    $('#emptyHint').classList.add('hidden');
    const tmp=U.makeCanvas(sw,sh);U.ctx2d(tmp).drawImage(img,0,0,sw,sh);
    Layers.fromImage(tmp,'Ảnh');
    CanvasManager.resize(); CanvasManager.fit(); renderLayerList(); commit(true);
    U.toast(`Đã mở ảnh ${sw}×${sh}${w!==sw?' (đã thu nhỏ để mượt)':''}`);
  }
  function resizeDocument(cx,cy,w,h){
    // crop: dịch tất cả layer theo -cx,-cy rồi đổi kích thước doc
    const old=Layers.all().map(l=>({l,img:U.cloneCanvas(l.canvas),mask:l.mask?U.cloneCanvas(l.mask):null}));
    Layers.reset(); Layers.setDocSize(w,h); CanvasManager.setDocSize(w,h); Selection.init(w,h);
    for(const o of old){ const nl=Layers.add(o.l.name,false);
      nl.opacity=o.l.opacity;nl.blend=o.l.blend;nl.visible=o.l.visible;nl.clipped=o.l.clipped;nl.styles=o.l.styles;
      nl.ctx.drawImage(o.img,-cx,-cy); if(o.mask){const m=U.makeCanvas(w,h);U.ctx2d(m).drawImage(o.mask,-cx,-cy);nl.mask=m;}
    }
    // giữ thứ tự: add(...,false) đã unshift -> cần đảo lại
    const arr=Layers.all(); arr.reverse();
    CanvasManager.resize(); CanvasManager.fit(); renderLayerList(); commit();
    U.toast(`Đã cắt còn ${w}×${h}`);
  }

  /* ---------- history/commit ---------- */
  function commit(initial=false){
    const state=currentState();
    History.push(state);
    Storage.scheduleAutosave(currentState);
  }
  function currentState(){ return {...Layers.toJSON(), selection:Selection.toJSON()}; }
  function restoreState(state){
    Layers.reset(); Layers.setDocSize(state.w,state.h); CanvasManager.setDocSize(state.w,state.h);
    Selection.init(state.w,state.h);
    Layers.fromState(state,()=>{ Selection.fromJSON(state.selection); renderLayerList(); syncActiveUI(); CanvasManager.render(); });
  }

  /* ---------- top bar ---------- */
  function bindTopbar(){
    $('#btnNew').onclick=()=>openModal('mNew');
    $('#btnOpen').onclick=()=>$('#fileImg').click();
    $('#fileImg').onchange=e=>{const f=e.target.files[0];if(!f)return;const im=new Image();im.onload=()=>openImage(im);im.src=URL.createObjectURL(f);e.target.value='';};
    $('#btnUndo').onclick=()=>History.undo();
    $('#btnRedo').onclick=()=>History.redo();
    $('#btnSaveProj').onclick=()=>Storage.saveProject(currentState());
    $('#btnLoadProj').onclick=()=>$('#fileProj').click();
    $('#fileProj').onchange=async e=>{const f=e.target.files[0];if(!f)return;const j=await Storage.readProjectFile(f);restoreState(j.state);commit(true);U.toast('Đã mở dự án');e.target.value='';};
    $('#btnExport').onclick=openExport;
    $('#selFilter').onchange=e=>{const v=e.target.value;if(v)openFilter(v);e.target.value='';};
    $('#btnMagicCut').onclick=openMagic;
    $('#btnUpscale').onclick=openUpscale;
    $('#btnZoomIn').onclick=()=>CanvasManager.zoomBy(1.25);
    $('#btnZoomOut').onclick=()=>CanvasManager.zoomBy(0.8);
    $('#btnZoomFit').onclick=()=>CanvasManager.fit();
  }

  /* ---------- toolbox ---------- */
  function bindToolbox(){
    document.querySelectorAll('.tool').forEach(b=>b.onclick=()=>Tools.set(b.dataset.tool));
    $('#fgColor').oninput=e=>Tools.setColor(e.target.value);
  }

  /* ---------- canvas events (zoom/pan/tool) ---------- */
  function bindCanvasEvents(){
    const view=$('#view');
    view.addEventListener('pointerdown',e=>{
      if(spaceDown||Tools.get()==='hand'){lastPan={x:e.clientX,y:e.clientY,px:CanvasManager.state.panX,py:CanvasManager.state.panY};return;}
      if(e.button===1){lastPan={x:e.clientX,y:e.clientY,px:CanvasManager.state.panX,py:CanvasManager.state.panY};return;}
      view.setPointerCapture(e.pointerId);
      Tools.onDown(e);
    });
    view.addEventListener('pointermove',e=>{
      if(lastPan){CanvasManager.setPan(lastPan.px+(e.clientX-lastPan.x)/1,lastPan.py+(e.clientY-lastPan.y)/1);return;}
      Tools.onMove(e);
    });
    view.addEventListener('pointerup',e=>{ if(lastPan){lastPan=null;return;} Tools.onUp(e); });
    view.addEventListener('dblclick',e=>Tools.onClick(e));
    view.addEventListener('wheel',e=>{ e.preventDefault();
      if(e.ctrlKey||e.metaKey)CanvasManager.zoomBy(e.deltaY<0?1.1:0.9,e.clientX,e.clientY);
      else CanvasManager.setPan(CanvasManager.state.panX-e.deltaX/CanvasManager.zoom, CanvasManager.state.panY-e.deltaY/CanvasManager.zoom);
    },{passive:false});
    view.addEventListener('contextmenu',e=>e.preventDefault());
  }
  function updateCoords(p){ const el=$('#stCoords'); if(el)el.textContent=`x: ${Math.round(p.x)} y: ${Math.round(p.y)}`;
    const ds=$('#stDocSize'); if(ds)ds.textContent=`${CanvasManager.state.docW}×${CanvasManager.state.docH}px`; }

  /* ---------- layer panel ---------- */
  function bindLayerPanel(){
    $('#btnAddLayer').onclick=()=>{Layers.add();renderLayerList();commit();};
    $('#btnDupLayer').onclick=()=>{Layers.duplicate();renderLayerList();commit();};
    $('#btnDelLayer').onclick=()=>{if(Layers.all().length<=1)return U.toast('Còn 1 layer');Layers.remove();renderLayerList();syncActiveUI();commit();};
    $('#btnMergeDown').onclick=()=>{Layers.mergeDown();renderLayerList();syncActiveUI();commit();};
    $('#btnFlatten').onclick=()=>{Layers.flatten();renderLayerList();syncActiveUI();commit();U.toast('Đã gộp tất cả layer');};
    $('#btnAddMask').onclick=()=>{Layers.addMask();renderLayerList();commit();U.toast('Đã thêm Layer Mask — tô đen=ẩn, trắng=hiện');};
    $('#btnDelMask').onclick=()=>{Layers.deleteMask();renderLayerList();commit();};
    $('#btnClip').onclick=()=>{Layers.toggleClip();renderLayerList();commit();};
    $('#layerOpacity').oninput=e=>{const l=Layers.active();if(l){l.opacity=e.target.value/100;$('#layerOpacityVal').textContent=e.target.value+'%';CanvasManager.render();}};
    $('#layerOpacity').onchange=()=>commit();
    $('#layerBlend').onchange=e=>{const l=Layers.active();if(l){l.blend=e.target.value;CanvasManager.render();commit();}};
  }
  function renderLayerList(){
    const ul=$('#layerList');ul.innerHTML='';
    Layers.list().forEach((l)=>{
      const li=document.createElement('li'); li.draggable=true; li.dataset.id=l.id;
      if(l.id===Layers.active()?.id)li.classList.add('sel');
      const thumb=U.makeCanvas(30,24);U.ctx2d(thumb).drawImage(l.canvas,0,0,30,24);
      li.innerHTML=`<span class="vis">${l.visible?'👁':'–'}</span><canvas class="thumb"></canvas>
        <span class="lname" title="Nhấp đúp để đổi tên">${l.name}</span>
        <span class="tags">${l.mask?'M':''}${l.clipped?'⤓':''}</span>`;
      li.querySelector('.thumb').replaceWith(Object.assign(thumb,{className:'thumb'}));
      li.onclick=e=>{ if(e.target.classList.contains('vis'))return; Layers.setActive(l.id);renderLayerList();syncActiveUI();CanvasManager.render(); };
      li.querySelector('.vis').onclick=e=>{e.stopPropagation();l.visible=!l.visible;renderLayerList();CanvasManager.render();commit();};
      const nm=li.querySelector('.lname');
      nm.ondblclick=e=>{e.stopPropagation();nm.contentEditable=true;nm.focus();
        document.getSelection().selectAllChildren(nm);
        nm.onblur=()=>{nm.contentEditable=false;l.name=nm.textContent.trim()||l.name;commit();};};
      // drag reorder
      li.ondragstart=e=>e.dataTransfer.setData('text/plain',l.id);
      li.ondragover=e=>{e.preventDefault();li.classList.add('dragover');};
      li.ondragleave=()=>li.classList.remove('dragover');
      li.ondrop=e=>{e.preventDefault();li.classList.remove('dragover');
        const id=e.dataTransfer.getData('text/plain');
        const disp=Layers.list(); const to=disp.findIndex(x=>x.id===l.id);
        Layers.move(id,to); renderLayerList(); CanvasManager.render(); commit();};
      ul.appendChild(li);
    });
  }
  function syncActiveUI(){
    const l=Layers.active(); if(!l)return;
    $('#layerOpacity').value=Math.round(l.opacity*100); $('#layerOpacityVal').textContent=Math.round(l.opacity*100)+'%';
    $('#layerBlend').value=l.blend;
    const s=l.styles||{};
    $('#stShadowOn').checked=!!(s.shadow&&s.shadow.on);
    $('#stStrokeOn').checked=!!(s.stroke&&s.stroke.on);
  }

  /* ---------- layer styles ---------- */
  function bindStyles(){
    const read=()=>{const l=Layers.active();if(!l)return;
      l.styles.shadow={on:$('#stShadowOn').checked,color:$('#stShadowColor').value,x:+$('#stShadowX').value,y:+$('#stShadowY').value,blur:+$('#stShadowBlur').value};
      l.styles.stroke={on:$('#stStrokeOn').checked,color:$('#stStrokeColor').value,width:+$('#stStrokeW').value};
      CanvasManager.render();};
    ['stShadowOn','stStrokeOn','stShadowColor','stShadowX','stShadowY','stShadowBlur','stStrokeColor','stStrokeW']
      .forEach(id=>$('#'+id).oninput=read);
    ['stShadowOn','stStrokeOn'].forEach(id=>$('#'+id).onchange=()=>{read();commit();});
  }

  /* ---------- keyboard shortcuts ---------- */
  function bindShortcuts(){
    window.addEventListener('keydown',e=>{
      if(e.target.matches('input,select,textarea,[contenteditable=true]'))return;
      const mod=e.ctrlKey||e.metaKey;
      if(e.code==='Space'){spaceDown=true;$('#view').style.cursor='grab';e.preventDefault();return;}
      if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?History.redo():History.undo();return;}
      if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();History.redo();return;}
      if(mod&&e.key.toLowerCase()==='n'){e.preventDefault();openModal('mNew');return;}
      if(mod&&e.key.toLowerCase()==='o'){e.preventDefault();$('#fileImg').click();return;}
      if(mod&&e.key.toLowerCase()==='e'){e.preventDefault();openExport();return;}
      if(mod&&e.key.toLowerCase()==='t'){e.preventDefault();Tools.set('transform');return;}
      if(mod&&e.key.toLowerCase()==='a'){e.preventDefault();Selection.rect(0,0,CanvasManager.state.docW,CanvasManager.state.docH);CanvasManager.render();return;}
      if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();Selection.clear();CanvasManager.render();return;}
      if(e.key==='Delete'||e.key==='Backspace'){Tools.deleteSelection();return;}
      if(e.key==='Escape'){Selection.clear();Tools.cancelTransform();CanvasManager.render();return;}
      const map={v:'move',r:'rectselect',e:'ellipseselect',l:'lasso',w:'wand',b:'brush',n:'pencil',g:'fill',t:'text',i:'eyedropper',c:'crop',s:'smudge'};
      const k=e.key.toLowerCase();
      if(map[k]){Tools.set(map[k]);}
      if(k==='+'||k==='=')CanvasManager.zoomBy(1.2);
      if(k==='-')CanvasManager.zoomBy(0.83);
      if(k==='0')CanvasManager.fit();
    });
    window.addEventListener('keyup',e=>{if(e.code==='Space'){spaceDown=false;$('#view').style.cursor='crosshair';}});
  }

  /* ---------- modals ---------- */
  function openModal(id){ $('#mbBackdrop').classList.remove('hidden');
    document.querySelectorAll('.modal').forEach(m=>m.classList.toggle('hidden',m.id!==id)); }
  function closeModal(){ $('#mbBackdrop').classList.add('hidden');
    document.querySelectorAll('.modal').forEach(m=>m.classList.add('hidden')); }
  function bindModals(){
    $('#mbBackdrop').onclick=e=>{if(e.target.id==='mbBackdrop')closeModal();};
    document.querySelectorAll('.cancel').forEach(b=>b.onclick=closeModal);
    $('#nwOk').onclick=()=>{newDoc(+$('#nwW').value,+$('#nwH').value,$('#nwBg').value);closeModal();};
    $('#exFmt').onchange=e=>{$('#exQWrap').style.display=e.target.value==='png'?'none':'flex';};
    $('#exQuality').oninput=e=>$('#exQVal').textContent=e.target.value+'%';
    $('#exOk').onclick=()=>{const c=_compositeCanvas();
      Storage.exportImage(c,$('#exFmt').value,+$('#exQuality').value,+$('#exScale').value,$('#exName').value||'image');closeModal();};
    $('#mfApply').onclick=applyFilter; $('#mfRange').oninput=previewFilter;
    $('#upFactor').onchange=updateUpStats; $('#upSharp').oninput=e=>$('#upSharpVal').textContent=e.target.value+'%';
    $('#upApply').onclick=runUpscale;
    // magic preview painting
    $('#mgSens').oninput=()=>magicAuto(); $('#mgBrush').oninput=()=>{};
    document.querySelectorAll('.mt').forEach(b=>b.onclick=()=>{document.querySelectorAll('.mt').forEach(x=>x.classList.remove('active'));b.classList.add('active');
      if(b.dataset.mt==='auto')magicAuto(); else mgMode=b.dataset.mt;});
    setupMagicPaint();
  }

  function _compositeCanvas(){const c=U.makeCanvas(CanvasManager.state.docW,CanvasManager.state.docH);
    Layers.renderTo(U.ctx2d(c,{alpha:true}),c.width,c.height);return c;}

  /* ---------- filter preview & apply ---------- */
  let mfName=null,mfBase=null,mfPreviewId=null;
  function openFilter(name){
    const L=Layers.active(); if(!L)return U.toast('Chọn layer trước');
    mfName=name; const def=Filters.defs[name];
    $('#mfTitle').textContent=def.label;
    const wrap=$('#mfSliderWrap');
    if(def.noSlider){wrap.style.display='none';}else{wrap.style.display='flex';$('#mfLabel').textContent=def.label;
      $('#mfRange').min=def.min;$('#mfRange').max=def.max;$('#mfRange').value=def.def;}
    // snapshot vùng áp dụng (selection hoặc toàn layer)
    mfBase=U.cloneCanvas(L.canvas);
    const pw=Math.min(720,CanvasManager.state.docW); const ph=Math.round(pw*CanvasManager.state.docH/CanvasManager.state.docW);
    const pv=$('#mfPreview');pv.width=pw;pv.height=ph;
    openModal('mFilter'); previewFilter();
  }
  function previewFilter(){
    const def=Filters.defs[mfName]; const val=def.noSlider?100:+$('#mfRange').value;
    const src=mfBase; const id=U.ctx2d(src).getImageData(0,0,src.width,src.height);
    const out=Filters.apply(mfName,id,val);
    const tmp=U.makeCanvas(src.width,src.height);U.ctx2d(tmp).putImageData(out,0,0);
    // chỉ xem trong selection
    if(Selection.has()){const m=Selection.applyToCanvas(tmp);tmp.width=tmp.width;U.ctx2d(tmp).clearRect(0,0,tmp.width,tmp.height);U.ctx2d(tmp).drawImage(m,0,0);}
    const pv=$('#mfPreview'),pw=pv.width,ph=pv.height;const cx=U.ctx2d(pv,{alpha:true});
    cx.clearRect(0,0,pw,ph);_checkerCx(cx,pw,ph);cx.drawImage(tmp,0,0,pw,ph);
  }
  function _checkerCx(cx,w,h){const s=8;for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s){cx.fillStyle=((x/s+y/s)%2)?'#bbb':'#eee';cx.fillRect(x,y,s,s);}}
  function applyFilter(){
    const L=Layers.active();const def=Filters.defs[mfName];const val=def.noSlider?100:+$('#mfRange').value;
    const id=U.ctx2d(L.canvas).getImageData(0,0,L.canvas.width,L.canvas.height);
    const out=Filters.apply(mfName,id,val);
    if(Selection.has()){const tmp=U.makeCanvas(L.canvas.width,L.canvas.height);U.ctx2d(tmp).putImageData(out,0,0);
      const m=Selection.applyToCanvas(tmp);
      const keep=U.cloneCanvas(L.canvas);U.ctx2d(L.canvas).clearRect(0,0,L.canvas.width,L.canvas.height);
      U.ctx2d(L.canvas).drawImage(keep,0,0);U.ctx2d(L.canvas).drawImage(m,0,0);
    } else U.ctx2d(L.canvas).putImageData(out,0,0);
    renderLayerList();CanvasManager.render();commit();closeModal();U.toast('Đã áp dụng '+def.label);
  }

  /* ---------- MAGIC background removal ---------- */
  let mgState=null, mgMode='keep', mgPainting=false;
  function openMagic(){
    const L=Layers.active(); if(!L)return U.toast('Chọn layer trước');
    const w=L.canvas.width,h=L.canvas.height;
    mgState={w,h,base:U.cloneCanvas(L.canvas),
      auto:new Float32Array(w*h), strokes:new Float32Array(w*h), mask:new Float32Array(w*h)};
    const pw=Math.min(760,w),ph=Math.round(pw*h/w);
    const pv=$('#mgPreview');pv.width=pw;pv.height=ph;pv._scale=pw/w;
    openModal('mMagic'); magicAuto();
  }
  async function magicAuto(){
    if(!mgState)return; const L=Layers.active();
    const id=U.ctx2d(mgState.base).getImageData(0,0,mgState.w,mgState.h);
    await U.nextFrame();
    mgState.auto=Magic.autoSubject(id,+$('#mgSens').value);
    mgState.strokes.fill(0);
    mgRender();
  }
  function mgRender(){
    if(!mgState)return;
    mgState.mask=Magic.mergeWithStrokes(mgState.auto,mgState.strokes,mgState.w,mgState.h);
    mgState.mask=Magic.refine(mgState.mask,mgState.w,mgState.h,{feather:1.2,shrink:1});
    const pv=$('#mgPreview');
    const c=Magic.renderPreview(mgState.base,mgState.mask,mgState.w,mgState.h,pv.width,pv.height);
    const cx=U.ctx2d(pv,{alpha:true});cx.clearRect(0,0,pv.width,pv.height);_checkerCx(cx,pv.width,pv.height);cx.drawImage(c,0,0);
  }
  function setupMagicPaint(){
    const pv=$('#mgPreview');
    const paint=e=>{ if(!mgPainting||!mgState)return;
      const r=pv.getBoundingClientRect(); const sc=mgState.w/r.width;
      const x=(e.clientX-r.left)*sc|0, y=(e.clientY-r.top)*sc|0;
      const rad=(+$('#mgBrush').value)*sc/2;
      for(let dy=-rad;dy<=rad;dy++)for(let dx=-rad;dx<=rad;dx++){
        if(dx*dx+dy*dy>rad*rad)continue; const xx=x+dx|0,yy=y+dy|0;
        if(xx<0||yy<0||xx>=mgState.w||yy>=mgState.h)continue;
        mgState.strokes[yy*mgState.w+xx]= mgMode==='keep'?1:-1;
      }
      mgRender();
    };
    pv.addEventListener('pointerdown',e=>{
      if(mgMode==='click'&&mgState){
        const r=pv.getBoundingClientRect(),sc=mgState.w/r.width,x=Math.floor((e.clientX-r.left)*sc),y=Math.floor((e.clientY-r.top)*sc);
        const id=U.ctx2d(mgState.base).getImageData(0,0,mgState.w,mgState.h);
        const m=Magic.floodFromPoint(id,x,y,+$('#mgSens').value);
        for(let p=0;p<m.length;p++) if(m[p]) mgState.strokes[p]=-1;
        mgRender(); return;
      }
      mgPainting=true;pv.setPointerCapture(e.pointerId);paint(e);});
    pv.addEventListener('pointermove',paint);
    pv.addEventListener('pointerup',()=>mgPainting=false);
    $('#mgApply').onclick=()=>{
      if(!mgState)return; const L=Layers.active();
      const ac=U.maskToAlphaCanvas(mgState.mask,mgState.w,mgState.h);
      const cx=U.ctx2d(L.canvas);cx.globalCompositeOperation='destination-in';cx.drawImage(ac,0,0);cx.globalCompositeOperation='source-over';
      renderLayerList();CanvasManager.render();commit();closeModal();U.toast('✅ Đã xóa nền');
    };
  }

  /* ---------- UPSCALE ---------- */
  function openUpscale(){
    const L=Layers.active();if(!L)return U.toast('Chọn layer trước');
    openModal('mUp'); updateUpStats();
  }
  function updateUpStats(){
    const L=Layers.active();if(!L)return;const f=+$('#upFactor').value;
    const nw=L.canvas.width*f,nh=L.canvas.height*f;
    const mp=(nw*nh*4/1048576);
    $('#upStats').innerHTML=`Hiện tại: <b>${L.canvas.width}×${L.canvas.height}</b> → Sau: <b>${nw}×${nh}</b><br>
      RAM tạm ước tính: ~${mp.toFixed(1)} MB · Số pixel mới: ${(nw*nh).toLocaleString()} px (1px→${f*f}px)`;
    if(mp>160)$('#upStats').innerHTML+='<br>⚠️ Ảnh khá lớn — nếu máy yếu hãy dùng hệ số thấp hơn.';
  }
  async function runUpscale(){
    const L=Layers.active();if(!L)return;
    const f=+$('#upFactor').value, sharp=+$('#upSharp').value, btn=$('#upApply');
    if(L.canvas.width*f*L.canvas.height*f>25e6){U.toast('Ảnh sau phóng to quá lớn (tối đa ~25 triệu pixel) — hãy chọn hệ số thấp hơn');return;}
    btn.disabled=true;btn.textContent='Đang xử lý…';
    try{
      const list=Layers.all().slice(), n=list.length, outs=[]; let nw=0,nh=0;
      for(let i=0;i<n;i++){
        const l=list[i];
        const o=await Upscale.upscale(l.canvas,f,sharp,p=>btn.textContent=`Đang ${Math.round((i+p)/n*100)}%`);
        let m=null;
        if(l.mask){m=U.makeCanvas(o.width,o.height);const mc=U.ctx2d(m);mc.imageSmoothingQuality='high';mc.drawImage(l.mask,0,0,o.width,o.height);}
        outs.push([o,m]); nw=o.width; nh=o.height;
      }
      Layers.setDocSize(nw,nh);CanvasManager.setDocSize(nw,nh);Selection.init(nw,nh);
      list.forEach((l,i)=>{l.canvas=outs[i][0];l.ctx=U.ctx2d(l.canvas,{alpha:true});l.mask=outs[i][1];});
      renderLayerList();CanvasManager.resize();CanvasManager.fit();commit();
      U.toast(`🔍 Đã phóng to ${f}× → ${nw}×${nh}`);
    }catch(err){console.error(err);U.toast('Lỗi khi phóng to: '+err.message);}
    btn.disabled=false;btn.textContent='Phóng to';closeModal();
  }

  /* ---------- draft restore / welcome ---------- */
  async function restoreDraftOrWelcome(){
    const d=await Storage.loadDraft();
    if(d&&d.state&&d.state.layers&&d.state.layers.length){
      restoreState(d.state); commit(true);
      U.toast('Đã khôi phục bản nháp ('+new Date(d.ts).toLocaleString()+')');
    } else {
      // welcome: tạo sẵn canvas mẫu để người dùng thấy ngay
      newDoc(1000,640,'white');
      const L=Layers.active();const cx=U.ctx2d(L.canvas);
      const g=cx.createLinearGradient(0,0,1000,640);g.addColorStop(0,'#4a9eff');g.addColorStop(1,'#7b5cff');
      cx.fillStyle=g;cx.fillRect(0,0,1000,640);
      cx.fillStyle='#fff';cx.font='bold 64px Arial';cx.textAlign='center';
      cx.fillText('PixelForge',500,300);cx.font='24px Arial';cx.fillText('Trình chỉnh sửa ảnh trên web',500,360);
      renderLayerList();commit(true);
    }
  }

  return {init,commit,newDoc,openImage,resizeDocument,updateCoords,closeModal};
})();

document.addEventListener('DOMContentLoaded',()=>App.init());
