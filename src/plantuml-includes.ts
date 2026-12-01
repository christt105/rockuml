import type { ExpandedPlantUml } from "./expanded-plantuml";
import type { SourceLocation } from "./source-location";
import { lineIndex, plantUmlDiagrams } from "./plantuml-diagrams";

const include = /^\s*!(include_once|include_many|includesub|include)[\t ]+(.+)$/i;

function unquote(operand: string): string {
	return operand.trim().replace(/^"(.*)"$/, "$1");
}

function vaultPath(path: string, from: string): string {
	const relative = path.replace(/\\/g, "/");
	const outsideVault = () => new Error(`PlantUML include "${path}" in "${from}" must stay inside the vault.`);
	if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(relative)) {
		throw outsideVault();
	}
	const directory = from.slice(0, from.lastIndexOf("/") + 1);
	const parts: string[] = [];
	for (const part of (directory + relative).split("/")) {
		if (part === "..") {
			if (!parts.length) {
				throw outsideVault();
			}
			parts.pop();
		} else if (part && part !== ".") {
			parts.push(part);
		}
	}
	return parts.join("/");
}

interface Segment {
	body: string;
	line: number;
}

function selectContent(source: string, file: string, selector: string | undefined, sub: boolean): Segment[] {
	source = source.replace(/^\uFEFF/, "");
	if (sub) {
		const sections = /^(\s*!startsub[\t ]+([^\s]+)[\t ]*\r?\n)([\s\S]*?)^[\t ]*!endsub[\t ]*(?=\r?$)/gim;
		const bodies = Array.from(source.matchAll(sections))
			.filter(match => match[2] === selector)
			.map(match => ({ body: match[3].replace(/\r?\n$/, ""), line: lineIndex(source, (match.index ?? 0) + match[1].length) }));
		if (bodies.length) {
			return bodies;
		}
		throw new Error(`PlantUML subpart "${selector ?? ""}" was not found in "${file}".`);
	}
	const diagrams = plantUmlDiagrams(source);
	if (selector === undefined) {
		if (!diagrams.length && /^[\t ]*@startuml\b/im.test(source)) {
			throw new Error(`No complete PlantUML diagram was found in "${file}".`);
		}
		return [diagrams.length ? { body: diagrams[0].body, line: diagrams[0].line + 1 } : { body: source, line: 0 }];
	}
	const diagram = /^\d+$/.test(selector) ? diagrams[Number(selector)] : diagrams.find(diagram => diagram.id === selector);
	if (!diagram) {
		throw new Error(`PlantUML diagram "${selector}" was not found in "${file}".`);
	}
	return [{ body: diagram.body, line: diagram.line + 1 }];
}

export async function expandPlantUmlIncludes(
	source: string,
	sourcePath: string,
	read: (path: string) => Promise<string | undefined>,
): Promise<string> {
	return (await expandPlantUmlIncludesWithOrigins(source, sourcePath, read)).text;
}

export async function expandPlantUmlIncludesWithOrigins(
	source: string,
	sourcePath: string,
	read: (path: string) => Promise<string | undefined>,
): Promise<ExpandedPlantUml> {
	const seen = new Set<string>();
	const active = new Map<string, string>([[JSON.stringify([sourcePath, undefined, false]), sourcePath]]);
	const contents = new Map<string, string>();

	const expand = async (text: string, from: string, firstLine: number): Promise<ExpandedPlantUml> => {
		const lines: string[] = [];
		const origins: SourceLocation[] = [];
		const push = (line: string, number: number) => {
			lines.push(line);
			origins.push({ path: from, line: number });
		};
		let comment = false;
		for (const [index, line] of text.split("\n").entries()) {
			const number = firstLine + index + 1;
			if (comment || line.trimStart().startsWith("/'")) {
				comment = !line.includes("'/");
				push(line, number);
				continue;
			}
			const directive = include.exec(line.trimEnd());
			if (!directive) {
				push(line, number);
				continue;
			}
			const kind = directive[1].toLowerCase();
			const operand = unquote(directive[2]);
			if (/^"?(?:https?:\/\/|<[^>]+>(?:["!]|$))/i.test(operand)) {
				push(line, number);
				continue;
			}
			const separator = operand.lastIndexOf("!");
			const path = unquote(separator === -1 ? operand : operand.slice(0, separator));
			const selector = separator === -1 ? undefined : operand.slice(separator + 1);
			const sub = kind === "includesub";
			if (sub && selector === undefined) {
				push(line, number);
				continue;
			}
			const file = vaultPath(path, from);
			const key = JSON.stringify([file, selector, sub]);
			const label = selector === undefined ? file : `${file}!${selector}`;
			if (active.has(key)) {
				throw new Error(`PlantUML include cycle: ${[...active.values(), label].join(" -> ")}.`);
			}
			if (!sub && seen.has(key)) {
				if (kind === "include_once") {
					throw new Error(`PlantUML file "${label}" has already been included.`);
				}
				if (kind === "include") {
					continue;
				}
			}

			let content = contents.get(file);
			if (content === undefined) {
				try {
					content = await read(file);
				} catch {
					throw new Error(`Could not read PlantUML include "${file}" from "${from}".`);
				}
				if (content === undefined) {
					throw new Error(`PlantUML include "${file}" was not found in the vault (from "${from}").`);
				}
				contents.set(file, content);
			}
			if (!sub) {
				seen.add(key);
			}
			active.set(key, label);
			for (const segment of selectContent(content, file, selector, sub)) {
				const nested = await expand(segment.body, file, segment.line);
				lines.push(...nested.text.split("\n"));
				origins.push(...nested.origins);
			}
			active.delete(key);
		}
		return { text: lines.join("\n"), origins };
	};

	return expand(source, sourcePath, 0);
}
