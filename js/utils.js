/* ============ utils.js — helpers toàn cục ============ */
const U = (() => {

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  function ctx2d(c, opts) { return c.getContext('2d', opts || { willReadFrequently: true }); }

  function cloneCanvas(src) {
    const c = makeCanvas(src.width, src.height);
    ctx2d(c, { alpha: true }).drawImage(src, 0, 0);
    return c;
  }

  /* màu hex <-> rgb/rgba */
  function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function rgbaStr(hex, a = 1) { const c = hexToRgb(hex); return `rgba(${c.r},${c.g},${c.b},${a})`; }

  /* khoảng cách màu RGB (Euclid chuẩn hoá 0..1) */
  function colorDist(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db) / 441.673;
  }

  /* clamp / lerp */
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;

  /* đọc pixel tại (x,y) của canvas -> {r,g,b,a} */
  function readPixel(canvas, x, y) {
    const d = ctx2d(canvas).getImageData(x | 0, y | 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] };
  }

  /* tạo mask Uint8Array (0..255) từ ImageData theo hàm test */
  function maskFromTest(imgData, test) {
    const d = imgData.data, m = new Uint8ClampedArray(d.length >> 2);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) m[p] = test(d[i], d[i+1], d[i+2], d[i+3]) ? 255 : 0;
    return m;
  }

  /* Gaussian blur trên mask Float/Uint (separable) — cho feathering */
  function blurMask(mask, w, h, radius) {
    if (radius <= 0) return mask;
    const r = Math.ceil(radius);
    const kernel = [];
    let sum = 0;
    for (let i = -r; i <= r; i++) { const k = Math.exp(-(i*i)/(2*radius*radius/2)); kernel.push(k); sum += k; }
    kernel.forEach((v,i)=>kernel[i]=v/sum);
    const tmp = new Float32Array(mask.length), out = new Float32Array(mask.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let k = -r; k <= r; k++) {
          const xx = clamp(x+k,0,w-1);
          acc += mask[y*w+xx] * kernel[k+r];
        }
        tmp[y*w+x] = acc;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let k = -r; k <= r; k++) {
          const yy = clamp(y+k,0,h-1);
          acc += tmp[yy*w+x] * kernel[k+r];
        }
        out[y*w+x] = acc;
      }
    }
    return out;
  }

  /* phóng to/thu nhỏ mask về kích thước khác bằng bilinear (dùng cho preview modal) */
  function resizeMask(mask, sw, sh, dw, dh) {
    const out = new Float32Array(dw*dh);
    const xr = sw/dw, yr = sh/dh;
    for (let y=0;y<dh;y++){
      const sy = clamp(y*yr + yr/2 - .5, 0, sh-1.001), y0=sy|0, fy=sy-y0, y1=Math.min(y0+1,sh-1);
      for(let x=0;x<dw;x++){
        const sx = clamp(x*xr + xr/2 - .5, 0, sw-1.001), x0=sx|0, fx=sx-x0, x1=Math.min(x0+1,sw-1);
        const a=mask[y0*sw+x0], b=mask[y0*sw+x1], c=mask[y1*sw+x0], d=mask[y1*sw+x1];
        out[y*dw+x] = lerp(lerp(a,b,fx), lerp(c,d,fx), fy);
      }
    }
    return out;
  }

  /* chuyển Uint8/Float mask -> canvas grayscale (trắng=giữ) để composite destination-in */
  function maskToAlphaCanvas(mask, w, h) {
    const c = makeCanvas(w,h), cx = ctx2d(c,{alpha:true});
    const id = cx.createImageData(w,h), d = id.data;
    for (let p=0;p<w*h;p++){
      const v = mask[p]|0;
      d[p*4]=d[p*4+1]=d[p*4+2]=255; d[p*4+3]=clamp(v,0,255);
    }
    cx.putImageData(id,0,0);
    return c;
  }

  /* đếm số lần xuất hiện để tạo tên layer unique */
  let counter = {};
  function uniqName(base){ counter[base]=(counter[base]||0)+1; return counter[base]>1?`${base} ${counter[base]}`:base; }

  /* status message */
  let msgTimer=null;
  function toast(msg, ms=2600){
    const el=$('#stMsg'); if(!el)return; el.textContent=msg;
    clearTimeout(msgTimer); msgTimer=setTimeout(()=>el.textContent='',ms);
  }

  /* chạy tác vụ nặng mà không treo UI: yield 1 frame */
  const nextFrame = () => new Promise(r=>requestAnimationFrame(()=>r()));

  /* download helper */
  function download(blobOrUrl, name){
    const a=document.createElement('a');
    a.href = typeof blobOrUrl==='string'?blobOrUrl:URL.createObjectURL(blobOrUrl);
    a.download=name; a.click();
    if(typeof blobOrUrl!=='string') setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  }

  /* roundRect polyfill */
  function roundRectPath(cx,x,y,w,h,r){
    r=Math.min(r,Math.abs(w)/2,Math.abs(h)/2);
    cx.beginPath();
    cx.moveTo(x+r,y); cx.arcTo(x+w,y,x+w,y+h,r); cx.arcTo(x+w,y+h,x,y+h,r);
    cx.arcTo(x,y+h,x,y,r); cx.arcTo(x,y,x+w,y,r); cx.closePath();
  }

  return {$,$$,makeCanvas,ctx2d,cloneCanvas,hexToRgb,rgbToHex,rgbaStr,colorDist,
          clamp,lerp,readPixel,maskFromTest,blurMask,resizeMask,maskToAlphaCanvas,
          uniqName,toast,nextFrame,download,roundRectPath};
})();
