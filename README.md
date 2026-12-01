# RockUML

RockUML is an Obsidian plugin in development for viewing, navigating, and exporting Mermaid and PlantUML diagrams. The Mermaid viewer uses Obsidian’s built-in renderer.

## Install with BRAT

1. Install and enable BRAT from Obsidian's Community plugins.
2. Open BRAT's settings and add `christt105/rockuml` as a beta plugin. For a pull request build, use **Add beta plugin with frozen version** and enter the preview version from the pull request.
3. Enable RockUML in Community plugins.

## View and export diagrams

Hover over a rendered Mermaid or PlantUML block, or tab to its toolbar. On touch devices the toolbar is always visible. Use it to open the diagram in a full-width tab, download SVG or PNG, or copy the diagram source. The same controls are available in note embeds.

In the viewer, drag to pan and scroll to zoom around the pointer. The controls fit the diagram to the window, return it to actual size, or zoom in and out. PNG exports are available at 2×, 4×, and 8×. They use SVG text, so HTML formatting in labels can look different from the note.

### Search in the viewer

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

Put your diagram in a fenced `plantuml` block. The block displays syntax errors returned by the server. For PlantUML exports, **Export theme** selects the background color when **Export background** is **Solid**. Diagram colors come from the PlantUML render.

## Open PlantUML files

RockUML opens `.puml`, `.plantuml`, `.pu`, and `.iuml` files in their own tabs. If another plugin already owns an extension, RockUML lists the affected extensions in a notice. Disable the PlantUML plugin or the other plugin that registered them, then reload RockUML to open those files here.

Use **Diagram**, **Source**, or **Split** to switch modes. Source edits save automatically, and the preview keeps the last successful render if an edit has a syntax error. Use **Previous** and **Next** to browse files with multiple diagrams. The **New PlantUML diagram** command creates a starter file in the active file’s folder, or at the vault root when no file is active. The folder menu offers the same action for the selected folder.

### Local includes

Use `!include`, `!include_once`, `!include_many`, and `!includesub` with literal paths relative to the PlantUML file or the note containing the block. Each nested include is relative to the file that contains it. RockUML reads local includes from the vault and refreshes the diagram when an included file is modified.

For a file with multiple diagrams, `!include classes.puml` takes the first diagram and `!include classes.puml!1` takes the second. Use `!includesub classes.puml!ID` to include a named `!startsub ID` section. The PlantUML server resolves standard library and URL includes.

## Development

Use Node.js 24.

```sh
npm ci
npm run dev       # Watch and rebuild main.js
npm run build     # Type-check and build for production
npm run lint
npm run typecheck
npm test
```

The SVG regression test runs in Chrome or Chromium. Set `CHROME_BIN` if your executable is outside the standard Linux paths.

## Network use

RockUML sends PlantUML diagram source and the contents of its local includes to the server you configure to generate SVG. It sends plain text to the `/svg` endpoint with POST and uses GET with the compressed source in the URL when the server does not support POST. The server can read the diagram source in either case. The URL is blank by default. Once you configure a server, requests are made when rendering a PlantUML diagram or when you select **Test connection**, which sends a built-in class diagram. Mermaid renders locally in Obsidian.

## License

MIT
