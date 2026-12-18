/* canvasManager.js — tài liệu, zoom/pan, ghép layer, lịch sử (undo/redo), biến đổi ảnh */
window.E={opt:{},fg:'#000000',bg:'#ffffff',sel:null,selTint:null,uid:0,view:{z:1,x:0,y:0},hist:[],hi:-1,grid:true,m:{x:0,y:0}};
const $=s=>document.querySelector(s);
const BL={normal:'source-over',multiply:'multiply',screen:'screen',overlay:'overlay',darken:'darken',lighten:'lighten'};
E.BLENDS=Object.keys(BL);
E.mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
E.clone=c=>{const n=E.mk(c.width,c.height);n.getContext('2d').drawImage(c,0,0);return n};
E.rgb=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16));
E.rgba=(h,a)=>`rgba(${E.rgb(h)},${a})`;
E.toast=m=>{const s=$('#st-msg');s.textContent=m;clearTimeout(E._t);E._t=setTimeout(()=>s.textContent='',4000)};
E.hasFilter=(()=>{try{const x=E.mk(1,1).getContext('2d');x.filter='blur(1px)';return x.filter=='blur(1px)'}catch(e){return false}})();
E.tmp=(w,h)=>{if(!E._tmp||E._tmp.width!=w||E._tmp.height!=h)E._tmp=E.mk(w,h);return E._tmp};

/* ghép 1 layer (có mask, opacity, blend, xem trước bộ lọc) lên ctx */
E.paintLayer=(x,l,w,h)=>{let s=l.c;
 if(l.mask){const t=E.tmp(w,h),tx=t.getContext('2d');tx.globalCompositeOperation='source-over';tx.clearRect(0,0,w,h);tx.drawImage(l.c,0,0);tx.globalCompositeOperation='destination-in';tx.drawImage(l.mask,0,0);tx.globalCompositeOperation='source-over';s=t}
 x.globalAlpha=l.opacity;x.globalCompositeOperation=BL[l.blend];if(E.pv&&E.pv.l===l)x.filter=E.pv.f;
 x.drawImage(s,0,0);x.filter='none';x.globalAlpha=1;x.globalCompositeOperation='source-over'};
E.composite=()=>{const d=E.doc,x=E.comp.getContext('2d');x.clearRect(0,0,d.w,d.h);for(const l of d.layers)if(l.visible)E.paintLayer(x,l,d.w,d.h)};

E.render=()=>{if(!E._r)E._r=requestAnimationFrame(()=>{E._r=0;E.draw()})};
E.draw=()=>{const cv=E.cv,vp=cv.parentNode,W=vp.clientWidth,H=vp.clientHeight,d=E.doc;if(!d)return;
 if(cv.width!=W||cv.height!=H){cv.width=W;cv.height=H}
 const x=E.cx,v=E.view;x.setTransform(1,0,0,1,0,0);x.fillStyle='#1b1b1f';x.fillRect(0,0,W,H);
 x.save();x.beginPath();x.rect(v.x,v.y,d.w*v.z,d.h*v.z);x.clip();x.fillStyle=E.checker;x.fillRect(0,0,W,H);x.restore();
 x.setTransform(v.z,0,0,v.z,v.x,v.y);E.composite();x.imageSmoothingEnabled=v.z<1;x.drawImage(E.comp,0,0);
 if(E.selTint){x.globalAlpha=.4;x.drawImage(E.selTint,0,0);x.globalAlpha=1}
 if(E.grid&&v.z>=8){const x0=Math.max(0,Math.floor(-v.x/v.z)),x1=Math.min(d.w,Math.ceil((W-v.x)/v.z)),y0=Math.max(0,Math.floor(-v.y/v.z)),y1=Math.min(d.h,Math.ceil((H-v.y)/v.z));
  x.strokeStyle='rgba(128,128,128,.4)';x.lineWidth=1/v.z;x.beginPath();for(let i=x0;i<=x1;i++){x.moveTo(i,y0);x.lineTo(i,y1)}for(let j=y0;j<=y1;j++){x.moveTo(x0,j);x.lineTo(x1,j)}x.stroke()}
 x.strokeStyle='#000';x.lineWidth=1/v.z;x.strokeRect(0,0,d.w,d.h);
 const t=E.tools&&E.tools[E.tool];if(t&&t.ov)t.ov(x,1/v.z);
 $('#st-zoom').textContent=Math.round(v.z*100)+'%'};
E.fit=()=>{const vp=E.cv.parentNode,d=E.doc,z=Math.max(.02,Math.min((vp.clientWidth-40)/d.w,(vp.clientHeight-40)/d.h,4));E.view={z,x:(vp.clientWidth-d.w*z)/2,y:(vp.clientHeight-d.h*z)/2};E.render()};
E.zoomAt=(f,sx,sy)=>{const v=E.view,z=Math.min(64,Math.max(.02,v.z*f)),k=z/v.z;v.x=sx-(sx-v.x)*k;v.y=sy-(sy-v.y)*k;v.z=z;E.render()};
E.toDoc=e=>{const r=E.cv.getBoundingClientRect(),v=E.view,sx=e.clientX-r.left,sy=e.clientY-r.top;return{x:(sx-v.x)/v.z,y:(sy-v.y)/v.z,sx,sy}};

