import { describe, expect, it } from "vitest";
import { DoubleTap } from "./double-tap";
import type { Point } from "./point";

function tap(taps: DoubleTap, point: Point, time: number, id = 1): Point | undefined {
	taps.down(id, point, time);
	return taps.up(id, point, time + 50);
}

describe("DoubleTap", () => {
	it("reports the point of the second of two quick, close taps", () => {
		const taps = new DoubleTap();
		expect(tap(taps, { x: 100, y: 100 }, 0)).toBeUndefined();
		expect(tap(taps, { x: 120, y: 110 }, 200, 2)).toEqual({ x: 120, y: 110 });
	});

	it("starts over after a double tap", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		tap(taps, { x: 0, y: 0 }, 100);
		expect(tap(taps, { x: 0, y: 0 }, 200)).toBeUndefined();
		expect(tap(taps, { x: 0, y: 0 }, 300)).toEqual({ x: 0, y: 0 });
	});

	it("ignores taps far apart in time", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		expect(tap(taps, { x: 0, y: 0 }, 351)).toBeUndefined();
		expect(tap(taps, { x: 0, y: 0 }, 500)).toEqual({ x: 0, y: 0 });
	});

	it("ignores taps far apart in place", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		expect(tap(taps, { x: 41, y: 0 }, 100)).toBeUndefined();
	});

	it("ignores a press held too long", () => {
		const taps = new DoubleTap();
		taps.down(1, { x: 0, y: 0 }, 0);
		expect(taps.up(1, { x: 0, y: 0 }, 301)).toBeUndefined();
		expect(tap(taps, { x: 0, y: 0 }, 350)).toBeUndefined();
	});

	it("ignores drags, even ones that return to where they started", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		taps.down(1, { x: 0, y: 0 }, 100);
		taps.move(1, { x: 30, y: 0 });
		expect(taps.up(1, { x: 0, y: 0 }, 150)).toBeUndefined();
		expect(tap(taps, { x: 0, y: 0 }, 200)).toBeUndefined();
	});

	it("tolerates the jitter of a finger", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		taps.down(1, { x: 0, y: 0 }, 100);
		taps.move(1, { x: 6, y: 6 });
		expect(taps.up(1, { x: 6, y: 6 }, 150)).toEqual({ x: 6, y: 6 });
	});

	it("ignores pinches and forgets the tap before them", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		taps.down(1, { x: 0, y: 0 }, 100);
		taps.down(2, { x: 20, y: 0 }, 110);
		expect(taps.up(2, { x: 20, y: 0 }, 150)).toBeUndefined();
		expect(taps.up(1, { x: 0, y: 0 }, 160)).toBeUndefined();
		expect(tap(taps, { x: 0, y: 0 }, 200)).toBeUndefined();
	});

	it("forgets the previous tap when a pointer is cancelled", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		taps.down(1, { x: 0, y: 0 }, 100);
		taps.cancel(1);
		expect(tap(taps, { x: 0, y: 0 }, 150)).toBeUndefined();
	});

	it("keeps the tap when capture is released after a finished tap", () => {
		const taps = new DoubleTap();
		tap(taps, { x: 0, y: 0 }, 0);
		taps.cancel(1);
		expect(tap(taps, { x: 0, y: 0 }, 100)).toEqual({ x: 0, y: 0 });
	});
});
