import { plantUmlDiagrams } from "./plantuml-diagrams";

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

function selectContent(source: string, file: string, selector: string | undefined, sub: boolean): string {
	source = source.replace(/^\uFEFF/, "");
	if (sub) {
		const sections = /^\s*!startsub[\t ]+([^\s]+)[\t ]*\r?\n([\s\S]*?)^[\t ]*!endsub[\t ]*(?=\r?$)/gim;
		const bodies = Array.from(source.matchAll(sections))
			.filter(([, name]) => name === selector)
			.map(([, , body]) => body.replace(/\r?\n$/, ""));
		if (bodies.length) {
			return bodies.join("\n");
		}
		throw new Error(`PlantUML subpart "${selector ?? ""}" was not found in "${file}".`);
	}
	const diagrams = plantUmlDiagrams(source);
	if (selector === undefined) {
		if (!diagrams.length && /^[\t ]*@startuml\b/im.test(source)) {
			throw new Error(`No complete PlantUML diagram was found in "${file}".`);
		}
		return diagrams.length ? diagrams[0].body : source;
	}
	const diagram = /^\d+$/.test(selector) ? diagrams[Number(selector)] : diagrams.find(diagram => diagram.id === selector);
	if (!diagram) {
		throw new Error(`PlantUML diagram "${selector}" was not found in "${file}".`);
	}
	return diagram.body;
}

export async function expandPlantUmlIncludes(
	source: string,
	sourcePath: string,
	read: (path: string) => Promise<string | undefined>,
): Promise<string> {
	const seen = new Set<string>();
	const active = new Map<string, string>([[JSON.stringify([sourcePath, undefined, false]), sourcePath]]);
	const contents = new Map<string, string>();

	const expand = async (text: string, from: string): Promise<string> => {
		const lines: string[] = [];
		let comment = false;
		for (const line of text.split("\n")) {
			if (comment || line.trimStart().startsWith("/'")) {
				comment = !line.includes("'/");
				lines.push(line);
				continue;
			}
			const directive = include.exec(line.trimEnd());
			if (!directive) {
				lines.push(line);
				continue;
			}
			const kind = directive[1].toLowerCase();
			const operand = unquote(directive[2]);
			if (/^"?(?:https?:\/\/|<[^>]+>(?:["!]|$))/i.test(operand)) {
				lines.push(line);
				continue;
			}
			const separator = operand.lastIndexOf("!");
			const path = unquote(separator === -1 ? operand : operand.slice(0, separator));
			const selector = separator === -1 ? undefined : operand.slice(separator + 1);
			const sub = kind === "includesub";
			if (sub && selector === undefined) {
				lines.push(line);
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
			lines.push(await expand(selectContent(content, file, selector, sub), file));
			active.delete(key);
		}
		return lines.join("\n");
	};

	return expand(source, sourcePath);
}
