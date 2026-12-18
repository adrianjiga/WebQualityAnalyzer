import type { Issue } from './types';
export declare const MAX_ISSUE_ELEMENTS = 25;
export declare const NESTED_SELECTOR_SEPARATOR = " >>> ";
export declare function getCssSelector(el: Element): string;
export declare function resolveSelector(selector: string): Element | null;
export declare function getHtmlSnippet(el: Element, maxLength?: number): string;
export declare function escapeCssIdentifier(value: string): string;
export declare function styleOf(el: Element): CSSStyleDeclaration;
export declare function isRendered(el: Element): boolean;
export declare function isAriaHidden(el: Element): boolean;
export interface QueryScope {
    elements: Element[] | null;
}
export declare function createScope(includeFrames?: boolean): QueryScope;
export declare function queryAll<T extends Element = Element>(scope: QueryScope, selector: string): T[];
export declare function describeElements(elements: Element[]): Pick<Issue, 'count' | 'elements' | 'selector' | 'htmlSnippet'>;
