# dia command palette ⌨️

an unofficial ⌘T command palette for Dia. 

it should work on any chromium based browser (brave, edge, etc), but i built it for my usecase with dia 🫡

<img src="./docs/poster.png" alt="dia command palette: one, switch tabs, the palette listing open tabs most recent first; two, search anything, aleem completing to aleemrehmtulla.com; three, instant answers, toronto time to cape town time and 5 × 15 = 75" width="100%">

## 🧭 why i built it

arc (the now-killed brother browser to dia) had a beautiful command bar on ⌘T: one keystroke, and everything i had open was in a list in the middle of the screen. it was their way of making a new tab, but it also showed recent tabs which was really nice to switch between tabs quickly

## 🚀 getting started

1. [download the zip](https://github.com/aleemrehmtulla/dia-command-palette/releases/latest/download/dia-command-palette.zip) and unzip it somewhere it can stay. (you can also clone repo and make your own zip, [instructions here](./docs/from-source.md))
2. open `chrome://extensions` and turn on **Developer mode**.
3. click **Load unpacked** and pick the unzipped folder.
4. open `chrome://extensions/shortcuts` and set **Dia Command Palette** to ⌘T.
5. change that shortcut's scope from **In Dia** to **Global**.
6. in the menu bar, go to **Dia** → **Settings** → **Shortcuts**, find **New Tab**, and change its shortcut to anything other than ⌘T (i use ⌘⇧\\). the palette won't open until you do this, even with the shortcut set to Global.

a global shortcut takes ⌘T from other apps while the browser is running. more on that in the [install guide](./docs/install.md).

## 📝 features

✅ switch tabs, most recently used first\
✅ search tabs, history, bookmarks, closed tabs, and the web in one box\
✅ autocomplete you finish with Tab\
✅ commands like `duplicate tab`, `pin tab`, and `close other tabs`\
✅ light and dark themes\
⭐ instant answers for math, units, time zones, and currency\
⭐ forgives typos and learns what you pick\
⭐ no accounts, no analytics, no server

[all features →](./docs/features.md)

## 📚 more

- [installing](./docs/install.md): the shortcut, the global warning, other browsers
- [from source](./docs/from-source.md): clone the repo, load it, or make your own zip
- [settings, privacy and permissions](./docs/privacy.md): what each permission is for, and what the two network features send
- [local development](./docs/development.md): the preview server, the code layout, and the tests
- [security](./SECURITY.md): how to report a vulnerability privately

<br />
if you have any questions, hit me up on [Twitter](https://x.com/aleemrehmtulla) 🙉

## 📄 license

public domain, under [The Unlicense](./LICENSE). take the code and do anything you like with it; no credit needed :)

**if you end up using it, [give it a star ⭐](https://github.com/aleemrehmtulla/dia-command-palette)**
