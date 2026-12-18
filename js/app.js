/* app.js — giao diện, sự kiện chuột/cảm ứng, phím tắt, menu, khởi động */
E.cv=$('#cv');E.cx=E.cv.getContext('2d');
(()=>{const k=E.mk(16,16),x=k.getContext('2d');x.fillStyle='#cfcfcf';x.fillRect(0,0,16,16);x.fillStyle='#9a9a9a';x.fillRect(0,0,8,8);x.fillRect(8,8,8,8);E.checker=E.cx.createPattern(k,'repeat')})();
const T=E.tools;

/* ô nhập dùng chung cho thanh thuộc tính và hộp thoại */
E.field=(F,cb)=>{if(F.t=='btn'){const b=document.createElement('button');b.type='button';b.textContent=F.l;b.onclick=F.fn;return b}
 const row=document.createElement('label');row.className='row';const sp=document.createElement('span');sp.textContent=F.l;row.append(sp);let i;
 if(F.t=='sel'){i=document.createElement('select');F.o.forEach(o=>{const[v,t]=Array.isArray(o)?o:[o,o];i.add(new Option(t,v))});i.value=F.v}
 else{i=document.createElement('input');i.type={range:'range',num:'number',chk:'checkbox'}[F.t]||'text';if(F.min!=null){i.min=F.min;i.max=F.max}if(F.t=='chk')i.checked=!!F.v;else i.value=F.v}
 const o=document.createElement('b'),rd=()=>{const v=F.t=='chk'?i.checked:(F.t=='range'||F.t=='num')?+i.value:i.value;o.textContent=F.t=='range'?i.value:'';cb(F.k,v)};
 i.oninput=rd;rd();row.append(i,o);return row};
E.dialog=(title,fields,ok,onInput,onCancel)=>{const dlg=$('#dlg'),f=$('#dlgf'),vals={};let ready=false;f.innerHTML='';const h=document.createElement('h3');h.textContent=title;f.append(h);
 fields.forEach(F=>f.append(E.field(F,(k,v)=>{vals[k]=v;if(ready&&onInput)onInput(vals)})));
 const note=document.createElement('div');note.className='note';f.append(note);vals._note=t=>note.textContent=t;
 const bar=document.createElement('div');bar.className='bar';const c=document.createElement('button'),a=document.createElement('button');c.type=a.type='button';c.textContent='Hủy';a.textContent='Áp dụng';a.className='on';
 c.onclick=()=>{dlg.close();onCancel&&onCancel()};a.onclick=()=>{dlg.close();ok(vals)};bar.append(c,a);f.append(bar);
 dlg.oncancel=()=>onCancel&&onCancel();ready=true;onInput&&onInput(vals);dlg.showModal()};

/* màu */
E.recent=(()=>{try{return JSON.parse(localStorage.getItem('ei_recent'))||[]}catch(e){return[]}})();
const DEF=['#000000','#ffffff','#ff3b30','#ff9500','#ffcc00','#34c759','#00c7be','#007aff','#5856d6','#af52de','#ff2d92','#8e8e93'];
E.swatches=()=>{const s=$('#sw');s.innerHTML='';[...E.recent,...DEF].forEach(c=>{const i=document.createElement('i');i.style.background=c;i.title=c;i.onclick=()=>E.setFg(c);i.oncontextmenu=e=>{e.preventDefault();E.setBg(c)};s.append(i)})};
E.addRecent=c=>{E.recent=[c,...E.recent.filter(x=>x!=c)].slice(0,12);try{localStorage.setItem('ei_recent',JSON.stringify(E.recent))}catch(e){}E.swatches()};
E.setFg=c=>{E.fg=c;$('#fg').value=c};E.setBg=c=>{E.bg=c;$('#bg').value=c};
$('#fg').oninput=e=>E.fg=e.target.value;$('#bg').oninput=e=>E.bg=e.target.value;$('#fg').onchange=e=>E.addRecent(e.target.value);
const swap=()=>{const a=E.fg;E.setFg(E.bg);E.setBg(a)};$('#swap').onclick=swap;E.swatches();

/* công cụ */
E.setTool=n=>{E.tool=n;document.querySelectorAll('#tools button').forEach(b=>b.classList.toggle('on',b.dataset.t==n));
 const t=T[n],o=$('#opts');o.innerHTML='';const h=document.createElement('b');h.textContent=t.n;o.append(h);
 (t.opts||[]).forEach(F=>{if(F.k&&E.opt[F.k]!==undefined)F={...F,v:E.opt[F.k]};o.append(E.field(F,(k,v)=>{if(k){E.opt[k]=v;E.render()}}))});
 E.cv.style.cursor=n=='hand'?'grab':'crosshair';E.render()};
