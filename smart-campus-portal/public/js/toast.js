/**
 * toast.js — Toast notification system.
 * Types: 'success', 'error', 'warning', 'info'
 */
(function () {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = 'position:fixed;top:24px;right:24px;z-index:10000;display:flex;flex-direction:column;gap:10px;pointer-events:none;';
    document.body.appendChild(container);
  }
  const icons = { success:'✅', error:'❌', warning:'⚠️', info:'ℹ️' };
  const colors = {
    success: { bg:'#d4edda', border:'#2d6a4f', text:'#155724' },
    error:   { bg:'#f8d7da', border:'#e76f51', text:'#721c24' },
    warning: { bg:'#fff3cd', border:'#e9c46a', text:'#856404' },
    info:    { bg:'#d1ecf1', border:'#1a3c6e', text:'#0c5460' },
  };
  window.showToast = function (message, type, duration) {
    type = type || 'info';
    duration = duration || 4000;
    const c = colors[type] || colors.info;
    const toast = document.createElement('div');
    toast.style.cssText = 'display:flex;align-items:center;gap:10px;padding:14px 20px;background:'+c.bg+';border-left:4px solid '+c.border+';color:'+c.text+';border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,0.12);font-family:Inter,Segoe UI,sans-serif;font-size:14px;font-weight:500;pointer-events:auto;transform:translateX(120%);transition:transform 0.35s cubic-bezier(0.4,0,0.2,1),opacity 0.3s ease;max-width:400px;word-wrap:break-word;';
    toast.innerHTML = '<span style="font-size:18px;">'+icons[type]+'</span><span style="flex:1;">'+message+'</span><button onclick="this.parentElement.remove()" style="background:none;border:none;color:'+c.text+';font-size:18px;cursor:pointer;padding:0;line-height:1;opacity:0.6;">&times;</button>';
    container.appendChild(toast);
    requestAnimationFrame(function(){ toast.style.transform = 'translateX(0)'; });
    setTimeout(function(){
      toast.style.transform = 'translateX(120%)';
      toast.style.opacity = '0';
      setTimeout(function(){ toast.remove(); }, 400);
    }, duration);
  };
})();
