/******/ var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   performQualityAnalysis: () => (/* binding */ performQualityAnalysis)
/* harmony export */ });
/* harmony import */ var _analyzers_accessibility__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(2);
/* harmony import */ var _analyzers_seo__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(5);
/* harmony import */ var _analyzers_performance__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(6);
/* harmony import */ var _shared_settings__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(4);




const EMPTY_CATEGORY = {
    score: 100,
    issues: [],
    suggestions: [],
};
/**
 * Runs every enabled analyzer against the current `document` and folds the three category
 * results into one overall score.
 *
 * This lives apart from `content.ts` deliberately. `content.ts` assigns the injected
 * analyzer to `globalThis` at module scope, so importing it outside the extension fires
 * that side effect. The analysis itself needs
 * nothing but a DOM — keeping it in its own module is what lets the library entry
 * (`src/index.ts`) expose it to any caller with a page: a test runner, a CI script, a
 * headless browser.
 *
 * Disabled categories are reported with a score of 100 but are excluded from the overall
 * average. If every category is disabled, the overall score is 100 because no checks ran.
 */
function performQualityAnalysis(settings = _shared_settings__WEBPACK_IMPORTED_MODULE_3__.DEFAULT_SETTINGS) {
    const accessibility = settings.accessibility.enabled
        ? (0,_analyzers_accessibility__WEBPACK_IMPORTED_MODULE_0__.analyzeAccessibility)(settings.accessibility)
        : EMPTY_CATEGORY;
    const seo = settings.seo.enabled ? (0,_analyzers_seo__WEBPACK_IMPORTED_MODULE_1__.analyzeSEO)(settings.seo) : EMPTY_CATEGORY;
    const performance = settings.performance.enabled
        ? (0,_analyzers_performance__WEBPACK_IMPORTED_MODULE_2__.analyzePerformance)(settings.performance)
        : EMPTY_CATEGORY;
    const enabledScores = [
        settings.accessibility.enabled ? accessibility.score : null,
        settings.seo.enabled ? seo.score : null,
        settings.performance.enabled ? performance.score : null,
    ].filter((score) => score !== null);
    const overallScore = enabledScores.length
        ? Math.round(enabledScores.reduce((total, score) => total + score, 0) / enabledScores.length)
        : 100;
    return {
        score: overallScore,
        pageInfo: {
            url: window.location.href,
            title: document.title,
            timestamp: new Date().toISOString(),
        },
        categories: { accessibility, seo, performance },
    };
}


/***/ }),
/* 2 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   analyzeAccessibility: () => (/* binding */ analyzeAccessibility)
/* harmony export */ });
/* harmony import */ var _utils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(3);
/* harmony import */ var _shared_settings__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(4);