Object.keys(T).forEach(n=>{const b=document.createElement('button');b.dataset.t=n;b.textContent=T[n].ic;b.title=T[n].n;b.onclick=()=>E.setTool(n);$('#tools').append(b)});

/* chọn / clipboard */
E.selAll=()=>E.setSel(c=>c.fillRect(0,0,E.doc.w,E.doc.h));
E.invSel=()=>{if(!E.sel)return E.selAll();const c=E.mk(E.doc.w,E.doc.h),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.globalCompositeOperation='destination-out';x.drawImage(E.sel,0,0);E.sel=c;E.tint();E.render()};
E.clearSel=()=>{if(!E.sel)return E.toast('Hãy tạo vùng chọn trước');E.edit(x=>x.clearRect(0,0,E.doc.w,E.doc.h),'Xóa vùng chọn')};
E.fillSel=()=>{if(!E.sel)return E.toast('Hãy tạo vùng chọn trước');E.edit(x=>{x.fillStyle=E.fg;x.fillRect(0,0,E.doc.w,E.doc.h)},'Tô vùng chọn')};
E.copy=cut=>{if(!E.sel)return E.toast('Hãy tạo vùng chọn trước');const t=E.clone(E.act().c),x=t.getContext('2d');x.globalCompositeOperation='destination-in';x.drawImage(E.sel,0,0);E.clip=t;if(cut===true)E.clearSel();E.toast(cut===true?'Đã cắt':'Đã sao chép')};
E.paste=()=>{if(!E.clip)return;const l=E.addLayer('Dán',null,true);l.c.getContext('2d').drawImage(E.clip,0,0);E.commit('Dán')};
E.zoom1=()=>{const vp=E.cv.parentNode;E.zoomAt(1/E.view.z,vp.clientWidth/2,vp.clientHeight/2)};

/* menu */
const MENU={'Tệp':[['Mới…',()=>E.newDlg(),'Ctrl+N'],['Mở ảnh…',()=>$('#fileImg').click(),'Ctrl+O'],['Chèn ảnh làm layer…',()=>$('#filePlace').click()],['Lưu dự án (.json)',()=>E.saveProject(),'Ctrl+S'],['Mở dự án (.json)…',()=>$('#fileProj').click()],['Xuất PNG / JPG / WebP…',()=>E.exportDlg(),'Ctrl+E']],
 'Sửa':[['Hoàn tác',()=>E.undo(),'Ctrl+Z'],['Làm lại',()=>E.redo(),'Ctrl+Shift+Z'],['Sao chép',()=>E.copy(),'Ctrl+C'],['Cắt',()=>E.copy(true),'Ctrl+X'],['Dán thành layer',()=>E.paste(),'Ctrl+V'],['Xóa trong vùng chọn',()=>E.clearSel(),'Del'],['Tô màu chính vào vùng chọn',()=>E.fillSel()],['Chọn tất cả',()=>E.selAll(),'Ctrl+A'],['Bỏ chọn',()=>E.setSel(null),'Ctrl+D'],['Đảo vùng chọn',()=>E.invSel(),'Ctrl+I']],
 'Ảnh':[['Phóng to / thu nhỏ thông minh…',()=>E.upscaleDlg()],['Xóa nền tự động (từ viền)',()=>E.magicAuto()],['Cắt theo vùng chọn',()=>E.cropSel()],['Xoay phải 90°',()=>E.xform('rotR')],['Xoay trái 90°',()=>E.xform('rotL')],['Lật ngang',()=>E.xform('flipH')],['Lật dọc',()=>E.xform('flipV')]],
 'Lọc':[['Chỉnh màu & hiệu ứng…',()=>E.filterDlg()]],
 'Xem':[['Vừa màn hình',()=>E.fit(),'Ctrl+0'],['100%',()=>E.zoom1(),'Ctrl+1'],['Phóng to',()=>E.zoomAt(1.5,E.cv.width/2,E.cv.height/2),'+'],['Thu nhỏ',()=>E.zoomAt(1/1.5,E.cv.width/2,E.cv.height/2),'-'],['Bật/tắt lưới điểm ảnh (khi zoom ≥ 800%)',()=>{E.grid=!E.grid;E.render()}]]};
for(const g in MENU){const m=document.createElement('div');m.className='menu';const b=document.createElement('button');b.textContent=g;const dd=document.createElement('div');dd.className='dd';
 MENU[g].forEach(([t,f,s])=>{const i=document.createElement('button');i.innerHTML='<span></span><small></small>';i.firstChild.textContent=t;i.lastChild.textContent=s||'';i.onclick=()=>{document.activeElement.blur();f()};dd.append(i)});m.append(b,dd);$('#menubar').append(m)}

