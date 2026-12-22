# settings, privacy and permissions

nothing leaves your browser unless you turn it on. back to the [README](../README.md).

## settings

type `settings` in the palette and pick **Dia Command Palette settings**. (the long way round: `dia://extensions` → **Details** → **Extension options**.)

- **appearance.** system, light, or dark.
- **learn from what I pick.** on by default. it remembers what you typed and which result you chose, in this browser only. there's a button to forget it.
- **web suggestions** and **currency conversion.** both off by default, because both use the network. more on each below.
- **turn on all.** one button that switches on learning, web suggestions, and currency conversion together.

<img src="./settings.png" alt="the Dia Command Palette settings page in dark mode: turn on all, appearance, learning, web suggestions, and currency conversion" width="480">

## web suggestions

out of the box, autocomplete only knows searches you've already made. if you want suggestions for things you haven't searched before, turn on **Web suggestions** in settings.

when it's on, what you type is sent to Google or DuckDuckGo (your pick, Google by default) as you type, after a short pause, without cookies. sending stops as soon as the text looks like a web address (it has a dot, slash, or colon and no spaces). that can't happen before you've typed that far, so the first letters of an address, `mybank` on the way to `mybank.com`, are sent like any other word. when it's off, which is the default, the palette makes no suggestion requests at all.

neither provider offers this as a documented API, so treat it as best effort. if a request fails, times out, or comes back in a shape it doesn't recognise, the palette quietly carries on with your tabs and history.

## currency conversion

arithmetic, units, and time zones are worked out in your browser. currency is the one answer that can't be, because it needs today's exchange rates. so it's opt-in: turn on **Currency conversion** in the same settings page. until you do, typing a conversion shows a row that takes you there.

when it's on, the palette downloads one table of rates about twice a day and converts locally. the request is the same whatever you're converting, so what you type is never sent. rates come from [ExchangeRate-API](https://www.exchangerate-api.com), with [Frankfurter](https://frankfurter.dev) as a backup. they're daily reference rates, fine for "roughly how much is that" and not for trading.

if neither source can be reached, the palette uses the last table it has, and if it has none, it just doesn't show a currency answer.

## permissions

each permission is used for one thing.

| permission  | what it's for                                                  |
| ----------- | -------------------------------------------------------------- |
| `tabs`      | reading the titles and addresses of your open tabs             |
| all sites   | drawing the palette over whatever page you're on               |
| `scripting` | injecting and removing that overlay                            |
| `history`   | autocomplete and suggestions from the last 90 days you browsed |
| `bookmarks` | including your bookmarks in results                            |
| `sessions`  | listing and reopening recently closed tabs                     |
| `favicon`   | showing site icons from the browser's own cache                |
| `search`    | sending a search to your default search engine                 |
| `storage`   | your settings and what the palette has learned, locally        |

the extension is switched off in incognito windows altogether: it can't be allowed there, so nothing you do in one is listed, learned, or sent.

access to all sites is what lets the palette appear inside the page instead of in a separate window, and what lets it reach a suggestion or exchange-rate provider if you turn those on. the only thing it ever does to a page is add its own frame when you open the palette, and remove it when you close it. it never reads page content.

the extension's own pages also carry a content security policy that only allows requests to those four provider hosts (Google, DuckDuckGo, ExchangeRate-API, Frankfurter). so even with a bug, the palette couldn't send anything anywhere else.
