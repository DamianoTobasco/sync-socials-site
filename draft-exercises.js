// Only the two booked Facebook exercises use these examples. Keep campaign
// values out of the page and clipboard, and leave the address bar untouched.
(() => {
  const tags = new URLSearchParams(location.search);
  if (tags.getAll('fbclid').length > 1) return;
  tags.delete('fbclid');
  if (tags.size !== 4 || tags.get('utm_source') !== 'facebook' ||
      tags.get('utm_medium') !== 'organic_social' || tags.get('utm_campaign') !== 'ss_draft_week1') return;

  const prints = location.pathname === '/claude.html' && tags.get('utm_content') === 'prints_claude';
  const mugs = location.pathname === '/chatgpt.html' && tags.get('utm_content') === 'mugs_chatgpt';
  if (!prints && !mugs) return;

  const drafts = document.getElementById('drafts');
  const heading = drafts?.querySelector('h2');
  const intro = drafts?.querySelector('h2 + p');
  const prompt = drafts?.querySelector('#first-draft');
  if (!heading || !intro || !prompt) return;

  function line(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  if (prints) {
    heading.textContent = '2. Save the print shop caption';
    prompt.textContent = 'Save one new text draft in Sync Socials called Print orders. Use the caption ‘Orders close at noon.’ Select no accounts. Don’t schedule or publish. Show me the draft link.';
    const edit = line('blockquote', 'Change noon to 2 pm in the draft you just saved. Keep everything else the same. Leave it unscheduled and show me the link.');
    drafts.append(
      line('h2', '3. Edit the same draft'),
      line('p', 'Once you have the link, send this in the same Claude chat.'),
      edit,
      line('p', 'Reopen the first link. Check that the caption says “Orders close at 2 pm” and the status is “Draft · Not scheduled”.')
    );

    if (navigator.clipboard?.writeText) {
      const actions = document.createElement('div');
      actions.className = 'claude-prompt-actions';
      const copy = line('button', 'Copy edit prompt');
      copy.type = 'button';
      copy.className = 'btn btn-primary';
      copy.setAttribute('aria-live', 'polite');
      actions.append(copy);
      edit.after(actions);
      let timer;
      copy.addEventListener('click', async () => {
        clearTimeout(timer);
        try {
          await navigator.clipboard.writeText(edit.textContent);
          copy.textContent = 'Edit prompt copied';
        } catch {
          copy.textContent = 'Copy edit manually above';
        }
        timer = setTimeout(() => { copy.textContent = 'Copy edit prompt'; }, 2600);
      });
    }
  } else {
    const followUp = drafts.querySelector('a[href="#preview"]')?.closest('p');
    if (!followUp) return;
    heading.textContent = '2. Save the pottery shop caption';
    intro.textContent = 'Copy the prompt below. In ChatGPT, type @, select Sync Socials, paste the prompt and send it.';
    prompt.textContent = 'Save one text draft in Sync Socials called Mug drop. Use the exact caption ‘Blue mugs land Friday at 4.’ Select no accounts. Don’t schedule or publish. Show me the draft link.';
    followUp.before(
      line('h2', '3. Find your draft after closing ChatGPT'),
      line('p', 'Close the chat. In the same Sync Socials workspace, open Drafts. Look for “Mug drop” with the status “Draft · Not scheduled”.')
    );
  }
})();
