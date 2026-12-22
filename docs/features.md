# features

everything the palette does. back to the [README](../README.md).

- **your tabs, in the order you used them.** an empty palette lists every open tab across your windows, most recently used first. ⌘T then return takes you back to the tab you were just on.
- **it knows what you mean.** type `claude` and the first result is claude.ai, not a search for the word. the palette learns from your own history which site a word means to you. if that site is already open, the first result is the tab instead, so you switch rather than open a duplicate.
- **it learns from what you pick.** choose the same result for the same text a couple of times and it becomes the first row, whatever the usual ranking says. habits fade if you stop repeating them. what it has learned stays in your browser, and you can switch learning off or wipe it in settings.
- **commands, not just places.** `duplicate tab`, `pin tab`, `mute tab`, `copy url`, `close other tabs`, `reopen closed tab`, `new window`. they act on the tab you opened the palette over.
- **bookmarks and closed tabs too.** results include your bookmarks and tabs you closed recently. a closed tab is restored with its back history, not opened afresh.
- **browser pages by name.** type `ext` for Extensions, `hist` for History, and so on. these pages never show up in history, so the palette knows them itself. `settings` gives you the browser's settings first and the palette's own right under it.
- **answers, not just links.** some things don't need a search. the answer is the first row, and return copies it:
  - `2 * (3 + 4)`, `20% of 150` for arithmetic
  - `30°F to celsius`, `10 km in miles`, `2 cups to ml` for units
  - `singapore time`, `time in tokyo` for the time somewhere else
  - `5pm london in tokyo`, `9:30am pst in ist` to move a time between places
  - `100 usd to eur`, `$50 in pounds` for currency, once you turn it on
- **forgiving about spelling.** `gihtub` still finds your GitHub tab, `cluade` still offers claude.ai, and `30 farenheit to celcius`, `time in tokio`, and `100 dollers to euros` all work. one slip in a word, two in a long one. a near miss only shows when nothing matches as typed.
- **one box for everything.** below the top hit, the same list offers to open what you typed as a URL, search the web with your default engine, repeat a past search, or reopen a page from your history.
- **it finishes your thought.** start typing and the likeliest site, past search, or page appears in grey right in the box. Tab accepts it, and return accepts it and goes there. `gi` becomes `github.com`, `react s` becomes the search you ran yesterday. suggestions come from your own history, ranked by how often and how recently you visit.
- **instant.** your history is indexed once per browser session and kept in memory, so results are there on the first keystroke.
- **light and dark.** follows your system by default; pin it either way in settings.
- **all keyboard.** ↑ and ↓ to move (Ctrl+N/P work too), Tab to complete, return to open, ⇧⌫ to close the selected tab without leaving the palette (while you're typing it only deletes, until you move the selection), esc to dismiss.
- **works on every page.** on websites the palette is drawn over the page. on the browser's own pages, like a new tab or settings, where no extension can draw, it opens as a small centered window instead.
- **nothing leaves your browser unless you say so.** no accounts, no analytics, no server. autocomplete runs on your local history, and site icons come from the browser's own cache, so opening the palette makes no network requests. the two features that need the network, web suggestions and currency conversion, are off until you turn them on. it's plain HTML, CSS, and JavaScript with no dependencies and no build step.

<img src="./palette.png" alt="the command palette in dark mode, open over a page and listing recent tabs with their favicons and addresses" width="100%">

<img src="./autocomplete.png" alt="the palette with gi typed and thub.com suggested in grey beside a tab keycap, above a matching tab and history" width="100%">

<img src="./answers.png" alt="the palette answering 5pm london in tokyo with 2:00 AM in Tokyo, the next day" width="100%">
