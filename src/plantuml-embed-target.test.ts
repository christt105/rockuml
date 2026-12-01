import { expect, it } from "vitest";
import { parsePlantUmlEmbed, selectPlantUmlDiagram } from "./plantuml-embed-target";

const extensions = ["puml", "pu"];
const file = "@startuml(id=first)\nA -> B\n@enduml\n@startuml(id=second)\nC -> D\n@enduml\n";

it("parses the path and subpath of an embed", () => {
	expect(parsePlantUmlEmbed("a/x.puml", extensions)).toEqual({ path: "a/x.puml", subpath: "" });
	expect(parsePlantUmlEmbed("x.PU#2", extensions)).toEqual({ path: "x.PU", subpath: "2" });
	expect(parsePlantUmlEmbed("x.puml#my id", extensions)).toEqual({ path: "x.puml", subpath: "my id" });
});

it("ignores other files", () => {
	expect(parsePlantUmlEmbed("note.md#2", extensions)).toBeUndefined();
	expect(parsePlantUmlEmbed("puml", extensions)).toBeUndefined();
	expect(parsePlantUmlEmbed("x.puml.png", extensions)).toBeUndefined();
});

it("selects the first diagram by default", () => {
	expect(selectPlantUmlDiagram(file, "")).toEqual({ source: "@startuml(id=first)\nA -> B\n@enduml", number: 1, start: 0 });
});

it("selects by position and by id", () => {
	expect(selectPlantUmlDiagram(file, "2")).toMatchObject({ number: 2, start: 3, source: expect.stringContaining("C -> D") as string });
	expect(selectPlantUmlDiagram(file, "second")).toMatchObject({ number: 2, start: 3 });
});

it("reports a missing diagram", () => {
	expect(selectPlantUmlDiagram(file, "3")).toEqual({ error: "Diagram 3 not found. The file has 2 diagrams." });
	expect(selectPlantUmlDiagram(file, "0")).toHaveProperty("error");
	expect(selectPlantUmlDiagram(file, "nope")).toEqual({ error: 'No diagram with id "nope" found.' });
});

it("wraps a file without @startuml", () => {
	expect(selectPlantUmlDiagram("A -> B", "")).toEqual({ source: "@startuml\nA -> B\n@enduml", number: 1, start: -1 });
	expect(selectPlantUmlDiagram("A -> B", "2")).toHaveProperty("error");
});
