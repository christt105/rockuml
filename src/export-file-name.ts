import type { PngScale } from "./png-scale";

function exportBaseName(noteName: string, diagramNumber: number | undefined): string {
	const name = noteName.replace(/[<>:"/\\|?*]/g, "_").replace(/[ .]+$/, "");
	const base = name || "diagram";
	return diagramNumber === undefined ? base : `${base}-${diagramNumber}`;
}

export function svgExportFileName(noteName: string, diagramNumber: number | undefined): string {
	return `${exportBaseName(noteName, diagramNumber)}.svg`;
}

export function pngExportFileName(noteName: string, diagramNumber: number | undefined, scale: PngScale): string {
	return `${exportBaseName(noteName, diagramNumber)}@${scale}x.png`;
}
