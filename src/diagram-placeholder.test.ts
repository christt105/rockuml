import { expect, it } from "vitest";
import { placeholderStyle } from "./diagram-placeholder";

it("keeps the width and aspect ratio of the diagram", () => {
	expect(placeholderStyle({ width: 145, height: 168 })).toEqual({ width: "145px", "aspect-ratio": "145 / 168" });
});