const BUTTON_INPUT_TYPES = new Set(['submit', 'button', 'reset', 'image']);
const DECORATIVE_ROLES = new Set(['presentation', 'none']);
function hasAriaName(el) {
    if (el.getAttribute('aria-label')?.trim())
        return true;
    return Boolean(el
        .getAttribute('aria-labelledby')
        ?.trim()
        .split(/\s+/)
        .some((id) => el.getRootNode()
        .getElementById?.(id)
        ?.textContent?.trim()));
}
function hasExposedName(node) {
    if (node.nodeType === Node.TEXT_NODE)
        return Boolean(node.textContent?.trim());
    if (node.nodeType !== Node.ELEMENT_NODE)
        return false;
    const el = node;
    if (el.getAttribute('aria-hidden') === 'true')
        return false;
    const style = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.styleOf)(el);
    if (style.display === 'none' || style.visibility === 'hidden')
        return false;
    if ((el.getAttribute('alt') ??
        el.getAttribute('aria-label') ??
        el.getAttribute('title'))?.trim()) {
        return true;
    }
    const assigned = el.localName === 'slot'
        ? el.assignedNodes({ flatten: true })
        : [];
    const children = assigned.length > 0 ? assigned : Array.from(el.childNodes);
    return children.some(hasExposedName);
}
function hasAccessibleName(el) {
    if (hasAriaName(el) || el.getAttribute('title')?.trim())
        return true;
    return Array.from(el.childNodes).some(hasExposedName);
}
function isEmptyButton(el) {
    if (el.tagName !== 'INPUT')
        return !hasAccessibleName(el);
    const input = el;
    if (input.type.toLowerCase() !== 'button')
        return false;
    return (!input.value.trim() && !hasAriaName(input) && !input.title.trim());
}
function isExposed(el) {
    return !(0,_utils__WEBPACK_IMPORTED_MODULE_0__.isAriaHidden)(el) && (0,_utils__WEBPACK_IMPORTED_MODULE_0__.isRendered)(el);
}
function analyzeAccessibility(settings = _shared_settings__WEBPACK_IMPORTED_MODULE_1__.DEFAULT_SETTINGS.accessibility) {
    const issues = [];
    const suggestions = [];
    let score = 100;
    if (!document.documentElement.getAttribute('lang')?.trim()) {
        issues.push({
            ruleId: 'html-lang',
            type: 'Document Language',
            message: 'Page does not declare a language',
            severity: 'high',
        });
        suggestions.push('Set the lang attribute on the <html> element');
        score -= settings.missingLanguageDeduction;
    }
    // Check for missing alt text on images
    const scope = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.createScope)(true);
    const images = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'img, input[type="image" i]');
    const imagesWithoutAlt = images.filter((img) => (!img.hasAttribute('alt') ||
        (img.alt.length > 0 && img.alt.trim() === '')) &&
        !DECORATIVE_ROLES.has(img.getAttribute('role')?.trim().toLowerCase() ?? '') &&
        !hasAriaName(img) &&
        !(img.tagName === 'INPUT' && img.title.trim()) &&
        isExposed(img));
    if (imagesWithoutAlt.length > 0) {
        issues.push({
            ruleId: 'image-alt',
            type: 'Missing Alt Text',
            message: `${imagesWithoutAlt.length} images missing alt text`,
            severity: 'high',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(imagesWithoutAlt),
        });
        suggestions.push('Add descriptive alt text to all images for screen readers');
        score -= Math.min(settings.missingAltCap, imagesWithoutAlt.length * settings.missingAltDeduction);
    }
    // Check for form labels
    const inputs = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'input:not([type="hidden"]), textarea, select');
    const inputsWithoutLabels = inputs.filter((input) => {
        const control = input;
        if (input.tagName === 'INPUT' &&
            BUTTON_INPUT_TYPES.has(control.type.toLowerCase())) {
            return false;
        }
        if (hasAriaName(input) || input.getAttribute('title')?.trim())
            return false;
        if (control.labels && control.labels.length > 0)
            return false;
        return isExposed(input);
    });
    if (inputsWithoutLabels.length > 0) {
        issues.push({
            ruleId: 'label',
            type: 'Form Accessibility',
            message: `${inputsWithoutLabels.length} form inputs without labels`,
            severity: 'high',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(inputsWithoutLabels),
        });
        suggestions.push('Add labels or aria-label attributes to all form inputs');
        score -= Math.min(settings.unlabelledInputCap, inputsWithoutLabels.length * settings.unlabelledInputDeduction);
    }
    const emptyControls = [
        [
            'link-name',
            'Empty Links',
            'links have no text or accessible name',
            'Give every link text, or an aria-label when it only contains an icon',
            (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'a[href]').filter((link) => !hasAccessibleName(link) && isExposed(link)),
            settings.emptyLinkDeduction,
            settings.emptyLinkCap,
        ],
        [
            'button-name',
            'Empty Buttons',
            'buttons have no text or accessible name',
            'Give every button text, or an aria-label when it only contains an icon',
            (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'button, [role="button"], input[type="button" i]').filter((button) => isEmptyButton(button) && isExposed(button)),
            settings.emptyButtonDeduction,
            settings.emptyButtonCap,
        ],
    ];
    for (const [ruleId, type, description, suggestion, elements, deduction, cap] of emptyControls) {
        if (elements.length === 0)
            continue;
        issues.push({
            ruleId,
            type,
            message: `${elements.length} ${description}`,
            severity: 'high',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(elements),
        });
        suggestions.push(suggestion);
        score -= Math.min(cap, elements.length * deduction);
    }
    // Check for color contrast (basic check)
    const elementsWithColor = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, '[style*="color"]');
    if (elementsWithColor.length > 0) {
        suggestions.push('Inline color styles were found; manually check text/background contrast (this analyzer does not calculate contrast ratios)');
    }
    // Check for heading hierarchy
    const headings = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'h1, h2, h3, h4, h5, h6');
    if (headings.length > 0) {
        const headingLevels = Array.from(headings).map(h => parseInt(h.tagName.charAt(1)));
        const skippedHeadings = Array.from(headings).filter((_, index) => index > 0 && headingLevels[index] > headingLevels[index - 1] + 1);
        if (skippedHeadings.length > 0) {
            issues.push({
                ruleId: 'heading-order',
                type: 'Heading Hierarchy',
                message: 'Heading levels are not in proper order',
                severity: 'medium',
                ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(skippedHeadings),
            });
            suggestions.push('Use heading levels in sequential order (h1, h2, h3, etc.)');
            score -= settings.headingHierarchyDeduction;
        }
    }
    return { score: Math.max(0, score), issues, suggestions };
}


