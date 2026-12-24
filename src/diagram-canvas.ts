import { Component, setIcon } from "obsidian";
import { createControlGroup } from "./control-group";
import type { DiagramLanguage } from "./diagram";
import { DoubleTap } from "./double-tap";
import { svgSize } from "./svg-size";
import { DiagramSearch } from "./diagram-search";
import { boundedScale, centerOnRect, fitDiagram, pan, similarDiagramSize, tapZoom, zoomAt } from "./pan-zoom";
import type { GestureStep } from "./gesture-step";
import { PointerGestures } from "./pointer-gestures";
import type { Point } from "./point";
import type { Rect } from "./rect";
import type { Size } from "./size";
import type { Transform } from "./transform";

/**
 * Copies the diagram without `textLength`, which makes every text relayout during zoom costly.
 * The canvas zooms by resizing the SVG instead of scaling it with CSS: Chromium keeps the text
 * layout of the previous scale when only an ancestor transform changes, so text drifts or vanishes.
 */
function zoomableSvg(svg: SVGSVGElement): SVGSVGElement {
	const copy = svg.cloneNode(true) as SVGSVGElement;
	copy.querySelectorAll("[textLength]").forEach(text => text.removeAttribute("textLength"));
	return copy;
}

export class DiagramCanvas extends Component {
	private readonly viewport: HTMLElement;
	private readonly stage: HTMLElement;
	private readonly status: HTMLElement;
	private original?: SVGSVGElement;
	private size?: Size;
	private transform: Transform = { x: 0, y: 0, scale: 1 };
	private fitting = true;
	private readonly gestures = new PointerGestures();
	private readonly taps = new DoubleTap();
	private readonly search: DiagramSearch;

	constructor(host: HTMLElement, controlsHost = host) {
		super();
		const controls = createControlGroup(controlsHost, "rockuml-view-controls", "Diagram zoom");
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
		this.registerDomEvent(this.viewport, "wheel", event => {
			if (!this.size) {
				return;
			}
			event.preventDefault();
			const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.viewport.clientHeight : 1;
			this.zoom(this.localPoint({ x: event.clientX, y: event.clientY }), this.transform.scale * Math.exp(-event.deltaY * unit * 0.002));
		}, { passive: false });
		this.registerDomEvent(this.viewport, "pointerdown", event => {
			if (!this.size || event.button !== 0 || !this.gestures.start(event.pointerId, { x: event.clientX, y: event.clientY })) {
				return;
			}
			this.viewport.setPointerCapture(event.pointerId);
			this.viewport.addClass("is-dragging");
			if (event.pointerType !== "mouse" && event.target === this.viewport) {
				this.taps.down(event.pointerId, { x: event.clientX, y: event.clientY }, event.timeStamp);
			}
		});
		this.registerDomEvent(this.viewport, "pointermove", event => {
			this.taps.move(event.pointerId, { x: event.clientX, y: event.clientY });
			const step = this.gestures.move(event.pointerId, { x: event.clientX, y: event.clientY });
			if (step) {
				this.applyGesture(step);
			}
		});
		const release = (event: PointerEvent) => {
			this.gestures.end(event.pointerId);
			if (!this.gestures.active) {
				this.viewport.removeClass("is-dragging");
			}
		};
		const cancel = (event: PointerEvent) => {
			this.taps.cancel(event.pointerId);
			release(event);
		};
		this.registerDomEvent(this.viewport, "pointerup", event => {
			const tap = this.taps.up(event.pointerId, { x: event.clientX, y: event.clientY }, event.timeStamp);
			release(event);
			if (tap) {
				this.toggleTapZoom(this.localPoint(tap));
			}
		});
		this.registerDomEvent(this.viewport, "pointercancel", cancel);
		this.registerDomEvent(this.viewport, "lostpointercapture", cancel);
		for (const type of ["touchstart", "touchmove"] as const) {
			this.registerDomEvent(this.viewport, type, event => event.stopPropagation(), { passive: true });
		}
	}

	openSearch(): void {
		if (this.size) {
			this.search.open();
		}
	}

	closeSearch(): boolean {
		if (!this.search.isOpen) {
			return false;
		}
		this.search.close();
		return true;
	}

	resize(): void {
		if (this.fitting) {
			this.fit();
		}
	}

	get svg(): SVGSVGElement | undefined {
		return this.stage.querySelector<SVGSVGElement>(":scope > svg") ?? undefined;
	}

	/** The diagram as the renderer produced it, before the display tweaks applied by {@link show}. */
	get exportSvg(): SVGSVGElement | undefined {
		return this.original;
	}

	reset(): void {
		this.size = undefined;
		this.original = undefined;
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
		this.original = svg;
		this.stage.replaceChildren(zoomableSvg(svg));
		if (keepPosition) {
			this.apply(this.transform);
		} else {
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

	private toggleTapZoom(point: Point): void {
		const fit = this.fitTransform();
		if (fit) {
			const next = tapZoom(this.transform, point, fit);
			this.fitting = next === fit;
			this.apply(next);
		}
	}

	private applyGesture(step: GestureStep): void {
		const panned = pan(this.transform, step.pan);
		const fit = this.fitTransform();
		this.fitting = false;
		if (step.zoom && fit) {
			this.apply(zoomAt(panned, this.localPoint(step.zoom.center), boundedScale(panned.scale * step.zoom.ratio, fit.scale)));
		} else {
			this.apply(panned);
		}
	}

	private localPoint(point: Point): Point {
		const box = this.viewport.getBoundingClientRect();
		return { x: point.x - box.left, y: point.y - box.top };
	}

	private apply(transform: Transform): void {
		this.transform = transform;
		if (this.size) {
			this.stage.style.width = `${this.size.width * transform.scale}px`;
			this.stage.style.height = `${this.size.height * transform.scale}px`;
		}
		this.stage.style.transform = `translate(${transform.x}px, ${transform.y}px)`;
		this.search.setScale(transform.scale);
	}
}
