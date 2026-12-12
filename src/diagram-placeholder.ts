import type { Size } from "./size";

export function placeholderStyle({ width, height }: Size): Record<string, string> {
	return { width: `${width}px`, "aspect-ratio": `${width} / ${height}` };
}

export function diagramPlaceholder(parent: HTMLElement, size: Size): HTMLElement {
	const placeholder = parent.createDiv("rockuml-placeholder");
	placeholder.setCssProps(placeholderStyle(size));
	return placeholder;
}
