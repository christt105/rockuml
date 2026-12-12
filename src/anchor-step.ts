export type AnchorStep = { kind: "none" } | { kind: "scroll"; by: number } | { kind: "reveal" };

/** Decides how to bring an anchored line back to `target` pixels below the top of the scroller. */
export function anchorStep(current: number | undefined, target: number): AnchorStep {
	if (current === undefined) {
		return { kind: "reveal" };
	}
	const by = Math.round(current - target);
	return Math.abs(by) <= 1 ? { kind: "none" } : { kind: "scroll", by };
}
