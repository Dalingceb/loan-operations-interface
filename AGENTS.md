<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Application conventions

- Keep financial calculations in the browser-safe loan model and cover them with unit tests so every view uses the same balances and status rules.
- The ledger is shared by the members listed in `src/lib/workspace.server.ts`: authenticate every server function, check the role there, then use the admin client scoped to `WORKSPACE_ID` (RLS stays owner-scoped for direct access); enforce repayment balance limits under a database row lock to prevent concurrent overpayments.
- Require sign-in before showing the workspace and never seed demo records, so every figure comes from the user's own ledger.
- Share the portfolio provider across content routes; keep page-specific metadata on each leaf route.
- Use the same public SVG brand asset for the displayed logo and favicon so the two stay consistent.
- Keep the ledger storage id stable when member responsibilities change, so existing loans remain in the shared workspace.
- Student loan requests are separate from disbursed loans; students read only their own requests and documents, while authenticated workspace review uses a checked server role and only the manager may decide requests.
- Public student pages offer inline Google sign-in; never query private requests from a public route loader or automatically create a loan when a request is approved.
