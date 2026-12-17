# Privacy and terms

Branch: `feature/privacy-terms`, created from `feature/frontend-backend-integration`.

## Implementation

- `/privacidad` and `/terminos`, with `/privacy` and `/terms` aliases and optional trailing slashes.
- Full text in Spanish, English, and Portuguese, selected through the global language setting.
- Footer links, a section index, and links between the two documents.
- Document title and focus on the heading when each page opens, with back and forward navigation supported.
- Public access independent of backend services.

## Content reviewed

The review covered connected orders, employee and chat data, Nginx logs, the local language preference, and demo orders in localStorage. The public contact form and chat are demos and are not presented as channels for real requests. The flow collects no card data.

The user confirmed that the project has no public email yet. The text directs questions to the team through the person or channel that provides access. It specifies no invented business operator, address, email, jurisdiction, or automatic deletion period.

The texts describe an academic project. Before commercial use, the team must complete and verify the controller's identity and contact information, hosting and recipients, terms for processing real data, and retention criteria. The policy was updated when authentication routes were enabled to cover email, password hashes, and the seven-day session cookie. Review it again when enabling Google OAuth or other processing that changes these details.

## Editorial sources

The transparency guidance from the [European Commission](https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/obligations_en) and the [Data Protection Commission](https://www.dataprotection.ie/en/individuals/know-your-rights/right-be-informed-transparency-article-13-14-gdpr) informed the structure for purposes, access, retention, and contact. This review alone does not determine the rules applicable to future commercial use.

## Checks

The frontend built successfully and 95 tests passed, including 12 new tests. They cover direct access without a backend, routes and aliases, footer links, links between documents, browser history, titles, focus, and language switching.

Visual browser review is pending because the browser control environment failed to start.
