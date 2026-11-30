export function plantUmlDiagrams(source: string): { source: string; body: string; id?: string }[] {
	const blocks = /^[\t ]*@startuml\b([^\r\n]*)\r?\n([\s\S]*?)^[\t ]*@enduml[\t ]*(?=\r?$)/gim;
	return Array.from(source.replace(/^\uFEFF/, "").matchAll(blocks), ([source, header, body]) => ({
		source,
		body: body.replace(/\r?\n$/, ""),
		id: /^\s*\(\s*id\s*=\s*([^\s)]+)\s*\)/i.exec(header)?.[1],
	}));
}

export function plantUmlFileDiagrams(source: string): { diagrams: string[]; wrapped: boolean } {
	const diagrams = plantUmlDiagrams(source).map(diagram => diagram.source);
	if (diagrams.length) {
		return { diagrams, wrapped: false };
	}
	if (/^[\t ]*@startuml\b/im.test(source.replace(/^\uFEFF/, ""))) {
		return { diagrams: [source], wrapped: false };
	}
	return { diagrams: [`@startuml\n${source}\n@enduml`], wrapped: true };
}
