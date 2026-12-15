/* ============ selection.js — vùng chọn (marquee/lasso/wand) ============
   Lưu mask dạng Float32Array kích thước document. */
const Selection = (() => {
  let w=0,h=0, mask=null; // null = không có selection

  function init(width,height){ w=width;h=height; clear(); }
  function clear(){ mask=null; _updateInfo(); }
  function has(){ return !!mask; }
  function get(){ return mask; }
  function set(m){ mask=m; _updateInfo(); }

  /* tạo rect selection (additive nếu đang có) */
  function rect(x,y,rw,rh,add=false){
    const m=new Float32Array(w*h);
    if(add&&mask)m.set(mask);
    x=Math.round(x);y=Math.round(y);rw=Math.round(rw);rh=Math.round(rh);
    for(let yy=Math.max(0,y);yy<Math.min(h,y+rh);yy++)
      for(let xx=Math.max(0,x);xx<Math.min(w,x+rw);xx++) m[yy*w+xx]=1;
    mask=m;_updateInfo();return m;
  }
  function ellipse(cx,cy,rx,ry,add=false){
    const m=new Float32Array(w*h); if(add&&mask)m.set(mask);
    rx=Math.abs(rx);ry=Math.abs(ry);
    for(let y=Math.max(0,Math.floor(cy-ry));y<Math.min(h,Math.ceil(cy+ry));y++)
      for(let x=Math.max(0,Math.floor(cx-rx));x<Math.min(w,Math.ceil(cx+rx));x++){
        const dx=(x-cx)/rx,dy=(y-cy)/ry; if(dx*dx+dy*dy<=1)m[y*w+x]=1;
      }
    mask=m;_updateInfo();return m;
  }
  /* polygon/lasso: points=[{x,y},...] -> scanline fill */
  function polygon(points,add=false){
    const m=new Float32Array(w*h); if(add&&mask)m.set(mask);
    if(points.length<3){mask=m;_updateInfo();return m;}
    let minY=1e9,maxY=-1e9;
    for(const p of points){minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    for(let y=Math.max(0,Math.floor(minY));y<=Math.min(h-1,Math.ceil(maxY));y++){
      const xs=[];
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];
        if((a.y<=y&&b.y>y)||(b.y<=y&&a.y>y)) xs.push(a.x+(y-a.y)/(b.y-a.y)*(b.x-a.x));
      }
      xs.sort((p,q)=>p-q);
      for(let k=0;k+1<xs.length;k+=2)
        for(let x=Math.max(0,Math.round(xs[k]));x<Math.min(w,Math.round(xs[k+1]));x++) m[y*w+x]=1;
    }
    mask=m;_updateInfo();return m;
  }
  /* magic wand từ ảnh + điểm click + tolerance (0..1) */
  function wand(imgData,x,y,tol,contiguous=true,add=false){
    const sw=imgData.width,sh=imgData.height,d=imgData.data;
    x|=0;y|=0; if(x<0||y<0||x>=sw||y>=sh)return;
    const si=(y*sw+x)*4, tr=d[si],tg=d[si+1],tb=d[si+2];
    const m=new Float32Array(w*h); if(add&&mask)m.set(mask);
    if(contiguous){
      const seen=new Uint8Array(sw*sh),st=[y*sw+x];seen[y*sw+x]=1;
      while(st.length){ const p=st.pop(),i=p*4;
        if(U.colorDist(d[i],d[i+1],d[i+2],tr,tg,tb)<=tol){ m[p]=1;
          const px=p%sw,py=(p/sw)|0;
          if(px>0&&!seen[p-1]){seen[p-1]=1;st.push(p-1);}
          if(px<sw-1&&!seen[p+1]){seen[p+1]=1;st.push(p+1);}
          if(py>0&&!seen[p-sw]){seen[p-sw]=1;st.push(p-sw);}
          if(py<sh-1&&!seen[p+sw]){seen[p+sw]=1;st.push(p+sw);}
        }}
    } else {
      for(let p=0;p<sw*sh;p++){const i=p*4;
        if(U.colorDist(d[i],d[i+1],d[i+2],tr,tg,tb)<=tol)m[p]=1;}
    }
    mask=m;_updateInfo();return m;
  }

  /* feather toàn bộ selection */
  function feather(radius){ if(!mask)return; mask=U.blurMask(mask,w,h,radius); _updateInfo(); }

  /* invert selection */
  function invert(){ const m=new Float32Array(w*h);
    for(let p=0;p<w*h;p++)m[p]=mask?(mask[p]>0.5?0:1):0; mask=m;_updateInfo(); }

  /* trả về bbox của selection để tối ưu ops */
  function bounds(){ if(!mask)return null; let x0=w,y0=h,x1=-1,y1=-1,cnt=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){ if(mask[y*w+x]>0.5){cnt++;
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
    return cnt?{x0,y0,x1,y1,count:cnt}:null; }

  /* áp selection làm alpha khi composite lên layer ctx */
  function applyToCanvas(srcCanvas){
    if(!mask)return srcCanvas;
    const ac=U.maskToAlphaCanvas(mask,w,h);
    const c=U.cloneCanvas(srcCanvas),cx=U.ctx2d(c);
    cx.globalCompositeOperation='destination-in'; cx.drawImage(ac,0,0);
    cx.globalCompositeOperation='source-over'; return c;
  }

  function testAt(x,y){ return mask && mask[(y|0)*w+(x|0)]>0.5; }

  function _updateInfo(){
    const el=document.getElementById('stSelInfo'); if(!el)return;
    if(!mask){el.textContent='';return;}
    const b=bounds(); el.textContent=b?`Vùng chọn: ${b.count.toLocaleString()} px`:'';
  }

  /* serialize cho storage */
  function toJSON(){ if(!mask)return null;
    // nén đơn giản: base64 của bytes (0/255)
    const bytes=new Uint8Array(w*h); for(let p=0;p<w*h;p++)bytes[p]=(mask[p]*255)|0;
    let bin=''; for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
    return {w,h,btoa:btoa(bin)}; }
  function fromJSON(o){ if(!o){mask=null;return;}
    const bin=atob(o.btoa),bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    w=o.w;h=o.h; mask=new Float32Array(w*h); for(let p=0;p<w*h;p++)mask[p]=bytes[p]/255; }

  return {init,clear,has,get,set,rect,ellipse,polygon,wand,feather,invert,
          bounds,applyToCanvas,testAt,toJSON,fromJSON};
})();
