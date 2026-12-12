# Spendly — AI-Powered Personal Finance & Expense Tracking

**Track smarter. Spend better. Save more.**

Spendly is a modern, full-stack FinTech web application built with **React + Vite + Recharts** on the frontend and **FastAPI + SQLAlchemy + SQLite** on the backend. It helps users centralize daily income and expenses, import bank/UPI CSV statements safely, manage monthly budgets, track recurring subscriptions, plan savings goals, export reports, and chat with a data-grounded AI money assistant.

---

## Key Features

- **Real-Time Financial Dashboard:** Dynamic Balance, Income, Expenses, Savings, Category Breakdown progress bars, AI Money Insight card, and month-by-month selector.
- **Full Transaction Management:** Add, edit, delete, search, filter (by type, category, payment method, date range), sort, and view transaction details.
- **Streaming CSV Import & Safe Export:**
  - Streams arbitrarily large CSV files (1 MB chunks) with auto-delimiter detection (`,`, `;`, `\t`, `|`) and an interactive **Column Mapper** for custom/Kaggle datasets.
  - Auto-categorizes merchants (`Zomato`, `Uber`, `Airtel`, `Apollo`, `Netflix`, etc.), flags duplicate rows, blocks disguised binary files, and neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`).
  - Export filtered/monthly CSV reports and printable PDF financial summaries.
- **Interactive Analytics (Recharts):** Monthly Income vs Expenses bar chart, Category Distribution donut chart, Weekly Spending area chart, Savings Trend line chart, and Payment Method breakdown.
- **Monthly & Category Budgets:** Set overall monthly and category-wise budgets with real-time progress tracking and automatic **Approaching (80%+)** and **Exceeded (>100%)** warnings.
- **Subscription Tracker:** Track Monthly/Yearly/Quarterly/Weekly recurring plans, view upcoming renewals, log payments in 1 click (auto-advancing the next renewal date), and inspect payment history.
- **Savings Goals:** Create financial goals, track progress percentages and required monthly saving pace, and add contributions anytime.
- **Modular AI Money Assistant:** Answers natural-language questions (*"How much did I spend on food?"*, *"Compare this month with last month"*, *"How can I save ₹2,000 next month?"*) strictly grounded in the user's real SQLite data, with optional **Gemini API** integration via `backend/.env`.
- **Security & User Isolation:** PBKDF2-SHA256 salted password hashing, HMAC-signed Bearer session tokens, login rate limiting, per-user database isolation, strict Pydantic input validation, parameterized SQLAlchemy queries, and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`). Spendly never requests or stores UPI PINs, banking passwords, OTPs, or card CVVs.

---

## Tech Stack

- **Frontend:** React 19, Vite, JavaScript, CSS (Soft Light & Emerald Dark themes), Lucide React, Recharts, IndexedDB local fallback
- **Backend:** Python 3.13, FastAPI, Uvicorn, SQLAlchemy, Pydantic
- **Database:** SQLite (`spendly.db`, ready to switch to PostgreSQL via `DATABASE_URL`)

---

## Project Structure

```text
spendly/
├── backend/
│   ├── app/
│   │   ├── routers/          # auth, transactions, budgets, subscriptions, goals, ai
│   │   ├── services/         # auth security & modular AI assistant
│   │   ├── crud.py           # parameterized SQLAlchemy queries
│   │   ├── database.py       # SQLite / SQLAlchemy session config
│   │   ├── main.py           # FastAPI app, CORS, security headers
│   │   ├── models.py         # User, Transaction, Budget, Subscription, SavingsGoal
│   │   └── schemas.py        # Strict Pydantic validation schemas
│   ├── tests/
│   │   └── test_api.py       # Automated FastAPI & SQLite integration tests
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/       # DashboardCharts, TransactionsPage, BudgetsPage, SubscriptionsPage,
│   │   │                     # SavingsGoalsPage, AnalyticsPage, AiAssistantPage, SettingsPage, AuthScreen
│   │   ├── data/             # Categories, payment methods, icons
│   │   ├── utils/            # api.js, finance.js, csvParser.js, aiEngine.js, storage.js
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── index.css
│   └── vite.config.js        # Includes same-origin /api proxy to FastAPI
├── sample-data/
│   └── spendly_personal_finance_2026.csv
├── start-backend.ps1
└── README.md
```

---

## Running Locally (Windows PowerShell)

### 1. Start the FastAPI Backend
From the project root (`spendly/`):
```powershell
.\start-backend.ps1
```
Or manually inside `backend/`:
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app
```
Backend API & interactive docs run at `http://127.0.0.1:8000` and `http://127.0.0.1:8000/docs`.

### 2. Start the React Frontend
In a second terminal inside `frontend/`:
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173/` in your browser.

---

## Running Automated Tests & Checks

### Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

### Frontend Linter & Production Build
```powershell
cd frontend
npm run lint
npm run build
```

---

## Deploying to Production (Vercel + Render)

1. **Deploy the Backend on Render** (using `render.yaml`):
   * Create a new Web Service connected to your GitHub repo (`rootDir: backend`).
   * Render installs `requirements.txt` and starts `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
   * Set `ALLOWED_ORIGINS` to your deployed frontend URL (e.g., `https://spendly-app.vercel.app`).
2. **Deploy the Frontend on Vercel**:
   * Import your GitHub repo on Vercel with **Root Directory** set to `frontend`.
   * Add environment variable `VITE_API_URL` pointing to your Render backend URL (e.g., `https://spendly-api.onrender.com`).
   * Deploy (`frontend/vercel.json` handles client-side SPA routing).

