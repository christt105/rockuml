import { type App, Menu, Notice, setIcon } from "obsidian";
import { createControlGroup } from "./control-group";
import { pngBlob, svgBlob } from "./diagram-export";
import { deliverExport } from "./export-delivery";
import type { Diagram, DiagramLanguage } from "./diagram";
import type { DiagramOpener } from "./diagram-opener";
import { exportBackgroundColor } from "./export-background";
import { pngExportFileName, svgExportFileName } from "./export-file-name";
import { mermaidExportSource } from "./mermaid-export-source";
import { renderMermaid } from "./mermaid-render";
import { darkPlantUmlSource, isDarkExport } from "./plantuml-export-theme";
import { plantUmlExportSvg } from "./plantuml-svg";
import type { PlantUmlExportRender } from "./plantuml-export-render";
import { pngProgressNotice } from "./png-progress-notice";
import { pngFitsBudget, pngScaleLabel, pngScales, pngSize } from "./png-scale";
import { svgSize } from "./svg-size";
import type { RockUmlSettings } from "./settings/rockuml-settings";

export function diagramToolbar(
	app: App,
	element: HTMLElement,
	getDiagram: () => Diagram | Promise<Diagram>,
	open: DiagramOpener | undefined,
	getSettings: () => RockUmlSettings,
	language: DiagramLanguage = "mermaid",
	view?: { svg: () => SVGSVGElement | undefined; showNumber: () => boolean },
	renderPlantUml?: PlantUmlExportRender,
): HTMLElement {
	element.querySelector(":scope > .rockuml-toolbar")?.remove();
	const label = language === "mermaid" ? "Mermaid" : "PlantUML";
	const toolbar = createControlGroup(element, view ? "rockuml-view-actions" : "rockuml-toolbar", `${label} diagram`);
	const doc = element.ownerDocument;

	const backgroundColor = (settings: RockUmlSettings) => {
		const noteColor = element.win.getComputedStyle(element).getPropertyValue("--background-primary").trim()
			|| (element.closest(".theme-dark") ? "#333333" : "#ffffff");
		return exportBackgroundColor(settings, noteColor);
	};

	const run = (action: (diagram: Diagram) => void | Promise<void>) => {
		void Promise.resolve().then(getDiagram).then(action).catch((error: unknown) => {
			new Notice(error instanceof Error ? error.message : "The diagram action failed.");
		});
	};
	const getSvg = () => {
		const svg = view ? view.svg() : element.querySelector<SVGSVGElement>(":scope > svg");
		if (!svg) {
			throw new Error("The diagram is no longer available.");
		}
		return svg;
	};
	const exportPlantUmlSvg = async (settings: RockUmlSettings) => {
		const noteIsDark = doc.body.hasClass("theme-dark");
		if (renderPlantUml && isDarkExport(settings.exportTheme, noteIsDark)) {
			const themed = await renderPlantUml(darkPlantUmlSource).catch(() => undefined);
			if (themed && !themed.syntaxError) {
				return themed.svg;
			}
			new Notice("The dark PlantUML theme could not be applied. Exported the diagram as displayed.");
		}
		return plantUmlExportSvg(getSvg());
	};
	const exportSvg = async (source: string, settings: RockUmlSettings, format: "svg" | "png") => {
		if (language === "plantuml") {
			return exportPlantUmlSvg(settings);
		}
		if (format === "svg" && settings.exportTheme === "note") {
			return getSvg();
		}
		return renderMermaid(mermaidExportSource(source, settings.exportTheme, format), doc.body);
	};
	const button = (label: string, icon: string, action: (control: HTMLButtonElement) => void) => {
		const control = toolbar.createEl("button", { attr: { type: "button", "aria-label": label, title: label } });
		setIcon(control, icon);
		control.addEventListener("click", event => {
			event.stopPropagation();
			action(control);
		});
	};

	if (open) {
		button("Open in tab", "maximize-2", () => run(diagram => open(diagram, element)));
	}
	button("Export SVG", "download", () => run(async ({ source, noteName, number, sourcePath }) => {
		const settings = getSettings();
		const index = view?.showNumber() === false ? undefined : number;
		const background = backgroundColor(settings);
		const fontSource = view ? element : getSvg();
		const svg = await exportSvg(source, settings, "svg");
		await deliverExport(app, svgBlob(svg, fontSource, background), svgExportFileName(noteName, index), sourcePath ?? "", doc);
	}));
	button("Export PNG", "image", control => {
		const box = control.getBoundingClientRect();
		const menu = new Menu();
		const diagramSize = (() => {
			try {
				return svgSize(getSvg());
			} catch {
				return undefined;
			}
		})();
		for (const scale of pngScales) {
			const fits = !diagramSize || pngFitsBudget(pngSize(diagramSize, scale));
			menu.addItem(item => item
				.setTitle(diagramSize ? pngScaleLabel(diagramSize, scale) : `Export PNG at ${scale}×`)
				.setDisabled(!fits)
				.onClick(() => {
					run(async ({ source, noteName, number, sourcePath }) => {
						const settings = getSettings();
						const index = view?.showNumber() === false ? undefined : number;
						const progress = pngProgressNotice();
						control.disabled = true;
						try {
							const svg = await exportSvg(source, settings, "png");
							const blob = await pngBlob(svg, scale, doc.body, backgroundColor(settings), {
								signal: progress.signal,
								onProgress: progress.update,
							});
							await deliverExport(app, blob, pngExportFileName(noteName, index, scale), sourcePath ?? "", doc);
						} catch (error) {
							if (progress.signal.aborted) {
								new Notice("PNG export cancelled.");
								return;
							}
							throw error;
						} finally {
							progress.close();
							control.disabled = false;
						}
					});
				}));
		}
		menu.showAtPosition({ x: box.left, y: box.bottom }, doc);
	});
	button("Copy source", "copy", () => run(async ({ source }) => {
		await element.win.navigator.clipboard.writeText(source);
		new Notice(`${label} source copied.`);
	}));
	return toolbar;
}
