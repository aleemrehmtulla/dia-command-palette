# installing

back to the [README](../README.md).

1. [download the zip](https://github.com/aleemrehmtulla/dia-command-palette/releases/latest/download/dia-command-palette.zip) and unzip it.
2. open `dia://extensions` and turn on **Developer mode**.
3. click **Load unpacked** and pick the unzipped folder.
4. open `dia://extensions/shortcuts`, find **Dia Command Palette**, click the shortcut field, and press ⌘T.
5. in the dropdown next to that shortcut, change **In Dia** to **Global**.
6. take ⌘T away from Dia's own New Tab:
   1. go to the menu bar at the top left of your Mac and click **Dia**.
   2. click **Settings**.
   3. go to **Shortcuts**.
   4. find **New Tab** and set its keyboard shortcut to anything other than ⌘T.

steps 4, 5 and 6 all matter. Chromium never hands ⌘T to an extension on its own, because it's the browser's New Tab shortcut, so you set it by hand once. and Dia uses ⌘T itself: even with the extension's shortcut set to **Global**, Dia's own New Tab shortcut wins and the palette never opens until you move New Tab off ⌘T in Dia's settings.

it doesn't matter what you move New Tab to, as long as it isn't ⌘T. i use ⌘⇧\ (the backslash key right below delete).

> [!WARNING]
> a global shortcut belongs to the whole system, not just Dia. while Dia is running, ⌘T can open the palette from other apps too, and those apps stop receiving ⌘T themselves (a new tab in your editor or terminal, for example). if that gets in your way, quit Dia when you're not using it, or pick a shortcut for the palette that nothing else needs.

the browser loads the extension from that folder every time it starts, so keep it somewhere it will stay. there are no automatic updates: to get a new version, download the zip again, replace the folder, and click reload on the extension's card.

## from source

prefer git? the steps are on the [from source](./from-source.md) page.

## other browsers

it's a standard Manifest V3 extension with nothing browser-specific in the code, so it loads in Chrome, Dia, Brave, Edge, Arc, Vivaldi, Opera, and anything else built on Chromium 123 or newer. it doesn't work in Firefox or Safari, which use different extension systems.

i use it in Dia, and the end-to-end tests run it in Chrome. the other browsers should behave the same but i haven't tried each one. the one thing that differs between browsers is how hard they hold on to ⌘T, which the steps above cover. the steps are written for Dia; elsewhere, use `chrome://extensions` in place of `dia://extensions`.
