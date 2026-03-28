/**
 * DOM Element Pooling — reuse DOM nodes across render frames.
 */

/**
 * Sync a pool of elements to exactly `count` nodes.
 * Creates new elements as needed, removes excess.
 */
export function syncPool<T extends HTMLElement>(
  pool: T[],
  count: number,
  create: () => T,
  parent: HTMLElement
): void {
  while (pool.length < count) {
    const element = create()
    pool.push(element)
    parent.appendChild(element)
  }
  while (pool.length > count) {
    const element = pool.pop()!
    element.remove()
  }
}

/**
 * Lazy creation — get or create a DOM element at a given index.
 * Created elements are appended to parent.
 */
export function getOrCreate<T extends HTMLElement>(
  cache: (T | undefined)[],
  index: number,
  create: (index: number) => T,
  parent: HTMLElement
): T {
  let node = cache[index]
  if (node === undefined) {
    node = create(index)
    cache[index] = node
    parent.appendChild(node)
  }
  return node
}

/**
 * Remove all cached nodes from DOM and clear the cache array.
 */
export function clearPool<T extends HTMLElement>(cache: (T | undefined)[]): void {
  for (let i = 0; i < cache.length; i++) {
    const node = cache[i]
    if (node) node.remove()
    cache[i] = undefined
  }
  cache.length = 0
}
