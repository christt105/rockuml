import { loadDiagram, svgEndpoint } from "./plantuml-renderer";
import { sanitizePlantUmlSvg } from "./plantuml-svg";

const testDiagram = "@startuml\nclass A\nclass B\nA --> B\n@enduml";
const missingGraphviz = /^(?:Cannot find Graphviz\b|No dot executable found\b|Dot executable does not exist\b)/i;

function getPlantUmlVersion(root: Element): string | undefined {
	const nodes = [...Array.from(root.ownerDocument.childNodes), ...Array.from(root.childNodes)];
	for (const node of nodes) {
		if (node.nodeType === node.PROCESSING_INSTRUCTION_NODE && node.nodeName === "plantuml") {
			const version = node.nodeValue?.trim();
			if (version && /^\d+\.\d+\.\d+(?:beta\d+|[-+][\w.-]+)?$/.test(version)) {
				return version;
			}
		}
	}
}

export async function checkPlantUmlServer(serverUrl: string, doc: Document): Promise<string> {
	if (!serverUrl.trim()) {
		return "Enter a PlantUML server URL.";
	}
	const view = doc.defaultView ?? window;
	const controller = new AbortController();
	let timer: number | undefined;
	try {
		const endpoint = svgEndpoint(serverUrl);
		const timeout = new Promise<never>((_, reject) => {
			timer = view.setTimeout(() => {
				const error = new Error("The PlantUML connection test timed out after 10 seconds.");
				controller.abort(error);
				reject(error);
			}, 10000);
		});
		const { root, syntaxError } = await Promise.race([loadDiagram(endpoint, testDiagram, controller.signal), timeout]);
		const svg = sanitizePlantUmlSvg(root, doc);
		const lines = Array.from(svg.querySelectorAll("text"), node => (node.textContent ?? "").replace(/\s+/g, " ").trim());
		const version = getPlantUmlVersion(root);
		const server = version ? `PlantUML ${version}` : "PlantUML";
		if (lines.some(line => missingGraphviz.test(line))) {
			return `${server} could not find Graphviz. Sequence diagrams work, but class diagrams fail.`;
		}
		const message = lines.find(line => /^syntax error\b/i.test(line));
		if (message) {
			return `${server} could not render the test diagram. ${message}`;
		}
		if (syntaxError) {
			return `${server} could not render the test diagram (HTTP 400).`;
		}
		return `${server} rendered a class diagram.`;
	} catch (error) {
		return error instanceof Error ? error.message : "The PlantUML connection test failed.";
	} finally {
		view.clearTimeout(timer);
	}
}
