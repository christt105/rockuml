import type { GestureStep } from "./gesture-step";
import type { Point } from "./point";

export class PointerGestures {
	private readonly pointers = new Map<number, Point>();

	get active(): boolean {
		return this.pointers.size > 0;
	}

	has(id: number): boolean {
		return this.pointers.has(id);
	}

	start(id: number, point: Point): boolean {
		if (this.pointers.has(id) || this.pointers.size >= 2) {
			return false;
		}
		this.pointers.set(id, point);
		return true;
	}

	move(id: number, point: Point): GestureStep | undefined {
		const previous = this.pointers.get(id);
		if (!previous) {
			return undefined;
		}
		const before = [...this.pointers.values()];
		this.pointers.set(id, point);
		const after = [...this.pointers.values()];
		if (after.length === 1) {
			return { pan: { x: point.x - previous.x, y: point.y - previous.y } };
		}
		const from = midpoint(before[0], before[1]);
		const center = midpoint(after[0], after[1]);
		const pan = { x: center.x - from.x, y: center.y - from.y };
		const spread = distance(before[0], before[1]);
		return spread > 0 ? { pan, zoom: { center, ratio: distance(after[0], after[1]) / spread } } : { pan };
	}

	end(id: number): void {
		this.pointers.delete(id);
	}
}

function midpoint(a: Point, b: Point): Point {
	return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distance(a: Point, b: Point): number {
	return Math.hypot(a.x - b.x, a.y - b.y);
}
