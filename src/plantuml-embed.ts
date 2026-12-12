import { Component, type App, type TFile } from "obsidian";
import type { Diagram } from "./diagram";
import { diagramPlaceholder } from "./diagram-placeholder";
import { diagramToolbar } from "./diagram-toolbar";
import { selectPlantUmlDiagram } from "./plantuml-embed-target";
import { plantUmlErrorText } from "./plantuml-error-text";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";
import { svgSize } from "./svg-size";
import { VaultPlantUmlIncludes } from "./vault-plantuml-includes";

/** Renders one diagram of an embedded PlantUML file into a container inside the embed element. */
export class PlantUmlEmbed extends Component {
	readonly container: HTMLElement;
	private revision = 0;
	private status!: HTMLElement;
	private placeholder?: HTMLElement;
	private settle!: () => void;
	/** Settles once the first render has finished, failed or been abandoned. */
	readonly firstRender = new Promise<void>(resolve => { this.settle = resolve; });
	private number = 1;
	private source = "";
	private readonly includes: VaultPlantUmlIncludes;

	constructor(
		readonly embed: HTMLElement,
		readonly src: string,
		private readonly app: App,
		private readonly file: TFile,
		private readonly subpath: string,
		private readonly renderer: PlantUmlRenderer,
		private readonly open: (file: TFile) => Promise<void>,
		private readonly getSettings: () => RockUmlSettings,
	) {
		super();
		this.container = embed.createDiv("rockuml-plantuml rockuml-plantuml-embed");
		this.includes = this.addChild(new VaultPlantUmlIncludes(app.vault, () => { void this.render(); }));
	}

	override onload(): void {
		this.embed.addClass("rockuml-embed");
		this.status = this.container.createDiv({ text: "Rendering PlantUML…", attr: { role: "status" } });
		const size = this.renderer.sizes.get(this.sizeKey);
		if (size) {
			this.status.hidden = true;
			this.placeholder = diagramPlaceholder(this.container, size);
		}
		this.registerDomEvent(this.container, "click", event => event.stopPropagation());
		this.registerEvent(this.app.vault.on("modify", file => {
			if (file.path === this.file.path) {
				void this.render();
			}
		}));
		void this.render();
	}

	private get sizeKey(): string {
		return `${this.file.path}#${this.subpath}`;
	}

	override onunload(): void {
		this.revision++;
		this.settle();
		this.includes.clear();
		this.container.remove();
		if (!this.embed.querySelector(":scope > .rockuml-plantuml-embed")) {
			this.embed.removeClass("rockuml-embed");
		}
	}

	private async render(): Promise<void> {
		const revision = ++this.revision;
		const container = this.container;
		try {
			const selection = selectPlantUmlDiagram(await this.app.vault.cachedRead(this.file), this.subpath);
			if (revision !== this.revision) {
				return;
			}
			if ("error" in selection) {
				this.showError(selection.error);
				return;
			}
			this.source = selection.source;
			this.number = selection.number;
			const start = selection.start;
			const { svg, syntaxError, error } = await this.renderer.render(
				selection.source, this.getSettings().plantUmlServerUrl, container.ownerDocument,
				source => this.includes.expand(source, this.file.path),
			);
			if (revision !== this.revision) {
				return;
			}
			const size = svgSize(svg);
			const previous = container.querySelector(":scope > svg");
			if (!previous) {
				if (this.placeholder) {
					this.placeholder.replaceWith(svg);
				} else {
					container.append(svg);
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
				this.status.setText(plantUmlErrorText(error, this.file.path, line => start + line));
			} else if (!container.querySelector(":scope > .rockuml-toolbar")) {
				diagramToolbar(this.app, container, () => this.getDiagram(), () => this.open(this.file), this.getSettings, "plantuml");
			}
		} catch (error) {
			if (revision === this.revision) {
				this.showError(error instanceof Error ? error.message : "PlantUML could not render this diagram.");
			}
		} finally {
			if (revision === this.revision) {
				this.settle();
			}
		}
	}

	private showError(message: string): void {
		this.placeholder?.remove();
		this.placeholder = undefined;
		this.container.querySelector(":scope > svg")?.remove();
		this.container.querySelector(":scope > .rockuml-toolbar")?.remove();
		this.status.hidden = false;
		this.status.setText(message);
	}

	private getDiagram(): Diagram {
		return { language: "plantuml", source: this.source, sourcePath: this.file.path, noteName: this.file.basename, number: this.number };
	}
}
