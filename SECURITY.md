# security

the extension can read your tabs, history, and bookmarks, so a bug here matters. if you find one, please tell me privately before posting it publicly.

## reporting

open a private report from the repo's **Security** tab → **Report a vulnerability** ([direct link](https://github.com/aleemrehmtulla/dia-command-palette/security/advisories/new)). please don't open a public issue for it.

it helps to include what you did, what happened, and the browser and version you saw it in. i'll reply as soon as i can, and credit you in the fix unless you'd rather i didn't.

## what counts

- a web page reading or steering the palette: what you type, your tabs or history, or which result gets opened
- a web page bringing the palette to life without the keyboard shortcut
- anything typed or browsed leaving the browser with web suggestions and currency conversion turned off
- the palette reading or changing a page beyond adding and removing its own frame

what the extension is meant to do with each permission, and what the two opt-in network features send, is written up in [settings, privacy and permissions](./docs/privacy.md).

## versions

only the [latest release](https://github.com/aleemrehmtulla/dia-command-palette/releases/latest) gets fixes. there are no automatic updates, so a fix reaches you when you download the new zip.
