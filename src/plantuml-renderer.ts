import { requestUrl, type RequestUrlParam } from "obsidian";
import type { ExpandedPlantUml } from "./expanded-plantuml";
import { encodePlantUml } from "./plantuml-encoding";
import type { PlantUmlError } from "./plantuml-error";
import { locatePlantUmlError } from "./plantuml-error-location";
import { parsePlantUmlSvg, sanitizePlantUmlSvg } from "./plantuml-svg";
import { DiagramSizeCache } from "./diagram-size-cache";

const unsupportedPost = [404, 405, 415, 501];
const cacheCapacity = 64;

export function svgEndpoint(serverUrl: string): string {
	if (!serverUrl.trim()) {
		throw new Error("Set a PlantUML server URL in RockUML settings, then reopen this note or viewer.");
	}
	const base = URL.canParse(serverUrl) ? new URL(serverUrl) : undefined;
	if (!base || !["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
		throw new Error("Enter an HTTP or HTTPS PlantUML server base URL in RockUML settings.");
	}
	base.pathname = `${base.pathname.replace(/\/+$/, "")}/svg`;
	return base.href;
}

function hashSource(source: string): number {
	let hash = 2166136261;
	for (let index = 0; index < source.length; index++) {
		hash = Math.imul(hash ^ source.charCodeAt(index), 16777619);
	}
	return hash >>> 0;
}

async function requestDiagram(params: RequestUrlParam) {
	try {
		return await requestUrl({ ...params, throw: false });
	} catch {
		throw new Error("Could not connect to the PlantUML server. Check the server URL and your connection.");
	}
}

function header(headers: Record<string, string> | undefined, name: string): string | undefined {
	for (const [key, value] of Object.entries(headers ?? {})) {
		if (key.toLowerCase() === name) {
			return value.trim();
		}
	}
	return undefined;
}

function serverError(headers: Record<string, string> | undefined): { message: string; line?: number } | undefined {
	const message = header(headers, "x-plantuml-diagram-error") ?? "";
	const line = header(headers, "x-plantuml-diagram-error-line");
	const number = line !== undefined && /^\d+$/.test(line) ? Number(line) : undefined;
	return message || number !== undefined ? { message, line: number } : undefined;
}

export async function loadDiagram(endpoint: string, source: string, signal?: AbortSignal) {
	let response = await requestDiagram({ url: endpoint, method: "POST", contentType: "text/plain; charset=utf-8", body: source });
	if (unsupportedPost.includes(response.status)) {
		const encoded = await encodePlantUml(source);
		signal?.throwIfAborted();
		response = await requestDiagram({ url: `${endpoint}/${encoded}`, method: "GET" });
	}
	const { status } = response;
	const syntaxError = status === 400;
	if (syntaxError || (status >= 200 && status < 300)) {
		const root = parsePlantUmlSvg(response.text);
		if (root) {
			return { root, syntaxError, error: syntaxError ? serverError(response.headers) : undefined };
		}
		if (!syntaxError) {
			throw new Error("The PlantUML server did not return an SVG diagram.");
		}
	}
	throw new Error(`The PlantUML server returned HTTP ${status}.`);
}

export class PlantUmlRenderer {
	readonly sizes = new DiagramSizeCache();
	private readonly cache = new Map<string, { source: string; response: ReturnType<typeof loadDiagram> }>();

	async render(
		source: string, serverUrl: string, doc: Document, expand?: (source: string) => Promise<ExpandedPlantUml>, transform?: (source: string) => string,
	) {
		const endpoint = svgEndpoint(serverUrl);
		let origins: ExpandedPlantUml["origins"] | undefined;
		if (expand) {
			({ text: source, origins } = await expand(source));
		}
		let mappable = true;
		if (transform) {
			const transformed = transform(source);
			mappable = transformed === source;
			source = transformed;
		}
		const key = `${endpoint}:${hashSource(source)}`;
		let entry = this.cache.get(key);
		this.cache.delete(key);
		if (entry?.source !== source) {
			entry = { source, response: loadDiagram(endpoint, source) };
		}
		this.cache.set(key, entry);
		if (this.cache.size > cacheCapacity) {
			const oldest = this.cache.keys().next();
			if (!oldest.done) {
				this.cache.delete(oldest.value);
			}
		}
		try {
			const { root, syntaxError, error } = await entry.response;
			let described: PlantUmlError | undefined;
			if (error) {
				const location = error.line === undefined || !mappable ? undefined : locatePlantUmlError(source, error.line, origins);
				described = { message: error.message, location };
			}
			return { svg: sanitizePlantUmlSvg(root, doc), syntaxError, error: described };
		} catch (error) {
			if (this.cache.get(key) === entry) {
				this.cache.delete(key);
			}
			throw error;
		}
	}
}
