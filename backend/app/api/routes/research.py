from fastapi import APIRouter

router = APIRouter(prefix="/api/research", tags=["Landing & Legal Metadata"])


@router.get("/metadata")
async def get_research_metadata():
    """
    Static NCRP 2025 & High Court proportionality legal research metadata for Screen 1 (Landing Page).
    Contains zero mock cases or dummy transactions.
    """
    return {
        "platform": "DHANREKHA",
        "tagline": "Offline-First Financial Forensics & Proportionate Micro-Lien Intelligence",
        "legalBenchmarks": [
            {
                "id": "ncrp-2025",
                "title": "NCRP 2025 Layering & Rapid Freeze Guidelines",
                "summary": (
                    "Cybercrime mule networks layer funds across multiple accounts within minutes via IMPS/UPI. "
                    "Investigating officers must separate high-velocity pass-through mule nodes from legitimate downstream merchants."
                ),
            },
            {
                "id": "hc-proportionality",
                "title": "High Court Proportionality Jurisprudence on Bank Freezes",
                "summary": (
                    "Multiple High Courts (Madras, Kerala, Delhi, Bombay) have directed that blanket debit freezes on "
                    "innocent commercial accounts for small disputed credits are disproportionate; liens should be strictly "
                    "restricted to the traceable disputed sum unless active mule layering is evidenced."
                ),
            },
        ],
        "faqs": [
            {
                "q": "Does DHANREKHA upload raw bank statements to external AI APIs?",
                "a": "No. Parsing, SHA-256 chain-of-custody hashing, UTR hop tracing, deterministic risk scoring, and PDF report generation execute locally with zero external API calls.",
            },
            {
                "q": "How is the proportionality safeguard triggered?",
                "a": "When traceable tainted inflow is under 5% of an account's current balance and the statement exhibits regular small retail credits, DHANREKHA classifies it as INNOCENT_MERCHANT and recommends MICRO_LIEN_ONLY.",
            },
            {
                "q": "Can an investigating officer override an automated recommendation?",
                "a": "Yes. Every manual override requires a written reason and is recorded in an immutable audit log stamped with the officer's badge ID and timestamp.",
            },
        ],
    }
