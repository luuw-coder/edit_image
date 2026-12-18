/* storage.js — IndexedDB (bản nháp tự lưu), file dự án JSON, mở/chèn ảnh, xuất ảnh */
const b2u=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
const c2b=c=>new Promise(r=>c.toBlob(r,'image/png'));
E.db={open:()=>new Promise((res,rej)=>{const r=indexedDB.open('edit_image',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}),
 async put(k,v){const d=await E.db.open();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})},
 async get(k){const d=await E.db.open();return new Promise((res,rej)=>{const r=d.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}};
E.serialize=async json=>{const d=E.doc,cv=json?async c=>b2u(await c2b(c)):c2b;
 return{v:1,w:d.w,h:d.h,active:d.active,layers:await Promise.all(d.layers.map(async l=>({n:l.name,vis:l.visible,o:l.opacity,b:l.blend,c:await cv(l.c),m:l.mask?await cv(l.mask):null})))}};
E.bmp=s=>s instanceof Blob?createImageBitmap(s):new Promise((r,j)=>{const i=new Image();i.onload=()=>r(i);i.onerror=j;i.src=s});
E.deserialize=async o=>{E.doc={w:o.w,h:o.h,layers:[],active:0};E.comp=E.mk(o.w,o.h);E._tmp=null;
 for(const m of o.layers){const l=E.mkLayer(m.n);l.visible=m.vis;l.opacity=m.o;l.blend=m.b;l.c.getContext('2d').drawImage(await E.bmp(m.c),0,0);
  if(m.m){l.mask=E.mk(o.w,o.h);l.mask.getContext('2d').drawImage(await E.bmp(m.m),0,0)}E.doc.layers.push(l)}
 E.doc.active=Math.min(o.active||0,E.doc.layers.length-1);E.sel=E.selTint=null;E.hist=[];E.hi=-1;E.commit('Mở dự án');E.fit()};
E.autosave=()=>{clearTimeout(E._as);E._as=setTimeout(async()=>{try{await E.db.put('draft',await E.serialize(false))}catch(e){}},1500)};
E.download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
E.saveProject=async()=>{E.download(new Blob([JSON.stringify(await E.serialize(true))],{type:'application/json'}),'du-an.json');E.toast('Đã lưu file dự án')};
E.loadImg=f=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=URL.createObjectURL(f)});
E.openImage=async f=>{const i=await E.loadImg(f);let w=i.naturalWidth,h=i.naturalHeight;const k=w*h>E.maxPx?Math.sqrt(E.maxPx/(w*h)):1;w=Math.round(w*k);h=Math.round(h*k);
 E.newDoc(w,h,null);const l=E.act();l.name=f.name.slice(0,24);l.c.getContext('2d').drawImage(i,0,0,w,h);l.dirty=true;E.hist=[];E.hi=-1;E.commit('Mở ảnh');E.fit();if(k<1)E.toast('Ảnh quá lớn nên đã thu nhỏ để chạy mượt')};
E.placeImage=async f=>{const i=await E.loadImg(f),d=E.doc,k=Math.min(1,d.w/i.naturalWidth,d.h/i.naturalHeight),w=i.naturalWidth*k,h=i.naturalHeight*k,l=E.addLayer(f.name.slice(0,24),null,true);
 l.c.getContext('2d').drawImage(i,(d.w-w)/2,(d.h-h)/2,w,h);E.commit('Chèn ảnh')};
E.exportBlob=v=>{E.composite();const d=E.doc,mx=v.max||0,k=mx&&Math.max(d.w,d.h)>mx?mx/Math.max(d.w,d.h):1,n=E.mk(Math.round(d.w*k),Math.round(d.h*k)),x=n.getContext('2d');
 if(v.fmt=='image/jpeg'){x.fillStyle='#fff';x.fillRect(0,0,n.width,n.height)}x.imageSmoothingQuality='high';x.drawImage(E.comp,0,0,n.width,n.height);return new Promise(r=>n.toBlob(r,v.fmt,v.q/100))};
E.exportDlg=()=>{let t;const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
 E.dialog('Xuất ảnh',[{k:'fmt',l:'Định dạng',t:'sel',o:[['image/jpeg','JPG (nhẹ)'],['image/webp','WebP (nhẹ nhất)'],['image/png','PNG (không mất nét)']],v:'image/jpeg'},{k:'q',l:'Chất lượng (JPG/WebP)',t:'range',min:10,max:100,v:85},{k:'max',l:'Cạnh dài tối đa px (0 = giữ)',t:'num',min:0,max:16000,v:0}],
  async v=>{const b=await E.exportBlob(v);E.download(b,'edit_image.'+ext[v.fmt])},
  v=>{clearTimeout(t);v._note('Đang ước tính dung lượng…');t=setTimeout(async()=>{const b=await E.exportBlob(v);if(b)v._note(`Dung lượng ước tính: ${(b.size/1048576).toFixed(2)} MB`)},350)})};
E.newDlg=()=>E.dialog('Tạo canvas mới',[{k:'w',l:'Rộng (px)',t:'num',min:1,max:8000,v:1200},{k:'h',l:'Cao (px)',t:'num',min:1,max:8000,v:800},{k:'bg',l:'Nền',t:'sel',o:[['#ffffff','Trắng'],['','Trong suốt'],['#000000','Đen']],v:'#ffffff'}],
 v=>E.newDoc(Math.min(8000,Math.max(1,v.w|0)),Math.min(8000,Math.max(1,v.h|0)),v.bg||null));
