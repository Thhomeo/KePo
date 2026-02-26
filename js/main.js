// KePo Hockey – main.js

// ── Mobile nav toggle ──────────────────────────────────────────
function toggleNav() {
  const nav = document.getElementById('main-nav');
  nav.classList.toggle('open');
}

// Close nav when a link is clicked (on mobile)
document.addEventListener('DOMContentLoaded', function () {
  const navLinks = document.querySelectorAll('#main-nav a');
  navLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      document.getElementById('main-nav').classList.remove('open');
    });
  });
});

// ── Highlight active nav link based on current page ───────────
document.addEventListener('DOMContentLoaded', function () {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('#main-nav a').forEach(function (link) {
    const href = link.getAttribute('href');
    if (href === currentPage) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });
});
