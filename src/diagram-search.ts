import { Component } from "obsidian";
import type { Rect } from "./rect";
import { SearchBar } from "./search-bar";
import { findMatches, nextIndex, resultLabel } from "./search-match";
import type { TextMatch } from "./search-match";
import { measure, textSources } from "./search-text";

export interface SearchSurface {
	svg(): SVGSVGElement | undefined;
	stage(): HTMLElement;
	scale(): number;
	focus(rect: Rect): void;
	restoreFocus(): void;
}

export class DiagramSearch extends Component {
	private readonly bar: SearchBar;
	private layer?: HTMLElement;
	private matches: TextMatch[] = [];
	private boxes: HTMLElement[] = [];
	private current = -1;
	private scale = 1;

	constructor(viewport: HTMLElement, private readonly surface: SearchSurface) {
		super();
		this.bar = this.addChild(new SearchBar(viewport, {
			query: () => this.search(true),
			step: step => this.step(step),
			close: () => this.close(),
		}));
	}

	open(): void {
		this.bar.open();
		this.search(false);
	}

	close(): void {
		if (!this.bar.isOpen) {
			return;
		}
		this.clear();
		this.bar.hide();
		this.surface.restoreFocus();
	}

	get isOpen(): boolean {
		return this.bar.isOpen;
	}

	refresh(): void {
		this.layer = undefined;
		this.boxes = [];
		if (this.bar.isOpen) {
			this.search(false);
		}
	}

	/** Scales the highlight layer to match the diagram, which is drawn at its zoomed size. */
	setScale(scale: number): void {
		this.scale = scale;
		this.layer?.setCssProps({ "--scale": `${scale}`, "--inverse-scale": `${1 / scale}` });
	}

	step(step: 1 | -1): void {
		if (this.matches.length === 0) {
			return;
		}
		this.select(nextIndex(this.current, this.matches.length, step), true);
	}

	private search(navigate: boolean): void {
		const query = this.bar.query;
		const svg = this.surface.svg();
		const stage = this.surface.stage();
		const previous = this.current;
		this.clear();
		if (!svg || query.trim() === "") {
			this.bar.setCount("");
			return;
		}
		this.matches = findMatches(measure(textSources(svg), stage.getBoundingClientRect(), this.surface.scale()), query);
		this.layer = stage.createDiv("rockuml-search-layer");
		this.setScale(this.scale);
		const layer = this.layer;
		this.boxes = this.matches.map(match => {
			const box = layer.createDiv({ cls: "rockuml-search-hit", attr: { "aria-hidden": "true" } });
			box.setCssProps({
				"--hit-x": `${match.rect.x + match.rect.width / 2}px`,
				"--hit-y": `${match.rect.y + match.rect.height / 2}px`,
				"--hit-w": `${match.rect.width}px`,
				"--hit-h": `${match.rect.height}px`,
			});
			return box;
		});
		const index = navigate || previous < 0 ? 0 : Math.min(previous, this.matches.length - 1);
		this.select(this.matches.length === 0 ? -1 : index, navigate);
	}

	private select(index: number, focus: boolean): void {
		this.boxes[this.current]?.removeClass("is-current");
		this.current = index;
		this.bar.setCount(resultLabel(index, this.matches.length, this.bar.query));
		const match = this.matches[index];
		if (match) {
			this.boxes[index]?.addClass("is-current");
			if (focus) {
				this.surface.focus(match.rect);
			}
		}
	}

	private clear(): void {
		this.layer?.remove();
		this.layer = undefined;
		this.matches = [];
		this.boxes = [];
		this.current = -1;
	}
}
