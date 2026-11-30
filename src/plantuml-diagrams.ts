export function plantUmlFileDiagrams(source: string): { diagrams: string[]; wrapped: boolean } {
	const diagrams = source.match(/^[\t ]*@startuml\b[^\r\n]*\r?\n[\s\S]*?^[\t ]*@enduml[\t ]*(?=\r?$)/gim);
	if (diagrams) {
		return { diagrams, wrapped: false };
	}
	if (/^[\t ]*@startuml\b/im.test(source)) {
		return { diagrams: [source], wrapped: false };
	}
	return { diagrams: [`@startuml\n${source}\n@enduml`], wrapped: true };
}
