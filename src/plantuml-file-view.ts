import { Scope, TextFileView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { createControlGroup } from "./control-group";
import { DiagramCanvas } from "./diagram-canvas";
import { diagramToolbar } from "./diagram-toolbar";
import { hasPlantUmlContent, noPlantUmlContentMessage } from "./plantuml-content";
import { plantUmlFileDiagrams } from "./plantuml-diagrams";
import { plantUmlErrorText } from "./plantuml-error-text";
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
	private statusText!: HTMLElement;
	private jumpButton!: HTMLButtonElement;
	private actions!: HTMLElement;
	private statusAction?: () => void;
	private navigationBar!: HTMLElement;
	private previous!: HTMLButtonElement;
	private next!: HTMLButtonElement;
	private counter!: HTMLElement;
	private readonly modeButtons = new Map<Mode, HTMLButtonElement>();
	private mode: Mode = "diagram";
	private diagrams = [""];
	private starts = [0];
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
		this.statusText = this.status.createSpan();
		this.jumpButton = this.status.createEl("button", { cls: "rockuml-file-jump", attr: { type: "button" } });
		this.jumpButton.hidden = true;
		this.registerDomEvent(this.jumpButton, "click", () => this.statusAction?.());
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
		this.actions = diagramToolbar(this.app, header, () => ({
			language: "plantuml",
			source: this.getViewData(),
			sourcePath: this.file?.path,
			noteName: this.file?.basename ?? "",
			number: this.index + 1,
		}), undefined, this.getSettings, "plantuml", {
			svg: () => this.canvas.exportSvg,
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
		const { diagrams, starts, wrapped } = plantUmlFileDiagrams(this.getViewData());
		this.diagrams = diagrams;
		this.starts = starts;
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
		if (!hasPlantUmlContent(this.diagrams[this.index])) {
			this.canvas.reset();
			this.actions.hidden = true;
			this.setStatus(noPlantUmlContentMessage, { label: "Open in Source", run: () => {
				this.changeMode("source");
				this.setStatus("");
			} });
			return;
		}
		this.actions.hidden = false;
		this.setStatus("Rendering PlantUML…");
		try {
			const { svg, syntaxError, error } = await this.renderer.render(
				this.diagrams[this.index], this.getSettings().plantUmlServerUrl, this.contentEl.ownerDocument,
				source => this.includes.expand(source, path),
			);
			if (revision !== this.revision) {
				return;
			}
			if (syntaxError) {
				const start = this.starts[this.index] ?? 0;
				const message = plantUmlErrorText(error, path, line => start + line);
				const location = error?.location;
				const own = location && (location.path === undefined || location.path === path);
				this.renderFailed(message, own ? start + location.line : undefined);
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

	private renderFailed(message: string, line?: number): void {
		if (this.wrapped && !this.canvas.svg) {
			this.changeMode("source");
			this.setStatus(`Opened as source. ${message}`, this.lineAction(line));
		} else {
			this.setStatus(message, this.lineAction(line));
		}
	}

	private lineAction(line?: number): { label: string; run: () => void } | undefined {
		return line !== undefined && line >= 1 ? { label: `Go to line ${line}`, run: () => this.showLine(line) } : undefined;
	}

	private setStatus(message: string, action?: { label: string; run: () => void }): void {
		this.status.hidden = !message;
		this.statusText.setText(message);
		this.statusAction = action?.run;
		this.jumpButton.hidden = !action;
		if (action) {
			this.jumpButton.setText(action.label);
		}
	}

	private showLine(line: number): void {
		if (this.mode === "diagram") {
			this.changeMode("split");
		}
		const lines = this.editor.value.split("\n");
		const index = Math.min(line, lines.length) - 1;
		const start = lines.slice(0, index).reduce((total, text) => total + text.length + 1, 0);
		this.editor.focus();
		this.editor.setSelectionRange(start, start + lines[index].length);
		const height = parseFloat(this.contentEl.win.getComputedStyle(this.editor).lineHeight);
		if (height > 0) {
			this.editor.scrollTop = Math.max(0, index * height - this.editor.clientHeight / 2);
		}
	}
}
