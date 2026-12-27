const header = document.querySelector('.site-header')
function updateHeader() {
  header.classList.toggle('scrolled', window.scrollY > 8)
}
updateHeader()
window.addEventListener('scroll', updateHeader, { passive: true })