/***/ }),
/* 3 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   MAX_ISSUE_ELEMENTS: () => (/* binding */ MAX_ISSUE_ELEMENTS),
/* harmony export */   NESTED_SELECTOR_SEPARATOR: () => (/* binding */ NESTED_SELECTOR_SEPARATOR),
/* harmony export */   createScope: () => (/* binding */ createScope),
/* harmony export */   describeElements: () => (/* binding */ describeElements),
/* harmony export */   escapeCssIdentifier: () => (/* binding */ escapeCssIdentifier),
/* harmony export */   getCssSelector: () => (/* binding */ getCssSelector),
/* harmony export */   getHtmlSnippet: () => (/* binding */ getHtmlSnippet),
/* harmony export */   isAriaHidden: () => (/* binding */ isAriaHidden),
/* harmony export */   isRendered: () => (/* binding */ isRendered),
/* harmony export */   queryAll: () => (/* binding */ queryAll),
/* harmony export */   resolveSelector: () => (/* binding */ resolveSelector),
/* harmony export */   styleOf: () => (/* binding */ styleOf)
/* harmony export */ });
const MAX_ISSUE_ELEMENTS = 25;
const NESTED_SELECTOR_SEPARATOR = ' >>> ';
function getCssSelector(el) {
    const parts = [];
    let current = el;
    while (current && current !== current.ownerDocument.documentElement) {
        let segment = current.localName;
        if (current.id) {
            segment += `#${escapeCssIdentifier(current.id)}`;
            parts.unshift(segment);
            break;
        }
        const firstClass = current.getAttribute('class')?.trim().split(/\s+/)[0];
        if (firstClass)
            segment += `.${escapeCssIdentifier(firstClass)}`;
        const parent = current.parentElement;
        const siblings = Array.from((parent ?? current.parentNode)?.children ?? []).filter((c) => c.localName === current.localName);
        if (siblings.length > 1) {
            segment += `:nth-of-type(${siblings.indexOf(current) + 1})`;
        }
        parts.unshift(segment);
        current = parent;
    }
    const selector = parts.join(' > ') || el.localName;
    const container = getContainingElement(el);
    return container
        ? `${getCssSelector(container)}${NESTED_SELECTOR_SEPARATOR}${selector}`
        : selector;
}
function resolveSelector(selector) {
    let root = document;
    let found = null;
    for (const part of selector.split(NESTED_SELECTOR_SEPARATOR)) {
        if (!root)
            return null;
        try {
            found = root.querySelector(part);
        }
        catch {
            return null;
        }
        if (!found)
            return null;
        root =
            found.shadowRoot ??
                (found.localName === 'iframe' ? frameDocument(found) : null);
    }
    return found;
}
function getContainingElement(el) {
    const root = el.getRootNode();
    if ('host' in root)
        return root.host;
    if (root.nodeType === Node.DOCUMENT_NODE && root !== document) {
        return root.defaultView?.frameElement ?? null;
    }
    return null;
}
function getHtmlSnippet(el, maxLength = 120) {
    const raw = el.outerHTML;
    return raw.length > maxLength ? raw.slice(0, maxLength) + '\u2026' : raw;
}
function escapeCssIdentifier(value) {
    return Array.from(value)
        .map((char, index, chars) => {
        const code = char.codePointAt(0) ?? 0;
        if (code === 0)
            return '\uFFFD';
        const isDigit = code >= 0x30 && code <= 0x39;
        if ((code >= 0x1 && code <= 0x1f) ||
            code === 0x7f ||
            (isDigit && (index === 0 || (index === 1 && chars[0] === '-')))) {
            return `\\${code.toString(16)} `;
        }
        if (char === '-' && chars.length === 1)
            return '\\-';
        if (code >= 0x80 || /[\w-]/.test(char))
            return char;
        return `\\${char}`;
    })
        .join('');
}
function styleOf(el) {
    return (el.ownerDocument.defaultView ?? window).getComputedStyle(el);
}
function isRendered(el) {
    if (typeof el.checkVisibility === 'function') {
        return el.checkVisibility({ visibilityProperty: true });
    }
    for (let current = el; current; current = current.parentElement) {
        if (current.hasAttribute('hidden'))
            return false;
        if (styleOf(current).display === 'none')
            return false;
    }
    return styleOf(el).visibility !== 'hidden';
}
function isAriaHidden(el) {
    for (let current = el; current;) {
        if (current.closest('[aria-hidden="true"]'))
            return true;
        const root = current.getRootNode();
        current = 'host' in root ? root.host : null;
    }
    return false;
}
function frameDocument(el) {
    try {
        return el.contentDocument;
    }
    catch {
        return null;
    }
}
function createScope(includeFrames = false) {
    const elements = [];
    let nested = false;
    const visit = (root) => {
        for (const el of Array.from(root.querySelectorAll('*'))) {
            elements.push(el);
            const inner = el.shadowRoot ??
                (includeFrames && el.localName === 'iframe' ? frameDocument(el) : null);
            if (inner) {
                nested = true;
                visit(inner);
            }
        }
    };
    visit(document);
    return { elements: nested ? elements : null };
}
function queryAll(scope, selector) {
    return scope.elements
        ? scope.elements.filter((el) => el.matches(selector))
        : Array.from(document.querySelectorAll(selector));
}
function describeElements(elements) {
    const described = elements.slice(0, MAX_ISSUE_ELEMENTS).map((el) => ({
        selector: getCssSelector(el),
        htmlSnippet: getHtmlSnippet(el),
    }));
    return {
        count: elements.length,
        elements: described,
        selector: described[0]?.selector,
        htmlSnippet: described[0]?.htmlSnippet,
    };
}


