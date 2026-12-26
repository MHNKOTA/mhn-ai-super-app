
import React, { useState } from "react";
import {
  Search, Sparkles, BookOpen, GraduationCap, Atom,
  Calculator, FlaskConical, Brain, School, Users,
  Globe, Menu, X, ArrowRight, MessageCircle,
  FileText, Lightbulb, ChevronRight, Mic, History
} from "lucide-react";

const features = [
  { name: "AI Tutor", detail: "Learn any concept step by step", icon: Brain },
  { name: "Equation Solver", detail: "Explore mathematical problems", icon: Calculator },
  { name: "Physics Lab", detail: "Understand physics and formulas", icon: Atom },
  { name: "Chemistry Lab", detail: "Explore chemistry concepts", icon: FlaskConical },
  { name: "Practice Tests", detail: "Prepare for your examinations", icon: FileText },
  { name: "Study Resources", detail: "Discover learning materials", icon: BookOpen }
];

const portals = [
  { name: "Student Portal", icon: GraduationCap },
  { name: "Teacher Portal", icon: BookOpen },
  { name: "School Portal", icon: School },
  { name: "Parent Portal", icon: Users }
];

export default function App() {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [active, setActive] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);

  function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setAnswer(
      `Your search for "${query}" has been received. The AI answer engine and educational resource database will be connected in the next development phase.`
    );
  }

  function chooseFeature(name) {
    setQuery(name);
    setAnswer(
      `${name} selected. This module is part of the MHN AI Super App development plan. Its full functionality will be added in upcoming development phases.`
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="app">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">M</div>
          <div>
            <h2>MHN AI</h2>
            <span>SUPER APP</span>
          </div>
          <button className="close-menu" onClick={() => setMenuOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="side-label">WORKSPACE</div>
        {["Home", "AI Search", "AI Tutor", "Equation Solver", "Study Resources", "Practice Tests"].map(item => (
          <button
            key={item}
            className={`nav-item ${active === item ? "selected" : ""}`}
            onClick={() => {
              setActive(item);
              setMenuOpen(false);
              if (item !== "Home") chooseFeature(item);
            }}
          >
            <ChevronRight size={17} />
            {item}
          </button>
        ))}

        <div className="side-label">MHN ECOSYSTEM</div>
        {["MHN Kota", "MHN Abroad", "MHN Institute of Science"].map(item => (
          <button className="nav-item" key={item} onClick={() => chooseFeature(item)}>
            <Globe size={17} /> {item}
          </button>
        ))}

        <div className="sidebar-bottom">
          <div className="powered">POWERED BY</div>
          <strong>MHN EdTech</strong>
          <span>Building smarter learning experiences.</span>
        </div>
      </aside>

      {menuOpen && <div className="overlay" onClick={() => setMenuOpen(false)} />}

      <main className="main">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)}>
            <Menu />
          </button>
          <div className="breadcrumb">MHN AI <span>/</span> {active}</div>
          <div className="top-right">
            <span className="status-dot" /> Education Intelligence
          </div>
        </header>

        <section className="hero">
          <div className="hero-tag"><Sparkles size={15} /> THE FUTURE OF LEARNING</div>
          <h1>Discover Knowledge.<br /><span>Learn Without Limits.</span></h1>
          <p>
            An intelligent education platform connecting students,
            teachers and institutions through AI-powered learning.
          </p>

          <form className="search-box" onSubmit={handleSearch}>
            <Search size={23} />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search any question, equation or topic..."
              aria-label="Search educational topics"
            />
            <button type="button" className="mic-button" title="Voice search coming soon">
              <Mic size={19} />
            </button>
            <button type="submit" className="search-button">
              Search <ArrowRight size={17} />
            </button>
          </form>

          <div className="search-hint">
            <span>Try:</span>
            {["Newton's Laws", "Quadratic Equations", "Photosynthesis"].map(item => (
              <button key={item} onClick={() => setQuery(item)}>{item}</button>
            ))}
          </div>

          {answer && (
            <div className="answer-panel">
              <div className="answer-heading"><Sparkles size={18} /> MHN Search</div>
              <p>{answer}</p>
              <small>Demo interface · AI service not yet connected</small>
            </div>
          )}
        </section>

        <section className="section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">INTELLIGENT LEARNING</span>
              <h2>Explore AI Tools</h2>
              <p>Powerful learning tools in one place.</p>
            </div>
            <button className="text-link" onClick={() => chooseFeature("All AI Tools")}>
              Explore all <ArrowRight size={16} />
            </button>
          </div>

          <div className="feature-grid">
            {features.map(({ name, detail, icon: Icon }) => (
              <button className="feature-card" key={name} onClick={() => chooseFeature(name)}>
                <div className="feature-icon"><Icon size={23} /></div>
                <h3>{name}</h3>
                <p>{detail}</p>
                <div className="card-arrow"><ArrowRight size={17} /></div>
              </button>
            ))}
          </div>
        </section>

        <section className="section portals-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CONNECTED EDUCATION</span>
              <h2>Choose Your Portal</h2>
              <p>Dedicated spaces for every education stakeholder.</p>
            </div>
          </div>
          <div className="portal-grid">
            {portals.map(({ name, icon: Icon }) => (
              <button className="portal-card" key={name} onClick={() => chooseFeature(name)}>
                <Icon size={25} />
                <strong>{name}</strong>
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
        </section>

        <section className="ecosystem">
          <div>
            <span className="eyebrow">ONE CONNECTED PLATFORM</span>
            <h2>The MHN Education Ecosystem</h2>
            <p>Connecting educational services through one intelligent platform.</p>
          </div>
          <div className="ecosystem-items">
            {["MHN Kota", "MHN Abroad", "MHN Institute of Science"].map(item => (
              <button key={item} onClick={() => chooseFeature(item)}>
                <Globe size={18} /> {item} <ArrowRight size={15} />
              </button>
            ))}
          </div>
        </section>

        <footer>
          <div className="footer-brand">MHN AI SUPER APP</div>
          <p>Building smarter learning experiences with AI.</p>
          <span>© 2026 MHN EdTech · All rights reserved.</span>
        </footer>
      </main>
    </div>
  );
}
