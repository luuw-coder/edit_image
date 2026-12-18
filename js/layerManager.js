/* layerManager.js — quản lý layer, mask, bảng Layers */
E.mkLayer=(name,fill)=>{const{w,h}=E.doc,c=E.mk(w,h);
 if(fill){const x=c.getContext('2d');x.fillStyle=fill;x.fillRect(0,0,w,h)}
 return{id:++E.uid,name,c,visible:true,opacity:1,blend:'normal',mask:null,editMask:false,dirty:true,snap:null,msnap:null}};
E.act=()=>E.doc.layers[E.doc.active];
E.target=()=>{const l=E.act();return l.editMask&&l.mask?l.mask:l.c};
E.addLayer=(name,fill,silent)=>{const d=E.doc,l=E.mkLayer('',fill);l.name=name||'Layer '+l.id;d.layers.splice(d.active+1,0,l);d.active++;if(!silent)E.commit('Thêm layer');return l};
E.delLayer=()=>{const d=E.doc;if(d.layers.length<2)return E.toast('Cần giữ ít nhất 1 layer');d.layers.splice(d.active,1);d.active=Math.max(0,d.active-1);E.commit('Xóa layer')};
E.dupLayer=()=>{const d=E.doc,s=E.act(),l=E.mkLayer(s.name+' copy');l.c=E.clone(s.c);l.mask=s.mask?E.clone(s.mask):null;l.opacity=s.opacity;l.blend=s.blend;d.layers.splice(d.active+1,0,l);d.active++;E.commit('Nhân đôi layer')};
E.moveLayer=k=>{const d=E.doc,i=d.active,j=i+k;if(j<0||j>=d.layers.length)return;[d.layers[i],d.layers[j]]=[d.layers[j],d.layers[i]];d.active=j;E.commit('Đổi thứ tự')};
E.bake=l=>{if(!l.mask)return;const x=l.c.getContext('2d');x.globalCompositeOperation='destination-in';x.drawImage(l.mask,0,0);x.globalCompositeOperation='source-over';l.mask=null;l.editMask=false;l.dirty=true};
E.mergeDown=()=>{const d=E.doc,i=d.active;if(i<1)return E.toast('Không có layer bên dưới');const u=d.layers[i],l=d.layers[i-1];E.bake(l);
 E.paintLayer(l.c.getContext('2d'),u,d.w,d.h);l.dirty=true;d.layers.splice(i,1);d.active=i-1;E.commit('Gộp layer')};
E.flatten=()=>{const d=E.doc;E.composite();const l=E.mkLayer('Ảnh đã gộp');l.c.getContext('2d').drawImage(E.comp,0,0);d.layers=[l];d.active=0;E.commit('Flatten')};
E.maskBtn=()=>{const l=E.act();if(!l.mask){const m=E.mk(E.doc.w,E.doc.h),x=m.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,m.width,m.height);l.mask=m;l.editMask=true;l.dirty=true;E.toast('Mask: tô ĐEN để ẩn, TRẮNG để hiện')}
 else{l.editMask=!l.editMask;E.toast(l.editMask?'Đang sửa MASK':'Đang sửa ẢNH')}E.commit('Mask')};
E.maskDel=()=>{const l=E.act();if(!l.mask)return;l.mask=null;l.editMask=false;l.dirty=true;E.commit('Xóa mask')};

E.layersUI=()=>{const d=E.doc;if(!d)return;const ul=$('#ll');ul.innerHTML='';
 for(let i=d.layers.length-1;i>=0;i--){const l=d.layers[i],li=document.createElement('li');li.draggable=true;if(i==d.active)li.className='on';
  const eye=document.createElement('button');eye.textContent=l.visible?'👁':'·';eye.title='Ẩn/hiện';eye.onclick=e=>{e.stopPropagation();l.visible=!l.visible;E.commit('Ẩn/hiện')};
  const nm=document.createElement('span');nm.className='nm';nm.textContent=l.name;nm.ondblclick=()=>{const n=prompt('Tên layer:',l.name);if(n){l.name=n;E.commit('Đổi tên')}};
  li.append(eye,nm);if(l.mask){const m=document.createElement('i');m.textContent='◧';m.className=l.editMask?'on':'';m.title='Layer mask';li.append(m)}
  li.onclick=()=>{d.active=i;E.layersUI()};
  li.ondragstart=e=>e.dataTransfer.setData('text',i);li.ondragover=e=>e.preventDefault();
  li.ondrop=e=>{e.preventDefault();const s=+e.dataTransfer.getData('text');if(s==i||isNaN(s))return;const[m]=d.layers.splice(s,1);d.layers.splice(i,0,m);d.active=i;E.commit('Sắp xếp layer')};
  ul.append(li)}
 const l=E.act();$('#lop').value=l.opacity*100;$('#lbl').value=l.blend;$('#st-doc').textContent=`${d.w}×${d.h}px`};

(()=>{const B=[['＋','Layer mới',()=>E.addLayer()],['⧉','Nhân đôi',E.dupLayer],['🗑','Xóa layer',E.delLayer],['▲','Lên',()=>E.moveLayer(1)],['▼','Xuống',()=>E.moveLayer(-1)],['⤓','Gộp xuống (Merge down)',E.mergeDown],['▤','Gộp tất cả (Flatten)',E.flatten],['◧','Thêm / chuyển sửa Mask',E.maskBtn],['✕◧','Xóa Mask',E.maskDel]];
 B.forEach(([t,h,f])=>{const b=document.createElement('button');b.textContent=t;b.title=h;b.onclick=f;$('#lbtn').append(b)});
 E.BLENDS.forEach(b=>$('#lbl').add(new Option(b,b)));
 $('#lop').oninput=e=>{E.act().opacity=e.target.value/100;E.render()};$('#lop').onchange=()=>E.commit('Độ mờ');
 $('#lbl').onchange=e=>{E.act().blend=e.target.value;E.commit('Blend')}})();
