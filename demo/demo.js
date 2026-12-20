const film = document.getElementById('demo')
const play = document.getElementById('play')
const share = document.getElementById('share')

// Without JavaScript the browser's controls work directly.
if (film.canPlayType('video/mp4')) {
  film.controls = false
  play.hidden = false
  function showControls() {
    film.controls = true
    play.hidden = true
  }
  play.addEventListener('click', () => {
    showControls()
    film.focus({ preventScroll: true })
    film.play().catch(showControls)
  })
  film.addEventListener('play', showControls)
  film.addEventListener('ended', () => {
    // Restore the original poster and let the viewer replay the demo.
    film.controls = false
    film.load()
    play.hidden = false
  })
}

if (navigator.clipboard?.writeText) {
  share.hidden = false
  const label = share.querySelector('span')
  const originalLabel = label.textContent
  // The press page shares the standalone demo, regardless of its own URL.
  const url = share.dataset.url || document.querySelector('link[rel="canonical"]').href
  let reset
  share.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url)
      label.textContent = 'Copied!'
      label.classList.add('feedback')
      clearTimeout(reset)
      reset = setTimeout(() => {
        label.textContent = originalLabel
        label.classList.remove('feedback')
      }, 2000)
    } catch {
      window.prompt('Copy the demo link', url)
    }
  })
}
