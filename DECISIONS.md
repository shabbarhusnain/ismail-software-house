# Decisions

## 2026-12-24

- **Branch:** implementation continues on `complete-app`; `main` remains untouched.
- **Database:** keep SQLite for local development/tests and PostgreSQL for production.
- **Architecture:** preserve Express and React rather than replacing working UI or framework choices.
- **Hosting:** follow the plan's Cloudflare Pages + Render + Neon + Brevo architecture.
- **No fake content:** omit case studies, testimonials and posts until real records exist.
- **No Appwrite:** do not reintroduce Appwrite scripts or SDK dependencies.
- **Current in-memory adapter split:** the PostgreSQL and SQLite servers are temporary implementations. Phase 1 consolidates them behind one repository/database interface.
- **Railway:** not used as a hosting dependency.
