export function lineIndex(text: string, offset: number): number {
	let count = 0;
	for (let index = text.indexOf("\n"); index !== -1 && index < offset; index = text.indexOf("\n", index + 1)) {
		count++;
	}
	return count;
}

export function plantUmlDiagrams(source: string): { source: string; body: string; id?: string; line: number }[] {
	const blocks = /^[\t ]*@startuml\b([^\r\n]*)\r?\n([\s\S]*?)^[\t ]*@enduml[\t ]*(?=\r?$)/gim;
	const text = source.replace(/^\uFEFF/, "");
	return Array.from(text.matchAll(blocks), match => ({
		source: match[0],
		body: match[2].replace(/\r?\n$/, ""),
		id: /^\s*\(\s*id\s*=\s*([^\s)]+)\s*\)/i.exec(match[1])?.[1],
		line: lineIndex(text, match.index ?? 0),
	}));
}

export function plantUmlFileDiagrams(source: string): { diagrams: string[]; starts: number[]; wrapped: boolean } {
	const found = plantUmlDiagrams(source);
	if (found.length) {
		return { diagrams: found.map(diagram => diagram.source), starts: found.map(diagram => diagram.line), wrapped: false };
	}
	if (/^[\t ]*@startuml\b/im.test(source.replace(/^\uFEFF/, ""))) {
		return { diagrams: [source], starts: [0], wrapped: false };
	}
	return { diagrams: [`@startuml\n${source}\n@enduml`], starts: [-1], wrapped: true };
}