/***/ }),
/* 4 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   DEFAULT_SETTINGS: () => (/* binding */ DEFAULT_SETTINGS),
/* harmony export */   SETTING_LIMITS: () => (/* binding */ SETTING_LIMITS),
/* harmony export */   STORAGE_KEY: () => (/* binding */ STORAGE_KEY)
/* harmony export */ });
const STORAGE_KEY = 'analyzerSettings';
const DEFAULT_SETTINGS = {
    accessibility: {
        enabled: true,
        missingAltDeduction: 3,
        missingAltCap: 25,
        unlabelledInputDeduction: 4,
        unlabelledInputCap: 20,
        headingHierarchyDeduction: 10,
        missingLanguageDeduction: 10,
        emptyLinkDeduction: 3,
        emptyLinkCap: 15,
        emptyButtonDeduction: 3,
        emptyButtonCap: 15,
    },
    seo: {
        enabled: true,
        titleMinLength: 10,
        titleMaxLength: 60,
        metaDescMinLength: 120,
        metaDescMaxLength: 160,
        noTitleDeduction: 25,
        noMetaDescDeduction: 20,
        noH1Deduction: 20,
        multipleH1Deduction: 15,
        shortTitleDeduction: 15,
        longTitleDeduction: 5,
        shortMetaDescDeduction: 10,
        longMetaDescDeduction: 5,
        noindexDeduction: 25,
        noViewportDeduction: 10,
        vagueLinkDeduction: 1,
        vagueLinkCap: 10,
    },
    performance: {
        enabled: true,
        imageMaxWidth: 1920,
        imageMaxHeight: 1080,
        lazyLoadThreshold: 3,
        externalResourcesThreshold: 10,
        externalResourcesDeductionPerResource: 2,
        externalResourcesDeductionCap: 15,
        inlineStylesThreshold: 20,
        externalLinksDeductionCap: 10,
        largeImageDeduction: 3,
        largeImageCap: 20,
        lazyLoadDeduction: 10,
        inlineStylesDeduction: 5,
        externalLinkDeduction: 1,
        lcpThresholdMs: 2500,
        lcpDeduction: 15,
        layoutShiftThreshold: 10,
        layoutShiftDeduction: 10,
        ttfbThresholdMs: 800,
        ttfbDeduction: 10,
        pageWeightThresholdKb: 3000,
        pageWeightDeduction: 10,
        requestCountThreshold: 100,
        requestCountDeduction: 5,
        oversizedImageRatio: 2,
        oversizedImageDeduction: 2,
        oversizedImageCap: 10,
    },
};
const SETTING_LIMITS = {
    accessibility: {
        missingAltDeduction: [0, 25],
        missingAltCap: [0, 100],
        unlabelledInputDeduction: [0, 25],
        unlabelledInputCap: [0, 100],
        headingHierarchyDeduction: [0, 50],
        missingLanguageDeduction: [0, 50],
        emptyLinkDeduction: [0, 25],
        emptyLinkCap: [0, 100],
        emptyButtonDeduction: [0, 25],
        emptyButtonCap: [0, 100],
    },
    seo: {
        titleMinLength: [1, 100],
        titleMaxLength: [1, 200],
        metaDescMinLength: [1, 300],
        metaDescMaxLength: [1, 500],
        noTitleDeduction: [0, 100],
        noMetaDescDeduction: [0, 100],
        noH1Deduction: [0, 50],
        multipleH1Deduction: [0, 50],
        shortTitleDeduction: [0, 100],
        longTitleDeduction: [0, 100],
        shortMetaDescDeduction: [0, 100],
        longMetaDescDeduction: [0, 100],
        noindexDeduction: [0, 100],
        noViewportDeduction: [0, 100],
        vagueLinkDeduction: [0, 25],
        vagueLinkCap: [0, 100],
    },
    performance: {
        imageMaxWidth: [1, 9999],
        imageMaxHeight: [1, 9999],
        lazyLoadThreshold: [0, 50],
        externalResourcesThreshold: [0, 100],
        externalResourcesDeductionPerResource: [0, 100],
        externalResourcesDeductionCap: [0, 100],
        inlineStylesThreshold: [0, 200],
        externalLinksDeductionCap: [0, 50],
        largeImageDeduction: [0, 25],
        largeImageCap: [0, 100],
        lazyLoadDeduction: [0, 100],
        inlineStylesDeduction: [0, 100],
        externalLinkDeduction: [0, 25],
        lcpThresholdMs: [100, 60000],
        lcpDeduction: [0, 100],
        layoutShiftThreshold: [0, 1000],
        layoutShiftDeduction: [0, 100],
        ttfbThresholdMs: [1, 60000],
        ttfbDeduction: [0, 100],
        pageWeightThresholdKb: [1, 100000],
        pageWeightDeduction: [0, 100],
        requestCountThreshold: [1, 10000],
        requestCountDeduction: [0, 100],
        oversizedImageRatio: [1, 20],
        oversizedImageDeduction: [0, 25],
        oversizedImageCap: [0, 100],
    },
};
Object.freeze(DEFAULT_SETTINGS.accessibility);
Object.freeze(DEFAULT_SETTINGS.seo);
Object.freeze(DEFAULT_SETTINGS.performance);
Object.freeze(DEFAULT_SETTINGS);


/***/ }),
/* 5 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   analyzeSEO: () => (/* binding */ analyzeSEO)
/* harmony export */ });
/* harmony import */ var _utils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(3);
/* harmony import */ var _shared_settings__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(4);


