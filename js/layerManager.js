/* ============ layerManager.js — hệ thống Layer nâng cao ============ */
const Layers = (() => {
  let layers = [];        // index 0 = dưới cùng
  let activeId = null;
  let docW=0, docH=0;

  const BLEND_LABELS={ 'source-over':'Normal','multiply':'Multiply','screen':'Screen',
    'overlay':'Overlay','darken':'Darken','lighten':'Lighten' };

  function setDocSize(w,h){ docW=w; docH=h; }

  function _mk(name, opts={}){
    const c=U.makeCanvas(docW,docH);
    return { id:opts.id||('L'+Date.now()+Math.random().toString(36).slice(2,6)),
      name:name||U.uniqName('Layer'), canvas:c, ctx:U.ctx2d(c,{alpha:true}),
      visible:true, opacity:1, blend:'source-over', clipped:false,
      mask:null /*canvas grayscale alpha*/, styles:{shadow:false,stroke:false} };
  }

  function add(name, atTop=true){
    const l=_mk(name);
    if(atTop)layers.push(l); else layers.unshift(l);
    activeId=l.id; return l;
  }
  function fromImage(img,name){
    const l=_mk(name||'Ảnh');
    l.ctx.drawImage(img,0,0,docW,docH); layers.push(l); activeId=l.id; return l;
  }
  function remove(id){
    const i=layers.findIndex(l=>l.id===id); if(i<0)return;
    layers.splice(i,1);
    if(activeId===id)activeId=layers.length?layers[layers.length-1].id:null;
  }
  function duplicate(id){
    const l=get(id); if(!l)return;
    const n=_mk(l.name+' copy',{id:undefined});
    n.ctx.drawImage(l.canvas,0,0); n.opacity=l.opacity;n.blend=l.blend;
    n.visible=l.visible;n.clipped=l.clipped;
    if(l.mask)n.mask=U.cloneCanvas(l.mask);
    n.styles=JSON.parse(JSON.stringify(l.styles));
    layers.splice(layers.indexOf(l)+1,0,n); activeId=n.id; return n;
  }
  function get(id){ return layers.find(l=>l.id===(id??activeId)); }
  function active(){ return get(activeId); }
  function setActive(id){ if(get(id))activeId=id; }
  function all(){ return layers; }
  function list(){ return [...layers].reverse(); } // hiển thị top-first

  function move(id,newIndexTopBased){
    const cur=layers.findIndex(l=>l.id===id); if(cur<0)return;
    const [l]=layers.splice(cur,1);
    // newIdx tính theo thứ tự hiển thị (top-first) -> chuyển sang bottom-first
    const insertBottomFirst=layers.length-newIndexTopBased;
    layers.splice(U.clamp(insertBottomFirst,0,layers.length),0,l);
  }

  function mergeDown(id){
    const i=layers.findIndex(l=>l.id===id); if(i<=0)return;
    const top=layers[i], bot=layers[i-1];
    const tmp=U.cloneCanvas(top.canvas);
    if(top.mask){const tx=U.ctx2d(tmp);tx.globalCompositeOperation='destination-in';tx.drawImage(top.mask,0,0);}
    const bx=bot.ctx; bx.save(); bx.globalAlpha=top.opacity; bx.globalCompositeOperation=top.blend;
    bx.drawImage(tmp,0,0); bx.restore();
    layers.splice(i,1); activeId=bot.id;
  }
  function flatten(){
    if(layers.length<=1)return;
    const base=_mk('Background');
    for(const l of layers){ if(!l.visible)continue;
      let src=l.canvas; if(l.mask){src=U.cloneCanvas(src);const sx=U.ctx2d(src);sx.globalCompositeOperation='destination-in';sx.drawImage(l.mask,0,0);}
      base.ctx.save();base.ctx.globalAlpha=l.opacity;base.ctx.globalCompositeOperation=l.blend;
      base.ctx.drawImage(src,0,0);base.ctx.restore();
    }
    layers=[base];activeId=base.id;
  }

  /* masks & clipping */
  function addMask(id,white=true){ const l=get(id);if(!l)return;
    const m=U.makeCanvas(docW,docH),mx=U.ctx2d(m,{alpha:true});
    mx.fillStyle=white?'#fff':'#000';mx.fillRect(0,0,docW,docH); l.mask=m; }
  function deleteMask(id){ const l=get(id);if(l)l.mask=null; }
  function toggleClip(id){ const l=get(id);if(l)l.clipped=!l.clipped; }

  /* render tất cả layer lên ctx đích (cho composite/preview) */
  function renderTo(ctx,w,h,skipId=null){
    for(const l of layers){
      if(!l.visible||l.id===skipId)continue;
      let src=l.canvas;
      if(l.mask){ src=U.cloneCanvas(src);const sx=U.ctx2d(src);sx.globalCompositeOperation='destination-in';sx.drawImage(l.mask,0,0); }
      // clipping mask: chỉ hiện trong vùng alpha của layer dưới
      if(l.clipped){
        const below=layers[layers.indexOf(l)-1];
        if(below){ const clipSrc=below.mask?_withMask(below):below.canvas;
          const cs=U.cloneCanvas(src);const cx2=U.ctx2d(cs);cx2.globalCompositeOperation='destination-in';cx2.drawImage(clipSrc,0,0);src=cs; }
      }
      _applyStyle(ctx,l,src,w,h);
    }
  }
  function _withMask(l){const c=U.cloneCanvas(l.canvas);const x=U.ctx2d(c);x.globalCompositeOperation='destination-in';x.drawImage(l.mask,0,0);return c;}
  function _applyStyle(ctx,l,src,w,h){
    ctx.save();ctx.globalAlpha=l.opacity;ctx.globalCompositeOperation=l.blend;
    const s=l.styles||{};
    if(s.shadow&&s.shadow.on){ctx.shadowColor=s.shadow.color;ctx.shadowBlur=s.shadow.blur;ctx.shadowOffsetX=s.shadow.x;ctx.shadowOffsetY=s.shadow.y;}
    ctx.drawImage(src,0,0,w,h);
    ctx.restore();
    if(s.stroke&&s.stroke.on){ // stroke đơn giản theo alpha silhouette
      const sil=_silhouette(src,s.stroke.width);
      ctx.save();ctx.globalAlpha=l.opacity;ctx.globalCompositeOperation='source-over';
      ctx.drawImage(sil,0,0,w,h);ctx.restore();
    }
  }
  function _silhouette(src,width){
    const c=U.cloneCanvas(src),cx=U.ctx2d(c);
    // dựng silhouette trắng từ alpha
    const id=cx.getImageData(0,0,c.width,c.height),d=id.data;
    for(let p=0;p<d.length;p+=4){ if(d[p+3]>10){d[p]=d[p+1]=d[p+2]=255;}else d[p+3]=0; }
    cx.putImageData(id,0,0);
    // stroke = silhouette mở rộng - silhouette gốc
    const dil=U.makeCanvas(c.width,c.height),dx=U.ctx2d(dil);
    dx.filter=`blur(${width}px)`;dx.drawImage(c,0,0);dx.filter='none';
    const did=dx.getImageData(0,0,dil.width,dil.height),dd=did.data;
    const sid=cx.getImageData(0,0,c.width,c.height).data;
    const col=U.hexToRgb((src._strokeColor)||'#ffffff');
    for(let p=0;p<dd.length;p+=4){
      const edge=dd[p+3] && sid[p+3]<=10 ? dd[p+3]:0;
      dd[p]=col.r;dd[p+1]=col.g;dd[p+2]=col.b;dd[p+3]=edge;
    }
    dx.putImageData(did,0,0);return dil;
  }

  /* serialize / restore (dùng cho History + Project JSON + IndexedDB) */
  function toJSON(){
    return { w:docW,h:docH, activeId,
      layers:layers.map(l=>({ id:l.id,name:l.name,visible:l.visible,opacity:l.opacity,
        blend:l.blend,clipped:l.clipped,styles:l.styles,
        dataURL:l.canvas.toDataURL(), maskDataURL:l.mask?l.mask.toDataURL():null })) };
  }
  function fromState(state,cb){
    const imgs=[];
    state.layers.forEach(L=>{
      const l=_mk(L.name,{id:L.id});
      l.visible=L.visible;l.opacity=L.opacity;l.blend=L.blend;l.clipped=L.clipped;l.styles=L.styles||{shadow:false,stroke:false};
      layers.push(l);
      if(L.dataURL){const im=new Image();im.onload=()=>{l.ctx.clearRect(0,0,docW,docH);l.ctx.drawImage(im,0,0);imgs.push();if(imgs.length===state.layers.filter(x=>x.dataURL).length+(L.maskDataURL?1:0))done();};im.src=L.dataURL;}
      if(L.maskDataURL){const im=new Image();im.onload=()=>{const m=U.makeCanvas(docW,docH);U.ctx2d(m).drawImage(im,0,0);l.mask=m;if(imgs.length===state.layers.filter(x=>x.dataURL).length+(L.maskDataURL?1:0))done();};im.src=L.maskDataURL;}
    });
    activeId=state.activeId;
    let fin=false; function done(){if(fin)return;fin=true;cb&&cb();}
    if(!state.layers.some(L=>L.dataURL||L.maskDataURL))done();
  }
  function reset(){ layers=[];activeId=null; }

  return { setDocSize,add,fromImage,remove,duplicate,get,active,setActive,all,list,move,
           mergeDown,flatten,addMask,deleteMask,toggleClip,renderTo,toJSON,fromState,reset,
           BLEND_LABELS };
})();
