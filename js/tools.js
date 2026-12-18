/* tools.js — các công cụ: chọn, vẽ, tô, chữ, hình, vuốt/nhân bản, cắt, xóa nền thông minh */
(()=>{
const T=E.tools={};
const SZ={k:'size',l:'Cỡ',t:'range',min:1,max:300,v:24},HD={k:'hard',l:'Độ cứng',t:'range',min:0,max:100,v:80},OP={k:'opacity',l:'Độ đậm',t:'range',min:1,max:100,v:100},SM={k:'smooth',l:'Mượt nét',t:'range',min:0,max:90,v:30};
const TOL=(k,v)=>({k,l:'Dung sai',t:'range',min:0,max:100,v}),CONT={k:'cont',l:'Chỉ vùng liền kề',t:'chk',v:true};
const lum=c=>{const[r,g,b]=E.rgb(c);return .3*r+.59*g+.11*b};
const ol=(x,k,f)=>{x.lineWidth=k;x.setLineDash([5*k,5*k]);x.strokeStyle='#fff';x.beginPath();f(x);x.stroke();x.lineDashOffset=5*k;x.strokeStyle='#000';x.stroke();x.setLineDash([]);x.lineDashOffset=0};
const inDoc=(x,y)=>x>=0&&y>=0&&x<E.doc.w&&y<E.doc.h;

/* ---- Move ---- */
T.move={key:'v',ic:'✥',n:'Di chuyển layer (V)',
 down(p){const c=E.act().c;this.s={x:p.x,y:p.y,snap:E.clone(c)}},
 move(p){const s=this.s;if(!s)return;const l=E.act(),x=l.c.getContext('2d');x.clearRect(0,0,l.c.width,l.c.height);x.drawImage(s.snap,Math.round(p.x-s.x),Math.round(p.y-s.y));l.dirty=true},
 up(){if(this.s){this.s=null;E.commit('Di chuyển')}}};

/* ---- Chọn vùng ---- */
T.marquee={key:'m',ic:'⬚',n:'Chọn chữ nhật / elip (M)',opts:[{k:'mshape',l:'Hình',t:'sel',o:[['rect','Chữ nhật'],['ell','Elip']],v:'rect'}],
 down(p){this.s={a:p,b:p}},
 move(p,e){const s=this.s;s.b=p;if(e.shiftKey){const dx=p.x-s.a.x,dy=p.y-s.a.y,m=Math.max(Math.abs(dx),Math.abs(dy));s.b={x:s.a.x+Math.sign(dx)*m,y:s.a.y+Math.sign(dy)*m}}},
 up(){const{a,b}=this.s;this.s=null;const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);
  if(w<2||h<2)return E.setSel(null);
  E.setSel(c=>{c.beginPath();E.opt.mshape=='ell'?c.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,7):c.rect(x,y,w,h);c.fill()})},
 ov(x,k){const s=this.s;if(!s)return;const X=Math.min(s.a.x,s.b.x),Y=Math.min(s.a.y,s.b.y),w=Math.abs(s.a.x-s.b.x),h=Math.abs(s.a.y-s.b.y);
  ol(x,k,c=>E.opt.mshape=='ell'?c.ellipse(X+w/2,Y+h/2,w/2,h/2,0,0,7):c.rect(X,Y,w,h))}};
T.lasso={key:'l',ic:'➰',n:'Lasso / Đa giác (L) — Enter hoặc bấm lại điểm đầu để đóng',hover:true,opts:[{k:'lmode',l:'Kiểu',t:'sel',o:[['free','Tự do'],['poly','Đa giác']],v:'free'}],
 down(p){if(E.opt.lmode=='poly'){if(!this.pts)this.pts=[];const f=this.pts[0];if(f&&this.pts.length>2&&Math.hypot(f.x-p.x,f.y-p.y)*E.view.z<10)return this.close();this.pts.push(p)}else{this.pts=[p];this.drag=true}},
 move(p){if(this.drag&&this.pts)this.pts.push(p)},
 up(){if(this.drag){this.drag=false;this.close()}},
 close(){const P=this.pts;this.pts=null;if(!P||P.length<3)return E.render();E.setSel(c=>{c.beginPath();P.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));c.closePath();c.fill()})},
 onkey(k){if(k=='Enter')this.close();if(k=='Escape'){this.pts=null;E.render()}},
 ov(x,k){if(!this.pts)return;ol(x,k,c=>{this.pts.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));if(E.opt.lmode=='poly')c.lineTo(E.m.x,E.m.y)})}};
