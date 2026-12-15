import { expect, it } from "vitest";
import { hasPlantUmlContent } from "./plantuml-content";

it.each([
	"",
	"  \n\n",
	"@startuml\n@enduml",
	"@startuml\r\nskinparam monochrome true\r\nskinparam shadowing false\r\n@enduml\r\n",
	"skinparam classBackgroundColor #eee\nskinparam ArrowColor black",
	"@startuml name\nskinparam class {\n  BackgroundColor #eee\n  BorderColor black\n}\n@enduml",
	"\uFEFF@startuml\n!theme cyborg\n@enduml",
	"' only a comment\n/' block\ncomment '/\n@startuml\n@enduml",
	"@startuml\n!pragma layout smetana\nSKINPARAM handwritten true\n@enduml",
])("reports no content for a style or empty source %#", source => {
	expect(hasPlantUmlContent(source)).toBe(false);
});

it.each([
	"@startuml\nA -> B\n@enduml",
	"class Example",
	"@startuml\nskinparam monochrome true\nA -> B\n@enduml",
	"@startuml\nskinparam class {\n  BackgroundColor #eee\n}\nclass A\n@enduml",
	"@startuml\n!include styles.puml\n@enduml",
	"@startuml\n!define X 1\n@enduml",
	"@startuml\nskinparam class {\nclass A\n@enduml",
	"@startuml\n/' unfinished\nA -> B\n@enduml",
	"@startuml\ntitle Only a title\n@enduml",
	"@startuml\nskinparam a b { c }\n@enduml",
])("keeps real or uncertain sources %#", source => {
	expect(hasPlantUmlContent(source)).toBe(true);
});
