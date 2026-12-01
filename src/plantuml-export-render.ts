/** Renders the current PlantUML diagram on the server after applying a source transformation. */
export type PlantUmlExportRender = (transform: (source: string) => string) => Promise<{ svg: SVGSVGElement; syntaxError?: boolean }>;
