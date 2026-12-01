import { afterEach, expect, it, vi } from "vitest";
import * as encoding from "./plantuml-encoding";
import { checkPlantUmlServer } from "./plantuml-server-check";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("obsidian", () => ({ requestUrl: request }));
vi.mock("./plantuml-svg", () => ({
	parsePlantUmlSvg: (text: string) => text === "svg" ? { ownerDocument: { childNodes: [] }, childNodes: [] } : undefined,
	sanitizePlantUmlSvg: () => ({ querySelectorAll: () => [] }),
}));

const server = "https://example.test/plantuml/";
const endpoint = `${server}svg`;
const doc = { defaultView: globalThis } as unknown as Document;
const source = "@startuml\nclass A\nclass B\nA --> B\n@enduml";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	request.mockReset();
});

it.each([
	["  ", "Enter a PlantUML server URL."],
	["file:///plantuml", "Enter an HTTP or HTTPS PlantUML server base URL in RockUML settings."],
])("does not contact the server for %j", async (url, message) => {
	await expect(checkPlantUmlServer(url, doc)).resolves.toBe(message);
	expect(request).not.toHaveBeenCalled();
});

it("reports failed connections", async () => {
	request.mockRejectedValue(new Error("connection refused"));
	await expect(checkPlantUmlServer(server, doc)).resolves.toContain("Could not connect");
	expect(request).toHaveBeenCalledTimes(1);
});

it.each([
	[503, "The PlantUML server returned HTTP 503."],
	[400, "The PlantUML server returned HTTP 400."],
	[200, "The PlantUML server did not return an SVG diagram."],
])("reports an HTTP %s response with a non-SVG body", async (status, message) => {
	request.mockResolvedValue({ status, text: "not an SVG" });
	await expect(checkPlantUmlServer(server, doc)).resolves.toBe(message);
});

it("runs a fresh class diagram request on each test and supports the encoded GET fallback", async () => {
	request.mockResolvedValueOnce({ status: 405, text: "unsupported" }).mockResolvedValue({ status: 200, text: "svg" });
	for (let index = 0; index < 2; index++) {
		await expect(checkPlantUmlServer(server, doc)).resolves.toBe("PlantUML rendered a class diagram.");
	}
	const post = { url: endpoint, method: "POST", contentType: "text/plain; charset=utf-8", body: source, throw: false };
	expect(request.mock.calls).toEqual([
		[post],
		[{ url: `${endpoint}/${await encoding.encodePlantUml(source)}`, method: "GET", throw: false }],
		[post],
	]);
});

it("times out after ten seconds and skips the fallback for a late POST response", async () => {
	vi.useFakeTimers();
	const encode = vi.spyOn(encoding, "encodePlantUml").mockResolvedValue("encoded");
	let finishPost: (response: { status: number; text: string }) => void = () => {};
	request.mockReturnValueOnce(new Promise(resolve => { finishPost = resolve; }));
	const pending = checkPlantUmlServer(server, doc);
	await vi.advanceTimersByTimeAsync(9999);
	expect(vi.getTimerCount()).toBe(1);
	await vi.advanceTimersByTimeAsync(1);
	await expect(pending).resolves.toContain("timed out after 10 seconds");
	finishPost({ status: 405, text: "unsupported" });
	await vi.advanceTimersByTimeAsync(0);
	expect(encode).toHaveBeenCalledOnce();
	expect(request).toHaveBeenCalledTimes(1);
});
