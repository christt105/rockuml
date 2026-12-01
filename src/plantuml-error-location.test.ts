import { expect, it } from "vitest";
import { locatePlantUmlError } from "./plantuml-error-location";

const origins = [1, 2, 3, 4, 5].map(line => ({ path: "a.puml", line }));

it("treats the server line as a 0-based index into text that has its own @startuml", () => {
	const text = "@startuml\nclass A\nclass B\nbad bad bad\n@enduml";
	expect(locatePlantUmlError(text, 3, origins)).toEqual({ path: "a.puml", line: 4 });
});

it("counts lines before the @startuml marker", () => {
	const text = "\n\n@startuml\nclass A\nbad bad bad\n@enduml";
	expect(locatePlantUmlError(text, 4, origins)).toEqual({ path: "a.puml", line: 5 });
});

it("treats the line as 1-based when the server wraps the text in its own @startuml", () => {
	const text = "class A\nclass B\nA --> Foo\nstruct Foo";
	expect(locatePlantUmlError(text, 4, origins)).toEqual({ path: "a.puml", line: 4 });
});

it("returns a location without a path when there is no line map", () => {
	expect(locatePlantUmlError("@startuml\nbad\n@enduml", 1, undefined)).toEqual({ line: 2 });
});

it("gives no location for a line outside the text", () => {
	expect(locatePlantUmlError("@startuml\nbad\n@enduml", 40, origins)).toBeUndefined();
	expect(locatePlantUmlError("bad", 0, origins)).toBeUndefined();
});
