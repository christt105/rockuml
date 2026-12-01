import { ItemView, Scope, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import type { Diagram } from "./diagram";
import { DiagramCanvas } from "./diagram-canvas";
import { diagramFromState } from "./diagram-view-state";
import { diagramViewTitle } from "./diagram-view-title";
import { registerSearchKeys } from "./search-keys";
import { renderMermaid } from "./mermaid-render";
import type { PlantUmlError } from "./plantuml-error";
import { plantUmlErrorText } from "./plantuml-error-text";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";
import { VaultPlantUmlIncludes } from "./vault-plantuml-includes";

export const diagramViewType = "rockuml-mermaid";

export class DiagramView extends ItemView {
	private canvas!: DiagramCanvas;
	private includes!: VaultPlantUmlIncludes;
	private diagram?: Diagram;
	private revision = 0;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plantUml: PlantUmlRenderer,
		private readonly getSettings: () => RockUmlSettings,
	) {
		super(leaf);
	}

	override getViewType(): string {
		return diagramViewType;
	}

	override getDisplayText(): string {
		return diagramViewTitle(this.diagram);
	}

	override getIcon(): string {
		return "workflow";
	}

	protected override onOpen(): Promise<void> {
		this.contentEl.addClass("rockuml-view");
		this.scope = new Scope(this.app.scope);
		registerSearchKeys(this.scope, () => this.canvas);
		this.canvas = this.addChild(new DiagramCanvas(this.contentEl));
		this.includes = this.addChild(new VaultPlantUmlIncludes(this.app.vault, () => { void this.refresh(); }));
		this.canvas.setStatus("Open a diagram from a note.");
		return Promise.resolve();
	}

	protected override onClose(): Promise<void> {
		this.revision++;
		return super.onClose();
	}

	override onResize(): void {
		this.canvas?.resize();
	}

	override getState(): Record<string, unknown> {
		return this.diagram ? { diagram: this.diagram } : {};
	}

	override async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const diagram = diagramFromState(state);
		this.diagram = diagram;
		this.containerEl.querySelector(".view-header-title")?.setText(this.getDisplayText());
		const revision = ++this.revision;
		this.includes.clear();
		this.canvas.reset();
		this.canvas.setStatus(diagram ? "Rendering diagram…" : "Open a diagram from a note.");
		await super.setState(state, result);
		if (revision === this.revision) {
			await this.refresh();
		}
	}

	private async refresh(): Promise<void> {
		const diagram = this.diagram;
		if (!diagram) {
			return;
		}
		const revision = ++this.revision;
		try {
			const { svg, syntaxError, error } = await this.render(diagram);
			if (revision !== this.revision) {
				return;
			}
			if (!syntaxError || !this.canvas.svg) {
				this.canvas.show(svg, diagram.language, true);
			}
			this.canvas.setStatus(syntaxError ? plantUmlErrorText(error, diagram.sourcePath ?? "", () => undefined) : "");
		} catch (error) {
			if (revision === this.revision) {
				this.canvas.setStatus(error instanceof Error ? error.message : "RockUML could not render this diagram.");
			}
		}
	}

	private async render(diagram: Diagram): Promise<{ svg: SVGSVGElement; syntaxError?: boolean; error?: PlantUmlError }> {
		if (diagram.language === "mermaid") {
			return { svg: await renderMermaid(diagram.source, this.contentEl) };
		}
		const path = diagram.sourcePath;
		return this.plantUml.render(diagram.source, this.getSettings().plantUmlServerUrl, this.contentEl.ownerDocument,
			path ? source => this.includes.expand(source, path) : undefined,
		);
	}
}
