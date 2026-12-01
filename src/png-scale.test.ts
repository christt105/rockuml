import { expect, it } from "vitest";
import { allowedPngScales, pngFitsBudget, pngPixelBudget, pngScaleLabel, pngScales, pngSize, pngTooLargeMessage } from "./png-scale";

it.each(pngScales)("scales fractional SVG dimensions at %sx without clipping", scale => {
	expect(pngSize({ width: 20.1, height: 10.25 }, scale)).toEqual({
		width: 20 * scale + 1,
		height: 10 * scale + Math.ceil(scale / 4),
	});
});

const huge = { width: 69672, height: 3525 };

it("allows only the scales whose output fits the pixel budget", () => {
	expect(allowedPngScales({ width: 14419, height: 4193 })).toEqual([2, 4]);
	expect(allowedPngScales(huge)).toEqual([2]);
	expect(allowedPngScales({ width: 100, height: 100 })).toEqual([2, 4, 8]);
});

it("accepts a size exactly at the budget and rejects one pixel more", () => {
	expect(pngFitsBudget({ width: pngPixelBudget, height: 1 })).toBe(true);
	expect(pngFitsBudget({ width: pngPixelBudget + 1, height: 1 })).toBe(false);
});

it("labels scales over the budget with the resulting size", () => {
	expect(pngScaleLabel(huge, 4)).toBe("Export PNG at 4× (278688 × 14100 px, too large)");
	expect(pngScaleLabel({ width: 100, height: 100 }, 2)).toBe("Export PNG at 2×");
});

it("explains the limit and the alternatives when a PNG is too large", () => {
	const message = pngTooLargeMessage(pngSize(huge, 4));
	expect(message).toContain("278688 × 14100 px");
	expect(message).toContain("1000 megapixels");
	expect(message).toContain("lower scale");
	expect(message).toContain("SVG");
});
