import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { waitForRender } from "./render-wait";

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal("window", globalThis);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

it("resolves when the render finishes", async () => {
	let finish!: () => void;
	const waited = vi.fn();
	void waitForRender(new Promise<void>(resolve => { finish = resolve; })).then(waited);
	await vi.advanceTimersByTimeAsync(100);
	expect(waited).not.toHaveBeenCalled();
	finish();
	await vi.advanceTimersByTimeAsync(0);
	expect(waited).toHaveBeenCalledOnce();
});

it("resolves when the render fails", async () => {
	await expect(waitForRender(Promise.reject(new Error("offline")))).resolves.toBeUndefined();
});

it("stops waiting for a render that never finishes", async () => {
	const waited = vi.fn();
	void waitForRender(new Promise(() => undefined), 3000).then(waited);
	await vi.advanceTimersByTimeAsync(2999);
	expect(waited).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(1);
	expect(waited).toHaveBeenCalledOnce();
});
