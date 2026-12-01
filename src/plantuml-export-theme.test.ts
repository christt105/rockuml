import { describe, expect, it } from "vitest";
import { darkPlantUmlSource, isDarkExport, plantUmlDarkTheme } from "./plantuml-export-theme";

const theme = `!theme ${plantUmlDarkTheme}`;

describe("isDarkExport", () => {
	it.each([
		["dark", false, true],
		["dark", true, true],
		["light", true, false],
		["light", false, false],
		["note", true, true],
		["note", false, false],
	] as const)("resolves %s with a dark note %s to %s", (setting, noteIsDark, expected) => {
		expect(isDarkExport(setting, noteIsDark)).toBe(expected);
	});
});

describe("darkPlantUmlSource", () => {
	it("injects the theme after @startuml", () => {
		expect(darkPlantUmlSource("@startuml\nA -> B\n@enduml")).toBe(`@startuml\n${theme}\nA -> B\n@enduml`);
	});

	it("keeps the options of the start line and indentation", () => {
		expect(darkPlantUmlSource("  @startuml (id=one)\nA -> B\n@enduml")).toBe(`  @startuml (id=one)\n${theme}\nA -> B\n@enduml`);
	});

	it("preserves CRLF line endings", () => {
		expect(darkPlantUmlSource("@startuml\r\nA -> B\r\n@enduml")).toBe(`@startuml\r\n${theme}\r\nA -> B\r\n@enduml`);
	});

	it("injects after every diagram start", () => {
		expect(darkPlantUmlSource("@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml")).toBe(
			`@startuml\n${theme}\nA -> B\n@enduml\n@startuml\n${theme}\nC -> D\n@enduml`,
		);
	});

	it("handles other diagram kinds", () => {
		expect(darkPlantUmlSource("@startmindmap\n* a\n@endmindmap")).toBe(`@startmindmap\n${theme}\n* a\n@endmindmap`);
	});

	it("prepends the theme to a source without a start line", () => {
		expect(darkPlantUmlSource("A -> B")).toBe(`${theme}\nA -> B`);
	});

	it("handles a start line without a trailing newline", () => {
		expect(darkPlantUmlSource("@startuml")).toBe(`@startuml\n${theme}`);
	});

	it("keeps a theme the diagram declares", () => {
		const source = "@startuml\n!theme plain\nA -> B\n@enduml";
		expect(darkPlantUmlSource(source)).toBe(source);
		expect(darkPlantUmlSource("  !THEME sketchy from https://example.test\nA -> B")).toBe("  !THEME sketchy from https://example.test\nA -> B");
	});

	it("ignores a commented theme", () => {
		expect(darkPlantUmlSource("@startuml\n' !theme plain\nA -> B\n@enduml")).toBe(`@startuml\n${theme}\n' !theme plain\nA -> B\n@enduml`);
	});

});
