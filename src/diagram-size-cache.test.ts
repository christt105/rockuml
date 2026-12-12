import { expect, it } from "vitest";
import { DiagramSizeCache } from "./diagram-size-cache";

it("returns the last size stored for a key", () => {
	const cache = new DiagramSizeCache();
	expect(cache.get("a")).toBeUndefined();
	cache.set("a", { width: 100, height: 50 });
	cache.set("a", { width: 200, height: 80 });
	expect(cache.get("a")).toEqual({ width: 200, height: 80 });
});

it("forgets the least recently used key past its capacity", () => {
	const cache = new DiagramSizeCache();
	for (let index = 0; index < 500; index++) {
		cache.set(String(index), { width: index + 1, height: 1 });
	}
	expect(cache.get("0")).toEqual({ width: 1, height: 1 });
	cache.set("500", { width: 501, height: 1 });
	expect(cache.get("0")).toBeDefined();
	expect(cache.get("1")).toBeUndefined();
	expect(cache.get("500")).toEqual({ width: 501, height: 1 });
});
