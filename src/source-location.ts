/** A 1-based line in a vault file. `path` is absent when the origin is unknown. */
export interface SourceLocation {
	path?: string;
	line: number;
}
