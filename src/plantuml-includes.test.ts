import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { expandPlantUmlIncludes, expandPlantUmlIncludesWithOrigins } from "./plantuml-includes";

const sourcePath = "design/diagrams/architecture.puml";
const library = "design/diagrams/library.puml";
const first = "@startuml\nclass First\n@enduml";
const second = "@startuml(id=second)\nclass Second\n@enduml";
const readFiles = (files: Record<string, string>) => vi.fn((path: string) => Promise.resolve(files[path]));

it("expands the puml-gen include.puml fixture into a single class diagram", async () => {
	const fixture = (name: string) => readFileSync(new URL(`./fixtures/puml-gen/${name}`, import.meta.url), "utf8");
	const read = readFiles({
		"generated/classes/Order.puml": fixture("classes/Order.puml"),
		"generated/classes/Customer.puml": fixture("classes/Customer.puml"),
	});
	const expanded = await expandPlantUmlIncludes(fixture("include.puml"), "generated/include.puml", read);
	expect(expanded).toBe([
		"@startuml",
		"class Order {",
		"  +Id : int",
		"  +Customer : Customer",
		"}",
		"Order --> Customer",
		"class Customer {",
		"  +Name : string",
		"}",
		"@enduml",
		"",
	].join("\n"));
	expect(read.mock.calls).toEqual([["generated/classes/Order.puml"], ["generated/classes/Customer.puml"]]);
});

it("resolves nested paths relative to their own file including parent directories", async () => {
	const read = readFiles({
		"design/shared/with spaces.iuml": "class Outer\n!include ./nested/inner.iuml",
		"design/shared/nested/inner.iuml": "class Inner\n!include ../common.iuml",
		"design/shared/common.iuml": "class Common",
	});
	const source = '@startuml\r\n!include "../shared/with spaces.iuml"\r\n@enduml';
	await expect(expandPlantUmlIncludes(source, sourcePath, read)).resolves.toBe(
		"@startuml\r\nclass Outer\nclass Inner\nclass Common\n@enduml",
	);
});

it.each([["", "First"], ["!0", "First"], ["!1", "Second"], ["!second", "Second"]])(
	"selects the diagram for selector %j", async (selector, name) => {
		const read = readFiles({ [library]: `\uFEFF${first}\n' between diagrams\n${second}` });
		await expect(expandPlantUmlIncludes(`!include library.puml${selector}`, sourcePath, read)).resolves.toBe(`class ${name}`);
	},
);

it("uses the matching subparts and resolves directives inside them", async () => {
	const read = readFiles({
		[library]: `@startuml
!include ignored.iuml
!startsub BASIC
!include shared.iuml
!endsub
!startsub OTHER
class Hidden
!endsub
!startsub BASIC
class Visible
!endsub
@enduml`,
		"design/diagrams/shared.iuml": "class Shared",
	});
	await expect(expandPlantUmlIncludes("!includesub library.puml!BASIC", sourcePath, read))
		.resolves.toBe("class Shared\nclass Visible");
	expect(read).toHaveBeenCalledTimes(2);
});

it("deduplicates default includes and respects include_many", async () => {
	const read = readFiles({ [library]: first });
	const source = "!include library.puml\n!include ./library.puml\n!include_many library.puml";
	await expect(expandPlantUmlIncludes(source, sourcePath, read)).resolves.toBe("class First\nclass First");
	expect(read).toHaveBeenCalledOnce();
});

it("accepts independent selectors of the same file with include_once", async () => {
	const read = readFiles({ [library]: `${first}\n${second}` });
	await expect(expandPlantUmlIncludes("!include_once library.puml!0\n!include_once library.puml!1", sourcePath, read))
		.resolves.toBe("class First\nclass Second");
});

it("reports repeated uses of include_once after an earlier include", async () => {
	const read = readFiles({ [library]: first });
	await expect(expandPlantUmlIncludes("!include_many library.puml\n!include_once ./library.puml", sourcePath, read))
		.rejects.toThrow('PlantUML file "design/diagrams/library.puml" has already been included.');
});

it("reports cycles with the complete path chain", async () => {
	const read = readFiles({
		[library]: "!include ./nested/model.iuml",
		"design/diagrams/nested/model.iuml": "!include_many ../library.puml",
	});
	await expect(expandPlantUmlIncludes("!include library.puml", sourcePath, read))
		.rejects.toThrow(`${sourcePath} -> ${library} -> design/diagrams/nested/model.iuml -> ${library}`);
});

