import type { Rule, Scope } from "eslint";
import type { Node, Identifier, MemberExpression } from "estree";

const targets = new Map([
  ["good-until", ["goodUntil", "watch"]],
  ["good-until/react", ["useGoodUntil"]],
  ["good-until/vue", ["useGoodUntil"]],
  ["good-until/svelte", ["goodUntilStore"]],
]);

function unwrap(node: Node): Node {
  // TypeScript parsers add transparent wrappers outside standard ESTree.
  while (
    [
      "ChainExpression",
      "TSAsExpression",
      "TSTypeAssertion",
      "TSNonNullExpression",
      "TSSatisfiesExpression",
      "TSInstantiationExpression",
    ].includes(node.type)
  ) {
    node = (node as { expression: Node }).expression;
  }
  return node;
}
function property(node: MemberExpression) {
  if (!node.computed && node.property.type === "Identifier")
    return node.property.name;
  if (
    node.computed &&
    node.property.type === "Literal" &&
    typeof node.property.value === "string"
  )
    return node.property.value;
}

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow direct real-time reads in good-until callbacks",
    },
    schema: [],
    messages: {
      clock:
        "{{read}} bypasses good-until's tracked clock. Use the callback's clock methods or capture a fixed timestamp outside the callback.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const callbacks = new Set<Node>();
    const reads = new Map<Node, string>();
    function definition(id: Identifier) {
      for (
        let scope: Scope.Scope | null = source.getScope(id);
        scope;
        scope = scope.upper
      ) {
        const variable = scope.set.get(id.name);
        if (variable) return variable.defs[0];
      }
    }
    function isClock(node: Node): boolean {
      node = unwrap(node);
      if (node.type === "Identifier")
        return node.name === "Date" && !definition(node);
      if (node.type !== "MemberExpression" || property(node) !== "Date")
        return false;
      const obj = unwrap(node.object);
      return (
        obj.type === "Identifier" &&
        ["globalThis", "window", "global", "self"].includes(obj.name) &&
        !definition(obj)
      );
    }
    function isTarget(node: Node) {
      node = unwrap(node);
      const id = node.type === "MemberExpression" ? unwrap(node.object) : node;
      if (id.type !== "Identifier") return false;
      const def = definition(id);
      if (!def) return node === id && id.name === "goodUntil";
      if (def.type !== "ImportBinding") return false;
      const api = targets.get(String(def.parent.source.value));
      if (!api) return false;
      if (node.type === "MemberExpression")
        return (
          def.node.type === "ImportNamespaceSpecifier" &&
          api.includes(property(node) ?? "")
        );
      if (def.node.type !== "ImportSpecifier") return false;
      const name = def.node.imported;
      return api.includes(
        name.type === "Identifier" ? name.name : String(name.value),
      );
    }
    function track(arg: Node) {
      let node = unwrap(arg);
      if (node.type === "Identifier") {
        const def = definition(node);
        if (def?.type === "FunctionName") node = def.node;
        else if (
          def?.type === "Variable" &&
          def.node.id.type === "Identifier" &&
          def.node.init
        )
          node = unwrap(def.node.init);
      }
      if (
        node.type === "FunctionDeclaration" ||
        node.type === "ArrowFunctionExpression" ||
        node.type === "FunctionExpression"
      )
        callbacks.add(node);
    }
    return {
      CallExpression(node) {
        const callee = unwrap(node.callee);
        if (
          callee.type === "MemberExpression" &&
          property(callee) === "now" &&
          isClock(callee.object)
        )
          reads.set(node, "Date.now()");
        if (node.arguments[0] && isTarget(callee)) track(node.arguments[0]);
      },
      NewExpression(node) {
        if (!node.arguments.length && isClock(node.callee))
          reads.set(node, "new Date()");
      },
      "Program:exit"() {
        // Named callbacks may be declared before or after their use.
        for (const [node, read] of reads) {
          if (source.getAncestors(node).some((parent) => callbacks.has(parent)))
            context.report({ node, messageId: "clock", data: { read } });
        }
      },
    };
  },
};
const plugin = {
  meta: { name: "good-until" },
  rules: { "no-real-time": rule },
};
export default plugin;
