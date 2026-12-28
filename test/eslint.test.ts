import { Linter } from "eslint";
import * as parser from "@typescript-eslint/parser";
import { expect, test } from "vitest";
import plugin from "../src/eslint.js";

function lint(code: string, ts = false) {
  const errors = new Linter().verify(code, {
    languageOptions: ts ? { parser } : {},
    plugins: { "good-until": plugin },
    rules: { "good-until/no-real-time": "error" },
  });
  for (const error of errors)
    expect(error.ruleId, error.message).toBe("good-until/no-real-time");
  return errors;
}

test.each([
  "goodUntil(now=>now.isBefore(new Date(0)),{at:Date.now()})",
  "const stamp=Date.now();goodUntil(()=>new Date(stamp))",
  "goodUntil(()=>{const Date={now:()=>1};return Date.now()})",
  "function demo(Date){goodUntil(()=>new Date())}",
  "function goodUntil(f){return f()} goodUntil(()=>Date.now())",
  'import {goodUntil} from "other";goodUntil(()=>Date.now())',
  'import {watch} from "good-until";watch(n=>1,()=>Date.now())',
  'import {goodUntil as g} from "good-until";function f(g){g(()=>Date.now())}',
  'goodUntil(()=> "new Date()" /* Date.now() */)',
  "other(()=>Date.now()); new Date()",
])("allows %s", (code) => expect(lint(code)).toEqual([]));

test.each([
  "goodUntil(()=>Date.now())",
  'import {goodUntil as g} from "good-until";g(function(){return new Date})',
  'import * as gu from "good-until";gu.goodUntil(()=>globalThis.Date["now"]())',
  'import {watch} from "good-until";watch(()=>new Date(),()=>{})',
  'import {useGoodUntil as use} from "good-until/react";use(()=>Date.now?.())',
  'import {useGoodUntil} from "good-until/vue";use(()=>1);useGoodUntil(()=>new window.Date())',
  'import {goodUntilStore} from "good-until/svelte";goodUntilStore(()=>Date.now())',
  "function f(){return Date.now()}goodUntil(f);goodUntil(f)",
  "goodUntil(f);function f(){return new Date()}",
  "const f=()=>[1].map(()=>Date.now());goodUntil(f)",
  "goodUntil(()=>goodUntil(()=>Date.now()))",
])("reports once in %s", (code) => expect(lint(code)).toHaveLength(1));

test("TypeScript casts, aliases and multiple locations", () => {
  const errors = lint(
    'import {goodUntil as g} from "good-until";\nconst f=(now:unknown)=>[Date.now(),\nnew Date()];g(f as any)',
    true,
  );
  expect(errors.map((e) => e.line)).toEqual([2, 3]);
  expect(errors[0].message).toContain("Date.now()");
  expect(errors[1].message).toContain("new Date()");
});
