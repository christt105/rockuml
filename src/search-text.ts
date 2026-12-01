import type { TextMatch } from "./search-match";
import { normalizeText } from "./search-match";

export interface TextSource {
	element: Element;
	text: string;
}

export function textSources(svg: SVGSVGElement): TextSource[] {
	const sources: TextSource[] = [];
	for (const element of Array.from(svg.querySelectorAll<Element>("text, foreignObject *"))) {
		const text = element.localName === "text" ? element.textContent : ownText(element);
		const normalized = normalizeText(text ?? "");
		if (normalized !== "") {
			sources.push({ element, text: normalized });
		}
	}
	return sources;
}

export function measure(sources: readonly TextSource[], origin: DOMRect, scale: number): TextMatch[] {
	const matches: TextMatch[] = [];
	for (const source of sources) {
		const box = source.element.getBoundingClientRect();
		if (box.width > 0 || box.height > 0) {
			matches.push({
				text: source.text,
				rect: {
					x: (box.left - origin.left) / scale,
					y: (box.top - origin.top) / scale,
					width: box.width / scale,
					height: box.height / scale,
				},
			});
		}
	}
	return matches;
}

function ownText(element: Element): string {
	let text = "";
	for (const node of Array.from(element.childNodes)) {
		if (node.nodeType === Node.TEXT_NODE) {
			text += node.textContent ?? "";
		}
	}
	return text;
}
