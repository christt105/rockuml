import { Component, setIcon } from "obsidian";
import { createControlGroup } from "./control-group";
import type { DiagramLanguage } from "./diagram";
import { svgSize } from "./svg-size";
import { DiagramSearch } from "./diagram-search";
import { boundedScale, centerOnRect, fitDiagram, pan, similarDiagramSize, zoomAt } from "./pan-zoom";
import type { Point } from "./point";
import type { Rect } from "./rect";
import type { Size } from "./size";
import type { Transform } from "./transform";

export class DiagramCanvas extends Component {
	private readonly viewport: HTMLElement;
	private readonly stage: HTMLElement;
	private readonly status: HTMLElement;
	private size?: Size;
	private transform: Transform = { x: 0, y: 0, scale: 1 };
	private fitting = true;
	private drag?: { pointerId: number; point: Point };
	private readonly search: DiagramSearch;

	constructor(host: HTMLElement) {
		super();
		const controls = createControlGroup(host, "rockuml-view-controls", "Diagram zoom");
		const button = (label: string, icon: string, action: () => void) => {
			const control = controls.createEl("button", { attr: { type: "button", title: label, "aria-label": label } });
			setIcon(control, icon);
			this.registerDomEvent(control, "click", action);
		};
		button("Fit to window", "scan", () => this.fit());
		button("Actual size (100%)", "maximize", () => this.zoom(this.center(), 1));
		button("Zoom out", "minus", () => this.zoom(this.center(), this.transform.scale / 1.25));
		button("Zoom in", "plus", () => this.zoom(this.center(), this.transform.scale * 1.25));

		this.viewport = host.createDiv({ cls: "rockuml-viewport", attr: { tabindex: "0" } });
		this.stage = this.viewport.createDiv("rockuml-stage");
		this.status = this.viewport.createDiv({ cls: "rockuml-view-status", attr: { role: "status" } });

		this.search = this.addChild(new DiagramSearch(this.viewport, {
			svg: () => this.svg,
			stage: () => this.stage,
			scale: () => this.transform.scale,
			focus: rect => this.focusRect(rect),
			restoreFocus: () => this.viewport.focus(),
		}));
		this.registerDomEvent(host, "keydown", event => {
			if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
				event.preventDefault();
				event.stopPropagation();
				if (this.size) {
					this.search.open();
				}
			} else if (event.key === "Escape" && this.search.isOpen) {
				event.preventDefault();
				event.stopPropagation();
				this.search.close();
			}
		});
		this.registerDomEvent(this.stage, "transitionend", () => this.stage.removeClass("is-animated"));
		this.registerDomEvent(this.viewport, "wheel", event => {
			this.stage.removeClass("is-animated");
			if (!this.size) {
				return;
			}
			event.preventDefault();
			const box = this.viewport.getBoundingClientRect();
			const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.viewport.clientHeight : 1;
			this.zoom({ x: event.clientX - box.left, y: event.clientY - box.top }, this.transform.scale * Math.exp(-event.deltaY * unit * 0.002));
		}, { passive: false });
		this.registerDomEvent(this.viewport, "pointerdown", event => {
			if (!this.size || this.drag || event.button !== 0) {
				return;
			}
			this.stage.removeClass("is-animated");
			this.viewport.setPointerCapture(event.pointerId);
			this.viewport.addClass("is-dragging");
			this.drag = { pointerId: event.pointerId, point: { x: event.clientX, y: event.clientY } };
		});
		this.registerDomEvent(this.viewport, "pointermove", event => {
			if (this.drag?.pointerId !== event.pointerId) {
				return;
			}
			const point = { x: event.clientX, y: event.clientY };
			this.apply(pan(this.transform, { x: point.x - this.drag.point.x, y: point.y - this.drag.point.y }));
			this.drag.point = point;
			this.fitting = false;
		});
		this.registerDomEvent(this.viewport, "lostpointercapture", event => {
			if (this.drag?.pointerId === event.pointerId) {
				this.drag = undefined;
				this.viewport.removeClass("is-dragging");
			}
		});
	}

	resize(): void {
		if (this.fitting) {
			this.fit();
		}
	}

	get svg(): SVGSVGElement | undefined {
		return this.stage.querySelector<SVGSVGElement>(":scope > svg") ?? undefined;
	}

	reset(): void {
		this.size = undefined;
		this.fitting = true;
		this.stage.replaceChildren();
		this.search.refresh();
	}

	setStatus(message: string): void {
		this.status.hidden = !message;
		this.status.setText(message);
	}

	show(svg: SVGSVGElement, language: DiagramLanguage, preservePosition = false): void {
		const size = svgSize(svg);
		const keepPosition = preservePosition && this.size && similarDiagramSize(this.size, size);
		this.stage.toggleClass("mermaid", language === "mermaid");
		this.size = size;
		this.stage.style.width = `${this.size.width}px`;
		this.stage.style.height = `${this.size.height}px`;
		this.stage.replaceChildren(svg);
		if (!keepPosition) {
			this.fit();
		}
		this.search.refresh();
	}

	private center(): Point {
		return { x: this.viewport.clientWidth / 2, y: this.viewport.clientHeight / 2 };
	}

	private fit(): void {
		const fit = this.fitTransform();
		if (fit) {
			this.fitting = true;
			this.apply(fit);
		}
	}

	private fitTransform(): Transform | undefined {
		if (this.size && this.viewport.clientWidth && this.viewport.clientHeight) {
			return fitDiagram({ width: this.viewport.clientWidth, height: this.viewport.clientHeight }, this.size);
		}
		return undefined;
	}

	private focusRect(rect: Rect): void {
		const fit = this.fitTransform();
		if (fit) {
			this.fitting = false;
			this.stage.addClass("is-animated");
			this.apply(centerOnRect({ width: this.viewport.clientWidth, height: this.viewport.clientHeight }, rect, this.transform, fit.scale));
		}
	}

	private zoom(point: Point, scale: number): void {
		const fit = this.fitTransform();
		if (fit) {
			this.fitting = false;
			this.apply(zoomAt(this.transform, point, boundedScale(scale, fit.scale)));
		}
	}

	private apply(transform: Transform): void {
		this.transform = transform;
		this.stage.setCssProps({ "--inverse-scale": `${1 / transform.scale}` });
		this.stage.style.transform = `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`;
	}
}
