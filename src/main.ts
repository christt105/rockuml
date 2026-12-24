import { ViewPlugin } from "@codemirror/view";
import { MarkdownRenderChild, Platform, Plugin } from "obsidian";
import type { DiagramOpener } from "./diagram-opener";
import { LiveMermaid } from "./live-mermaid";
import { DiagramView, diagramViewType } from "./diagram-view";
import { editorAnchor, editorOf } from "./editor-anchor";
import { LivePlantUmlEmbeds } from "./live-plantuml-embeds";
import { PlantUmlBlock } from "./plantuml-block";
import { PlantUmlEmbeds } from "./plantuml-embeds";
import { registerPlantUmlFiles } from "./plantuml-files";
import { PlantUmlRenderer } from "./plantuml-renderer";
import { ReadingMermaid } from "./reading-mermaid";
import { waitForRender } from "./render-wait";
import { RockUmlSettingTab } from "./settings/RockUmlSettingTab";
import { loadSettings } from "./settings/rockuml-settings";
import { ToolbarReveal } from "./toolbar-reveal";
import { viewerPane } from "./viewer-pane";
import { ViewerReturn } from "./viewer-return";

export default class RockUmlPlugin extends Plugin {
	override settings = loadSettings(undefined);

	override async onload(): Promise<void> {
		this.settings = loadSettings(await this.loadData());
		this.addSettingTab(new RockUmlSettingTab(this.app, this));
		const getSettings = () => this.settings;
		const plantUml = new PlantUmlRenderer();
		registerPlantUmlFiles(this, plantUml, getSettings);
		const sources = new WeakMap<Node, string>();
		const sections = new Map<HTMLElement, ReadingMermaid>();
		const returns = new ViewerReturn(this.app, diagramViewType);
		this.registerEvent(this.app.workspace.on("layout-change", () => returns.onLayoutChange()));
		const open: DiagramOpener = async (diagram, origin) => {
			const pane = viewerPane(Platform.isMobile);
			const editor = pane === false && origin ? editorOf(origin) : null;
			const anchor = editor && origin ? editorAnchor(editor, origin) : undefined;
			const leaf = this.app.workspace.getLeaf(pane);
			await leaf.setViewState({ type: diagramViewType, state: { diagram }, active: true });
			if (anchor && diagram.sourcePath) {
				returns.remember(leaf, diagram.sourcePath, anchor);
			}
			await this.app.workspace.revealLeaf(leaf);
		};

		this.registerView(diagramViewType, leaf => new DiagramView(leaf, plantUml, getSettings));
		this.registerMarkdownCodeBlockProcessor("plantuml", (source, element, context) => {
			const block = new PlantUmlBlock(element, context, this.app, source, plantUml, open, getSettings);
			context.addChild(block);
			return waitForRender(block.firstRender);
		});
		const reveal = new ToolbarReveal();
		this.registerDomEvent(this.app.workspace.containerEl.ownerDocument, "click", event => reveal.tap(event.target), { capture: true });
		this.register(() => reveal.hide());
		this.registerEditorExtension(ViewPlugin.define(editor => new LiveMermaid(this.app, editor, open, getSettings)));
		const embeds = new PlantUmlEmbeds(this.app, plantUml, getSettings);
		this.registerEditorExtension(ViewPlugin.define(editor => new LivePlantUmlEmbeds(editor, embeds)));
		this.registerMarkdownPostProcessor((element, context) => {
			if (PlantUmlEmbeds.hasEmbed(element)) {
				const owner = new MarkdownRenderChild(element);
				context.addChild(owner);
				return waitForRender(embeds.watch(element, () => context.sourcePath, owner));
			}
		});
		this.registerMarkdownPostProcessor((element, context) => {
			if (!sections.has(element) && ReadingMermaid.hasDiagram(element)) {
				const reading = new ReadingMermaid(element, context, this.app, sources, open, getSettings);
				sections.set(element, reading);
				reading.register(() => sections.delete(element));
				context.addChild(reading);
			}
		}, -1);
		this.register(() => {
			for (const section of sections.values()) {
				section.unload();
			}
		});
	}
}
