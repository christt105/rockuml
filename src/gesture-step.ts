import type { Point } from "./point";

export interface GestureStep {
	pan: Point;
	zoom?: { center: Point; ratio: number };
}
