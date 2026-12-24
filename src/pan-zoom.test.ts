import { describe, expect, it } from "vitest";
import { boundedScale, centerOnRect, fitDiagram, pan, similarDiagramSize, zoomAt, tapZoom } from "./pan-zoom";

it("keeps the diagram point below the cursor fixed when zooming", () => {
	const transform = { x: 10, y: -10, scale: 0.5 };
	const cursor = { x: 160, y: 80 };
	const zoomed = zoomAt(transform, cursor, 2);
	expect(zoomed).toEqual({ x: -440, y: -280, scale: 2 });
	expect(zoomAt(zoomed, cursor, transform.scale)).toEqual(transform);
});

it("pans in viewport pixels regardless of zoom", () => {
	expect(pan({ x: 10, y: 20, scale: 4 }, { x: 25, y: -30 }))
		.toEqual({ x: 35, y: -10, scale: 4 });
});

it("fits and centers a wide diagram with padding", () => {
	const fit = fitDiagram({ width: 848, height: 600 }, { width: 8000, height: 2300 });
	expect(fit).toEqual({ x: 24, y: 185, scale: 0.1 });
});

it("centers small diagrams at actual size", () => {
	expect(fitDiagram({ width: 400, height: 300 }, { width: 100, height: 50 }))
		.toEqual({ x: 150, y: 125, scale: 1 });
});

it("lets a very large diagram zoom out to its fit scale", () => {
	expect(boundedScale(0.001, 0.025)).toBe(0.025);
	expect(boundedScale(0.001, 0.4)).toBe(0.05);
	expect(boundedScale(30, 0.4)).toBe(16);
});

it("keeps the existing position when both SVG dimensions change by at most ten percent", () => {
	const previous = { width: 100, height: 200 };
	expect(similarDiagramSize(previous, { width: 110, height: 180 })).toBe(true);
	expect(similarDiagramSize(previous, { width: 111, height: 200 })).toBe(false);
	expect(similarDiagramSize(previous, { width: 100, height: 179 })).toBe(false);
});

it("centers a small label and zooms to a readable size", () => {
	const target = centerOnRect({ width: 800, height: 600 }, { x: 1000, y: 500, width: 80, height: 8 }, { x: 0, y: 0, scale: 0.01 }, 0.01);
	expect(target.scale).toBe(2);
	expect(target.x + (1000 + 40) * target.scale).toBeCloseTo(400);
	expect(target.y + (500 + 4) * target.scale).toBeCloseTo(300);
});

it("never zooms out when already closer than the readable size", () => {
	expect(centerOnRect({ width: 800, height: 600 }, { x: 0, y: 0, width: 80, height: 8 }, { x: 0, y: 0, scale: 5 }, 0.01).scale).toBe(5);
});

it("keeps a long label inside the viewport and caps the zoom", () => {
	expect(centerOnRect({ width: 800, height: 600 }, { x: 0, y: 0, width: 1440, height: 8 }, { x: 0, y: 0, scale: 0.01 }, 0.01).scale).toBe(0.5);
	expect(centerOnRect({ width: 800, height: 600 }, { x: 0, y: 0, width: 1, height: 0.1 }, { x: 0, y: 0, scale: 1 }, 0.01).scale).toBe(16);
});

describe("tapZoom", () => {
	const fit = { x: 20, y: 40, scale: 0.5 };

	it("doubles the scale of a fitted diagram and keeps the tapped point in place", () => {
		const zoomed = tapZoom(fit, { x: 100, y: 200 }, fit);
		expect(zoomed).toEqual({ x: -60, y: -120, scale: 1 });
		expect((100 - zoomed.x) / zoomed.scale).toBe((100 - fit.x) / fit.scale);
		expect((200 - zoomed.y) / zoomed.scale).toBe((200 - fit.y) / fit.scale);
	});

	it("zooms a diagram that was panned at the fitted scale, around the tapped point", () => {
		const panned = { x: 300, y: -90, scale: 0.5 };
		expect(tapZoom(panned, { x: 100, y: 200 }, fit)).toEqual({ x: 500, y: -380, scale: 1 });
	});

	it("tolerates a small difference from the fitted scale", () => {
		expect(tapZoom({ x: 20, y: 40, scale: 0.502 }, { x: 0, y: 0 }, fit).scale).toBe(1.004);
	});

	it("fits again from the zoomed view", () => {
		expect(tapZoom(tapZoom(fit, { x: 100, y: 200 }, fit), { x: 10, y: 10 }, fit)).toBe(fit);
	});

	it("fits a diagram at any other scale", () => {
		expect(tapZoom({ x: 20, y: 40, scale: 0.3 }, { x: 0, y: 0 }, fit)).toBe(fit);
		expect(tapZoom({ x: 20, y: 40, scale: 0.6 }, { x: 0, y: 0 }, fit)).toBe(fit);
	});

	it("stays within the zoom limits", () => {
		const large = { x: 0, y: 0, scale: 10 };
		expect(tapZoom(large, { x: 0, y: 0 }, large).scale).toBe(16);
	});
});