T.wand={key:'w',ic:'🪄',n:'Đũa thần chọn vùng màu (W)',opts:[TOL('wtol',32),{...CONT,k:'wcont'}],
 down(p){const x=Math.floor(p.x),y=Math.floor(p.y),{w,h}=E.doc;if(!inDoc(x,y))return;const a=E.act().c.getContext('2d').getImageData(0,0,w,h).data;
  E.maskToSel(E.flood(a,w,h,[y*w+x],E.avg(a,w,h,x,y),E.opt.wtol*3.5,E.opt.wcont),w,h)}};

/* ---- Xóa nền thông minh ---- */
T.magic={key:'y',ic:'✨',n:'Xóa nền thông minh (Y): chỉ xóa vùng liền kề, viền sạch',
 opts:[TOL('mtol',28),{k:'mmode',l:'Vùng xóa',t:'sel',o:[['near','Liền kề (an toàn)'],['all','Cả ảnh']],v:'near'},{k:'mfea',l:'Làm mịn viền',t:'range',min:0,max:4,v:1},{t:'btn',l:'✨ Xóa nền tự động',fn:()=>E.magicAuto()}],
 down(p){E.magic(p.x,p.y)}};

/* ---- Cọ / bút chì / tẩy ---- */
const tipC={};
function tip(size,hard,color){const key=size+'|'+hard+'|'+color;if(tipC[key])return tipC[key];if(Object.keys(tipC).length>40)for(const k in tipC)delete tipC[k];
 const s=Math.max(1,Math.ceil(size)),c=E.mk(s,s),x=c.getContext('2d'),r=s/2,[R,G,B]=E.rgb(color),g=x.createRadialGradient(r,r,0,r,r,r);
 g.addColorStop(0,`rgba(${R},${G},${B},1)`);g.addColorStop(Math.min(.999,hard/100),`rgba(${R},${G},${B},1)`);g.addColorStop(1,`rgba(${R},${G},${B},0)`);x.fillStyle=g;x.fillRect(0,0,s,s);return tipC[key]=c}
function style(kind,mask){if(mask){const hide=kind=='eraser'?false:lum(E.fg)<128;return hide?['destination-out','#000000']:['source-over','#ffffff']}return kind=='eraser'?['destination-out','#000000']:['source-over',E.fg]}
const circle=(x,k)=>{x.globalCompositeOperation='difference';x.strokeStyle='#fff';x.lineWidth=k;x.beginPath();x.arc(E.m.x,E.m.y,E.opt.size/2,0,7);x.stroke();x.globalCompositeOperation='source-over'};
function brushTool(kind,key,ic,n){return{key,ic,n,hover:true,opts:[SZ,...(kind=='pencil'?[]:[HD]),OP,...(kind=='brush'?[SM]:[])],
 down(p){const l=E.act(),c=E.target();this.s={c,ctx:c.getContext('2d'),mask:l.editMask&&!!l.mask,before:E.sel?E.clone(c):null,last:p,pos:p};this.stamp(p)},
 move(p){const s=this.s;if(!s)return;const sm=kind=='brush'?E.opt.smooth/100:0;s.pos={x:s.pos.x+(p.x-s.pos.x)*(1-sm),y:s.pos.y+(p.y-s.pos.y)*(1-sm)};
  const a=s.last,b=s.pos,sp=Math.max(1,E.opt.size*.12),n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/sp));
  for(let i=1;i<=n;i++)this.stamp({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n});s.last=b},
 up(){const s=this.s;if(!s)return;this.s=null;if(s.before)E.applySel(s.c,s.before);E.act().dirty=true;E.commit(n)},
 stamp(p){const s=this.s,o=E.opt,[op,col]=style(kind,s.mask),x=s.ctx;x.globalCompositeOperation=op;x.globalAlpha=o.opacity/100;
  if(kind=='pencil'){const z=Math.max(1,Math.round(o.size));x.fillStyle=col;x.fillRect(Math.round(p.x-z/2),Math.round(p.y-z/2),z,z)}
  else{const t=tip(o.size,o.hard,col);x.drawImage(t,p.x-t.width/2,p.y-t.height/2)}
  x.globalAlpha=1;x.globalCompositeOperation='source-over'},
 ov:circle}}
