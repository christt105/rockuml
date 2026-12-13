import { expect, it } from "vitest";
import { anchorStep } from "./anchor-step";

it("reveals a line that is not drawn", () => {
	expect(anchorStep(undefined, 150)).toEqual({ kind: "reveal" });
});

it("scrolls by the distance to the target offset", () => {
	expect(anchorStep(410.4, 150)).toEqual({ kind: "scroll", by: 260 });
	expect(anchorStep(-300, -120)).toEqual({ kind: "scroll", by: -180 });
});

it("leaves a line within a pixel of its offset alone", () => {
	expect(anchorStep(150.8, 150)).toEqual({ kind: "none" });
	expect(anchorStep(149, 150)).toEqual({ kind: "none" });
});
