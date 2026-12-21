if (navigator.clipboard?.writeText) {
  document.querySelectorAll('.prompt').forEach(prompt => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Copy'
    button.setAttribute('aria-live', 'polite')
    prompt.firstElementChild.append(button)
    let timer
    button.addEventListener('click', async () => {
      const quote = prompt.querySelector('blockquote')
      try {
        await navigator.clipboard.writeText(quote.innerText)
        button.textContent = 'Copied!'
      } catch {
        window.getSelection()?.selectAllChildren(quote)
        button.textContent = 'Copy manually'
      }
      clearTimeout(timer)
      timer = setTimeout(() => { button.textContent = 'Copy' }, 2400)
    })
  })
}

const guides = document.querySelector('.guides')
document.addEventListener('click', event => {
  if (!guides.contains(event.target) || event.target.closest('a')) guides.open = false
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && guides.open) {
    guides.open = false
    guides.querySelector('summary').focus()
  }
})
guides.addEventListener('focusout', event => {
  if (event.relatedTarget && !guides.contains(event.relatedTarget)) guides.open = false
})

const story = document.querySelector('.story')
if (story) {
  const copy = document.querySelector('.copy-link')
  const canonical = document.querySelector('[rel=canonical]').href
  copy.hidden = false
  let timer
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(canonical)
      copy.querySelector('span').textContent = 'Link copied!'
      clearTimeout(timer)
      timer = setTimeout(() => { copy.querySelector('span').textContent = 'Copy link' }, 2200)
    } catch {
      window.prompt('Copy the article link', canonical)
    }
  })

  const progress = document.querySelector('.progress')
  const sections = Array.from(document.querySelectorAll('.rail a'), link =>
    ({ link, section: document.querySelector(link.hash) }))
  let current
  function updatePosition() {
    const bounds = story.getBoundingClientRect()
    const fraction = scrollY / Math.max(1, scrollY + bounds.bottom - innerHeight)
    progress.style.setProperty('--read', Math.max(0, Math.min(1, fraction)))
    const active = fraction >= 1 ? sections.at(-1) :
      sections.filter(({section}) => section.getBoundingClientRect().top <= innerHeight * .33).pop()
    if (current !== active) {
      current?.link.removeAttribute('aria-current')
      active?.link.setAttribute('aria-current', 'location')
      current = active
    }
  }
  window.addEventListener('scroll', updatePosition, { passive: true })
  window.addEventListener('resize', updatePosition)
  window.addEventListener('load', updatePosition)
  updatePosition()
}
