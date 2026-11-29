// The opening mark's stage scale (styles/loadingOpening.css .om-stage): the old viewBox
// fitted to the mark's 430:361 box by its width. A classic script right after
// the mark in index.html, so it runs before the first paint (a module would
// run after), and again whenever the mark's box changes (a turn, or shown
// after hidden); not by CSS trigonometry: Safari 26 turned it upside down.
// A file of its own, not inline, because the published page's
// Content-Security-Policy allows no inline script.
(() => {
  const brand = document.currentScript.previousElementSibling;
  const fit = () => {
    const height = brand.getBoundingClientRect().height;
    if (height > 0) {
      brand.style.setProperty('--om-s', (height * 430) / 192052);
    }
  };
  fit();
  new ResizeObserver(fit).observe(brand);
})();
