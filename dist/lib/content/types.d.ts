export interface AnalysisResult {
    score: number;
    pageInfo: {
        url: string;
        title: string;
        timestamp: string;
    };
    categories: {
        accessibility: CategoryResult;
        seo: CategoryResult;
        performance: CategoryResult;
    };
}
export interface CategoryResult {
    score: number;
    issues: Issue[];
    suggestions: string[];
}
export interface IssueElement {
    selector: string;
    htmlSnippet: string;
}
export interface Issue {
    ruleId: string;
    type: string;
    message: string;
    severity: 'high' | 'medium' | 'low';
    selector?: string;
    htmlSnippet?: string;
    count?: number;
    elements?: IssueElement[];
}
