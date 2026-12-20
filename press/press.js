const header = document.querySelector('.site-header')
const toggle = document.querySelector('.theme-toggle')
function updateHeader() {
  header.classList.toggle('scrolled', window.scrollY > 8)
}
updateHeader()
window.addEventListener('scroll', updateHeader, { passive: true })

toggle.hidden = false
toggle.setAttribute('aria-pressed', document.documentElement.dataset.theme === 'dark')
toggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme
  toggle.setAttribute('aria-pressed', theme === 'dark')
  try { localStorage.setItem('ss-theme', theme) } catch {}
})
