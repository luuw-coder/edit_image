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

  /* -------- flood fill 4-neighbour theo ngưỡng tương đồng CỤC BỘ -------- */
  function _floodLocal(imgData, w, h, seeds, tol){
    const d = imgData.data;
    const visited = new Uint8Array(w*h);
    const stack = [];
    for(const s of seeds){ if(!visited[s]){ visited[s]=1; stack.push(s); } }
    while(stack.length){
      const p = stack.pop();
      const x = p % w, y = (p / w) | 0;
      const i = p*4, r=d[i], g=d[i+1], b=d[i+2];
      // 4 neighbour
      if(x>0)          _try(p-1);
      if(x<w-1)        _try(p+1);
      if(y>0)          _try(p-w);
      if(y<h-1)        _try(p+w);
      function _try(q){
        if(visited[q])return;
        const j=q*4;
        // so với pixel hiện tại (local similarity) — mấu chốt chống "lan màu xa"
        if(U.colorDist(r,g,b,d[j],d[j+1],d[j+2]) <= tol){
          visited[q]=1; stack.push(q);
        }
      }
    }
    return visited; // 1 = thuộc vùng nền nối-liên-tục từ seed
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
    const tol = U.clamp(0.02 + (sensitivity/100)*0.16, 0.02, 0.19);

    // 1) seed = tất cả pixel biên (chỉ những pixel gần-opaque)
    const seeds=[];
    const pushBorder=(x,y)=>{ const p=y*w+x,i=p*4; if(d[i+3]>10)seeds.push(p); };
    for(let x=0;x<w;x++){ pushBorder(x,0); pushBorder(x,h-1); }
    for(let y=0;y<h;y++){ pushBorder(0,y); pushBorder(w-1,y); }

    // 2) flood local từ biên = "nền nối-liên-tục"
    const bgFlood=_floodLocal(imageData,w,h,seeds,tol);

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

  return { autoSubject, mergeWithStrokes, refine, renderPreview, _floodLocal };
})();
