<p align="center"><img src="https://raw.githubusercontent.com/christt105/rockuml/main/docs/images/logo.png" alt="RockUML logo" width="128"></p>

# RockUML

View, navigate, and export Mermaid and PlantUML diagrams in Obsidian. Open any diagram in a full-width tab with pan, zoom, and search, export it as SVG or high-resolution PNG, and work with `.puml` files and their includes. Mermaid uses Obsidian's built-in renderer, and PlantUML renders on a server you choose. Nothing is sent anywhere until you configure that server.

![A Mermaid diagram in a note with the RockUML toolbar](https://raw.githubusercontent.com/christt105/rockuml/main/docs/images/note-toolbar.png)

## Install

Open **Settings → Community plugins → Browse**, search for **RockUML**, then install and enable it.

To try a development build, install BRAT from Community plugins and add `christt105/rockuml` as a beta plugin. For a pull request build, use **Add beta plugin with frozen version** and pick one of the preview versions listed in the pull request comment, such as `1.0.1-pr28.0`. Preview builds are not installed by BRAT's latest-version mode.

## View and export diagrams

Hover over a rendered Mermaid or PlantUML block, or tab to its toolbar. On touch devices the toolbar is hidden so it does not cover the diagram: tap the diagram to show it and tap outside to hide it. Use it to open the diagram in a full-width tab, download SVG or PNG, or copy the diagram source. The same controls are available in note embeds, and the viewer tab offers the same export and copy actions. On mobile, the viewer opens in the current tab instead of a new one, so the back button returns to the note at the same position.

In the viewer, drag to pan and scroll to zoom around the pointer. On touch devices, pinch to zoom, or double tap to zoom 2× around the tapped point and double tap again to fit the diagram to the screen. The controls fit the diagram to the window, return it to actual size, or zoom in and out. PNG exports are available at 2×, 4×, and 8×. They use SVG text, so HTML formatting in labels can look different from the note. A PNG can have at most 1000 megapixels (1 billion pixels). Scales above that limit are disabled in the menu and show the resulting size; choose a lower scale or export SVG instead. Large PNGs show their progress in the notice, which has a **Cancel** button that stops the export without downloading anything. On mobile, exports are saved in your vault, in your attachment folder, and a notice shows the path; tap it to open the file.

### Search in the viewer

![The diagram viewer searching for "payment"](https://raw.githubusercontent.com/christt105/rockuml/main/docs/images/viewer-search.png)

Press `Ctrl+F` (`Cmd+F` on macOS) while the diagram viewer tab is active (not while typing in the source editor of a `.puml` tab) to search its text, in Mermaid and PlantUML, in note viewers and `.puml` tabs. Matching is case-insensitive and finds all matches, which are highlighted with a count such as "2 of 7". Press `Enter` or `Shift+Enter`, or use the arrow buttons, to move to the next or previous match. Matches are visited from top to bottom, and the current match is centered and zoomed to a readable size, without zooming out if you are already closer. Press `Esc` or the close button to remove the highlights. The highlights are an overlay and never appear in SVG or PNG exports. Editing a `.puml` file in split mode re-runs the search after each render. The shortcut only applies inside the viewer, so it does not change Obsidian's own search.

In RockUML settings, choose **Export theme** and **Export background** for SVG and PNG. The defaults are **As in the note** and **Solid**, which uses the note background color. Choose **Light** with **Solid** for a white background and the light Mermaid palette. **Light** and **Dark** override the Mermaid theme set in the diagram's frontmatter or init directives. Custom styles and theme variables in the diagram still apply.

To opt a note out of **Readable line length**, add this frontmatter property.

```yaml
cssclasses:
  - rockuml-wide
```

## Render PlantUML

Set **PlantUML server URL** in RockUML settings to the base address of your server, including its path if it has one. For example, use `http://localhost:8080/plantuml` for a local server mounted under `/plantuml`. Reopen the note after changing the URL.

Use **Test connection** to check whether the server can render a class diagram. RockUML shows the PlantUML version when the server includes it and reports if Graphviz is missing.

Put your diagram in a fenced `plantuml` block. The block displays syntax errors returned by the server, with the message and the line (for example `Syntax error at line 12: Bad name`). For PlantUML exports, **Export theme** selects the background color when **Export background** is **Solid**. When the resolved theme is dark (**Dark**, or **As in the note** while Obsidian uses its dark theme), SVG and PNG exports ask the PlantUML server to render the diagram again with the built-in `cyborg-outline` theme, so lines and text stay readable on a dark background. **Light** exports and light notes keep PlantUML's default palette. A diagram that declares its own `!theme` is exported as written. If the server cannot apply the theme, RockUML shows a notice and exports the diagram as displayed. The diagram in the note and in the viewer never changes.

## Open PlantUML files

RockUML opens `.puml`, `.plantuml`, `.pu`, and `.iuml` files in their own tabs. If another plugin already owns an extension, RockUML lists the affected extensions in a notice. Disable the PlantUML plugin or the other plugin that registered them, then reload RockUML to open those files here.

![A .puml file in split mode](https://raw.githubusercontent.com/christt105/rockuml/main/docs/images/puml-split.png)

Use **Diagram**, **Source**, or **Split** to switch modes. Source edits save automatically, and the preview keeps the last successful render if an edit has a syntax error. When the server reports a line in the open file, the status shows a **Go to line** button that switches to split mode and selects that line in the source. A `.puml` file or `plantuml` block whose source has no diagram content (only `skinparam` settings, `!theme`, `!pragma`, comments or the `@startuml`/`@enduml` markers) shows a message instead of a blank image and hides the export buttons. A `.puml` tab says "This file has no diagram content." and offers an **Open in Source** button; a block says "This block has no diagram content." Sources with `!include` or anything else RockUML does not recognize are always sent to the server. Use **Previous** and **Next** to browse files with multiple diagrams. The **New PlantUML diagram** command creates a starter file in the active file’s folder, or at the vault root when no file is active. The folder menu offers the same action for the selected folder.

### Embed PlantUML files in notes

![Diagrams from a .puml file embedded in a note](https://raw.githubusercontent.com/christt105/rockuml/main/docs/images/embed.png)

`![[diagrams/classes.puml]]` renders the first diagram of the file in reading view, Live Preview, and embedded notes, with the same toolbar as a `plantuml` block. **Open in tab** opens the file in its own tab. The embed refreshes when the file or one of its local includes changes. An embed that cannot be resolved stays as Obsidian's default file embed.

To choose a diagram in a file with several, add a subpath. `![[classes.puml#2]]` embeds the second diagram, counting `@startuml` blocks from 1. `![[classes.puml#overview]]` embeds the diagram declared as `@startuml(id=overview)`. A subpath that matches no diagram shows an error in place of the diagram.

### Local includes

Use `!include`, `!include_once`, `!include_many`, and `!includesub` with literal paths relative to the PlantUML file or the note containing the block. Each nested include is relative to the file that contains it. RockUML reads local includes from the vault and refreshes the diagram when an included file is modified.

For a file with multiple diagrams, `!include classes.puml` takes the first diagram and `!include classes.puml!1` takes the second. Use `!includesub classes.puml!ID` to include a named `!startsub ID` section. The PlantUML server resolves standard library and URL includes.

When the server reports a syntax error inside an expanded include, RockUML maps the line back to its origin and shows it as `Syntax error at path/to/file.puml:3: message`. Servers that do not send the error message and line headers (`X-PlantUML-Diagram-Error` and `X-PlantUML-Diagram-Error-Line`) get the generic syntax error text.

## Diagram skill for AI agents

[`skill/plantuml-diagrams`](skill/plantuml-diagrams/SKILL.md) is an agent skill, independent of the plugin, that teaches an AI assistant to write PlantUML and Mermaid diagrams that render without tangled arrows: one question per diagram, a budget of boxes and arrows, grouping and direction rules, the PlantUML layout settings that help and the ones that do not, and a render-and-look loop. Its script `scripts/diagram.py` (Python 3, no dependencies) checks a diagram, a `.puml` or `.mmd` file or every diagram in a Markdown note, against those rules and renders it to PNG through your PlantUML server or mermaid-cli.

To use it with Claude Code, copy the `skill/plantuml-diagrams` folder to `~/.claude/skills/` or to `.claude/skills/` in a repository.

| Before | After |
| --- | --- |
| ![A module diagram with 21 boxes and 37 arrows](docs/images/skill/modules-before.png) | ![The same modules with 12 boxes and 15 arrows](docs/images/skill/modules-after.png) |

## Development

Use Node.js 24.

```sh
npm ci
npm run dev       # Watch and rebuild main.js
npm run build     # Type-check and build for production
npm run lint
npm run typecheck
npm test
python3 -m unittest discover -s skill/tests   # Diagram skill script
```

The SVG regression test runs in Chrome or Chromium. Set `CHROME_BIN` if your executable is outside the standard Linux paths.

## Network use

RockUML sends PlantUML diagram source and the contents of its local includes to the server you configure to generate SVG. It sends plain text to the `/svg` endpoint with POST and uses GET with the compressed source in the URL when the server does not support POST. The server can read the diagram source in either case. The URL is blank by default. Once you configure a server, requests are made when rendering a PlantUML diagram or when you select **Test connection**, which sends a built-in class diagram. Mermaid renders locally in Obsidian.

## Privacy

RockUML has no telemetry and does not require an account. It reads and writes only files in your vault, apart from the SVG and PNG exports you choose to download. The only network requests are the PlantUML ones described in [Network use](#network-use).

## License

MIT
