/* Back button: go to the page the visitor actually came from.
   If there is no previous page (opened directly / from another site / new tab), fall back to the link's own href. */
(function(){
  function init(){
    document.querySelectorAll('a.bk').forEach(function(a){
      if(a.dataset.ebBack) return; a.dataset.ebBack='1';
      a.addEventListener('click',function(e){
        if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.button>0) return;
        var r=document.referrer,same=false;
        try{ same=!!r && new URL(r).origin===location.origin; }catch(x){}
        if(same && window.history.length>1){ e.preventDefault(); window.history.back(); }
      });
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
