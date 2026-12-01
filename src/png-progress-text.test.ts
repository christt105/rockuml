import { expect, it } from "vitest";
import { pngProgressText } from "./png-progress-text";

it("shows a percentage once progress starts", () => {
	expect(pngProgressText(0)).toBe("Preparing PNG…");
	expect(pngProgressText(0.456)).toBe("Preparing PNG… 45%");
	expect(pngProgressText(1)).toBe("Preparing PNG… 100%");
});
