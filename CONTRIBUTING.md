# Contributing to FOGI Tools

Thanks for helping improve FOGI Tools. Small, focused, well-tested contributions are especially welcome.

## Ways to contribute

- Fix a bug or broken link.
- Improve accessibility, responsive behavior or performance.
- Improve an existing tool.
- Add a genuinely useful browser-based tool.
- Improve documentation or report an issue.

## Development workflow

1. Fork the repository.
2. Clone your fork and create a feature branch.
3. Make your changes.
4. Run the site locally with `python -m http.server 8000` and open `http://localhost:8000`.
5. Test the changed page at desktop and mobile widths.
6. Open a pull request against `main`.

## Code guidelines

- Prefer semantic HTML and accessible labels.
- Keep the project lightweight. Avoid frameworks or dependencies unless they add clear value.
- Use descriptive file names and relative links.
- Do not add dead buttons, fake metrics, placeholder testimonials or misleading feature claims.
- Do not commit secrets, API keys, credentials or private data.
- If a feature depends on an external API, document the dependency and required configuration. Never put private API keys in client-side JavaScript.
- Explain browser support and limitations where relevant.

## Pull request checklist

- [ ] The change has a clear purpose.
- [ ] Links and interactions work.
- [ ] Layout is usable on mobile and desktop.
- [ ] Keyboard navigation and visible focus states are preserved.
- [ ] No secrets or personal data are included.
- [ ] Documentation is updated when needed.
