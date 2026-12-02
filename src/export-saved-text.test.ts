import { expect, it } from "vitest";
import { exportSavedText } from "./export-saved-text";

it("names the vault path an export was saved to", () => {
	expect(exportSavedText("attachments/System design-1.svg")).toBe("Saved to attachments/System design-1.svg");
});
