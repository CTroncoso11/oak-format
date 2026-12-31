# Integrations

[Español](../es/integrations.md)

Use Oak in the programs that you already have: your notes, your code editor, your wiki or your AI agent. The same text gives the same drawing in all of them.

| Where | What you do there | State |
|---|---|---|
| [Obsidian](#obsidian) | write and see diagrams in your notes | Ready |
| [VS Code](#vs-code) | write `.oak` and see the drawing beside it | Ready |
| [Notion](#notion) | show a diagram of the editor on a page | Ready |
| [Confluence, Jira, Slack and Teams](#confluence-jira-slack-and-teams) | paste a link or a picture | Ready |
| [GitHub](#github) | show the drawing in a README | Ready |
| [AI agents](#ai-agents) | ask Claude, Codex or another one for the diagram | Ready |
| [Your site or your code](#your-site-or-your-code) | draw `.oak` on a page, in React or in Node | Ready |

## Obsidian

The plugin **Oak Diagrams** draws the `oak` blocks of your notes and the `.oak` files, on desktop and on phones.

1. Open [Oak Diagrams in the store of Obsidian](https://community.obsidian.md/plugins/oak-diagrams) and install it.
2. Turn it on in the settings of Obsidian.
3. Write a block in a note:

````markdown
```oak
flow right
order "Order"
paid "Paid"
order -> paid
```
````

If your diagram is in the [editor](https://editor.openarchkit.dev), open it and go to **Share → Connectors → Obsidian**. A new note opens with a copy.

Code: [oak-obsidian](https://github.com/CTroncoso11/oak-obsidian).

## VS Code

The extension **Oak Diagrams** shows the drawing beside the text while you write. It also suggests words, marks the errors, exports to SVG and PNG, and draws the `oak` blocks of your Markdown files.

1. Open [Oak Diagrams in the store of VS Code](https://marketplace.visualstudio.com/items?itemName=ctroncoso.oak-diagrams) and install it. You can also look for “Oak Diagrams” in the Extensions view.
2. Open an `.oak` file, or run **Oak: New Diagram** from the Command Palette.
3. Press the button at the top right to see the drawing beside the text.

Without the store, download `oak-diagrams.vsix` from the [last release](https://github.com/CTroncoso11/oak-vscode/releases/latest) and run `code --install-extension oak-diagrams.vsix`.

Code: [oak-vscode](https://github.com/CTroncoso11/oak-vscode).

## Notion

Show on a page a diagram that you have in the editor. It has zoom and motion, and your changes appear when the page loads again.

1. Open your diagram in the [editor](https://editor.openarchkit.dev), with your Google account.
2. Go to **Share → Connectors → Notion** and copy the link.
3. On your page of Notion, write `/embed` and paste the link.

Anyone with the link can see the diagram. You can revoke it at any time.

Notion does not draw `oak` blocks by itself: the diagram lives in the editor.

## Confluence, Jira, Slack and Teams

In the editor, go to **Share → Connectors** and choose the place.

| Place | What you paste | How it looks |
|---|---|---|
| Confluence | the link, after you write `/iframe` | with zoom and motion |
| Jira | the link or the picture in the ticket | a link, or a still picture |
| Slack | the link or the picture in a channel | a link, or a still picture |
| Teams | the link or the picture in a chat | a link, or a still picture |

Your company may block pages from outside in Confluence. If the diagram does not show, paste the link in the text.

## GitHub

GitHub does not draw `oak` blocks, but it does show an SVG.

1. In the editor, go to **Share → Connectors → GitHub** and download the SVG.
2. Add it to your repository.
3. Paste in your README the line that the editor gives you.

To make the SVG by itself with each change, see [the recipes](recipes.md).

## AI agents

This command connects your agent with your diagrams of the editor. You need Node 22 or newer:

```sh
npx -y open-arch-kit@latest connect
```

It finds Claude Code, Codex and Cursor on your computer and connects them. Other agents that use MCP work too. MCP is the way an agent uses programs from outside.

Code: [open-arch-kit](https://github.com/CTroncoso11/open-arch-kit).

## Your site or your code

The package `oak-format` reads `.oak` and draws it:

```sh
npm install oak-format
```

- [Getting started](getting-started.md): a page with a single script, React or Node.
- [Recipes](recipes.md): Markdown sites, CI and a plugin of one file.
- [API reference](api.md): each function and its options.

Code: [oak-format](https://github.com/CTroncoso11/oak-format).

## The repositories

| Repository | What it has |
|---|---|
| [open-arch-kit](https://github.com/CTroncoso11/open-arch-kit) | the editor, the command line and the MCP server |
| [oak-format](https://github.com/CTroncoso11/oak-format) | the `.oak` language and the engine that draws it |
| [oak-obsidian](https://github.com/CTroncoso11/oak-obsidian) | the plugin of Obsidian |
| [oak-vscode](https://github.com/CTroncoso11/oak-vscode) | the extension of VS Code |

Do you miss an integration? [Ask for it here](https://github.com/CTroncoso11/oak-format/issues).
