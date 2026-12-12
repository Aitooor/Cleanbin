# Contributing to Cleanbin

Start with [good first issues](https://github.com/Aitooor/Cleanbin/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) or describe a reproducible problem. Include browser, Node version, database engine and expected behavior. Replace real paste content, email addresses, tokens and URL fragments with dummy values.

1. Fork the repository, branch from dev and use Node 22. Follow [local setup](README.md#local-development) with a disposable database.
2. Keep the change focused. Include a regression test for behavior changes and before/after screenshots for UI changes.
3. Run `npm run typecheck`, `npm test`, `npm run build` and `VITE_DEMO_MODE=1 npm run build:demo` in Bash. If changing persistence, test container recreation with sample data.
4. Open a PR targeting **dev**. Describe the user impact, test results and any migration or rollback steps. Never commit .env or local data.

For potential vulnerabilities, use GitHub private vulnerability reporting if available or contact the maintainer privately before sharing reproduction details.
