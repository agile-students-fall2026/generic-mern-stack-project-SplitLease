# SplitLease

SplitLease is a communal financial and physical asset ledger designed for shared apartments. The platform acts as a centralized dashboard which helps track shared household assets, log shared expenses, calculate depreciation, manage move out buyouts, and establish roommate protocols.

## Product Vision Statement

To provide roommates with a transparent, unified system for managing shared expenses and physical assets, eliminating financial ambiguity during a lease term and simplifying the equity distribution process during move-outs during shared residential or commercial space.

**Minimum Viable Product**
The MVP provides the essential function to organize shared spaces.

- **Space & Member Management**
  - **Feature:** Secure user authentication (Login/Registration).
  - **Feature:** Create a new shared space (Household) or join an existing one using an auto generated invite code.
  - **Feature:** Manage members and user profiles, including preferred payment links.
- **Financial Tracking**
  - **Feature:** Log new shared bills and operating expenses.
  - **Feature:** View monthly expense summaries detailing amounts paid and amounts due per member.
- **Asset Ledger**
  - **Feature:** View a centralized list of shared physical assets (e.g. apartment furniture, studio equipment).
  - **Feature:** Add new physical assets with associated costs and descriptions.
- **Co-tenant Protocols**
  - **Feature:** Propose new household rules or agreements.
  - **Feature:** Review, approve, or request changes to pending protocols across the group.

## Team

- Victor Derani – [GitHub Profile](https://github.com/VictorDerani04)
- Haelyn Ryoo – [GitHub Profile](https://github.com/haelynr)
- James Shin – [GitHub Profile](https://github.com/jamesshin46)
- Yazid Alhamed – [GitHub Profile](https://github.com/Dizay-53)
- Adam Mekrami – [GitHub Profile](https://github.com/adammekrami)

## Project History & Contributing

SplitLease was conceptualized by a five person developer team during the Fall 2026 semester to address the common financial and communication friction points experienced in shared leases.

Contributions are welcome! Please review our contributing guidelines before submitting pull requests or opening issues.

- [How to Contribute (CONTRIBUTING.md)](./CONTRIBUTING.md)

## Live Deployment

- **Live App:** http://143.244.151.39
- **Demo Login:** 'demo@splitlease.com' / 'password123'

### Local Development

1. **Back end (`back-end/`):**
   - Create `back-end/.env` with `MONGODB_URI`, `JWT_SECRET`, `PORT=3000`, and `FRONT_END_URL=http://localhost:5173`.
   - Run `npm install`, `npm test` (Mocha/Chai unit & route tests), and `npm start`.
2. **Front end (`front-end/`):**
   - Run `npm install`, `npm run dev` (dev server) or `npm run build` (production bundle in `front-end/dist`).

### Running with Docker & Docker Compose

- Dockerfiles are provided in `back-end/Dockerfile` and `front-end Dockerfile` (multi-stage build serving `dist/` via Nginx and proxying `/api` to the back end).
- Docker Hub images:
  - `adammekrami/splitlease-backend:latest`
  - `adammekrami/splitlease-frontend:latest`
- With `back-end/.env` present locally, run the full stack via:
  ```bash docker compose up --build

  ```

Then open http://localhost:8080.

### Extra Credit (Sprint 4)

- Containerization (Docker & Docker Compose): Added back-end Dockerfile, front-end/Dockerfile (Nginx + Vite build), .dockerignore files, docker-compose.yml, and published images to Docker Hub (adammekrami/splitlease-backend and adammekrami/splitlease-frontend).
- Continuous Integration (GitHub Actions): .github/workflows/ci.yml runs npm test (Mocha/Chai) for back-end and npm run build for front-end on every push and pull_request.
- Continuous Deployment (GitHub Actions): .github/workflows/cd.yml runs after CI succeeds on master, syncing code to the DigitalOcean Droplet via rsync over SSH, rebuilding front-end/dist, and restarting the Express server under pm2.

## Deployment

The live app runs on a DigitalOcean Droplet at **http://143.244.151.39**.

- **Front-end:** the React/Vite app is built (`npm run build` in `front-end/`) and served by Nginx.
- **Back-end:** the Express server (`node server.js` in `back-end/`) runs on port 3000. Nginx forwards `/api/` and `/uploads/` requests to it.
- **Database:** MongoDB Atlas.
- **Docker:** `front-end/Dockerfile`, `back-end/Dockerfile`, and `docker-compose.yml` can run both parts in containers with `docker compose up -d --build` (front-end on port 8080, back-end on port 3000).

### Environment variables

The back-end needs a `back-end/.env` file, which is not in version control. It is shared with the course admins through the team messenger channel.

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Secret used to sign login tokens |
| `PORT` | Back-end port (defaults to `3000`) |
| `FRONT_END_URL` | Public front-end URL, used in password reset links |

## Project Documentation & Links

- **App Map & User Flows:** Refer to [UX-DESIGN.md](./UX-DESIGN.md) for a comprehensive breakdown of application pages, including the Household Dashboard, Asset List, and Protocols pages.
- **Static Wireframes:** Refer to [SplitLease WireFrame](<./SplitLease%20Wireframe%20(1).png>) for visual UI layouts.
- **Interactive Prototype:** View our mobile design on [Figma](https://www.figma.com/design/VO1pP1VP3VoojZfSfaGHOi/SplitLease-Wireframe?node-id=0-1&t=Sj07zKpfjAVpqvRv-1).
- **Project Repository:** [SplitLease GitHub Repo](https://github.com/agile-students-fall2026/generic-mern-stack-project-SplitLease/tree/master)
