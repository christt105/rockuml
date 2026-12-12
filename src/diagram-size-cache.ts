import type { Size } from "./size";

const capacity = 500;

/** Remembers the size of the last diagram rendered for each block so a re-render can reserve its space. */
export class DiagramSizeCache {
	private readonly sizes = new Map<string, Size>();

	get(key: string): Size | undefined {
		const size = this.sizes.get(key);
		if (size) {
			this.sizes.delete(key);
			this.sizes.set(key, size);
		}
		return size;
	}

	set(key: string, size: Size): void {
		this.sizes.delete(key);
		this.sizes.set(key, size);
		if (this.sizes.size > capacity) {
			const oldest = this.sizes.keys().next();
			if (!oldest.done) {
				this.sizes.delete(oldest.value);
			}
		}
	}
}
