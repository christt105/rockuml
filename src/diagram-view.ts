import { ItemView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import type { Diagram } from "./diagram";
import { DiagramCanvas } from "./diagram-canvas";
import { diagramFromState } from "./diagram-view-state";

export const diagramViewType = "rockuml-mermaid";

export class DiagramView extends ItemView {
	private canvas!: DiagramCanvas;
	private diagram?: Diagram;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly render: (diagram: Diagram, host: HTMLElement) => Promise<{ svg: SVGSVGElement; syntaxError?: boolean }>,
	) {
		super(leaf);
	}

	override getViewType(): string {
		return diagramViewType;
	}

	override getDisplayText(): string {
		return "Diagram viewer";
	}

	override getIcon(): string {
		return "workflow";
	}

	protected override onOpen(): Promise<void> {
		this.contentEl.addClass("rockuml-view");
		this.canvas = this.addChild(new DiagramCanvas(this.contentEl));
		this.canvas.setStatus("Open a diagram from a note.");
		return Promise.resolve();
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
		this.canvas.reset();
		this.canvas.setStatus(diagram ? "Rendering diagram…" : "Open a diagram from a note.");
		await super.setState(state, result);
		if (!diagram || this.diagram !== diagram) {
			return;
		}
		try {
			const { svg, syntaxError } = await this.render(diagram, this.contentEl);
			if (this.diagram !== diagram) {
				return;
			}
			this.canvas.show(svg, diagram.language);
			this.canvas.setStatus(syntaxError ? "The diagram contains a syntax error." : "");
		} catch (error) {
			if (this.diagram === diagram) {
				this.canvas.setStatus(error instanceof Error ? error.message : "RockUML could not render this diagram.");
			}
		}
	}
}