T.brush=brushTool('brush','b','🖌','Cọ vẽ (B)');
T.pencil=brushTool('pencil','p','✏️','Bút chì (P)');
T.eraser=brushTool('eraser','e','🩹','Tẩy (E)');

/* ---- Tô màu / chuyển màu / hút màu ---- */
T.fill={key:'k',ic:'🪣',n:'Thùng sơn (K)',opts:[TOL('ftol',32),{...CONT,k:'fcont'}],
 down(p){const x0=Math.floor(p.x),y0=Math.floor(p.y);if(!inDoc(x0,y0))return;
  E.edit((x,c)=>{const w=c.width,h=c.height,img=x.getImageData(0,0,w,h),a=img.data,m=E.flood(a,w,h,[y0*w+x0],E.avg(a,w,h,x0,y0),E.opt.ftol*3.5,E.opt.fcont),[R,G,B]=E.rgb(E.fg);
   for(let i=0;i<m.length;i++)if(m[i]){a[i*4]=R;a[i*4+1]=G;a[i*4+2]=B;a[i*4+3]=255}x.putImageData(img,0,0)},'Tô màu')}};
T.gradient={key:'g',ic:'◐',n:'Chuyển màu (G)',opts:[{k:'gk',l:'Kiểu',t:'sel',o:[['lin','Tuyến tính'],['rad','Tròn']],v:'lin'},{k:'gt',l:'Màu',t:'sel',o:[['bg','Chính → Nền'],['tr','Chính → Trong suốt']],v:'bg'}],
 down(p){this.a=p;this.b=p},move(p){this.b=p},
 up(){const{a,b}=this;this.a=null;if(!a||Math.hypot(b.x-a.x,b.y-a.y)<2)return;
  E.edit(x=>{const o=E.opt,g=o.gk=='rad'?x.createRadialGradient(a.x,a.y,0,a.x,a.y,Math.hypot(b.x-a.x,b.y-a.y)):x.createLinearGradient(a.x,a.y,b.x,b.y);
   g.addColorStop(0,E.fg);g.addColorStop(1,o.gt=='tr'?E.rgba(E.fg,0):E.bg);x.fillStyle=g;x.fillRect(0,0,E.doc.w,E.doc.h)},'Chuyển màu')},
 ov(x,k){if(!this.a)return;ol(x,k,c=>{c.moveTo(this.a.x,this.a.y);c.lineTo(this.b.x,this.b.y)})}};
