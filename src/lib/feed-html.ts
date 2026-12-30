import { ELEMENT_NODE, type Node, parse, renderSync, walkSync } from "ultrahtml";

const LINK_ATTRIBUTES = ["href", "src"];

/** Email has no page to be relative to, so every address must be complete. */
export function feedHtml(html: string, postUrl: string): string {
  const tree = parse(html);
  walkSync(tree, (node: Node) => {
    if (Array.isArray(node.children)) {
      node.children = node.children.filter((child: Node) => !["script", "style"].includes(child.name));
    }
    if (node.type !== ELEMENT_NODE) return;
    for (const name of LINK_ATTRIBUTES) {
      const value = node.attributes[name];
      if (value !== undefined) node.attributes[name] = new URL(value, postUrl).href;
    }
  });
  return renderSync(tree);
}
