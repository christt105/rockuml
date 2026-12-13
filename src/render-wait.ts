export const renderWaitLimit = 3000;

/** Resolves when `rendered` settles or after `limit` milliseconds, whichever comes first. */
export function waitForRender(rendered: Promise<unknown>, limit = renderWaitLimit): Promise<void> {
	return new Promise(resolve => {
		const timer = window.setTimeout(resolve, limit);
		const done = () => {
			window.clearTimeout(timer);
			resolve();
		};
		rendered.then(done, done);
	});
}
