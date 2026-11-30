export type DiagramLanguage = "mermaid" | "plantuml";

export interface Diagram {
	language: DiagramLanguage;
	source: string;
	sourcePath?: string;
	noteName: string;
	number: number;
}
