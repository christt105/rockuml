import { EditorView } from "@codemirror/view";
import { type App, editorInfoField, MarkdownRenderChild, type MarkdownPostProcessorContext } from "obsidian";
import type { Diagram } from "./diagram";
import { diagramBlocks } from "./diagram-blocks";
import { diagramNote } from "./diagram-note";
import { diagramPlaceholder } from "./diagram-placeholder";
import { diagramToolbar } from "./diagram-toolbar";
import { hasPlantUmlContent } from "./plantuml-content";
import { plantUmlErrorText } from "./plantuml-error-text";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";
import { svgSize } from "./svg-size";
import { VaultPlantUmlIncludes } from "./vault-plantuml-includes";
import type { DiagramOpener } from "./diagram-opener";

export class PlantUmlBlock extends MarkdownRenderChild {
	private revision = 0;
	private status!: HTMLElement;
	private placeholder?: HTMLElement;
	private settle!: () => void;
	/** Settles once the first render has finished, failed or been abandoned. */
	readonly firstRender = new Promise<void>(resolve => { this.settle = resolve; });
	private readonly includes: VaultPlantUmlIncludes;

	constructor(
		element: HTMLElement,
		private readonly context: MarkdownPostProcessorContext,
		private readonly app: App,
		private readonly source: string,
		private readonly renderer: PlantUmlRenderer,
		private readonly open: DiagramOpener,
		private readonly getSettings: () => RockUmlSettings,
	) {
		super(element);
		this.includes = this.addChild(new VaultPlantUmlIncludes(app.vault, () => { void this.render(); }));
	}

	override onload(): void {
		this.containerEl.addClass("rockuml-plantuml");
		this.status = this.containerEl.createDiv({ text: "Rendering PlantUML…", attr: { role: "status" } });
		const size = this.renderer.sizes.get(this.sizeKey);
		if (size) {
			this.status.hidden = true;
			this.placeholder = diagramPlaceholder(this.containerEl, size);
		}
		void this.render();
	}

	private get sizeKey(): string {
		return `${this.context.sourcePath}\n${this.source.trimEnd()}`;
	}

	override onunload(): void {
		this.revision++;
		this.settle();
		this.includes.clear();
		this.containerEl.replaceChildren();
	}

	private async render(): Promise<void> {
		const element = this.containerEl;
		const revision = ++this.revision;
		if (!hasPlantUmlContent(this.source)) {
			element.querySelector(":scope > svg")?.remove();
			element.querySelector(":scope > .rockuml-toolbar")?.remove();
			this.status.hidden = false;
			this.status.setText("This block has no diagram content.");
			return;
		}
		try {
			const { svg, syntaxError, error: diagramError } = await this.renderer.render(
				this.source, this.getSettings().plantUmlServerUrl, element.ownerDocument,
				source => this.includes.expand(source, this.context.sourcePath),
			);
			if (revision !== this.revision) {
				return;
			}
			const size = svgSize(svg);
			const previous = element.querySelector(":scope > svg");
			if (!previous) {
				if (this.placeholder) {
					this.placeholder.replaceWith(svg);
				} else {
					element.append(svg);
				}
			} else if (!syntaxError) {
				previous.replaceWith(svg);
			}
			this.placeholder = undefined;
			if (!syntaxError) {
				this.renderer.sizes.set(this.sizeKey, size);
			}
			this.status.hidden = !syntaxError;
			if (syntaxError) {
				const section = this.context.getSectionInfo(element);
				this.status.setText(plantUmlErrorText(diagramError, this.context.sourcePath, line => section ? section.lineStart + line + 1 : undefined));
			} else if (!element.querySelector(":scope > .rockuml-toolbar")) {
				diagramToolbar(this.app, element, () => this.getDiagram(), this.open, this.getSettings, "plantuml", undefined, transform => this.renderer.render(
					this.source, this.getSettings().plantUmlServerUrl, element.ownerDocument,
					source => this.includes.expand(source, this.context.sourcePath), transform,
				));
			}
		} catch (error) {
			if (revision === this.revision) {
				this.placeholder?.remove();
				this.placeholder = undefined;
				this.status.hidden = false;
				this.status.setText(error instanceof Error ? error.message : "PlantUML could not render this diagram.");
			}
		} finally {
			if (revision === this.revision) {
				this.settle();
			}
		}
	}

	private async getDiagram(): Promise<Diagram> {
		const element = this.containerEl;
		const { file, noteName, section, start, end } = diagramNote(this.app, this.context, element);
		const widget = element.closest<HTMLElement>(".cm-embed-block.cm-lang-plantuml");
		const editorRoot = widget?.closest<HTMLElement>(".cm-editor");
		const editor = editorRoot && EditorView.findFromDOM(editorRoot);
		if (widget && editor && editor.state.field(editorInfoField, false)?.file?.path === this.context.sourcePath) {
			const line = editor.state.doc.lineAt(editor.posAtDOM(widget)).number - 1;
			const block = diagramBlocks(editor.state.doc.toString(), "plantuml").find(block => line >= block.start && line <= block.end);
			if (block) {
				return { language: "plantuml", source: this.source, sourcePath: this.context.sourcePath, noteName, number: block.number };
			}
		}
		const markdown = section?.text ?? (file ? await this.app.vault.cachedRead(file) : "");
		const blocks = diagramBlocks(markdown, "plantuml");
		const sectionBlocks = blocks.filter(block => block.start >= start && block.start <= end);
		const sameSource = (block: { source: string }) => block.source.trim() === this.source.trim();
		const block = sectionBlocks.find(sameSource) ?? blocks.find(sameSource) ?? sectionBlocks[0];
		return { language: "plantuml", source: this.source, sourcePath: this.context.sourcePath, noteName, number: block?.number ?? 1 };
	}
}
