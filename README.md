# DHANREKHA
### Offline-First Financial Forensics & Transaction Tracing Platform

**Avishkaar Hackathon | Team Catalyst**

Dhanrekha is a financial forensics platform designed to help investigators analyze suspicious financial transactions, trace fund movement across accounts, identify potential money trails, and generate structured investigation reports.

The platform combines transaction analysis, account relationship visualization, evidence handling, and risk assessment in a unified interface.

## 🎯 Problem Statement

Financial fraud investigations often involve large volumes of transaction records spread across multiple accounts and bank statements. Manually identifying suspicious transfers, tracing the movement of funds, and understanding complex transaction networks can be time-consuming.

## 💡 Our Solution

Dhanrekha provides a centralized platform for financial transaction analysis and investigation. It helps organize financial evidence, analyze transaction relationships, visualize fund flows, and support investigation decisions.

## ✨ Key Features

- **Bank Statement Analysis:** Upload and process financial statement documents.
- **Transaction Tracing:** Analyze transaction flows and identify connected accounts.
- **UTR-Based Reconciliation:** Identify related transaction entries using UTR references.
- **Fund Flow Visualization:** Explore account-to-account transaction networks.
- **Risk Assessment:** Generate account-level risk indicators.
- **Investigation Dashboard:** Manage cases and review investigation insights.
- **Evidence Management:** Maintain file integrity information for uploaded evidence.
- **Report Generation:** Generate structured PDF investigation reports.
- **Offline-First Approach:** Designed with local database support and offline-oriented workflows.

## 🛠️ Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- React Flow (@xyflow/react)

### Backend
- Python
- FastAPI
- SQLAlchemy
- ReportLab
- pdfplumber

### Data & Analysis
- SQLite
- Supabase integration
- SHA-256 file hashing
- Transaction graph analysis

## 🏗️ Project Structure

```text
dhanrekha-avishkaar-s4/
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── lib/
│       ├── pages/
│       └── types/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── db/
│   │   ├── schemas/
│   │   └── services/
│   ├── tests/
│   └── requirements.txt
│
└── README.md
```

## 🚀 Getting Started

### Prerequisites
- Python 3.10+
- Node.js and npm

### 1. Clone the Repository

```bash
git clone https://github.com/jennasarvan02-jeezzzz/dhanrekha-avishkaar-s4.git
cd dhanrekha-avishkaar-s4
```

### 2. Start the Backend

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

Windows:
```powershell
.venv\Scripts\Activate.ps1
```

Linux/macOS:
```bash
source .venv/bin/activate
```

Install dependencies and start:

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 3. Start the Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

### 4. Access the Application

Open:

http://localhost:5173

Backend API documentation:

http://127.0.0.1:8000/docs

## 👥 Team Catalyst

| Name | Role |
|---|---|
| SARVAN JENNA | Team Lead |
| KARTHIK BEHARA | Team Member |
| HUSNA BEGUM | Team Member |
| BUSI SRAVANI | Team Member |

## 🔮 Project Vision

Our vision is to simplify financial investigations by making complex transaction trails easier to analyze, understand, and investigate through an integrated digital platform.

## ⚠️ Disclaimer

Dhanrekha is a hackathon project and an investigation-support prototype. Its analytical outputs are intended to assist human review and should not be treated as independently verified legal findings.

---

**Built with dedication by Team Catalyst for Avishkaar Hackathon.**
