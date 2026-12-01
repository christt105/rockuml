import type { Rect } from "./rect";

export interface TextMatch {
	text: string;
	rect: Rect;
}

export function normalizeText(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

export function matchesQuery(text: string, query: string): boolean {
	const needle = normalizeText(query).toLocaleLowerCase();
	return needle !== "" && normalizeText(text).toLocaleLowerCase().includes(needle);
}

export function findMatches<T extends TextMatch>(items: readonly T[], query: string): T[] {
	return items.filter(item => matchesQuery(item.text, query)).sort(comparePosition);
}

export function nextIndex(current: number, count: number, step: 1 | -1): number {
	return count === 0 ? -1 : (((current + step) % count) + count) % count;
}

export function resultLabel(index: number, count: number, query: string): string {
	if (query.trim() === "") {
		return "";
	}
	return count === 0 ? "No results" : `${index + 1} of ${count}`;
}

function comparePosition(a: TextMatch, b: TextMatch): number {
	return a.rect.y - b.rect.y || a.rect.x - b.rect.x;
}
