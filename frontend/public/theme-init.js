// Apply the saved theme before first paint to avoid a flash. Kept as a file (not inline)
// so the Content-Security-Policy can forbid inline scripts.
try {
  var d = document.documentElement;
  var t = localStorage.getItem('rcms.theme'); if (t) d.dataset.theme = t;
  d.dataset.palette = localStorage.getItem('rcms.palette') || 'navy-pink';
} catch (e) {}
