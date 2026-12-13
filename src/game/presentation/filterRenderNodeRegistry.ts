/** Adds a custom filter shader to the WebGL renderer once. Does nothing on a renderer without filters. */
export function registerFilterRenderNode(
  renderer: unknown,
  name: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  createClass: (BaseFilterShaderClass: any) => any,
): void {
  const r = renderer as { renderNodes?: { _nodeConstructors?: Record<string, unknown>; addNodeConstructor?: (name: string, ctor: unknown) => void } } | undefined
  if (!r?.renderNodes?.addNodeConstructor) return
  if (!r.renderNodes._nodeConstructors?.[name]) {
    const BaseClass = r.renderNodes._nodeConstructors?.BaseFilterShader ?? class {}
    r.renderNodes.addNodeConstructor(name, createClass(BaseClass))
  }
}