const VAGUE_LINK_TEXT = new Set([
    'click here',
    'click this',
    'go',
    'here',
    'information',
    'learn more',
    'more',
    'more info',
    'more information',
    'read more',
    'right here',
    'see more',
    'start',
    'this',
]);
function analyzeSEO(settings = _shared_settings__WEBPACK_IMPORTED_MODULE_1__.DEFAULT_SETTINGS.seo) {
    const issues = [];
    const suggestions = [];
    let score = 100;
    // Check for page title
    const title = document.title.trim();
    if (!title) {
        issues.push({
            ruleId: 'title-missing',
            type: 'Page Title',
            message: 'Page has no title',
            severity: 'high'
        });
        suggestions.push('Add a descriptive page title (50-60 characters recommended)');
        score -= settings.noTitleDeduction;
    }
    else if (title.length < settings.titleMinLength) {
        issues.push({
            ruleId: 'title-too-short',
            type: 'Page Title',
            message: 'Page title is too short',
            severity: 'medium'
        });
        suggestions.push('Make page title more descriptive (50-60 characters recommended)');
        score -= settings.shortTitleDeduction;
    }
    else if (title.length > settings.titleMaxLength) {
        issues.push({
            ruleId: 'title-too-long',
            type: 'Page Title',
            message: 'Page title is too long',
            severity: 'low'
        });
        suggestions.push('Shorten page title to 50-60 characters for better search results');
        score -= settings.longTitleDeduction;
    }
    // Check for meta description
    const metaDescription = document.querySelector('meta[name="description"]');
    if (!metaDescription || !metaDescription.getAttribute('content')?.trim()) {
        issues.push({
            ruleId: 'meta-description-missing',
            type: 'Meta Description',
            message: 'Missing meta description',
            severity: 'high'
        });
        suggestions.push('Add a meta description (150-160 characters recommended)');
        score -= settings.noMetaDescDeduction;
    }
    else {
        const content = metaDescription.getAttribute('content')?.trim() || '';
        if (content.length < settings.metaDescMinLength) {
            issues.push({
                ruleId: 'meta-description-too-short',
                type: 'Meta Description',
                message: 'Meta description is too short',
                severity: 'medium'
            });
            suggestions.push('Expand meta description to 150-160 characters');
            score -= settings.shortMetaDescDeduction;
        }
        else if (content.length > settings.metaDescMaxLength) {
            issues.push({
                ruleId: 'meta-description-too-long',
                type: 'Meta Description',
                message: 'Meta description is too long',
                severity: 'low'
            });
            suggestions.push('Shorten meta description to 150-160 characters');
            score -= settings.longMetaDescDeduction;
        }
    }
    // Check for H1 heading
    const scope = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.createScope)();
    const h1Elements = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'h1');
    const h1Count = h1Elements.length;
    if (h1Count === 0) {
        issues.push({
            ruleId: 'h1-missing',
            type: 'H1 Heading',
            message: 'No H1 heading found',
            severity: 'high'
        });
        suggestions.push('Add a main H1 heading to improve SEO and accessibility');
        score -= settings.noH1Deduction;
    }
    else if (h1Count > 1) {
        issues.push({
            ruleId: 'h1-multiple',
            type: 'H1 Heading',
            message: `Multiple H1 headings found (${h1Count})`,
            severity: 'medium',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(Array.from(h1Elements)),
        });
        suggestions.push('Use only one H1 heading per page');
        score -= settings.multipleH1Deduction;
    }
    const blockedFromIndexing = Array.from(document.querySelectorAll('meta[name="robots" i], meta[name="googlebot" i]')).some((meta) => /\b(noindex|none)\b/i.test(meta.getAttribute('content') ?? ''));
    if (blockedFromIndexing) {
        issues.push({
            ruleId: 'noindex',
            type: 'Indexing',
            message: 'Page is blocked from indexing by a robots meta tag',
            severity: 'high',
        });
        suggestions.push('Remove noindex from the robots meta tag if this page should appear in search results');
        score -= settings.noindexDeduction;
    }
    if (!document.querySelector('meta[name="viewport" i]')?.getAttribute('content')?.trim()) {
        issues.push({
            ruleId: 'viewport',
            type: 'Viewport',
            message: 'Missing viewport meta tag',
            severity: 'medium',
        });
        suggestions.push('Add <meta name="viewport" content="width=device-width, initial-scale=1">');
        score -= settings.noViewportDeduction;
    }
    const vagueLinks = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'a[href]').filter((link) => VAGUE_LINK_TEXT.has((link.textContent ?? '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()));
    if (vagueLinks.length > 0) {
        issues.push({
            ruleId: 'link-text',
            type: 'Link Text',
            message: `${vagueLinks.length} links have non-descriptive text`,
            severity: 'low',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(vagueLinks),
        });
        suggestions.push('Replace link text such as "click here" or "read more" with text that describes the destination');
        score -= Math.min(settings.vagueLinkCap, vagueLinks.length * settings.vagueLinkDeduction);
    }
    // Check for canonical URL
    const canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
        suggestions.push('Consider adding a canonical URL to prevent duplicate content issues');
    }
    // Check for Open Graph tags
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    if (!ogTitle || !ogDescription) {
        suggestions.push('Add Open Graph meta tags for better social media sharing');
    }
    return { score: Math.max(0, score), issues, suggestions };
}


/***/ }),
/* 6 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   analyzePerformance: () => (/* binding */ analyzePerformance)
/* harmony export */ });
/* harmony import */ var _utils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(3);
/* harmony import */ var _metrics__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(7);
/* harmony import */ var _shared_settings__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(4);



