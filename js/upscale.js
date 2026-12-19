/* ============ upscale.js — PHÓNG TO ẢNH (Super-resolution) ============
   Yêu cầu: "từ 1 pixel thành 4 pixel" mà KHÔNG vỡ hạt răng cưa như trình
   duyệt mặc định, và không làm file quá nặng.

   Cách làm (100% client, không thư viện):
     1) Lanczos-3 resampling tách trục -> giữ chi tiết, ít ringing hơn
        bilinear/bicubic của browser.
     2) Unsharp mask THÍCH ỨNG để khôi phục nét mép mà không khuếch đại nhiễu.
     3) Chạy theo bước + yield frame để UI không treo với ảnh lớn.
   4x = chạy 2 lần 2x (chất lượng tốt & nhanh).
*/
const Upscale = (() => {

  function _sinc(x){ if(x===0)return 1; const p=Math.PI*x; return Math.sin(p)/p; }
  function lanczos3(x){ if(x<=0)return 1; if(x>=3)return 0; return _sinc(x)*_sinc(x/3); }

  /* resize ngang bằng Lanczos */
  function _resizeH(src,dw,dh,radius){
    const sw=src.width, sh=src.height, sd=src.data;
    const out=new Uint8ClampedArray(dw*dh*4);
    const sxScale=sw/dw, norm=sxScale>1?sxScale:1;
    const filters=[];
    for(let x=0;x<dw;x++){
      const center=(x+0.5)*sxScale-0.5;
      const i0=Math.max(0,Math.floor(center-radius+1)), i1=Math.min(sw-1,Math.ceil(center+radius-1));
      const arr=[]; let sum=0;
      for(let i=i0;i<=i1;i++){ const w=lanczos3((i-center)/norm); arr.push([i,w]); sum+=w; }
      filters.push({arr,sum});
    }
    for(let y=0;y<dh;y++){
      const srcRow=y*sw*4, dstRow=y*dw*4;
      for(let x=0;x<dw;x++){
        const f=filters[x]; let R=0,G=0,B=0,A=0;
        for(const [i,w] of f.arr){ const p=srcRow+i*4;
          R+=sd[p]*w;G+=sd[p+1]*w;B+=sd[p+2]*w;A+=sd[p+3]*w; }
        const q=dstRow+x*4;
        out[q]=R/f.sum;out[q+1]=G/f.sum;out[q+2]=B/f.sum;out[q+3]=A/f.sum;
      }
    }
    return out;
  }
  /* resize dọc bằng Lanczos (data hiện có width=sw) */
  function _resizeV(data,sw,dh,radius){
    const sh=data.length/(sw*4);
    const out=new Uint8ClampedArray(sw*dh*4);
    const syScale=sh/dh, norm=syScale>1?syScale:1;
    const filters=[];
    for(let y=0;y<dh;y++){
      const center=(y+0.5)*syScale-0.5;
      const j0=Math.max(0,Math.floor(center-radius+1)), j1=Math.min(sh-1,Math.ceil(center+radius-1));
      const arr=[];let sum=0;
      for(let j=j0;j<=j1;j++){ const w=lanczos3((j-center)/norm); arr.push([j,w]); sum+=w; }
      filters.push({arr,sum});
    }
    for(let y=0;y<dh;y++){
      const f=filters[y];
      for(let x=0;x<sw;x++){
        let R=0,G=0,B=0,A=0;
        for(const [j,w] of f.arr){ const p=(j*sw+x)*4;
          R+=data[p]*w;G+=data[p+1]*w;B+=data[p+2]*w;A+=data[p+3]*w; }
        const q=(y*sw+x)*4;
        out[q]=R/f.sum;out[q+1]=G/f.sum;out[q+2]=B/f.sum;out[q+3]=A/f.sum;
      }
    }
    return out;
  }

  function _toCanvas(id,w,h){
    const c=U.makeCanvas(w,h),cx=U.ctx2d(c,{alpha:true});
    cx.putImageData(new ImageData(id,w,h),0,0); return c;
  }

  async function _scaleOnce(canvas, factor, onProgress){
    const sw=canvas.width, sh=canvas.height;
    const dw=Math.round(sw*factor), dh=Math.round(sh*factor);
    const src=U.ctx2d(canvas).getImageData(0,0,sw,sh);
    const h1=_resizeH(src,dw,sh,3);
    await U.nextFrame(); onProgress&&onProgress(.4);
    const v1=_resizeV(h1,dw,dh,3);
    await U.nextFrame(); onProgress&&onProgress(.85);
    return _toCanvas(v1,dw,dh);
  }

  /* unsharp mask thích ứng */
  function adaptiveSharpen(canvas, amount){
    const w=canvas.width,h=canvas.height,cx=U.ctx2d(canvas);
    const img=cx.getImageData(0,0,w,h), d=img.data;
    const copy=new Uint8ClampedArray(d);
    const b=new Uint8ClampedArray(copy.length);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let R=0,G=0,B=0,A=0,n=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const xx=x+dx,yy=y+dy; if(xx<0||yy<0||xx>=w||yy>=h)continue;
        const p=(yy*w+xx)*4;R+=copy[p];G+=copy[p+1];B+=copy[p+2];A+=copy[p+3];n++;
      }
      const p=(y*w+x)*4;b[p]=R/n;b[p+1]=G/n;b[p+2]=B/n;b[p+3]=A/n;
    }
    const amt=amount/100*1.6;
    for(let p=0;p<d.length;p+=4){
      const gx=p+4<d.length?Math.abs(copy[p]-copy[p+4]):0;
      const edge=Math.min(1,(gx+b[p])/90);
      const k=amt*edge;
      d[p]  =copy[p]  +k*(copy[p]  -b[p]);
      d[p+1]=copy[p+1]+k*(copy[p+1]-b[p+1]);
      d[p+2]=copy[p+2]+k*(copy[p+2]-b[p+2]);
      d[p+3]=copy[p+3];
    }
    cx.putImageData(img,0,0);
    return canvas;
  }

  async function upscale(canvas, factor, sharpness, onProgress){
    let out=canvas;
    if(factor===2){ out=await _scaleOnce(out,2,onProgress); }
    else if(factor===4){
      out=await _scaleOnce(out,2,p=>onProgress&&onProgress(p*0.5));
      out=await _scaleOnce(out,2,p=>onProgress&&onProgress(0.5+p*0.4));
    } else {
      const c=U.makeCanvas(Math.round(canvas.width*factor),Math.round(canvas.height*factor));
      const cx=U.ctx2d(c,{alpha:true}); cx.imageSmoothingQuality='high';
      cx.drawImage(canvas,0,0,c.width,c.height); out=c;
    }
    if(sharpness>0) adaptiveSharpen(out,sharpness);
    onProgress&&onProgress(1);
    return out;
  }

  return { upscale };
})();
