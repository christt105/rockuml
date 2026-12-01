import { plantUmlDiagrams, plantUmlFileDiagrams } from "./plantuml-diagrams";

export interface PlantUmlEmbedTarget {
	path: string;
	subpath: string;
}

export type PlantUmlSelection = { source: string; number: number; start: number } | { error: string };

/**
 * Splits an embed `src` such as `folder/x.puml#2` into the link path and the subpath.
 * Returns undefined when the path does not end in one of the given extensions.
 */
export function parsePlantUmlEmbed(src: string, extensions: readonly string[]): PlantUmlEmbedTarget | undefined {
	const hash = src.indexOf("#");
	const path = (hash < 0 ? src : src.slice(0, hash)).trim();
	const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
	if (!path.includes(".") || !extensions.includes(extension)) {
		return undefined;
	}
	return { path, subpath: hash < 0 ? "" : src.slice(hash + 1).trim() };
}

/**
 * Picks a diagram from file text. An empty subpath selects the first diagram,
 * digits select by 1-based position, anything else selects by `@startuml(id=...)`.
 */
export function selectPlantUmlDiagram(text: string, subpath: string): PlantUmlSelection {
	const named = plantUmlDiagrams(text);
	const { diagrams, starts } = plantUmlFileDiagrams(text);
	if (!subpath) {
		return { source: diagrams[0], number: 1, start: starts[0] };
	}
	if (/^\d+$/.test(subpath)) {
		const number = Number(subpath);
		const source = diagrams[number - 1];
		return source === undefined
			? { error: `Diagram ${subpath} not found. The file has ${diagrams.length} ${diagrams.length === 1 ? "diagram" : "diagrams"}.` }
			: { source, number, start: starts[number - 1] };
	}
	const index = named.findIndex(diagram => diagram.id === subpath);
	return index < 0 ? { error: `No diagram with id "${subpath}" found.` } : { source: named[index].source, number: index + 1, start: named[index].line };
}
