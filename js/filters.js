/* ============ filters.js — bộ lọc & chỉnh màu (pixel ops) ============ */
const Filters = (() => {

  /* Mỗi filter: apply(imageData, value) -> biến đổi tại chỗ.
     value thường -100..100 hoặc 0..100. */

  const defs = {
    brightness: { label:'Độ sáng', min:-100, max:100, step:1, def:0,
      fn(d,v){ const a=v*2.55; for(let i=0;i<d.length;i+=4){ d[i]+=a; d[i+1]+=a; d[i+2]+=a; } } },

    contrast: { label:'Tương phản', min:-100, max:100, step:1, def:0,
      fn(d,v){ const c=(v+100)/100, f=(259*(c*255+255))/(255*(259-c*255));
        for(let i=0;i<d.length;i+=4){ d[i]=f*(d[i]-128)+128; d[i+1]=f*(d[i+1]-128)+128; d[i+2]=f*(d[i+2]-128)+128; } } },

    saturation: { label:'Độ bão hòa', min:-100, max:100, step:1, def:0,
      fn(d,v){ const s=(v+100)/100;
        for(let i=0;i<d.length;i+=4){ const r=d[i],g=d[i+1],b=d[i+2];
          const gr=0.2126*r+0.7152*g+0.0722*b;
          d[i]=gr+(r-gr)*s; d[i+1]=gr+(g-gr)*s; d[i+2]=gr+(b-gr)*s; } } },

    hue: { label:'Màu sắc (Hue)', min:-180, max:180, step:1, def:0,
      fn(d,v){ const hsl=_rotateHue(v); _applyMatrix(d,hsl); } },

    invert: { label:'Đảo màu', min:0, max:100, step:1, def:100, noSlider:true,
      fn(d){ for(let i=0;i<d.length;i+=4){ d[i]=255-d[i]; d[i+1]=255-d[i+1]; d[i+2]=255-d[i+2]; } } },

    grayscale: { label:'Trắng đen', min:0, max:100, step:1, def:100, noSlider:true,
      fn(d){ for(let i=0;i<d.length;i+=4){ const g=0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2];
        d[i]=d[i+1]=d[i+2]=g; } } },

    sepia: { label:'Nâu cổ điển', min:0, max:100, step:1, def:100, noSlider:true,
      fn(d){ for(let i=0;i<d.length;i+=4){ const r=d[i],g=d[i+1],b=d[i+2];
        d[i]=Math.min(255,.393*r+.769*g+.189*b);
        d[i+1]=Math.min(255,.349*r+.686*g+.168*b);
        d[i+2]=Math.min(255,.272*r+.534*g+.131*b); } } },

    blur: { label:'Làm mờ', min:0, max:40, step:1, def:6, pixel:false },
    sharpen: { label:'Làm nét', min:0, max:100, step:1, def:40, pixel:false },
  };

  function _rotateHue(deg){
    // ma trận xoay hue đơn giản qua YIQ-ish; dùng công thức chuẩn
    const rad=deg*Math.PI/180, cos=Math.cos(rad), sin=Math.sin(rad);
    return [
      0.213+cos*0.787-sin*0.213, 0.715-cos*0.715-sin*0.715, 0.072-cos*0.072+sin*0.928,
      0.213-cos*0.213+sin*0.143, 0.715+cos*0.285+sin*0.140, 0.072-cos*0.072-sin*0.283,
      0.213-cos*0.213-sin*0.787, 0.715-cos*0.715+sin*0.715, 0.072+cos*0.928+sin*0.072
    ];
  }
  function _applyMatrix(d,m){
    for(let i=0;i<d.length;i+=4){ const r=d[i],g=d[i+1],b=d[i+2];
      d[i]=m[0]*r+m[1]*g+m[2]*b; d[i+1]=m[3]*r+m[4]*g+m[5]*b; d[i+2]=m[6]*r+m[7]*g+m[8]*b; }
  }

  /* convolve nhanh cho blur/sharpen — separable box blur nhiều lần xấp xỉ gaussian */
  function boxBlur(img,w,h,radius){
    if(radius<=0)return img;
    const d=img.data, tmp=new Uint8ClampedArray(d.length);
    let src=d,dst=tmp;
    const passes=radius<=3?1:radius<=8?2:3; const r=Math.max(1,Math.round(radius/passes));
    for(let p=0;p<passes;p++){ _hBlur(src,dst,w,h,r); [src,dst]=[dst,src]; _vBlur(src,dst,w,h,r); [src,dst]=[dst,src]; }
    if(src!==d) d.set(src);
    return img;
  }
  function _hBlur(s,o,w,h,r){
    for(let y=0;y<h;y++){ const row=y*w*4;
      for(let x=0;x<w;x++){ let R=0,G=0,B=0,A=0,n=0;
        for(let k=-r;k<=r;k++){ const xx=x+k; if(xx<0||xx>=w)continue; const i=row+xx*4;
          R+=s[i];G+=s[i+1];B+=s[i+2];A+=s[i+3];n++; }
        const i=row+x*4; o[i]=R/n;o[i+1]=G/n;o[i+2]=B/n;o[i+3]=A/n; } }
  }
  function _vBlur(s,o,w,h,r){
    for(let y=0;y<h;y++){
      for(let x=0;x<w;x++){ let R=0,G=0,B=0,A=0,n=0;
        for(let k=-r;k<=r;k++){ const yy=y+k; if(yy<0||yy>=h)continue; const i=(yy*w+x)*4;
          R+=s[i];G+=s[i+1];B+=s[i+2];A+=s[i+3];n++; }
        const i=(y*w+x)*4; o[i]=R/n;o[i+1]=G/n;o[i+2]=B/n;o[i+3]=A/n; } }
  }

  /* unsharp mask: out = in + amount*(in - blur(in)) */
  function sharpen(img,w,h,amount){
    const blurred=U.cloneCanvas ? null:null;
    const copy=new Uint8ClampedArray(img.data);
    boxBlur(img,w,h,Math.max(1,Math.round(amount/25))); // radius theo amount
    const d=img.data, amt=amount/100*1.5;
    for(let i=0;i<d.length;i+=4){
      if(i%4===0){}
      d[i]  =copy[i]  +amt*(copy[i]  -d[i]);
      d[i+1]=copy[i+1]+amt*(copy[i+1]-d[i+1]);
      d[i+2]=copy[i+2]+amt*(copy[i+2]-d[i+2]);
      d[i]=d[i]; // clamp tự nhiên Uint8Clamped
    }
    return img;
  }

  /* API chính: trả về ImageData ĐÃ lọc (không sửa bản gốc) */
  function apply(name, imageData, value){
    const def=defs[name]; if(!def)return imageData;
    const img=new ImageData(new Uint8ClampedArray(imageData.data),imageData.width,imageData.height);
    if(name==='blur'){ boxBlur(img,img.width,img.height,value/100*20); return img; }
    if(name==='sharpen'){ sharpen(img,img.width,img.height,value); return img; }
    def.fn(img.data, value);
    return img;
  }

  return { defs, apply };
})();