function analyzePerformance(settings = _shared_settings__WEBPACK_IMPORTED_MODULE_2__.DEFAULT_SETTINGS.performance) {
    const issues = [];
    const suggestions = [];
    let score = 100;
    // Check for large images
    const scope = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.createScope)();
    const images = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'img');
    const largeImages = Array.from(images).filter((img) => {
        return img.naturalWidth > settings.imageMaxWidth || img.naturalHeight > settings.imageMaxHeight;
    });
    const imagesWithUnknownDimensions = Array.from(images).filter((img) => img.naturalWidth === 0 || img.naturalHeight === 0);
    if (largeImages.length > 0) {
        issues.push({
            ruleId: 'image-size',
            type: 'Image Optimization',
            message: `${largeImages.length} images larger than ${settings.imageMaxWidth}x${settings.imageMaxHeight}`,
            severity: 'medium',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(largeImages),
        });
        suggestions.push('Optimize large images and use appropriate formats (WebP, AVIF)');
        score -= Math.min(settings.largeImageCap, largeImages.length * settings.largeImageDeduction);
    }
    if (imagesWithUnknownDimensions.length > 0) {
        suggestions.push(`${imagesWithUnknownDimensions.length} images could not be checked for intrinsic dimensions; verify they load successfully and inspect their source sizes`);
    }
    const pixelRatio = window.devicePixelRatio || 1;
    const oversizedImages = Array.from(images).filter((img) => img.clientWidth > 0 &&
        img.naturalWidth >
            img.clientWidth * pixelRatio * settings.oversizedImageRatio);
    if (oversizedImages.length > 0) {
        issues.push({
            ruleId: 'image-oversized',
            type: 'Image Sizing',
            message: `${oversizedImages.length} images are more than ${settings.oversizedImageRatio}x larger than displayed`,
            severity: 'low',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(oversizedImages),
        });
        suggestions.push('Serve images at the size they are displayed, using srcset for high-density screens');
        score -= Math.min(settings.oversizedImageCap, oversizedImages.length * settings.oversizedImageDeduction);
    }
    const { metrics, lcpElement } = (0,_metrics__WEBPACK_IMPORTED_MODULE_1__.readPageMetrics)();
    if (metrics.lcpMs !== undefined && metrics.lcpMs > settings.lcpThresholdMs) {
        issues.push({
            ruleId: 'largest-contentful-paint',
            type: 'Largest Contentful Paint',
            message: `Largest content painted after ${metrics.lcpMs} ms (target ${settings.lcpThresholdMs} ms)`,
            severity: metrics.lcpMs > 4000 ? 'high' : 'medium',
            ...(lcpElement ? (0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)([lcpElement]) : {}),
        });
        suggestions.push('Speed up the largest element: preload it, avoid lazy-loading it, and reduce render-blocking resources');
        score -= settings.lcpDeduction;
    }
    if (metrics.cls !== undefined &&
        metrics.cls * 100 > settings.layoutShiftThreshold) {
        issues.push({
            ruleId: 'layout-shift',
            type: 'Layout Shift',
            message: `Cumulative layout shift is ${metrics.cls} (target ${settings.layoutShiftThreshold / 100})`,
            severity: metrics.cls > 0.25 ? 'high' : 'medium',
        });
        suggestions.push('Reserve space for images, embeds and late-loading content with width and height or aspect-ratio');
        score -= settings.layoutShiftDeduction;
    }
    if (metrics.ttfbMs !== undefined && metrics.ttfbMs > settings.ttfbThresholdMs) {
        issues.push({
            ruleId: 'time-to-first-byte',
            type: 'Server Response',
            message: `Server responded after ${metrics.ttfbMs} ms (target ${settings.ttfbThresholdMs} ms)`,
            severity: 'medium',
        });
        suggestions.push('Reduce server response time with caching, a CDN, or faster back-end work');
        score -= settings.ttfbDeduction;
    }
    if (metrics.transferKb !== undefined &&
        metrics.transferKb > settings.pageWeightThresholdKb) {
        issues.push({
            ruleId: 'page-weight',
            type: 'Page Weight',
            message: `At least ${metrics.transferKb} KB transferred (target ${settings.pageWeightThresholdKb} KB)`,
            severity: 'medium',
        });
        suggestions.push('Reduce transferred bytes: compress and resize images, and remove unused scripts and styles');
        score -= settings.pageWeightDeduction;
    }
    if (metrics.requestCount !== undefined &&
        metrics.requestCount > settings.requestCountThreshold) {
        issues.push({
            ruleId: 'request-count',
            type: 'Request Count',
            message: `${metrics.requestCount} network requests (target ${settings.requestCountThreshold})`,
            severity: 'low',
        });
        suggestions.push('Reduce the number of requests by bundling, inlining small assets, or deferring non-critical ones');
        score -= settings.requestCountDeduction;
    }
    // Check for below-the-fold images without loading attribute
    const imagesWithoutLoading = Array.from(images).filter((img) => !img.getAttribute('loading') &&
        img.getBoundingClientRect().top + window.scrollY >= window.innerHeight);
    if (imagesWithoutLoading.length > settings.lazyLoadThreshold) {
        issues.push({
            ruleId: 'lazy-loading',
            type: 'Lazy Loading',
            message: `${imagesWithoutLoading.length} images below the fold without lazy loading`,
            severity: 'low',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(imagesWithoutLoading),
        });
        suggestions.push('Add loading="lazy" to images below the fold');
        score -= settings.lazyLoadDeduction;
    }
    // Check for external resources
    const externalResources = new Set();
    (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'script[src], link[rel~="stylesheet"][href]').forEach((resource) => {
        const attribute = resource.tagName.toLowerCase() === 'script' ? 'src' : 'href';
        const rawUrl = resource.getAttribute(attribute);
        if (!rawUrl)
            return;
        try {
            const url = new URL(rawUrl, window.location.href);
            if ((url.protocol === 'http:' || url.protocol === 'https:') &&
                url.origin !== window.location.origin) {
                externalResources.add(url.href);
            }
        }
        catch {
            // Ignore invalid resource URLs.
        }
    });
    const totalExternal = externalResources.size;
    if (totalExternal > settings.externalResourcesThreshold) {
        issues.push({
            ruleId: 'external-resources',
            type: 'External Resources',
            message: `${totalExternal} external resources detected`,
            severity: 'medium'
        });
        suggestions.push('Consider bundling or reducing external resources to improve load times');
        score -= Math.min(settings.externalResourcesDeductionCap, (totalExternal - settings.externalResourcesThreshold) *
            settings.externalResourcesDeductionPerResource);
    }
    // Check for inline styles
    const elementsWithInlineStyles = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, '[style]');
    if (elementsWithInlineStyles.length > settings.inlineStylesThreshold) {
        issues.push({
            ruleId: 'inline-styles',
            type: 'Inline Styles',
            message: `${elementsWithInlineStyles.length} elements with inline styles`,
            severity: 'low',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(Array.from(elementsWithInlineStyles)),
        });
        suggestions.push('Move inline styles to CSS files for better caching');
        score -= settings.inlineStylesDeduction;
    }
    // Check for new-tab external links without rel=noopener
    const externalLinks = (0,_utils__WEBPACK_IMPORTED_MODULE_0__.queryAll)(scope, 'a[href]').filter((link) => {
        const href = link.getAttribute('href');
        if (!href)
            return false;
        try {
            const target = new URL(href, window.location.href);
            return ((target.protocol === 'http:' || target.protocol === 'https:') &&
                target.hostname !== window.location.hostname);
        }
        catch {
            return false;
        }
    });
    const externalLinksWithoutRel = externalLinks.filter((link) => link.getAttribute('target')?.trim().toLowerCase() === '_blank' &&
        !/\b(noopener|noreferrer)\b/i.test(link.getAttribute('rel') ?? ''));
    if (externalLinksWithoutRel.length > 0) {
        issues.push({
            ruleId: 'external-links',
            type: 'External Links',
            message: `${externalLinksWithoutRel.length} external links open a new tab without rel="noopener"`,
            severity: 'low',
            ...(0,_utils__WEBPACK_IMPORTED_MODULE_0__.describeElements)(externalLinksWithoutRel),
        });
        suggestions.push('Add rel="noopener noreferrer" to external links that open in a new tab');
        score -= Math.min(settings.externalLinksDeductionCap, externalLinksWithoutRel.length * settings.externalLinkDeduction);
    }
    return {
        score: Math.max(0, score),
        issues,
        suggestions,
        ...(Object.keys(metrics).length > 0 ? { metrics } : {}),
    };
}