/* vùng chọn: canvas alpha (255 = được chọn) */
E.setSel=fn=>{if(!fn){E.sel=E.selTint=null;E.render();return}const d=E.doc,c=E.mk(d.w,d.h),x=c.getContext('2d');x.fillStyle='#fff';fn(x);E.sel=c;E.tint();E.render()};
E.tint=()=>{const c=E.clone(E.sel),x=c.getContext('2d');x.globalCompositeOperation='source-in';x.fillStyle='#38b6ff';x.fillRect(0,0,c.width,c.height);E.selTint=c};
/* giữ nguyên phần ngoài vùng chọn: c = canvas vừa sửa, before = bản trước khi sửa */
E.applySel=(c,before)=>{const x=c.getContext('2d'),t=E.clone(before),tx=t.getContext('2d');
 tx.globalCompositeOperation='destination-out';tx.drawImage(E.sel,0,0);
 x.globalCompositeOperation='destination-in';x.drawImage(E.sel,0,0);x.globalCompositeOperation='source-over';x.drawImage(t,0,0)};
/* sửa 1 lần trên layer (hoặc mask) đang chọn, tôn trọng vùng chọn, ghi vào lịch sử */
E.edit=(fn,label)=>{const l=E.act(),c=E.target(),b=E.sel?E.clone(c):null;fn(c.getContext('2d'),c);if(b)E.applySel(c,b);l.dirty=true;E.commit(label||'Sửa')};

/* lịch sử: chỉ nhân bản layer nào thay đổi (dirty) để nhẹ bộ nhớ */
E.commit=label=>{const d=E.doc;
 const s={w:d.w,h:d.h,active:d.active,label,layers:d.layers.map(l=>{if(l.dirty||!l.snap){l.snap=E.clone(l.c);l.msnap=l.mask?E.clone(l.mask):null;l.dirty=false}
  return{id:l.id,name:l.name,visible:l.visible,opacity:l.opacity,blend:l.blend,editMask:l.editMask,snap:l.snap,msnap:l.msnap}})};
 E.hist.length=E.hi+1;E.hist.push(s);if(E.hist.length>40)E.hist.shift();E.hi=E.hist.length-1;E.changed()};
E.changed=()=>{E.layersUI();E.autosave&&E.autosave();E.render()};
E.restore=s=>{const d=E.doc;d.w=s.w;d.h=s.h;d.active=Math.min(s.active,s.layers.length-1);
 d.layers=s.layers.map(m=>({id:m.id,name:m.name,visible:m.visible,opacity:m.opacity,blend:m.blend,editMask:m.editMask,c:E.clone(m.snap),snap:m.snap,mask:m.msnap?E.clone(m.msnap):null,msnap:m.msnap,dirty:false}));
 E.comp=E.mk(d.w,d.h);E._tmp=null;E.sel=E.selTint=null;E.changed()};
E.undo=()=>{if(E.hi>0){E.restore(E.hist[--E.hi]);E.toast('Hoàn tác')}};
E.redo=()=>{if(E.hi<E.hist.length-1){E.restore(E.hist[++E.hi]);E.toast('Làm lại')}};

E.newDoc=(w,h,fill)=>{E.doc={w,h,layers:[],active:0};E.sel=E.selTint=null;E.hist=[];E.hi=-1;E.comp=E.mk(w,h);E._tmp=null;
 E.doc.layers.push(E.mkLayer('Nền',fill));E.commit('Mới');E.fit()};

/* biến đổi cả ảnh: fn(canvas,newW,newH,isMask) -> canvas mới */
E.rebuild=(fn,nw,nh)=>{const d=E.doc;d.layers.forEach(l=>{l.c=fn(l.c,nw,nh,0);if(l.mask)l.mask=fn(l.mask,nw,nh,1);l.dirty=true});
 d.w=nw;d.h=nh;E.comp=E.mk(nw,nh);E._tmp=null;E.sel=E.selTint=null;E.commit('Biến đổi');E.fit()};
E.xform=k=>{const d=E.doc,sw=k=='rotR'||k=='rotL';
 E.rebuild(c=>{const n=E.mk(sw?c.height:c.width,sw?c.width:c.height),x=n.getContext('2d');
  if(k=='rotR'){x.translate(n.width,0);x.rotate(Math.PI/2)}else if(k=='rotL'){x.translate(0,n.height);x.rotate(-Math.PI/2)}
  else if(k=='flipH'){x.translate(n.width,0);x.scale(-1,1)}else{x.translate(0,n.height);x.scale(1,-1)}
  x.drawImage(c,0,0);return n},sw?d.h:d.w,sw?d.w:d.h)};
E.crop=(X,Y,W,H)=>{X=Math.round(X);Y=Math.round(Y);W=Math.round(W);H=Math.round(H);if(W<1||H<1)return;
 E.rebuild(c=>{const n=E.mk(W,H);n.getContext('2d').drawImage(c,-X,-Y);return n},W,H)};
E.cropSel=()=>{if(!E.sel)return E.toast('Hãy tạo vùng chọn trước');const c=E.sel,w=c.width,h=c.height,a=c.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[(y*w+x)*4+3]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
 if(x1<0)return;E.crop(x0,y0,x1-x0+1,y1-y0+1)};
