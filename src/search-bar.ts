import { Component, setIcon } from "obsidian";
import { createControlGroup } from "./control-group";

export interface SearchBarEvents {
	query(query: string): void;
	step(step: 1 | -1): void;
	close(): void;
}

export class SearchBar extends Component {
	private readonly element: HTMLElement;
	private readonly input: HTMLInputElement;
	private readonly count: HTMLElement;

	constructor(parent: HTMLElement, private readonly events: SearchBarEvents) {
		super();
		this.element = createControlGroup(parent, "rockuml-search", "Search diagram");
		this.element.hidden = true;
		this.input = this.element.createEl("input", { cls: "rockuml-search-input", attr: { type: "search", placeholder: "Find in diagram", "aria-label": "Search diagram text", spellcheck: "false" } });
		this.count = this.element.createSpan({ cls: "rockuml-search-count", attr: { role: "status" } });
		const button = (label: string, icon: string, action: () => void) => {
			const control = this.element.createEl("button", { attr: { type: "button", title: label, "aria-label": label } });
			setIcon(control, icon);
			this.registerDomEvent(control, "click", action);
		};
		button("Previous match", "chevron-up", () => this.events.step(-1));
		button("Next match", "chevron-down", () => this.events.step(1));
		button("Close search", "x", () => this.events.close());

		this.registerDomEvent(this.input, "input", () => this.events.query(this.input.value));
		this.registerDomEvent(this.input, "keydown", event => {
			if (event.key === "Enter") {
				event.preventDefault();
				this.events.step(event.shiftKey ? -1 : 1);
			}
		});
		this.registerDomEvent(this.element, "pointerdown", event => event.stopPropagation());
		this.registerDomEvent(this.element, "wheel", event => event.stopPropagation());
	}

	get isOpen(): boolean {
		return !this.element.hidden;
	}

	get query(): string {
		return this.input.value;
	}

	open(): void {
		this.element.hidden = false;
		this.input.focus();
		this.input.select();
	}

	hide(): void {
		this.element.hidden = true;
		this.input.value = "";
		this.count.setText("");
	}

	setCount(text: string): void {
		this.count.setText(text);
	}
}
