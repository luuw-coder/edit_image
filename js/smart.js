/* smart.js — XÓA NỀN THÔNG MINH + PHÓNG TO THÔNG MINH */
(()=>{
/* khoảng cách màu cảm nhận (redmean) 0..765 */
const D=(a,i,r,g,b)=>{const m=(a[i]+r)/2,x=a[i]-r,y=a[i+1]-g,z=a[i+2]-b;return Math.sqrt((2+m/256)*x*x+4*y*y+(2+(255-m)/256)*z*z)};
E.avg=(a,w,h,x,y)=>{let r=0,g=0,b=0,n=0;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const X=x+i,Y=y+j;if(X<0||Y<0||X>=w||Y>=h)continue;const k=(Y*w+X)*4;if(a[k+3]<8)continue;r+=a[k];g+=a[k+1];b+=a[k+2];n++}return n?[r/n,g/n,b/n]:[255,255,255]};
/* loang vùng: contig=true chỉ đi qua pixel LIỀN KỀ, đồng thời so với màu gốc VÀ màu pixel bên cạnh -> không tràn qua cạnh/biên */
E.flood=(a,w,h,seeds,col,tol,contig)=>{const m=new Uint8Array(w*h),[R,G,B]=col,ok=i=>a[i*4+3]<8||D(a,i*4,R,G,B)<=tol;
 if(!contig){for(let i=0;i<m.length;i++)m[i]=ok(i)?1:0;return m}
 const st=new Int32Array(w*h);let n=0;for(const s of seeds)if(!m[s]&&ok(s)){m[s]=1;st[n++]=s}
 const lt=tol*.7;
 while(n){const p=st[--n],x=p%w,y=(p-x)/w,pi=p*4;
  for(let k=0;k<4;k++){let q;
   if(k==0){if(x<1)continue;q=p-1}else if(k==1){if(x>=w-1)continue;q=p+1}else if(k==2){if(y<1)continue;q=p-w}else{if(y>=h-1)continue;q=p+w}
   if(m[q])continue;const qi=q*4;
   if(a[qi+3]<8||(D(a,qi,R,G,B)<=tol&&(a[pi+3]<8||D(a,qi,a[pi],a[pi+1],a[pi+2])<=lt))){m[q]=1;st[n++]=q}}}
 return m};
E.maskToSel=(m,w,h)=>{const o=new ImageData(w,h);for(let i=0;i<m.length;i++)if(m[i])o.data[i*4+3]=255;const s=E.mk(w,h);s.getContext('2d').putImageData(o,0,0);E.sel=s;E.tint();E.render()};

/* Xóa nền: click 1 điểm (hoặc tự động từ viền ảnh) */
E.magic=(x,y,auto)=>E.edit((cx,c)=>{const w=c.width,h=c.height,img=cx.getImageData(0,0,w,h),a=img.data,o=E.opt,tol=o.mtol*3.5;let col,seeds=[];
 if(auto){const bins={},add=(X,Y)=>{const k=(Y*w+X)*4;if(a[k+3]<8)return;const key=(a[k]>>4)<<8|(a[k+1]>>4)<<4|a[k+2]>>4;(bins[key]=bins[key]||[]).push(Y*w+X)};
  for(let X=0;X<w;X++){add(X,0);add(X,h-1);seeds.push(X,(h-1)*w+X)}for(let Y=0;Y<h;Y++){add(0,Y);add(w-1,Y);seeds.push(Y*w,Y*w+w-1)}
  let best=null;for(const k in bins)if(!best||bins[k].length>best.length)best=bins[k];if(!best)return;
  let r=0,g=0,b=0;best.forEach(p=>{r+=a[p*4];g+=a[p*4+1];b+=a[p*4+2]});col=[r/best.length,g/best.length,b/best.length]}
 else{x|=0;y|=0;if(x<0||y<0||x>=w||y>=h)return;col=E.avg(a,w,h,x,y);seeds=[y*w+x]}
 const m=E.flood(a,w,h,seeds,col,tol,auto||o.mmode=='near'),F=o.mfea,ring=new Uint8Array(m.length);let cur=m;
 /* viền: tách mờ dần + khử ám màu nền để không còn quầng/sót pixel */
 for(let k=0;k<F;k++){const nx=cur.slice();for(let p=0;p<cur.length;p++){if(cur[p])continue;const X=p%w;
  if((X>0&&cur[p-1])||(X<w-1&&cur[p+1])||(p>=w&&cur[p-w])||(p<cur.length-w&&cur[p+w])){nx[p]=1;ring[p]=1}}cur=nx}
 const[R,G,B]=col;
 for(let p=0;p<m.length;p++){const i=p*4;if(m[p]){a[i+3]=0}
  else if(ring[p]&&a[i+3]){const d=D(a,i,R,G,B),al=Math.min(1,Math.max(0,(d-tol*.3)/(tol*.9)));
   if(al<1){if(al<.04)a[i+3]=0;else{a[i]=(a[i]-(1-al)*R)/al;a[i+1]=(a[i+1]-(1-al)*G)/al;a[i+2]=(a[i+2]-(1-al)*B)/al;a[i+3]*=al}}}}
 cx.putImageData(img,0,0)},'Xóa nền');
E.magicAuto=()=>E.magic(0,0,true);

/* Phóng to thông minh: f=2 nghĩa là 1 điểm ảnh -> 4 điểm ảnh. smooth=false: giữ nguyên điểm ảnh (pixel art) */
const unsharp=(n,amt,f)=>{const w=n.width,h=n.height,x=n.getContext('2d'),b=E.mk(w,h),bx=b.getContext('2d');bx.filter=`blur(${Math.max(.6,f*.4)}px)`;bx.drawImage(n,0,0);bx.filter='none';
 const A=x.getImageData(0,0,w,h),a=A.data,q=bx.getImageData(0,0,w,h).data;
 for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;for(let k=0;k<3;k++)a[i+k]=a[i+k]+amt*(a[i+k]-q[i+k])}x.putImageData(A,0,0)};
