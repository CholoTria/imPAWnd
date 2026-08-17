/**
 * Simple full-screen image lightbox.
 * Include once per page with #image-lightbox markup.
 */
(function () {
  function ensureLightbox() {
    if (document.getElementById('image-lightbox')) return;
    const el = document.createElement('div');
    el.id = 'image-lightbox';
    el.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;align-items:center;justify-content:center;background:rgba(0,0,0,0.88);padding:1rem;cursor:zoom-out;touch-action:manipulation;-webkit-tap-highlight-color:transparent;';
    el.innerHTML = `
      <button type="button" id="image-lightbox-close" aria-label="Close"
        style="position:absolute;top:1rem;right:1rem;width:2.75rem;height:2.75rem;border-radius:9999px;background:rgba(255,255,255,0.2);color:#fff;border:none;font-size:1.75rem;cursor:pointer;line-height:1;display:flex;align-items:center;justify-content:center;z-index:100000;transition:background 0.2s;">&times;</button>
      <img id="image-lightbox-img" alt="Preview" style="max-width:95vw;max-height:85vh;border-radius:0.75rem;box-shadow:0 25px 50px rgba(0,0,0,0.5);object-fit:contain;pointer-events:auto;cursor:default;">
    `;
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el) closeLightbox(); });
    el.addEventListener('touchend', e => { if (e.target === el) { e.preventDefault(); closeLightbox(); } });
    document.getElementById('image-lightbox-close')?.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });
  }

  function openLightbox(src) {
    if (!src) return;
    ensureLightbox();
    const box = document.getElementById('image-lightbox');
    const img = document.getElementById('image-lightbox-img');
    if (img) img.src = src;
    if (box) box.style.display = 'flex';
  }

  function closeLightbox() {
    const box = document.getElementById('image-lightbox');
    const img = document.getElementById('image-lightbox-img');
    if (box) box.style.display = 'none';
    if (img) img.removeAttribute('src');
  }

  window.openImageLightbox = openLightbox;
  window.closeImageLightbox = closeLightbox;
})();