T.pick={key:'i',ic:'💧',n:'Hút màu (I) — Alt: màu nền',
 down(p,e){this.go(p,e)},move(p,e){this.go(p,e)},up(){E.addRecent(E.fg)},
 go(p,e){const x=Math.floor(p.x),y=Math.floor(p.y);if(!inDoc(x,y))return;E.composite();const d=E.comp.getContext('2d').getImageData(x,y,1,1).data,h='#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('');e.altKey?E.setBg(h):E.setFg(h)}};

/* ---- Chữ & hình ---- */
T.text={key:'t',ic:'T',n:'Chữ (T)',opts:[{k:'tf',l:'Font',t:'sel',o:['Arial','Georgia','Times New Roman','Courier New','Impact','Comic Sans MS','system-ui'],v:'Arial'},{k:'tz',l:'Cỡ',t:'range',min:8,max:400,v:64},{k:'tb',l:'Đậm',t:'chk',v:false},{k:'ti',l:'Nghiêng',t:'chk',v:false}],
 down(p){const s=prompt('Nhập chữ:');if(!s)return;const o=E.opt,l=E.addLayer('Chữ: '+s.slice(0,14),null,true),x=l.c.getContext('2d');
  x.font=`${o.ti?'italic ':''}${o.tb?'bold ':''}${o.tz}px ${o.tf}`;x.fillStyle=E.fg;x.textBaseline='top';x.fillText(s,p.x,p.y);E.commit('Chữ')}};
function shape(x,a,b){const o=E.opt,w=b.x-a.x,h=b.y-a.y;x.fillStyle=x.strokeStyle=E.fg;x.lineWidth=o.sw;x.lineJoin=x.lineCap='round';x.beginPath();
 if(o.sk=='line'){x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke();return}
 if(o.sk=='rect'){x.roundRect?x.roundRect(a.x,a.y,w,h,Math.min(o.sr,Math.abs(w)/2,Math.abs(h)/2)):x.rect(a.x,a.y,w,h)}
 else if(o.sk=='ell')x.ellipse(a.x+w/2,a.y+h/2,Math.abs(w/2),Math.abs(h/2),0,0,7);
 else{const r=Math.hypot(w,h);for(let i=0;i<o.sn;i++){const t=-Math.PI/2+i*2*Math.PI/o.sn,X=a.x+r*Math.cos(t),Y=a.y+r*Math.sin(t);i?x.lineTo(X,Y):x.moveTo(X,Y)}x.closePath()}
 o.sf?x.fill():x.stroke()}
T.shape={key:'u',ic:'▭',n:'Hình (U): chữ nhật bo góc, elip, đường thẳng, đa giác',opts:[{k:'sk',l:'Hình',t:'sel',o:[['rect','Chữ nhật'],['ell','Elip'],['line','Đường thẳng'],['poly','Đa giác']],v:'rect'},{k:'sr',l:'Bo góc',t:'range',min:0,max:200,v:20},{k:'sn',l:'Số cạnh',t:'range',min:3,max:12,v:5},{k:'sw',l:'Nét',t:'range',min:1,max:60,v:6},{k:'sf',l:'Tô đặc',t:'chk',v:true}],
 down(p){this.a=p;this.b=p},move(p){this.b=p},
 up(){const{a,b}=this;this.a=null;if(a&&Math.hypot(b.x-a.x,b.y-a.y)>2)E.edit(x=>shape(x,a,b),'Hình')},
 ov(x,k){if(this.a){x.save();x.globalAlpha=.8;shape(x,this.a,this.b);x.restore()}}};

/* ---- Vuốt / nhân bản ---- */
const patch=(src,cx,cy,t)=>{const c=E.mk(t.width,t.height),x=c.getContext('2d');x.drawImage(src,cx-t.width/2,cy-t.height/2);x.globalCompositeOperation='destination-in';x.drawImage(t,0,0);return c};
T.retouch={key:'s',ic:'☝',n:'Vuốt / Nhân bản (S)',hover:true,opts:[{k:'rm',l:'Kiểu',t:'sel',o:[['smudge','Vuốt (Smudge)'],['clone','Nhân bản — Alt+click lấy mẫu']],v:'smudge'},SZ,HD,{k:'rs',l:'Lực',t:'range',min:5,max:100,v:60}],
 down(p,e){const o=E.opt;this.skip=false;
  if(o.rm=='clone'&&e.altKey){this.src=p;this.skip=true;return E.toast('Đã lấy mẫu — thả Alt rồi tô')}
  if(o.rm=='clone'&&!this.src){this.skip=true;return E.toast('Giữ Alt + click để chọn điểm lấy mẫu trước')}
  const c=E.target();this.c=c;this.before=E.sel?E.clone(c):null;this.t=tip(o.size,o.hard,'#000000');this.last=p;
  if(o.rm=='clone'){this.off={x:this.src.x-p.x,y:this.src.y-p.y};this.base=E.clone(c)}else this.held=patch(c,p.x,p.y,this.t)},
 move(p){if(this.skip||!this.c)return;const a=this.last,sp=Math.max(1,E.opt.size*.15),n=Math.max(1,Math.ceil(Math.hypot(p.x-a.x,p.y-a.y)/sp));
  for(let i=1;i<=n;i++)this.dab({x:a.x+(p.x-a.x)*i/n,y:a.y+(p.y-a.y)*i/n});this.last=p},
 dab(p){const x=this.c.getContext('2d'),t=this.t,o=E.opt;
  if(o.rm=='clone'){x.globalAlpha=o.rs/100;x.drawImage(patch(this.base,p.x+this.off.x,p.y+this.off.y,t),p.x-t.width/2,p.y-t.height/2)}
  else{x.globalAlpha=o.rs/100;x.drawImage(this.held,p.x-t.width/2,p.y-t.height/2);this.held=patch(this.c,p.x,p.y,t)}x.globalAlpha=1},
 up(){if(this.skip||!this.c)return;if(this.before)E.applySel(this.c,this.before);E.act().dirty=true;this.c=null;E.commit('Vuốt/Nhân bản')},
 ov:circle};

/* ---- Cắt ảnh ---- */
T.crop={key:'c',ic:'✂',n:'Cắt ảnh (C) — kéo khung rồi Enter',opts:[{k:'cratio',l:'Tỉ lệ',t:'sel',o:[['0','Tự do'],['1','1:1'],['1.7778','16:9'],['1.3333','4:3'],['0.75','3:4'],['0.5625','9:16']],v:'0'},{t:'btn',l:'✔ Cắt (Enter)',fn:()=>T.crop.apply()},{t:'btn',l:'✖ Hủy',fn:()=>{T.crop.r=null;E.render()}}],
 down(p){this.s=p;this.r=null},
 move(p){const a=this.s;let w=p.x-a.x,h=p.y-a.y;const r=parseFloat(E.opt.cratio);if(r){const m=Math.max(Math.abs(w)/r,Math.abs(h));w=(w<0?-1:1)*m*r;h=(h<0?-1:1)*m}this.r=[a.x,a.y,w,h]},
 up(){this.s=null},
 norm(){let[x,y,w,h]=this.r;if(w<0){x+=w;w=-w}if(h<0){y+=h;h=-h}return[x,y,w,h]},
 apply(){if(!this.r)return;const[x,y,w,h]=this.norm(),d=E.doc,x0=Math.max(0,x),y0=Math.max(0,y),x1=Math.min(d.w,x+w),y1=Math.min(d.h,y+h);this.r=null;if(x1-x0<2||y1-y0<2)return E.render();E.crop(x0,y0,x1-x0,y1-y0)},
 onkey(k){if(k=='Enter')this.apply();if(k=='Escape'){this.r=null;E.render()}},
 ov(x,k){if(!this.r)return;const[X,Y,W,H]=this.norm();x.fillStyle='rgba(0,0,0,.5)';x.beginPath();x.rect(0,0,E.doc.w,E.doc.h);x.rect(X,Y,W,H);x.fill('evenodd');ol(x,k,c=>c.rect(X,Y,W,H))}};

/* ---- Tay / Zoom ---- */
T.hand={key:'h',ic:'✋',n:'Kéo màn hình (H hoặc giữ Space)',down(p,e){this.s={x:e.clientX,y:e.clientY,vx:E.view.x,vy:E.view.y}},move(p,e){const v=E.view,s=this.s;v.x=s.vx+e.clientX-s.x;v.y=s.vy+e.clientY-s.y;E.render()}};
T.zoom={key:'z',ic:'🔍',n:'Zoom (Z) — Alt: thu nhỏ',down(p,e){E.zoomAt(e.altKey?.5:2,p.sx,p.sy)}};

Object.values(T).forEach(t=>(t.opts||[]).forEach(F=>{if(F.k&&E.opt[F.k]===undefined)E.opt[F.k]=F.v}));
})();