E.maxPx=25e6;
E.upscale=(f,smooth,sharp)=>{const d=E.doc,nw=Math.round(d.w*f),nh=Math.round(d.h*f);
 if(nw*nh>E.maxPx||Math.max(nw,nh)>12000)return E.toast('Ảnh sau khi phóng to quá lớn (tối đa ~25 triệu điểm ảnh) — dễ nặng máy');
 E.rebuild((c,w,h,m)=>{const n=E.mk(w,h),x=n.getContext('2d');x.imageSmoothingEnabled=!!smooth;x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,h);
  if(smooth&&!m&&sharp>0&&E.hasFilter)unsharp(n,sharp/100*1.5,f);return n},nw,nh)};
E.upscaleDlg=()=>{const d=E.doc;
 E.dialog('Phóng to / thu nhỏ ảnh thông minh',[{k:'f',l:'Hệ số',t:'sel',o:[['2','2× (1 điểm → 4 điểm)'],['3','3× (1 điểm → 9 điểm)'],['4','4×'],['0.5','Thu nhỏ 50%']],v:'2'},
  {k:'m',l:'Kiểu',t:'sel',o:[['s','Mượt + nét (ảnh chụp)'],['p','Giữ điểm ảnh vuông (pixel art)']],v:'s'},{k:'q',l:'Độ nét thêm',t:'range',min:0,max:100,v:40}],
  v=>E.upscale(+v.f,v.m=='s',v.q),
  v=>{const w=Math.round(d.w*v.f),h=Math.round(d.h*v.f),mp=w*h/1e6;v._note(`Kết quả: ${w}×${h}px (${mp.toFixed(1)} triệu điểm ảnh)${w*h>E.maxPx?' — QUÁ LỚN':''}. Xuất JPG/WebP để file nhẹ.`)})};
})();
