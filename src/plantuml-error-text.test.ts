import { expect, it } from "vitest";
import { plantUmlErrorText } from "./plantuml-error-text";

const own = (line: number) => line + 10;

it("keeps the plain message when the server sent no details", () => {
	expect(plantUmlErrorText(undefined, "note.md", own)).toBe("The diagram contains a syntax error.");
});

it("names the included file and line", () => {
	expect(plantUmlErrorText({ message: "Cannot create Vector2I because it already exists", location: { path: "Elit3D.Editor/Utils/GodotMathExtensions.puml", line: 3 } }, "include.puml", own))
		.toBe("Syntax error at Elit3D.Editor/Utils/GodotMathExtensions.puml:3: Cannot create Vector2I because it already exists");
});

it("gives only the line when the error is in the shown file", () => {
	expect(plantUmlErrorText({ message: "Bad name", location: { path: "note.md", line: 2 } }, "note.md", own)).toBe("Syntax error at line 12: Bad name");
	expect(plantUmlErrorText({ message: "Bad name", location: { line: 2 } }, "note.md", own)).toBe("Syntax error at line 12: Bad name");
});

it("omits parts that are unknown", () => {
	expect(plantUmlErrorText({ message: "Bad name", location: { path: "note.md", line: 2 } }, "note.md", () => undefined)).toBe("Syntax error: Bad name");
	expect(plantUmlErrorText({ message: "Bad name" }, "note.md", own)).toBe("Syntax error: Bad name");
	expect(plantUmlErrorText({ message: "", location: { path: "a.puml", line: 7 } }, "note.md", own)).toBe("Syntax error at a.puml:7.");
});
