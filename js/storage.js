/* ============ storage.js — IndexedDB autosave + Project JSON + Export ============ */
const Storage = (() => {
  const DB='pixelforge', STORE='drafts', KEY='autosave';
  let dbp=null;

  function open(){ return new Promise((res,rej)=>{
    if(dbp)return res(dbp);
    const rq=indexedDB.open(DB,1);
    rq.onupgradeneeded=e=>{const db=e.target.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);};
    rq.onsuccess=e=>{dbp=e.target.result;res(dbp);};
    rq.onerror=e=>rej(e);
  });}

  /* lưu bản nháp (state của Layers + selection) */
  async function saveDraft(state){
    try{ const db=await open();
      const tx=db.transaction(STORE,'readwrite');
      tx.objectStore(STORE).put({state,ts:Date.now()},KEY);
    }catch(e){console.warn('autosave fail',e);}
  }
  async function loadDraft(){
    try{ const db=await open();
      return await new Promise(res=>{const rq=tx_get(db);rq.onsuccess=()=>res(rq.result||null);rq.onerror=()=>res(null);});
    }catch(e){return null;}
  }
  function tx_get(db){const tx=db.transaction(STORE,'readonly');return tx.objectStore(STORE).get(KEY);}
  async function clearDraft(){try{const db=await open();db.transaction(STORE,'readwrite').objectStore(STORE).delete(KEY);}catch(e){}}

  /* xuất file ảnh */
  function exportImage(canvas,fmt,quality,scale,name){
    const out=(scale&&scale!==1)?_scaleCanvas(canvas,scale):canvas;
    const mime=fmt==='jpg'?'image/jpeg':fmt==='webp'?'image/webp':'image/png';
    // jpg không có alpha -> đổ nền trắng
    let src=out;
    if(fmt==='jpg'){src=U.makeCanvas(out.width,out.height);const sx=U.ctx2d(src,{alpha:false});sx.fillStyle='#fff';sx.fillRect(0,0,src.width,src.height);sx.drawImage(out,0,0);}
    src.toBlob(b=>U.download(b,name+'.'+(fmt==='jpg'?'jpg':fmt)),mime,quality/100);
  }
  function _scaleCanvas(c,f){const o=U.makeCanvas(Math.round(c.width*f),Math.round(c.height*f));
    const ox=U.ctx2d(o,{alpha:true});ox.imageSmoothingQuality='high';ox.drawImage(c,0,0,o.width,o.height);return o;}

  /* Project JSON */
  function saveProject(state){
    const blob=new Blob([JSON.stringify({app:'PixelForge',version:1,state})],{type:'application/json'});
    U.download(blob,'pixelforge-project.json');
  }
  function readProjectFile(file){ return new Promise(res=>{const r=new FileReader();r.onload=()=>res(JSON.parse(r.result));r.readAsText(file);}); }

  /* debounce autosave */
  let t=null;
  function scheduleAutosave(getState){ clearTimeout(t); t=setTimeout(()=>saveDraft(getState()),1500); }

  return {open,saveDraft,loadDraft,clearDraft,exportImage,saveProject,readProjectFile,scheduleAutosave};
})();