/* chuột / cảm ứng */
const cv=E.cv,ptrs=new Map();let pin=null,drag=null;
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,e);
 if(ptrs.size==2){const[a,b]=[...ptrs.values()];pin={d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),cx:(a.clientX+b.clientX)/2,cy:(a.clientY+b.clientY)/2};drag=null;return}
 if(ptrs.size>2)return;let n=E.tool;if(E.space||e.button==1)n='hand';else if(e.button!=0)return;
 drag={t:T[n],id:e.pointerId};drag.t.down&&drag.t.down(E.toDoc(e),e);E.render()});
cv.addEventListener('pointermove',e=>{if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,e);const p=E.toDoc(e);E.m=p;$('#st-pos').textContent=`${Math.floor(p.x)}, ${Math.floor(p.y)}`;
 if(pin&&ptrs.size==2){const[a,b]=[...ptrs.values()],d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),cx=(a.clientX+b.clientX)/2,cy=(a.clientY+b.clientY)/2,r=cv.getBoundingClientRect();
  E.zoomAt(d/pin.d,pin.cx-r.left,pin.cy-r.top);E.view.x+=cx-pin.cx;E.view.y+=cy-pin.cy;pin={d,cx,cy};return}
 if(drag&&drag.id==e.pointerId){drag.t.move&&drag.t.move(p,e);E.render()}else if(T[E.tool].hover)E.render()});
const up=e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pin=null;if(drag&&drag.id==e.pointerId){const d=drag;drag=null;d.t.up&&d.t.up(E.toDoc(e),e);E.render()}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect();E.zoomAt(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top)},{passive:false});
cv.addEventListener('dblclick',()=>{const t=T[E.tool];t.onkey&&t.onkey('Enter')});
cv.addEventListener('contextmenu',e=>e.preventDefault());

/* phím tắt */
addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||$('#dlg').open)return;const k=e.key.toLowerCase(),c=e.ctrlKey||e.metaKey;
 if(c){const m={z:()=>e.shiftKey?E.redo():E.undo(),y:()=>E.redo(),s:()=>E.saveProject(),o:()=>$('#fileImg').click(),n:()=>E.newDlg(),e:()=>E.exportDlg(),a:()=>E.selAll(),d:()=>E.setSel(null),c:()=>E.copy(),x:()=>E.copy(true),v:()=>E.paste(),i:()=>E.invSel(),'0':()=>E.fit(),'1':()=>E.zoom1()}[k];if(m){e.preventDefault();m()}return}
 if(k==' '){E.space=true;cv.style.cursor='grab';e.preventDefault();return}
 const n=Object.keys(T).find(n=>T[n].key==k);if(n){E.setTool(n);return}
 if(k=='delete'||k=='backspace'){E.clearSel();e.preventDefault()}
 else if(k=='x')swap();else if(k=='d'){E.setFg('#000000');E.setBg('#ffffff')}
 else if(k=='['||k==']'){E.opt.size=Math.max(1,Math.min(300,Math.round(E.opt.size*(k==']'?1.25:.8)+(k==']'?1:-1))));E.setTool(E.tool)}
 else if(k=='+'||k=='=')E.zoomAt(1.25,cv.width/2,cv.height/2);else if(k=='-')E.zoomAt(.8,cv.width/2,cv.height/2);
 else if(k=='enter'||k=='escape'){const t=T[E.tool];t.onkey&&t.onkey(e.key)}});
addEventListener('keyup',e=>{if(e.key==' '){E.space=false;cv.style.cursor='crosshair'}});

/* mở file / kéo thả */
$('#fileImg').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)await E.openImage(f)};
$('#filePlace').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)await E.placeImage(f)};
$('#fileProj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)try{await E.deserialize(JSON.parse(await f.text()))}catch(x){E.toast('File dự án không hợp lệ')}};
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',async e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(!f)return;if(/\.json$/i.test(f.name))$('#fileProj').onchange({target:{files:[f],value:''}});else if(f.type.startsWith('image/'))await E.placeImage(f)});
new ResizeObserver(()=>E.render()).observe($('#vp'));

/* khởi động: khôi phục bản nháp nếu có */
E.setTool('brush');
(async()=>{try{const d=await E.db.get('draft');if(d&&d.layers){await E.deserialize(d);E.toast('Đã khôi phục bản nháp lần trước');return}}catch(e){}E.newDoc(1200,800,'#ffffff')})();
