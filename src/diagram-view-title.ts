import type { Diagram } from "./diagram";

export function diagramViewTitle(diagram: Diagram | undefined): string {
	return diagram ? `${diagram.noteName} · ${diagram.number}` : "Diagram viewer";
}
