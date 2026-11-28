import { ArrowDown, ArrowRight, ArrowUpRight, ChevronDown, Copy, Menu, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import CursorFlowCanvas from '../components/CursorFlowCanvas';
import { Dialog } from '../components/ui/Dialog';
import { useForensics } from '../context/ForensicContext';

const sections = [
  ['#problem', 'Problem & Scale'],
  ['#workflow', 'How It Works'],
  ['#topology', 'Process Topology'],
  ['#evidence', 'Judicial Evidence'],
  ['#faq', 'FAQ'],
];

const topologyStages = ['Statement Ingestion', 'SHA-256 Custody', 'UTR Multigraph', 'Risk Scoring', 'Micro-Lien / Freeze'];
const researchLinks = [
  ['MHA / NCRP-CFCFRMS SOP', 'https://cdnbbsr.s3waas.gov.in/s3bc7f621451b4f5df308a8e098112185d/uploads/2026/06/202606181689326167.pdf'],
  ['PIB 2025 Cyber-Fraud Data', 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2226441'],
  ['Delhi HC W.P.(C) 15066/2024', 'https://indiankanoon.org/doc/19419922/'],
  ['Delhi HC W.P.(C) 17905/2024', 'https://indiankanoon.org/doc/131354096/'],
  ['Kerala HC W.P.(C) 43188/2025', 'https://indiankanoon.org/doc/120675921/'],
];
const instituteEmail = 'principal@vignanlara.org';

const entranceEase = [0.22, 1, 0.36, 1] as const;
const heroTitle = 'DHANREKHA';

function zoomHeroLetters(event: PointerEvent<HTMLHeadingElement>) {
  if (event.pointerType === 'touch') return;

  const title = event.currentTarget;
  const bounds = title.getBoundingClientRect();
  if (!bounds.width) return;

  const pointerX = (event.clientX - bounds.left) * title.offsetWidth / bounds.width;
  const letters = Array.from(title.children) as HTMLSpanElement[];
  const centers = letters.map(letter => letter.offsetLeft + letter.offsetWidth / 2);

  letters.forEach((letter, index) => {
    const center = centers[index];
    const neighbor = centers[index + (pointerX < center ? -1 : 1)];
    const distance = Math.abs(pointerX - center) / (Math.abs((neighbor ?? center) - center) || letter.offsetWidth);
    const zoom = distance <= 1 ? 0.18 - 0.11 * distance : Math.max(0, 0.07 * (3 - 2 * distance));
    letter.style.setProperty('--letter-scale', String(1 + zoom));
  });
}

function resetHeroLetters(event: PointerEvent<HTMLHeadingElement>) {
  for (const letter of event.currentTarget.children) {
    (letter as HTMLSpanElement).style.removeProperty('--letter-scale');
  }
}

export default function LandingPage() {
  const { officer } = useForensics();
  const reduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  const reveal = (delay: number, y = 12) => ({
    initial: reduceMotion ? false as const : { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduceMotion ? 0 : 0.8, delay: reduceMotion ? 0 : delay, ease: entranceEase },
  });

  return <div className="landing">
    <CursorFlowCanvas />
    <motion.header className="site-header" {...reveal(0.85, 0)} onKeyDown={event => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className="site-bar shell">
        <a className="brand" href="#top" aria-label="DHANREKHA home">
          <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
          <strong>DHANREKHA</strong>
        </a>
        <button ref={menuButton} type="button" className="icon-button site-menu-toggle"
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-controls="site-nav"
          aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav id="site-nav" className={menuOpen ? 'site-nav site-nav-open' : 'site-nav'} aria-label="Main navigation">
          {sections.map(([href, label]) => <a href={href} key={href} onClick={() => setMenuOpen(false)}>{label}</a>)}
        </nav>
        <Link className="button button-neutral button-small site-launch" to={officer ? '/dashboard/upload' : '/login'}>
          Launch Workspace <ArrowUpRight size={16} />
        </Link>
      </div>
    </motion.header>
    <main>
      <section className="hero shell" id="top" aria-labelledby="hero-title">
        <motion.div className="hero-title-wrap"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.65, ease: entranceEase }}>
          <h1 id="hero-title" aria-label={heroTitle}
            onPointerMove={reduceMotion ? undefined : zoomHeroLetters}
            onPointerLeave={resetHeroLetters} onPointerCancel={resetHeroLetters}>
            {Array.from(heroTitle, (letter, index) => (
              <span className="hero-letter" key={index} aria-hidden="true">{letter}</span>
            ))}
          </h1>
        </motion.div>
        <motion.p className="hero-tagline" {...reveal(0.55)}>Every Rupee Traced. Every Freeze Justified.</motion.p>
        <motion.p className="hero-description" {...reveal(0.68)}>An offline-first investigation-support workspace that transforms fragmented multi-bank statements into structured transaction intelligence, reconstructs multi-layer mule money trails, and calculates proportionate micro-liens to protect legitimate account holders.</motion.p>
        <motion.div className="hero-actions" {...reveal(0.82)}>
          <Link className="button button-neutral" to="/login">Access Officer Workspace <ArrowRight size={18} /></Link>
          <a className="button button-secondary" href="#workflow">Explore Investigation Flow <ArrowDown size={16} /></a>
        </motion.div>
      </section>
      <motion.section className="page-section shell" id="problem" aria-labelledby="problem-title" {...reveal(1)}>
        <div className="section-heading">
          <h2 id="problem-title">National Scale &amp; Problem Discovery</h2>
        </div>
        <dl className="metrics-grid">
          <div className="metric panel">
            <dt>NCRP Financial-Fraud Complaints in 2025</dt>
            <dd className="metric__value mono">24.02 Lakh</dd>
            <dd className="metric__source">Source: MHA / PIB, Feb 2026</dd>
          </div>
          <div className="metric panel">
            <dt><span className="mono">814%</span> Surge in Reported Cyber-Fraud Complaints (2021 to 2025)</dt>
            <dd className="metric__value mono">9.1× Increase</dd>
          </div>
          <div className="metric panel">
            <dt>Total Financial Fraud Amount Reported in 2025 Alone</dt>
            <dd className="metric__value mono">₹22,495 Crore</dd>
          </div>
          <div className="metric panel">
            <dt>Saved via CFCFRMS Intervention Across <span className="mono">23.61 Lakh+</span> Complaints</dt>
            <dd className="metric__value mono">&gt; ₹8,189 Crore</dd>
          </div>
        </dl>
      </motion.section>

      <motion.section className="page-section shell" id="workflow" aria-labelledby="workflow-title" {...reveal(1.05)}>
        <div className="section-heading">
          <h2 id="workflow-title">How It Works</h2>
        </div>
        <ol className="workflow-grid">
          <li className="workflow-card panel">
            <h3>Offline-First Multi-Bank Statement Ingestion</h3>
            <p>Ingests heterogeneous statements (<span className="mono">PDF, CSV, XLSX</span>) from SBI, HDFC, ICICI, and Axis completely locally on the officer's machine.</p>
            <p>Locks every file with a <strong><span className="mono">SHA-256</span> Cryptographic Hash</strong> before parsing to preserve an admissible <strong>Chain of Custody</strong>.</p>
          </li>
          <li className="workflow-card panel">
            <h3>Narration Decoding &amp; Cross-Bank Hop Linking</h3>
            <p>Standardises messy bank narrations into a <strong>Standardised Transaction Schema</strong> (<span className="mono">UPI, IMPS, NEFT, RTGS, ATM</span>).</p>
            <p>Performs <strong><span className="mono">UTR</span> / Reference ID Deduplication</strong> across separate bank files to reconstruct a <strong>Directed Timestamped Multigraph</strong> with exact <strong>Hop Velocity (Time Delta)</strong>.</p>
          </li>
          <li className="workflow-card panel">
            <h3>Tainted-Amount Trace &amp; Explainable Risk Scoring</h3>
            <p>Separates illicit <strong>Tainted Funds</strong> from legitimate pre-existing balances (<strong>Mixed-Fund Separation</strong>).</p>
            <p>Assigns a transparent <strong><span className="mono">0–100</span> Investigative Attention Score</strong> using rule-based <strong>Explainable Risk Indicators</strong> (Rapid Pass-Through, Fan-Out / Fan-In Pattern, Layering Depth)—zero black-box AI guesses.</p>
          </li>
          <li className="workflow-card panel">
            <h3>Proportionality Safeguard &amp; Legal Requisitions</h3>
            <p>Generates court-ready <strong>Micro-Lien Request PDFs (Disputed Amount Only)</strong> for innocent merchants alongside <strong>Full-Account Restriction Requests</strong> for high-risk mule accounts, backed by an <strong>Append-Only Officer Override Audit Log</strong>.</p>
          </li>
        </ol>
      </motion.section>

      <motion.section className="page-section shell" id="topology" aria-labelledby="topology-title" {...reveal(1.05)}>
        <div className="section-heading"><h2 id="topology-title">Process Topology</h2></div>
        <ol className="topology-grid" aria-label="Deterministic investigation pipeline">
          {topologyStages.map((stage, index) => (
            <li key={stage} className="topology-stage panel">
              {stage}
              {index < topologyStages.length - 1 && <ArrowRight className="topology-arrow" size={16} aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </motion.section>

      <motion.section className="page-section shell" id="evidence" aria-labelledby="evidence-title" {...reveal(1.1)}>
        <div className="section-heading">
          <h2 id="evidence-title">Judicial Evidence</h2>
        </div>
        <div className="evidence-grid">
          <article className="case-card panel">
            <header className="case-card__header">
              <h3>Pawan Kumar Rai v. Union of India</h3>
              <p className="case-card__citation">Delhi High Court <span className="mono">W.P.(C) 15066/2024</span></p>
            </header>
            <div className="case-card__facts">
              <h4>The Facts</h4>
              <p>A street-food vendor's entire account holding <strong className="mono">₹1,22,556</strong> was frozen over a single disputed <strong className="mono">₹105</strong> UPI payment.</p>
            </div>
            <div className="case-card__outcome">
              <h4>Judicial Ruling</h4>
              <p>Court ordered defreezing with a proportionate lien restricted strictly to <strong className="mono">₹105</strong>.</p>
            </div>
          </article>
          <article className="case-card panel">
            <header className="case-card__header">
              <h3>Neelkanth Pharma Logistics Pvt. Ltd. v. Union of India</h3>
              <p className="case-card__citation">Delhi High Court <span className="mono">W.P.(C) 17905/2024</span></p>
            </header>
            <div className="case-card__facts">
              <h4>The Facts</h4>
              <p>A business account with a <strong className="mono">₹93.50 Crore</strong> balance faced a complete debit freeze over a <strong className="mono">₹200</strong> disputed credit.</p>
            </div>
            <div className="case-card__outcome">
              <h4>Judicial Ruling</h4>
              <p>Restricted lien to the identifiable <strong className="mono">₹200</strong> disputed sum, highlighting the need for proportionality.</p>
            </div>
          </article>
          <article className="case-card panel">
            <header className="case-card__header">
              <h3>Sinana Farvin v. Kerala Gramin Bank</h3>
              <p className="case-card__citation">Kerala High Court <span className="mono">W.P.(C) 43188/2025</span></p>
            </header>
            <div className="case-card__facts">
              <h4>The Facts</h4>
              <p>Examined transaction layer depth, velocity, frequency, and legitimate income patterns to distinguish genuine accounts from active mule accounts.</p>
            </div>
            <div className="case-card__outcome">
              <h4>DHANREKHA Takeaway</h4>
              <p>Surfaces explainable pattern evidence so officers justify every freeze or micro-lien with precision.</p>
            </div>
          </article>
        </div>
      </motion.section>

      <motion.section className="page-section shell faq" id="faq" aria-labelledby="faq-title" {...reveal(1.15)}>
        <div className="section-heading">
          <h2 id="faq-title">FAQ</h2>
        </div>
        <div className="faq__items">
          <details className="faq-item panel" name="faq" open>
            <summary>How does DHANREKHA protect sensitive citizen and banking data during an investigation?<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>DHANREKHA operates on an Offline-First Local Engine. All statement parsing, graph reconstruction, and PDF generation run strictly inside the local device memory—zero bank statements or PII are ever uploaded to external clouds or third-party AI APIs.</p>
          </details>
          <details className="faq-item panel" name="faq">
            <summary>Does DHANREKHA replace NCRP, CFCFRMS, or existing police workflows?<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>No. DHANREKHA is built as a complementary local investigation workspace aligned with the MHA NCRP-CFCFRMS SOP (Jan 2026) and the iDEX / MHA-I4C bank statement analysis framework, accelerating manual multi-bank reconciliation and evidence documentation.</p>
          </details>
          <details className="faq-item panel" name="faq">
            <summary>How does DHANREKHA prevent innocent shopkeepers or merchants from having their entire bank account frozen?<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>Through Tainted-Amount Tracing and the Proportionality Safeguard. When a small disputed payment (such as <span className="mono">₹150</span>) enters a legitimate merchant's account alongside normal retail turnover, DHANREKHA isolates the exact disputed sum and drafts a Micro-Lien Request PDF for that specific amount rather than recommending a blanket debit freeze.</p>
          </details>
          <details className="faq-item panel" name="faq">
            <summary>How is the integrity of uploaded bank statements guaranteed for court admissibility?<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>Immediately upon file selection, DHANREKHA computes a cryptographic <span className="mono">SHA-256</span> Hash of every raw statement file and logs all manual officer adjustments inside an Append-Only Officer Override Audit Log, embedding both into the final downloadable Official Case Filing Report.</p>
          </details>
          <details className="faq-item panel" name="faq">
            <summary>Does an AI black box decide whether an account is a mule?<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>Never. Every <span className="mono">0–100</span> Investigative Attention Score is driven by transparent, deterministic rules—such as Hop Velocity (funds transferred within minutes of arrival) and Pass-Through Drain Ratios—and final restriction decisions always remain under authorised human officer control.</p>
          </details>
        </div>
      </motion.section>
    </main>
    <motion.footer className="site-footer shell" {...reveal(1.15)}>
      <div className="site-footer__links">
        <nav aria-label="Quick links">
          <h2>Quick Links</h2>
          <ul>
            {sections.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}
            <li><Link to="/login">Officer Access Gate</Link></li>
          </ul>
        </nav>
        <nav aria-label="Research links">
          <h2>Research Links</h2>
          <ul>
            {researchLinks.map(([label, href]) => (
              <li key={href}><a href={href} target="_blank" rel="noreferrer">{label}</a></li>
            ))}
          </ul>
        </nav>
        <button type="button" className="button button-secondary button-small" onClick={() => setContactOpen(true)}>
          Contact Us
        </button>
      </div>
      <div className="site-footer__bar">
        <p><strong>DHANREKHA</strong> — Developed by Team Catalyst (Vignan's Lara Institute of Technology &amp; Science)</p>
        <p><strong>Research &amp; Legal Disclaimer:</strong> Investigation-support prototype; all risk indicators remain explainable and subject to authorised officer review.</p>
      </div>
    </motion.footer>
    {contactOpen && <ContactDialog onClose={() => setContactOpen(false)} />}

  </div>;
}

function ContactDialog({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState('');

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(instituteEmail);
      setStatus('Email copied.');
    } catch {
      setStatus('Select the email address to copy it manually.');
    }
  }

  return (
    <Dialog title="Contact Us" onClose={onClose}>
      <div className="contact-details">
        <div>
          <p><strong>Team Catalyst</strong></p>
          <p className="muted">Vignan’s Lara Institute of Technology &amp; Science</p>
        </div>
        <div>
          <p className="muted">Institute contact</p>
          <a className="contact-email" href={`mailto:${instituteEmail}`}>{instituteEmail}</a>
        </div>
        <button type="button" className="button button-secondary button-small" onClick={() => void copyEmail()}>
          <Copy size={14} aria-hidden="true" /> Copy Email
        </button>
        {status && <p className="muted" role="status">{status}</p>}
      </div>
    </Dialog>
  );
}
