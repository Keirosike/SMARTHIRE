# SmartHire workspace

Keep routes and layouts in `app/` and reusable components in the matching folder under `components/`. Store local credentials in `.env.local`.

Build new UI mobile-first with Tailwind and reuse the SmartHire typography, color tokens, containers, inputs, and dashboard controls. Start forms in one column, keep keyboard focus visible, and allow content to wrap without hiding page overflow. Use stacked cards or an accessible, labelled scroll region for wide tables. Keep sensitive workflows and permissions independent of visual layout.

Add new screens and important UI states to `tests/responsive/browser.mjs`. Run the responsive checks at every configured width, including 320 px, and verify focused form controls in a shortened viewport.
