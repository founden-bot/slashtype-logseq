# Slashtype for Logseq

Expand `/keyword` text snippets inside Logseq blocks via slash commands or the Command Palette, and optionally sync one library across Logseq, Obsidian, macOS, Windows, browsers, VS Code, JetBrains, Sublime Text, Neovim, Emacs, Slack, Gmail, and Outlook.

![Slashtype for Logseq preview](./preview.png)

## Features

- **Offline first:** Works right after install with 8 starter Markdown/outliner snippets (`/meeting`, `/daily`, `/todo`, `/summary`, `/email`, `/standup`, `/date`, `/shrug`) and up to 20 free local snippets — zero network requests until you connect.
- **Native Logseq slash commands:** Every snippet registers as a `/Slashtype /keyword` slash command so you can insert templates directly from Logseq's `/` menu.
- **Block `/keyword` expansion:** Type `/meeting` at the end of a block and run `Slashtype: Expand /keyword in current block` (Command Palette or `/Slashtype: Expand /keyword in block`).
- **Dynamic placeholders:** `{date}`, `{time}`, `{datetime}`, `{page}` / `{filename}`, and `{clipboard}` (read locally only when the snippet uses it).
- **Optional cloud sync:** Paste a scoped read-and-add key from [slashtype.co/app/keys?app=logseq](https://slashtype.co/app/keys?app=logseq) in plugin settings to sync unlimited snippets via `https://slashtype.co/api/v1/snippets`.

## Installation

### From Logseq Marketplace
1. Open **Plugins → Marketplace** inside Logseq.
2. Search for **Slashtype** and click **Install**.

### Manual installation
1. Download `Slashtype-Logseq.zip` from [slashtype.co/logseq](https://slashtype.co/logseq) or the latest [GitHub Release](https://github.com/founden-bot/slashtype-logseq/releases).
2. Unzip it into a folder, enable **Developer mode** in Logseq Settings, and click **Load unpacked plugin**.

## Privacy & network disclosure

By default, Slashtype for Logseq makes **zero network requests**. When you optionally configure a scoped app key, it communicates only with `https://slashtype.co/api/v1/snippets` (`GET` to sync snippets, `POST` when you explicitly save a snippet). Your Logseq graph is never scanned or uploaded.

## License

MIT — see [LICENSE](LICENSE).
- **More Slashtype plugins:** [SiYuan](https://slashtype.co/siyuan) · [Flow Launcher (Windows)](https://github.com/founden-bot/slashtype-flow-launcher) · [PopClip (Mac)](https://slashtype.co/download/Slashtype.popclipextz)
