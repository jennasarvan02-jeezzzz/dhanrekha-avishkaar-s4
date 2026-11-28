# DHANREKHA — Offline-First Financial Forensics

Combined frontend + backend bundle for Team Catalyst.

## Project Structure

- `frontend/` — React + TypeScript + Vite + Tailwind CSS + `@xyflow/react` 8-screen web app
- `backend/` — Python FastAPI + SQLAlchemy + ReportLab + pdfplumber forensics engine

## Quick Start

### 1. Start the Backend (`http://127.0.0.1:8000`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

*(On macOS/Linux: `source .venv/bin/activate` instead of `.\.venv\Scripts\Activate.ps1`.)*

### 2. Start the Frontend (`http://localhost:5173`)

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 3. Open the App

Visit `http://localhost:5173` in your browser.
