import { Scope, TextFileView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { createControlGroup } from "./control-group";
import { DiagramCanvas } from "./diagram-canvas";
import { diagramToolbar } from "./diagram-toolbar";
import { plantUmlFileDiagrams } from "./plantuml-diagrams";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";
import { registerSearchKeys } from "./search-keys";
import { VaultPlantUmlIncludes } from "./vault-plantuml-includes";

export const plantUmlFileViewType = "rockuml-plantuml-file";

const modes = ["diagram", "source", "split"] as const;
type Mode = typeof modes[number];
const editDelay = 300;

function fileMode(state: unknown): Mode {
	if (state && typeof state === "object" && "mode" in state && (state.mode === "source" || state.mode === "split")) {
		return state.mode;
	}
	return "diagram";
}

export class PlantUmlFileView extends TextFileView {
	private editor!: HTMLTextAreaElement;
	private source = "";
	private lineEnding = "\n";
	private preview!: HTMLElement;
	private canvas!: DiagramCanvas;
	private includes!: VaultPlantUmlIncludes;
	private status!: HTMLElement;
	private navigationBar!: HTMLElement;
	private previous!: HTMLButtonElement;
	private next!: HTMLButtonElement;
	private counter!: HTMLElement;
	private readonly modeButtons = new Map<Mode, HTMLButtonElement>();
	private mode: Mode = "diagram";
	private diagrams = [""];
	private wrapped = false;
	private index = 0;
	private timer?: number;
	private revision = 0;
	private pendingExternal?: string;
	private edited = false;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly renderer: PlantUmlRenderer,
		private readonly getSettings: () => RockUmlSettings,
	) {
		super(leaf);
	}

	override getViewType(): string {
		return plantUmlFileViewType;
	}

	override getIcon(): string {
		return "workflow";
	}

	protected override onOpen(): Promise<void> {
		this.contentEl.addClass("rockuml-view", "rockuml-file-view");
		const header = this.contentEl.createDiv("rockuml-file-controls");
		const modeBar = createControlGroup(header, "rockuml-file-modes", "PlantUML view mode");
		for (const mode of modes) {
			const button = modeBar.createEl("button", { text: mode[0].toUpperCase() + mode.slice(1), attr: { type: "button" } });
			this.registerDomEvent(button, "click", () => {
				if (this.changeMode(mode)) {
					this.scheduleRender();
				}
			});
			this.modeButtons.set(mode, button);
		}

		this.navigationBar = createControlGroup(header, "rockuml-file-navigation", "Select diagram");
		this.previous = this.navigationBar.createEl("button", { text: "Previous", attr: { type: "button", "aria-label": "Previous diagram" } });
		this.counter = this.navigationBar.createSpan({ attr: { "aria-live": "polite" } });
		this.next = this.navigationBar.createEl("button", { text: "Next", attr: { type: "button", "aria-label": "Next diagram" } });
		this.registerDomEvent(this.previous, "click", () => this.selectDiagram(this.index - 1));
		this.registerDomEvent(this.next, "click", () => this.selectDiagram(this.index + 1));

		this.status = this.contentEl.createDiv({ cls: "rockuml-file-status", attr: { role: "status" } });
		const panes = this.contentEl.createDiv("rockuml-file-panes");
		this.editor = panes.createEl("textarea", { cls: "rockuml-file-source", attr: { "aria-label": "Diagram source", spellcheck: "false" } });
		this.preview = panes.createDiv("rockuml-file-preview");
		this.canvas = this.addChild(new DiagramCanvas(this.preview));
		this.scope = new Scope(this.app.scope);
		registerSearchKeys(this.scope, () => this.canvas, () => this.editor.contains(this.editor.ownerDocument.activeElement));
		this.includes = this.addChild(new VaultPlantUmlIncludes(this.app.vault, () => {
			if (this.timer === undefined) {
				this.scheduleRender();
			}
		}));
		diagramToolbar(header, () => ({
			language: "plantuml",
			source: this.getViewData(),
			noteName: this.file?.basename ?? "",
			number: this.index + 1,
		}), undefined, this.getSettings, "plantuml", {
			svg: () => this.canvas.svg,
			showNumber: () => this.diagrams.length > 1,
		}, transform => {
			const path = this.file?.path;
			if (!path) {
				throw new Error("The diagram is no longer available.");
			}
			return this.renderer.render(
				this.diagrams[this.index], this.getSettings().plantUmlServerUrl, this.contentEl.ownerDocument,
				source => this.includes.expand(source, path), transform,
			);
		});
		this.registerDomEvent(this.editor, "input", () => {
			this.edited = true;
			this.source = this.editor.value.replace(/\n/g, this.lineEnding);
			this.pendingExternal = undefined;
			this.requestSave();
			this.updateDiagrams();
			this.scheduleRender(editDelay);
		});
		this.registerDomEvent(this.editor, "blur", () => {
			const pending = this.pendingExternal;
			this.pendingExternal = undefined;
			if (pending !== undefined) {
				this.setViewData(pending, false);
			}
		});
		this.updateMode();
		this.updateSelection();
		this.setStatus("");
		return Promise.resolve();
	}

	protected override onClose(): Promise<void> {
		this.cancelRender();
		return super.onClose();
	}

	override onResize(): void {
		this.canvas?.resize();
	}

	override getState(): Record<string, unknown> {
		return { ...super.getState(), mode: this.mode };
	}

	override async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const previousMode = this.mode;
		this.mode = fileMode(state);
		this.updateMode();
		await super.setState(state, result);
		if (previousMode !== this.mode) {
			this.scheduleRender();
		}
	}

	override getViewData(): string {
		return this.source;
	}

	override setViewData(data: string, clear: boolean): void {
		if (clear) {
			this.clear();
		} else if (data === this.getViewData()) {
			this.edited = false;
			this.pendingExternal = undefined;
			return;
		} else if (this.editor.matches(":focus")) {
			this.pendingExternal = this.edited ? undefined : data;
			return;
		}
		this.source = data;
		this.lineEnding = data.includes("\r\n") ? "\r\n" : "\n";
		this.editor.value = data;
		this.edited = false;
		this.updateDiagrams();
		this.scheduleRender();
	}

	override async save(clear?: boolean): Promise<void> {
		const file = this.file;
		const source = this.getViewData();
		await super.save(clear);
		if (this.file === file && this.getViewData() === source) {
			this.edited = false;
		}
	}

	override clear(): void {
		this.editor.value = "";
		this.source = "";
		this.lineEnding = "\n";
		this.edited = false;
		this.pendingExternal = undefined;
		this.index = 0;
		this.updateDiagrams();
		this.cancelRender();
		this.includes.clear();
		this.canvas.reset();
		this.setStatus("");
	}

	private changeMode(mode: Mode): boolean {
		if (mode === this.mode) {
			return false;
		}
		this.mode = mode;
		this.updateMode();
		this.app.workspace.requestSaveLayout();
		return true;
	}

	private updateMode(): void {
		this.editor.hidden = this.mode === "diagram";
		this.preview.hidden = this.mode === "source";
		for (const [mode, button] of this.modeButtons) {
			button.setAttribute("aria-pressed", String(mode === this.mode));
		}
		this.canvas.resize();
	}

	private updateDiagrams(): void {
		const { diagrams, wrapped } = plantUmlFileDiagrams(this.getViewData());
		this.diagrams = diagrams;
		this.wrapped = wrapped;
		if (this.index >= diagrams.length) {
			this.index = diagrams.length - 1;
			this.canvas.reset();
		}
		this.updateSelection();
	}

	private updateSelection(): void {
		this.navigationBar.hidden = this.diagrams.length < 2;
		this.counter.setText(`${this.index + 1}/${this.diagrams.length}`);
		this.previous.disabled = this.index === 0;
		this.next.disabled = this.index === this.diagrams.length - 1;
	}

	private selectDiagram(index: number): void {
		if (index >= 0 && index < this.diagrams.length) {
			this.index = index;
			this.includes.clear();
			this.canvas.reset();
			this.updateSelection();
			this.scheduleRender();
		}
	}

	private cancelRender(): void {
		this.revision++;
		this.contentEl.win.clearTimeout(this.timer);
		this.timer = undefined;
	}

	private scheduleRender(delay = 0): void {
		this.cancelRender();
		if (this.file && this.mode !== "source") {
			const revision = this.revision;
			this.timer = this.contentEl.win.setTimeout(() => {
				this.timer = undefined;
				void this.render(revision);
			}, delay);
		}
	}

	private async render(revision: number): Promise<void> {
		const path = this.file?.path;
		if (!path) {
			return;
		}
		this.setStatus("Rendering PlantUML…");
		try {
			const { svg, syntaxError } = await this.renderer.render(
				this.diagrams[this.index], this.getSettings().plantUmlServerUrl, this.contentEl.ownerDocument,
				source => this.includes.expand(source, path),
			);
			if (revision !== this.revision) {
				return;
			}
			if (syntaxError) {
				this.renderFailed("The diagram contains a syntax error.");
				return;
			}
			this.canvas.show(svg, "plantuml", true);
			this.setStatus("");
		} catch (error) {
			if (revision === this.revision) {
				this.renderFailed(error instanceof Error ? error.message : "PlantUML could not render this diagram.");
			}
		}
	}

	private renderFailed(message: string): void {
		if (this.wrapped && !this.canvas.svg) {
			this.changeMode("source");
			this.setStatus(`Opened as source. ${message}`);
		} else {
			this.setStatus(message);
		}
	}

	private setStatus(message: string): void {
		this.status.hidden = !message;
		this.status.setText(message);
	}
}
