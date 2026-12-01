import type { PlantUmlError } from "./plantuml-error";

export const plainSyntaxError = "The diagram contains a syntax error.";

/**
 * Describes a syntax error for the status line. `ownPath` is the file or note being shown and
 * `ownLine` converts a line of its own text to the line the user sees, or undefined when unknown.
 */
export function plantUmlErrorText(error: PlantUmlError | undefined, ownPath: string, ownLine: (line: number) => number | undefined): string {
	if (!error) {
		return plainSyntaxError;
	}
	const { message, location } = error;
	let where = "";
	if (location) {
		if (location.path === undefined || location.path === ownPath) {
			const line = ownLine(location.line);
			where = line === undefined ? "" : ` at line ${line}`;
		} else {
			where = ` at ${location.path}:${location.line}`;
		}
	}
	return `Syntax error${where}${message ? `: ${message}` : "."}`;
}
