# Notomate web app

React 19, TypeScript, Vite and Tailwind CSS. How to run it is in [CONTRIBUTING.md](../CONTRIBUTING.md).

| Path | What it is |
| --- | --- |
| `src/api` | Calls to the backend |
| `src/pages` | One component per route; the routes are in `src/App.tsx` |
| `src/components` | Shared components; the basic ones are in `components/ui` |
| `src/stores` | Client state (zustand). Server data is in React Query |
| `src/locales` | The interface texts, one folder per language |

`npm run lint` fails on new problems only; the known ones are listed in `eslint-suppressions.json`.
