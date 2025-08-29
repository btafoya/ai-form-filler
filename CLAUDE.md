# CLAUDE.md

## Architecture (Keeps You Sane)

This project implements an AI-driven web form filler using Claude Code
and an MCP like Playwright or Puppeteer. The approach balances
deterministic automation with AI assistance.

------------------------------------------------------------------------

### Deterministic Core + AI Assist

#### Phase 1 --- Discover

-   Use Google Sheet for url list.
-   Crawl the DOM for input elements.\
-   Collect metadata: labels, placeholders, `autocomplete`, `name`,
    `id`, `aria-label`, and surrounding text.

#### Phase 2 --- Map

-   Attempt exact or heuristic matches between intent keys and form
    fields.\
-   Only fall back to LLM resolution when ambiguities occur (e.g., "SSN"
    vs "Tax ID").\
-   Integrate with a memory MCP or external data store (Google Sheet,
    database) to map form fields to stored data.

#### Phase 3 --- Fill & Validate

-   Type values into inputs.\
-   Choose options from dropdowns.\
-   Toggle radio buttons and checkboxes.\
-   Upload files when required.\
-   Execute site-side JavaScript validations to ensure data passes
    constraints.

#### Phase 4 --- Submit & Verify

-   Trigger form submission by clicking the submit button.\
-   Wait for navigation or network idle states (XHR completion).\
-   Confirm success by detecting banners, URL changes, or other rules.

#### Phase 5 --- Cache Schema

-   Persist final selector map per site (key → selector).\
-   Use cached schemas for deterministic and fast refills in the future.
-   

#### Phase 6 --- Save form url and data field key-value pairs

-   Persist final selector map per site (key → selector).\
-   Use cached schemas for deterministic and fast refills in the future.

------------------------------------------------------------------------

## Notes

-   AI assists in ambiguous cases, but deterministic rules ensure
    reliability.\
-   Cached schemas reduce reliance on the LLM after the first successful
    fill.\
-   This architecture supports extensibility for multi-step wizards,
    validation loops, and compliance auditing.
