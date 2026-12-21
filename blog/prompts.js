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
