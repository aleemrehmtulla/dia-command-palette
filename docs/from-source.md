# from source

back to the [README](../README.md).

1. clone the repo:

   ```sh
   git clone https://github.com/aleemrehmtulla/dia-command-palette.git
   cd dia-command-palette
   ```

2. open `chrome://extensions` and turn on **Developer mode**.
3. click **Load unpacked** and pick the `extension` folder inside the repo. there's nothing to install or build.
4. open `chrome://extensions/shortcuts` and set **Dia Command Palette** to ⌘T.
5. change that shortcut's scope from **In Dia** to **Global**.
6. in the menu bar, go to **Dia** → **Settings** → **Shortcuts**, find **New Tab**, and change its shortcut to anything other than ⌘T. the palette won't open until you do this, even with the shortcut set to Global.

## make your own zip

```sh
npm run package
```

that needs Node, and writes `dist/dia-command-palette.zip`. unzip it anywhere and load that folder at step 3 instead.

## updating

`git pull`, then click reload on the extension's card in `chrome://extensions`.
