/* ============ magic.js — XÓA NỀN THÔNG MINH (AI-lite) ============
   Vấn đề người dùng gặp với Magic Wand/Photoshop:
     - Tách 1 vùng -> các vùng "màu gần giống" cũng bị xóa theo.
     - Hoặc xóa không hết, để lại viền/rác.
   Giải pháp ở đây = "Smart Object Segmentation" chạy 100% client:

   1) Tự động tách chủ thể (GrabCut-nhẹ):
      - Ước lượng màu nền từ các cạnh ảnh (border sampling).
      - Flood-fill "nền ứng viên" lan TRÊN ĐỒ THỊ LÂN CẬN chỉ khi pixel kề
        có màu gần nhau (độ tương đồng cục bộ), KHÔNG dựa trên khoảng cách
        màu toàn-cục. => vùng cùng màu nhưng bị chủ thể che/ngăn cách
        sẽ KHÔNG bị ăn theo. Đây là điểm cốt lõi khác với Magic Wand.
      - Sau đó lấy thành phần liên thông lớn nhất chạm biên làm "nền",
        phần còn lại = chủ thể.
   2) Tinh chỉnh bằng bút Giữ lại / Xóa bỏ (hard mask):
      - Người dùng tô -> chỉ áp đúng vùng đã tô, không lan.
   3) Xử lý viền (edge refinement):
      - Feather + despeckle (loại hạt nhỏ) + co giãn nhẹ biên để sạch rác.
*/
const Magic = (() => {

  /* -------- flood fill 4-neighbour: tương đồng CỤC BỘ (với pixel kề) + tương đồng TOÀN CỤC (với màu nền tham chiếu) --------
     Điều kiện kép giúp: không tràn qua vùng chuyển màu từ từ (tóc, bóng đổ) và không ăn sang màu "gần giống" ở xa. */
  function _floodLocal(imgData, w, h, seeds, tol, ref, gtol){
    const d = imgData.data, cd = U.colorDist;
    const visited = new Uint8Array(w*h), stack = new Int32Array(w*h);
    let n = 0;
    for(const s of seeds){ if(!visited[s]){ visited[s]=1; stack[n++]=s; } }
    while(n){
      const p = stack[--n], x = p % w, y = (p / w) | 0, i = p*4, r=d[i], g=d[i+1], b=d[i+2];
      for(let k=0;k<4;k++){
        let q;
        if(k===0){ if(x<1)continue; q=p-1; } else if(k===1){ if(x>=w-1)continue; q=p+1; }
        else if(k===2){ if(y<1)continue; q=p-w; } else { if(y>=h-1)continue; q=p+w; }
        if(visited[q])continue;
        const j=q*4;
        if(d[j+3]<10 || (cd(r,g,b,d[j],d[j+1],d[j+2])<=tol &&
           (!ref || cd(ref[0],ref[1],ref[2],d[j],d[j+1],d[j+2])<=gtol))){ visited[q]=1; stack[n++]=q; }
      }
    }
    return visited; // 1 = thuộc vùng nền nối-liên-tục từ seed
  }
  const _tols = sens => ({ tol: U.clamp(0.02 + (sens/100)*0.16, 0.02, 0.19), gtol: 0.07 + (sens/100)*0.30 });
  function _avg(d,w,h,x,y){ let r=0,g=0,b=0,n=0;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){ const X=x+i,Y=y+j; if(X<0||Y<0||X>=w||Y>=h)continue; const k=(Y*w+X)*4; if(d[k+3]<10)continue; r+=d[k];g+=d[k+1];b+=d[k+2];n++; }
    return n?[r/n,g/n,b/n]:[255,255,255]; }

  /* bấm 1 điểm -> vùng LIỀN KỀ cùng màu với điểm đó (Uint8Array 1 = vùng) */
  function floodFromPoint(imageData, x, y, sensitivity){
    const w=imageData.width,h=imageData.height;
    if(x<0||y<0||x>=w||y>=h) return new Uint8Array(w*h);
    const {tol,gtol}=_tols(sensitivity);
    return _floodLocal(imageData,w,h,[y*w+x],tol,_avg(imageData.data,w,h,x,y),gtol);
  }

  /* -------- connected components để lấy largest & despeckle -------- */
  function _components(mask, w, h, wantValue){
    const seen=new Uint8Array(w*h), sizes=[];
    const comp=new Int32Array(w*h).fill(-1);
    let id=0;
    for(let p=0;p<w*h;p++){
      if(mask[p]!==wantValue || seen[p])continue;
      const st=[p]; seen[p]=1; let cnt=0;
      while(st.length){ const q=st.pop(); comp[q]=id; cnt++;
        const x=q%w,y=(q/w)|0;
        if(x>0&&mask[q-1]===wantValue&&!seen[q-1]){seen[q-1]=1;st.push(q-1);}
        if(x<w-1&&mask[q+1]===wantValue&&!seen[q+1]){seen[q+1]=1;st.push(q+1);}
        if(y>0&&mask[q-w]===wantValue&&!seen[q-w]){seen[q-w]=1;st.push(q-w);}
        if(y<h-1&&mask[q+w]===wantValue&&!seen[q+w]){seen[q+w]=1;st.push(q+w);}
      }
      sizes.push(cnt); id++;
    }
    return {comp,sizes,count:id};
  }

  /* -------- tự động tách chủ thể -> Float32 keep-mask (1=giữ,0=xóa) -------- */
  function autoSubject(imageData, sensitivity){
    const w=imageData.width,h=imageData.height,d=imageData.data;
    // tol nhỏ = khắt khe (giữ nhiều hơn), tol lớn = ăn nền rộng hơn
    const {tol,gtol} = _tols(sensitivity);

    // 1) seed = tất cả pixel biên (chỉ những pixel gần-opaque)
    const seeds=[];
    const pushBorder=(x,y)=>{ const p=y*w+x,i=p*4; if(d[i+3]>10)seeds.push(p); };
    for(let x=0;x<w;x++){ pushBorder(x,0); pushBorder(x,h-1); }
    for(let y=0;y<h;y++){ pushBorder(0,y); pushBorder(w-1,y); }

    // màu nền chủ đạo ở biên (lượng tử hoá 4-bit/kênh)
    const bins=new Map();
    for(const p of seeds){ const i=p*4,k=(d[i]>>4)<<8|(d[i+1]>>4)<<4|(d[i+2]>>4); (bins.get(k)||bins.set(k,[]).get(k)).push(p); }
    let best=[]; for(const v of bins.values()) if(v.length>best.length)best=v;
    let R=0,G=0,B=0; for(const p of best){R+=d[p*4];G+=d[p*4+1];B+=d[p*4+2];}
    const ref=best.length?[R/best.length,G/best.length,B/best.length]:null;

    // 2) flood từ biên = "nền nối-liên-tục" (kép: cục bộ + so với màu nền)
    const bgFlood=_floodLocal(imageData,w,h,seeds,tol,ref,gtol);

    // 3) trong bgFlood, giữ lại các thành phần CHẠM BIÊN làm nền thật;
    //    các "ổ gà" cùng màu bị chủ thể bao quanh sẽ KHÔNG chạm biên -> được giữ.
    const cc=_components(bgFlood,w,h,1);
    const borderComp=new Set();
    for(let x=0;x<w;x++){ if(cc.comp[x]>=0)borderComp.add(cc.comp[x]);
                           if(cc.comp[(h-1)*w+x]>=0)borderComp.add(cc.comp[(h-1)*w+x]); }
    for(let y=0;y<h;y++){ if(cc.comp[y*w]>=0)borderComp.add(cc.comp[y*w]);
                          if(cc.comp[y*w+w-1]>=0)borderComp.add(cc.comp[y*w+w-1]); }

    const keep=new Float32Array(w*h);
    for(let p=0;p<w*h;p++){
      const isBg = bgFlood[p] && borderComp.has(cc.comp[p]);
      keep[p] = isBg ? 0 : 1;
    }

    // 4) despeckle: xoá các "ốc đảo" chủ thể quá nhỏ (< 0.05% diện tích)
    const ck=_components(keep.map(v=>v?1:0),w,h,1);
    const minSize=Math.max(12,(w*h)*0.0005);
    for(let p=0;p<w*h;p++){
      if(keep[p]>0 && ck.sizes[ck.comp[p]]<minSize) keep[p]=0;
    }
    return keep;
  }

  /* -------- hợp nhất mask tự động + nét vẽ tay (hard, không lan) -------- */
  function mergeWithStrokes(autoMask, strokes, w, h){
    // strokes: Float32Array, >0 = giữ lại, <0 = xóa bỏ (giá trị tuyệt đối=cường độ)
    const out=new Float32Array(w*h);
    for(let p=0;p<w*h;p++){
      const s=strokes?strokes[p]:0;
      if(s>0) out[p]=1;                 // user force keep
      else if(s<0) out[p]=0;            // user force erase
      else out[p]=autoMask[p];          // follow auto
    }
    return out;
  }

  /* -------- edge refine: feather + dilate/erode nhẹ -------- */
  function refine(mask,w,h,{feather=1.5,shrink=0}={}){
    let m=mask;
    if(shrink!==0){
      // morphological approx qua threshold của blur
      const b=U.blurMask(m,w,h,Math.abs(shrink));
      const t=shrink>0?0.5:-0.0; // shrink>0 thu chủ thể vào (bỏ viền)
      const mm=new Float32Array(w*h);
      for(let p=0;p<w*h;p++) mm[p]= b[p] >= (shrink>0?0.6:0.4) ? m[p] : (shrink>0?0:m[p]);
      m=mm;
    }
    if(feather>0) m=U.blurMask(m,w,h,feather);
    return m;
  }

  /* -------- render preview RGBA với checkerboard ở vùng xóa -------- */
  function renderPreview(baseCanvas, mask, mw, mh, targetW, targetH){
    // baseCanvas: ảnh gốc full-res; mask: full-res keep-mask
    const c=U.makeCanvas(targetW,targetH), cx=U.ctx2d(c,{alpha:true});
    // scale base
    cx.imageSmoothingEnabled=true;
    cx.drawImage(baseCanvas,0,0,targetW,targetH);
    // build scaled alpha canvas
    const sm=U.resizeMask(mask,mw,mh,targetW,targetH);
    const ac=U.makeCanvas(targetW,targetH), ax=U.ctx2d(ac,{alpha:true});
    const id=ax.createImageData(targetW,targetH),dd=id.data;
    for(let p=0;p<targetW*targetH;p++){ dd[p*4]=dd[p*4+1]=dd[p*4+2]=255; dd[p*4+3]=(sm[p]*255)|0; }
    ax.putImageData(id,0,0);
    cx.globalCompositeOperation='destination-in';
    cx.drawImage(ac,0,0);
    cx.globalCompositeOperation='source-over';
    return c;
  }

  return { autoSubject, floodFromPoint, mergeWithStrokes, refine, renderPreview, _floodLocal };
})();
