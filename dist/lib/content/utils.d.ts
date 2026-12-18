import type { Issue } from './types';
export declare const MAX_ISSUE_ELEMENTS = 25;
export declare function getCssSelector(el: Element): string;
export declare function getHtmlSnippet(el: Element, maxLength?: number): string;
export declare function escapeCssIdentifier(value: string): string;
export declare function isRendered(el: Element): boolean;
export declare function describeElements(elements: Element[]): Pick<Issue, 'count' | 'elements' | 'selector' | 'htmlSnippet'>;