it("reports a missing file and the file that includes it", async () => {
	const read = readFiles({});
	await expect(expandPlantUmlIncludes("!include missing.iuml", sourcePath, read))
		.rejects.toThrow(`"design/diagrams/missing.iuml" was not found in the vault (from "${sourcePath}").`);
});

it.each([
	["!include library.puml!2", 'diagram "2"'],
	["!includesub library.puml!UNKNOWN", 'subpart "UNKNOWN"'],
])("reports missing selectors in %j", async (source, message) => {
	const read = readFiles({ [library]: first });
	await expect(expandPlantUmlIncludes(source, sourcePath, read)).rejects.toThrow(`${message} was not found in "${library}"`);
});

it.each(["../../../outside.iuml", "/etc/types.iuml", "C:\\diagrams\\unsafe.iuml", "\\\\host\\share\\unsafe.iuml", "file:///etc/unsafe.iuml"])(
	"rejects paths outside the vault before calling the reader for %j", async path => {
		const read = readFiles({});
		await expect(expandPlantUmlIncludes(`!include "${path}"`, sourcePath, read)).rejects.toThrow("must stay inside the vault");
		expect(read).not.toHaveBeenCalled();
	},
);

it("keeps server includes, comments, and same-file subpart lookups intact", async () => {
	const source = [
		"!include <C4/C4_Context>",
		"!include <lib>!0",
		"!include https://example.test/remote.iuml",
		'!include "http://example.test/remote.iuml"!1',
		"!includeurl https://example.test/file.iuml",
		"!includesub BASIC",
		"' !include ignored.iuml",
		"/'",
		"!include also-ignored.iuml",
		"'/",
	].join("\r\n");
	const read = readFiles({});
	await expect(expandPlantUmlIncludes(source, sourcePath, read)).resolves.toBe(source);
	expect(read).not.toHaveBeenCalled();
});

it("maps every expanded line back to its file and line", async () => {
	const read = readFiles({
		[library]: `' header\n@startuml\nclass First\n!include nested.iuml\nclass Last\n@enduml\n@startuml(id=second)\nclass Second\n@enduml`,
		"design/diagrams/nested.iuml": "class Nested1\nclass Nested2",
	});
	const source = "@startuml\nclass Own\n!include library.puml\n!include library.puml!second\nclass End\n@enduml";
	const { text, origins } = await expandPlantUmlIncludesWithOrigins(source, sourcePath, read);
	expect(text.split("\n")).toEqual([
		"@startuml", "class Own", "class First", "class Nested1", "class Nested2", "class Last", "class Second", "class End", "@enduml",
	]);
	expect(origins).toEqual([
		{ path: sourcePath, line: 1 },
		{ path: sourcePath, line: 2 },
		{ path: library, line: 3 },
		{ path: "design/diagrams/nested.iuml", line: 1 },
		{ path: "design/diagrams/nested.iuml", line: 2 },
		{ path: library, line: 5 },
		{ path: library, line: 8 },
		{ path: sourcePath, line: 5 },
		{ path: sourcePath, line: 6 },
	]);
});

it("maps subparts and files without diagram markers and skips deduplicated includes", async () => {
	const read = readFiles({
		[library]: "!startsub BASIC\nclass A\n!endsub\n\n!startsub OTHER\nclass B\n!endsub\n!startsub BASIC\nclass C\n!endsub",
		"design/diagrams/plain.iuml": "class P1\nclass P2",
	});
	const source = "!includesub library.puml!BASIC\n!include plain.iuml\n!include plain.iuml\nclass Own";
	const { text, origins } = await expandPlantUmlIncludesWithOrigins(source, sourcePath, read);
	expect(text.split("\n")).toEqual(["class A", "class C", "class P1", "class P2", "class Own"]);
	expect(origins).toEqual([
		{ path: library, line: 2 },
		{ path: library, line: 9 },
		{ path: "design/diagrams/plain.iuml", line: 1 },
		{ path: "design/diagrams/plain.iuml", line: 2 },
		{ path: sourcePath, line: 4 },
	]);
});
