/* ============ history.js — Undo/Redo nhiều bước ============
   Snapshot theo layer (chụp canvas từng layer) + metadata.
   Giới hạn số bước để tránh tốn RAM với ảnh lớn. */
const History = (() => {
  const MAX = 30;
  let stack = [], idx = -1, busy = false;

  /* stateGetter: () => {layers:[{name,visible,opacity,blend,clipped,dataURL,maskDataURL}], w,h} */
  function push(state){
    if(busy) return;
    // cắt redo phía sau
    stack = stack.slice(0, idx+1);
    stack.push(JSON.stringify(state));
    if(stack.length > MAX) stack.shift();
    idx = stack.length - 1;
    updateUI();
  }
  function undo(){
    if(idx>0){ idx--; busy=true; restore(stack[idx]); busy=false; updateUI(); return true; }
    return false;
  }
  function redo(){
    if(idx<stack.length-1){ idx++; busy=true; restore(stack[idx]); busy=false; updateUI(); return true; }
    return false;
  }
  function clear(){ stack=[]; idx=-1; updateUI(); }

  let _restore=null;
  function onRestore(fn){ _restore=fn; }
  function restore(json){ if(_restore)_restore(JSON.parse(json)); }

  function updateUI(){
    const u=document.getElementById('btnUndo'), r=document.getElementById('btnRedo');
    if(u)u.disabled=idx<=0; if(r)r.disabled=idx>=stack.length-1;
  }
  function canUndo(){return idx>0;} function canRedo(){return idx<stack.length-1;}

  return { push, undo, redo, clear, onRestore, canUndo, canRedo };
})();
