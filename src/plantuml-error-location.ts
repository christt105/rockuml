import type { SourceLocation } from "./source-location";

/**
 * Maps the `X-PlantUML-Diagram-Error-Line` header, a 0-based index into the text with its `@startuml`
 * line (which the server adds when the text has none), to the line of the file it came from.
 */
export function locatePlantUmlError(text: string, serverLine: number, origins: SourceLocation[] | undefined): SourceLocation | undefined {
	const line = /^[\t ]*@startuml\b/im.test(text) ? serverLine + 1 : serverLine;
	if (!origins) {
		return { line };
	}
	return origins[line - 1];
}
