import { expect, it } from "vitest";
import { plantUmlFileDiagrams } from "./plantuml-diagrams";

it("finds separate diagrams in a file with CRLF line endings", () => {
	const first = "@startuml first\r\nA -> B\r\n@enduml";
	const second = "  @startuml(id=second)\r\nC -> D\r\n  @enduml";
	expect(plantUmlFileDiagrams(`' File header\r\n${first}\r\n\r\n${second}\r\n`))
		.toEqual({ diagrams: [first, second], starts: [1, 5], wrapped: false });
});

it("wraps an unmarked source and leaves an unfinished marked source for the renderer", () => {
	expect(plantUmlFileDiagrams("class Example")).toEqual({
		diagrams: ["@startuml\nclass Example\n@enduml"], starts: [-1], wrapped: true,
	});
	expect(plantUmlFileDiagrams("@startuml\nclass Example")).toEqual({
		diagrams: ["@startuml\nclass Example"], starts: [0], wrapped: false,
	});
});
