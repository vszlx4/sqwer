/** Legal document register: reference, version, effective date. Bump version and date on substantive changes. */
export interface LegalDocument {
	ref: string;
	title: string;
	href: string;
	version: string;
	/** Effective date, ISO 8601; shown through `formatDay`. */
	effectiveIso: string;
	summary: string;
}

export const LEGAL_DOCUMENTS = {
	terms: {
		ref: 'SQW-LGL-001',
		title: 'Terms and Conditions',
		href: '/terms',
		version: '2.2',
		effectiveIso: '2026-10-16',
		summary: 'The agreement between you and squirble: accounts, acceptable use, intellectual property, liability and disputes.'
	},
	privacy: {
		ref: 'SQW-LGL-002',
		title: 'Privacy Policy',
		href: '/privacy',
		version: '2.9',
		effectiveIso: '2026-11-15',
		summary: 'What personal data squirble processes, why, on what legal basis, for how long, with whom, and your rights.'
	},
	cookies: {
		ref: 'SQW-LGL-003',
		title: 'Cookie and Storage Policy',
		href: '/cookies',
		version: '2.6',
		effectiveIso: '2026-11-14',
		summary: 'The single strictly necessary cookie, the analytics identifiers kept only with your consent, and every item squirble keeps in your browser.'
	},
	copyright: {
		ref: 'SQW-LGL-004',
		title: 'Content and Copyright Policy',
		href: '/copyright',
		version: '1.2',
		effectiveIso: '2026-10-28',
		summary: 'Rules for profile pictures and other content you provide, how to report infringement, and the mature words in the larger word lists.'
	},
	accessibility: {
		ref: 'SQW-LGL-005',
		title: 'Accessibility Statement',
		href: '/accessibility',
		version: '1.1',
		effectiveIso: '2026-11-14',
		summary: 'The accessibility standard squirble aims to meet, known limitations and how to request help.'
	},
	security: {
		ref: 'SQW-LGL-006',
		title: 'Security and Vulnerability Disclosure Policy',
		href: '/security',
		version: '1.1',
		effectiveIso: '2026-11-03',
		summary: 'How squirble protects the service and your data, and how to report a vulnerability.'
	}
} as const satisfies Record<string, LegalDocument>;

export type LegalKey = keyof typeof LEGAL_DOCUMENTS;

/** Terms and Privacy versions recorded with each new account. */
export const ACCEPTANCE_VERSION = `terms-${LEGAL_DOCUMENTS.terms.version}+privacy-${LEGAL_DOCUMENTS.privacy.version}`;

/** Most recent effective date across all documents (ISO 8601), shown in the legal center. */
export const LEGAL_UPDATED = '2026-11-15';
