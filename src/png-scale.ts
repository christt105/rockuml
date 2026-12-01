import type { Size } from "./size";

export const pngScales = [2, 4, 8] as const;
export type PngScale = typeof pngScales[number];

export function pngSize(diagram: Size, scale: PngScale): Size {
	return {
		width: Math.ceil(diagram.width * scale),
		height: Math.ceil(diagram.height * scale),
	};
}

/** Largest PNG, in output pixels, that RockUML will rasterize. */
export const pngPixelBudget = 1_000_000_000;

export function pngFitsBudget(size: Size): boolean {
	return size.width * size.height <= pngPixelBudget;
}

export function allowedPngScales(diagram: Size): PngScale[] {
	return pngScales.filter(scale => pngFitsBudget(pngSize(diagram, scale)));
}

export function pngSizeText(size: Size): string {
	return `${size.width} × ${size.height} px`;
}

export function pngScaleLabel(diagram: Size, scale: PngScale): string {
	const size = pngSize(diagram, scale);
	return pngFitsBudget(size)
		? `Export PNG at ${scale}×`
		: `Export PNG at ${scale}× (${pngSizeText(size)}, too large)`;
}

export function pngTooLargeMessage(size: Size): string {
	const megapixels = Math.round(pngPixelBudget / 1_000_000);
	return `A ${pngSizeText(size)} PNG is too large to export (limit ${megapixels} megapixels). Choose a lower scale or export SVG.`;
}