/***/ }),
/* 7 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cumulativeLayoutShift: () => (/* binding */ cumulativeLayoutShift),
/* harmony export */   readPageMetrics: () => (/* binding */ readPageMetrics)
/* harmony export */ });
const SESSION_GAP_MS = 1000;
const SESSION_MAX_MS = 5000;
function bufferedEntries(type) {
    if (typeof PerformanceObserver === 'undefined' ||
        !PerformanceObserver.supportedEntryTypes?.includes(type)) {
        return undefined;
    }
    try {
        const observer = new PerformanceObserver(() => { });
        observer.observe({ type, buffered: true });
        const entries = observer.takeRecords();
        observer.disconnect();
        return entries;
    }
    catch {
        return undefined;
    }
}
function cumulativeLayoutShift(entries) {
    let worst = 0;
    let current = 0;
    let windowStart = 0;
    let previous = 0;
    for (const entry of entries) {
        if (entry.hadRecentInput)
            continue;
        if (current > 0 &&
            entry.startTime - previous < SESSION_GAP_MS &&
            entry.startTime - windowStart < SESSION_MAX_MS) {
            current += entry.value;
        }
        else {
            current = entry.value;
            windowStart = entry.startTime;
        }
        previous = entry.startTime;
        worst = Math.max(worst, current);
    }
    return Math.round(worst * 1000) / 1000;
}
function readPageMetrics() {
    const metrics = {};
    let lcpElement;
    if (typeof performance !== 'undefined' &&
        typeof performance.getEntriesByType === 'function') {
        const navigation = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        if (navigation) {
            if (navigation.responseStart > 0) {
                metrics.ttfbMs = Math.round(navigation.responseStart);
            }
            const bytes = resources.reduce((total, resource) => total + (resource.transferSize || 0), navigation.transferSize || 0);
            metrics.transferKb = Math.round(bytes / 1024);
            metrics.requestCount = resources.length + 1;
        }
    }
    const paints = bufferedEntries('largest-contentful-paint');
    const lastPaint = paints?.[paints.length - 1];
    if (lastPaint) {
        metrics.lcpMs = Math.round(lastPaint.startTime);
        lcpElement = lastPaint.element ?? undefined;
    }
    const shifts = bufferedEntries('layout-shift');
    if (shifts)
        metrics.cls = cumulativeLayoutShift(shifts);
    return { metrics, lcpElement };
}


/***/ })
/******/ ]);
/************************************************************************/
/******/ // The module cache
/******/ const __webpack_module_cache__ = {};
/******/ 
/******/ // The require function
/******/ function __webpack_require__(moduleId) {
/******/ 	// Check if module is in cache
/******/ 	const cachedModule = __webpack_module_cache__[moduleId];
/******/ 	if (cachedModule !== undefined) {
/******/ 		return cachedModule.exports;
/******/ 	}
/******/ 	// Create a new module (and put it into the cache)
/******/ 	const module = __webpack_module_cache__[moduleId] = {
/******/ 		// no module.id needed
/******/ 		// no module.loaded needed
/******/ 		exports: {}
/******/ 	};
/******/ 
/******/ 	// Execute the module function
/******/ 	__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 
/******/ 	// Return the exports of the module
/******/ 	return module.exports;
/******/ }
/******/ 
/************************************************************************/
/******/ /* webpack/runtime/define property getters */
/******/ // define getter/value functions for harmony exports
/******/ __webpack_require__.d = (exports, definition) => {
/******/ 	for(var key in definition) {
/******/ 		if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 			Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 		}
/******/ 	}
/******/ };
/******/ 
/******/ /* webpack/runtime/hasOwnProperty shorthand */
/******/ __webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop));
/******/ 
/******/ /* webpack/runtime/make namespace object */
/******/ // define __esModule on exports
/******/ __webpack_require__.r = (exports) => {
/******/ 	Object.defineProperties(exports, { [Symbol.toStringTag]: { value: 'Module' }, __esModule: { value: true } });
/******/ };
/******/ 
/************************************************************************/
let __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   analyzePage: () => (/* binding */ analyzePage),
/* harmony export */   collectIssues: () => (/* binding */ collectIssues)
/* harmony export */ });
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   DEFAULT_SETTINGS: () => (/* reexport safe */ _shared_settings__WEBPACK_IMPORTED_MODULE_5__.DEFAULT_SETTINGS),
/* harmony export */   MAX_ISSUE_ELEMENTS: () => (/* reexport safe */ _content_utils__WEBPACK_IMPORTED_MODULE_4__.MAX_ISSUE_ELEMENTS),
/* harmony export */   NESTED_SELECTOR_SEPARATOR: () => (/* reexport safe */ _content_utils__WEBPACK_IMPORTED_MODULE_4__.NESTED_SELECTOR_SEPARATOR),
/* harmony export */   analyzeAccessibility: () => (/* reexport safe */ _content_analyzers_accessibility__WEBPACK_IMPORTED_MODULE_1__.analyzeAccessibility),
/* harmony export */   analyzePerformance: () => (/* reexport safe */ _content_analyzers_performance__WEBPACK_IMPORTED_MODULE_3__.analyzePerformance),
/* harmony export */   analyzeSEO: () => (/* reexport safe */ _content_analyzers_seo__WEBPACK_IMPORTED_MODULE_2__.analyzeSEO),
/* harmony export */   getCssSelector: () => (/* reexport safe */ _content_utils__WEBPACK_IMPORTED_MODULE_4__.getCssSelector),
/* harmony export */   getHtmlSnippet: () => (/* reexport safe */ _content_utils__WEBPACK_IMPORTED_MODULE_4__.getHtmlSnippet),
/* harmony export */   performQualityAnalysis: () => (/* reexport safe */ _content_analyze__WEBPACK_IMPORTED_MODULE_0__.performQualityAnalysis),
/* harmony export */   resolveSelector: () => (/* reexport safe */ _content_utils__WEBPACK_IMPORTED_MODULE_4__.resolveSelector)
/* harmony export */ });
/* harmony import */ var _content_analyze__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(1);
/* harmony import */ var _content_analyzers_accessibility__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(2);
/* harmony import */ var _content_analyzers_seo__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(5);
/* harmony import */ var _content_analyzers_performance__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(6);
/* harmony import */ var _content_utils__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(3);
/* harmony import */ var _shared_settings__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(4);
/**
 * Library entry point.
 *
 * The browser extension is one consumer of these analyzers, not their owner. Everything below
 * is pure DOM logic — no `browser.*`, no `chrome.*`, no extension lifecycle — so anything with
 * a live page can run it: a Playwright or Cypress spec, a headless-browser CI script, a
 * scratch console session.
 *
 * Bundled by `npm run build:lib` into `dist/lib/wqa.js` as a self-contained IIFE that assigns
 * `globalThis.WebQualityAnalyzer`. A test runner injects that file into a page and calls
 * `WebQualityAnalyzer.analyzePage()`.
 */








