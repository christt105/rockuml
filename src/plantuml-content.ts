export const noPlantUmlContentMessage = "This file has no diagram content.";

export function hasPlantUmlContent(source: string): boolean {
	const text = source.replace(/^\uFEFF/, "").replace(/\/'[\s\S]*?'\//g, "");
	let styleBlock = false;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (styleBlock) {
			if (line.includes("}") && line !== "}") {
				return true;
			}
			styleBlock = line !== "}";
		} else if (line && !line.startsWith("'") && !/^@(start|end)\w*\b/i.test(line)
			&& !/^!(theme|pragma)\b/i.test(line) && !/^skinparam\s+\S+[^{}]*$/i.test(line)) {
			if (/^skinparam\b[^{}]*\{\s*$/i.test(line)) {
				styleBlock = true;
			} else {
				return true;
			}
		}
	}
	return styleBlock;
}
