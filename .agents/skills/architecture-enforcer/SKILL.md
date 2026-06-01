# Architecture Rules

- Never place business logic inside page.tsx
- Reusable UI must be in /components
- Database logic must stay in /lib
- Avoid giant components
- Prefer server components
- Keep API routes minimal

Before generating code:
- Check if component should be reusable
- Check if logic belongs in lib/
- Check if type should be shared