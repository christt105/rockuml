import { describe, expect, it } from "vitest";
import { PointerGestures } from "./pointer-gestures";

describe("PointerGestures", () => {
	it("pans by the movement of a single pointer", () => {
		const gestures = new PointerGestures();
		gestures.start(1, { x: 10, y: 10 });
		expect(gestures.move(1, { x: 25, y: 4 })).toEqual({ pan: { x: 15, y: -6 } });
		expect(gestures.move(1, { x: 25, y: 4 })).toEqual({ pan: { x: 0, y: 0 } });
	});

	it("ignores movement of unknown pointers", () => {
		const gestures = new PointerGestures();
		expect(gestures.move(7, { x: 1, y: 1 })).toBeUndefined();
	});

	it("zooms around the midpoint when two pointers spread apart", () => {
		const gestures = new PointerGestures();
		gestures.start(1, { x: 90, y: 100 });
		gestures.start(2, { x: 110, y: 100 });
		expect(gestures.move(2, { x: 130, y: 100 })).toEqual({
			pan: { x: 10, y: 0 },
			zoom: { center: { x: 110, y: 100 }, ratio: 2 },
		});
	});

	it("zooms out when the pointers move closer and pans with the shared movement", () => {
		const gestures = new PointerGestures();
		gestures.start(1, { x: 0, y: 0 });
		gestures.start(2, { x: 100, y: 0 });
		gestures.move(1, { x: 50, y: 0 });
		expect(gestures.move(2, { x: 150, y: 20 })).toEqual({
			pan: { x: 25, y: 10 },
			zoom: { center: { x: 100, y: 10 }, ratio: Math.hypot(100, 20) / 50 },
		});
	});

	it("does not zoom when both pointers start at the same point", () => {
		const gestures = new PointerGestures();
		gestures.start(1, { x: 5, y: 5 });
		gestures.start(2, { x: 5, y: 5 });
		expect(gestures.move(1, { x: 15, y: 5 })).toEqual({ pan: { x: 5, y: 0 } });
	});

	it("keeps panning with the remaining pointer after a pinch ends", () => {
		const gestures = new PointerGestures();
		gestures.start(1, { x: 0, y: 0 });
		gestures.start(2, { x: 100, y: 0 });
		gestures.end(1);
		expect(gestures.move(2, { x: 110, y: 5 })).toEqual({ pan: { x: 10, y: 5 } });
	});

	it("tracks at most two pointers", () => {
		const gestures = new PointerGestures();
		expect(gestures.start(1, { x: 0, y: 0 })).toBe(true);
		expect(gestures.start(1, { x: 0, y: 0 })).toBe(false);
		expect(gestures.start(2, { x: 1, y: 1 })).toBe(true);
		expect(gestures.start(3, { x: 2, y: 2 })).toBe(false);
		expect(gestures.has(3)).toBe(false);
	});

	it("is inactive once every pointer has ended", () => {
		const gestures = new PointerGestures();
		gestures.start(1, { x: 0, y: 0 });
		expect(gestures.active).toBe(true);
		gestures.end(1);
		expect(gestures.active).toBe(false);
	});
});
