import type { Point } from "./point";

const tapDuration = 300;
const tapSlop = 10;
const tapInterval = 300;
const tapSpread = 40;

export class DoubleTap {
	private readonly pointers = new Set<number>();
	private press?: { id: number; point: Point; time: number };
	private previous?: { point: Point; time: number };

	down(id: number, point: Point, time: number): void {
		this.pointers.add(id);
		if (this.pointers.size === 1) {
			this.press = { id, point, time };
		} else {
			this.press = undefined;
			this.previous = undefined;
		}
	}

	move(id: number, point: Point): void {
		if (this.press?.id === id && distance(this.press.point, point) > tapSlop) {
			this.press = undefined;
			this.previous = undefined;
		}
	}

	up(id: number, point: Point, time: number): Point | undefined {
		this.move(id, point);
		this.pointers.delete(id);
		const press = this.press;
		if (press?.id !== id) {
			return undefined;
		}
		this.press = undefined;
		const previous = this.previous;
		this.previous = undefined;
		if (time - press.time > tapDuration) {
			return undefined;
		}
		if (previous && press.time - previous.time <= tapInterval && distance(previous.point, point) <= tapSpread) {
			return point;
		}
		this.previous = { point, time };
		return undefined;
	}

	cancel(id: number): void {
		if (this.pointers.delete(id)) {
			this.press = undefined;
			this.previous = undefined;
		}
	}
}

function distance(a: Point, b: Point): number {
	return Math.hypot(a.x - b.x, a.y - b.y);
}
