import type { Point } from "./point";
import type { Rect } from "./rect";
import type { Size } from "./size";
import type { Transform } from "./transform";

export function pan(transform: Transform, delta: Point): Transform {
	return { x: transform.x + delta.x, y: transform.y + delta.y, scale: transform.scale };
}

export function zoomAt(transform: Transform, point: Point, scale: number): Transform {
	const ratio = scale / transform.scale;
	return {
		x: point.x - (point.x - transform.x) * ratio,
		y: point.y - (point.y - transform.y) * ratio,
		scale,
	};
}

export function fitDiagram(viewport: Size, diagram: Size, padding = 24): Transform {
	const scale = Math.min(
		1,
		Math.max(1, viewport.width - 2 * padding) / diagram.width,
		Math.max(1, viewport.height - 2 * padding) / diagram.height,
	);
	return {
		x: (viewport.width - diagram.width * scale) / 2,
		y: (viewport.height - diagram.height * scale) / 2,
		scale,
	};
}

export function boundedScale(scale: number, fitScale: number): number {
	return Math.min(16, Math.max(Math.min(0.05, fitScale), scale));
}

export function tapZoom(current: Transform, point: Point, fit: Transform): Transform {
	const fitted = Math.abs(current.scale / fit.scale - 1) < 0.01
		&& Math.hypot(current.x - fit.x, current.y - fit.y) <= 24;
	return fitted ? zoomAt(current, point, boundedScale(current.scale * 2, fit.scale)) : fit;
}

export function similarDiagramSize(previous: Size, next: Size): boolean {
	return Math.abs(next.width - previous.width) <= previous.width * 0.1
		&& Math.abs(next.height - previous.height) <= previous.height * 0.1;
}

export function centerOnRect(viewport: Size, rect: Rect, current: Transform, fitScale: number, labelSize = 16): Transform {
	const extent = rect.height > 0 ? rect.height : rect.width;
	const readable = extent > 0 ? labelSize / extent : current.scale;
	const fitting = rect.width > 0 ? (viewport.width * 0.9) / rect.width : readable;
	const scale = boundedScale(Math.max(current.scale, Math.min(readable, fitting)), fitScale);
	return {
		x: viewport.width / 2 - (rect.x + rect.width / 2) * scale,
		y: viewport.height / 2 - (rect.y + rect.height / 2) * scale,
		scale,
	};
}