/**
 * Analyses the current page.
 *
 * The thresholds every check scores against are data, not constants, so a caller can tighten
 * or relax them without forking the analyzers. Overrides are merged per category over
 * {@link DEFAULT_SETTINGS}, so `{ seo: { enabled: false } }` disables SEO while leaving every
 * accessibility and performance threshold untouched.
 *
 * @example
 * // everything, default thresholds
 * const result = analyzePage();
 *
 * @example
 * // accessibility only
 * const a11y = analyzePage({
 *   seo: { enabled: false },
 *   performance: { enabled: false },
 * });
 */
function analyzePage(overrides = {}) {
    const settings = {
        accessibility: {
            ..._shared_settings__WEBPACK_IMPORTED_MODULE_5__.DEFAULT_SETTINGS.accessibility,
            ...overrides.accessibility,
        },
        seo: { ..._shared_settings__WEBPACK_IMPORTED_MODULE_5__.DEFAULT_SETTINGS.seo, ...overrides.seo },
        performance: { ..._shared_settings__WEBPACK_IMPORTED_MODULE_5__.DEFAULT_SETTINGS.performance, ...overrides.performance },
    };
    return (0,_content_analyze__WEBPACK_IMPORTED_MODULE_0__.performQualityAnalysis)(settings);
}
/**
 * Every issue found, flattened across categories and tagged with the category it came from.
 *
 * Assertions usually care about "which problems exist on this page", not the per-category
 * split — this saves every caller writing the same `Object.entries(...).flatMap(...)`.
 */
function collectIssues(result) {
    return Object.keys(result.categories).flatMap((category) => result.categories[category].issues.map((issue) => ({ ...issue, category })));
}

})();

const __webpack_exports__DEFAULT_SETTINGS = __webpack_exports__.DEFAULT_SETTINGS;
const __webpack_exports__MAX_ISSUE_ELEMENTS = __webpack_exports__.MAX_ISSUE_ELEMENTS;
const __webpack_exports__NESTED_SELECTOR_SEPARATOR = __webpack_exports__.NESTED_SELECTOR_SEPARATOR;
const __webpack_exports__analyzeAccessibility = __webpack_exports__.analyzeAccessibility;
const __webpack_exports__analyzePage = __webpack_exports__.analyzePage;
const __webpack_exports__analyzePerformance = __webpack_exports__.analyzePerformance;
const __webpack_exports__analyzeSEO = __webpack_exports__.analyzeSEO;
const __webpack_exports__collectIssues = __webpack_exports__.collectIssues;
const __webpack_exports__getCssSelector = __webpack_exports__.getCssSelector;
const __webpack_exports__getHtmlSnippet = __webpack_exports__.getHtmlSnippet;
const __webpack_exports__performQualityAnalysis = __webpack_exports__.performQualityAnalysis;
const __webpack_exports__resolveSelector = __webpack_exports__.resolveSelector;
export { __webpack_exports__DEFAULT_SETTINGS as DEFAULT_SETTINGS, __webpack_exports__MAX_ISSUE_ELEMENTS as MAX_ISSUE_ELEMENTS, __webpack_exports__NESTED_SELECTOR_SEPARATOR as NESTED_SELECTOR_SEPARATOR, __webpack_exports__analyzeAccessibility as analyzeAccessibility, __webpack_exports__analyzePage as analyzePage, __webpack_exports__analyzePerformance as analyzePerformance, __webpack_exports__analyzeSEO as analyzeSEO, __webpack_exports__collectIssues as collectIssues, __webpack_exports__getCssSelector as getCssSelector, __webpack_exports__getHtmlSnippet as getHtmlSnippet, __webpack_exports__performQualityAnalysis as performQualityAnalysis, __webpack_exports__resolveSelector as resolveSelector };
