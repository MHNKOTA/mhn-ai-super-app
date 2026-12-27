
import React, { useState, useEffect } from "react";
import {
  Search, Sparkles, BookOpen, GraduationCap, Atom,
  Calculator, FlaskConical, Brain, School, Users,
  Globe, Menu, X, ArrowRight, FileText,
  ChevronRight, Mic, Library, Download, Home,
  ClipboardList, User, Filter
} from "lucide-react";

import { supabase } from "./supabase";

const features = [
  { name: "AI Tutor", detail: "Learn concepts with guided explanations.", icon: Brain },
  { name: "Equation Solver", detail: "Explore step-by-step maths solutions.", icon: Calculator },
  { name: "Physics Lab", detail: "Explore physics concepts and formulas.", icon: Atom },
  { name: "Chemistry Lab", detail: "Study reactions and chemistry concepts.", icon: FlaskConical },
  { name: "Practice Tests", detail: "Prepare with practice questions.", icon: ClipboardList },
  { name: "Study Resources", detail: "Explore notes and learning materials.", icon: BookOpen }
];

const portals = [
  { name: "Student Portal", icon: GraduationCap },
  { name: "Teacher Portal", icon: User },
  { name: "School Portal", icon: School },
  { name: "Parent Portal", icon: Users }
];

const styles = {
  app: { display: "flex", minHeight: "100vh", background: "#f5f7fb", color: "#172033", fontFamily: "Arial, sans-serif" },
  sidebar: { width: "245px", background: "#101b35", color: "white", padding: "24px 16px", boxSizing: "border-box", flexShrink: 0 },
  logo: { fontSize: "22px", fontWeight: "800", marginBottom: "6px" },
  muted: { color: "#9ba9c4", fontSize: "12px" },
  nav: { display: "flex", alignItems: "center", gap: "12px", padding: "12px", borderRadius: "9px", cursor: "pointer", marginTop: "7px", fontSize: "14px" },
  main: { flex: 1, minWidth: 0, padding: "28px", boxSizing: "border-box" },
  top: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "28px" },
  panel: { background: "white", borderRadius: "16px", padding: "22px", boxShadow: "0 3px 15px rgba(20,35,70,.05)" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "16px" },
  button: { border: 0, borderRadius: "9px", padding: "12px 16px", background: "#315efb", color: "white", cursor: "pointer", fontWeight: "600" },
  input: { width: "100%", boxSizing: "border-box", padding: "13px", border: "1px solid #dce2ed", borderRadius: "9px", fontSize: "14px", outline: "none" },
  heading: { fontSize: "26px", margin: "0 0 8px" },
  cardTitle: { fontWeight: "700", margin: "12px 0 7px" }
};

export default function App() {
  const [active, setActive] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [librarySearch, setLibrarySearch] = useState("");
  const [classFilter, setClassFilter] = useState("All");
  const [subjectFilter, setSubjectFilter] = useState("All");

  const [libraryItems, setLibraryItems] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState("");

  const navigation = [
    { name: "Home", icon: Home },
    { name: "AI Search", icon: Search },
    { name: "AI Tutor", icon: Brain },
    { name: "Equation Solver", icon: Calculator },
    { name: "Study Resources", icon: BookOpen },
    { name: "Practice Tests", icon: ClipboardList },
    { name: "Digital Library", icon: Library },
    { name: "MHN Ecosystem", icon: Globe }
  ];

  useEffect(() => {
    async function loadLibrary() {
      setLibraryLoading(true);
      setLibraryError("");

      const { data, error } = await supabase
        .from("mhn_library")
        .select("id, title, description, subject, class_name, file_path, created_at")
        .order("created_at", { ascending: false });

      if (error) {
        setLibraryError(error.message);
      } else {
        setLibraryItems(data || []);
      }

      setLibraryLoading(false);
    }

    loadLibrary();
  }, []);

  const handleSearch = () => {
    if (!query.trim()) return;

    setAnswer(
      `Your search for "${query}" has been received. The AI answer engine will be connected in a future development phase.`
    );
  };

  const filteredItems = libraryItems.filter((item) => {
    const searchText = librarySearch.toLowerCase();

    const matchesSearch =
      (item.title || "").toLowerCase().includes(searchText) ||
      (item.subject || "").toLowerCase().includes(searchText) ||
      (item.description || "").toLowerCase().includes(searchText);

    const matchesClass =
      classFilter === "All" || item.class_name === classFilter;

    const matchesSubject =
      subjectFilter === "All" || item.subject === subjectFilter;

    return matchesSearch && matchesClass && matchesSubject;
  });

  const classes = [...new Set(
    libraryItems.map((item) => item.class_name).filter(Boolean)
  )];

  const subjects = [...new Set(
    libraryItems.map((item) => item.subject).filter(Boolean)
  )];

  const goTo = (name) => {
    setActive(name);
    setMenuOpen(false);
    setAnswer("");
  };

  const Sidebar = () => (
    <aside style={{ ...styles.sidebar, display: menuOpen ? "block" : undefined }}>
      <div style={styles.logo}>MHN AI</div>
      <div style={styles.muted}>SUPER APP · LEARNING PLATFORM</div>

      <div style={{ marginTop: "35px", marginBottom: "10px", color: "#9ba9c4", fontSize: "11px" }}>
        MAIN MENU
      </div>

      {navigation.map((item) => {
        const Icon = item.icon;
        const selected = active === item.name;

        return (
          <div
            key={item.name}
            onClick={() => goTo(item.name)}
            style={{
              ...styles.nav,
              background: selected ? "#29447d" : "transparent",
              color: selected ? "white" : "#c3cce0"
            }}
          >
            <Icon size={18} />
            {item.name}
          </div>
        );
      })}

      <div style={{ marginTop: "45px", padding: "12px", borderTop: "1px solid #34415d" }}>
        <div style={{ fontWeight: "700" }}>MHN Institute of Science</div>
        <div style={{ ...styles.muted, marginTop: "7px" }}>Learning without limits.</div>
      </div>
    </aside>
  );

  const FeatureCard = ({ item }) => {
    const Icon = item.icon;

    return (
      <div
        style={{ ...styles.panel, cursor: "pointer" }}
        onClick={() => goTo(item.name)}
      >
        <div style={{ color: "#315efb" }}><Icon size={27} /></div>
        <div style={styles.cardTitle}>{item.name}</div>
        <div style={{ color: "#68748b", fontSize: "13px", lineHeight: 1.5 }}>
          {item.detail}
        </div>
        <div style={{ color: "#315efb", marginTop: "15px", fontSize: "13px", fontWeight: "700" }}>
          Explore <ArrowRight size={14} style={{ verticalAlign: "middle" }} />
        </div>
      </div>
    );
  };

  return (
    <div style={styles.app}>
      <div className="desktop-sidebar">
        <Sidebar />
      </div>

      {menuOpen && (
        <div className="mobile-sidebar">
          <Sidebar />
        </div>
      )}

      <main style={styles.main}>
        <div style={styles.top}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              style={{ ...styles.button, padding: "9px", background: "#e8edff", color: "#315efb" }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <div>
              <div style={{ fontWeight: "700" }}>MHN AI SUPER APP</div>
              <div style={styles.muted}>Your digital learning destination</div>
            </div>
          </div>

          <div style={{ fontSize: "13px", color: "#65718a" }}>
            Welcome to MHN EdTech
          </div>
        </div>

        {active === "Home" && (
          <>
            <section style={{ ...styles.panel, padding: "36px", background: "linear-gradient(120deg,#14264b,#315efb)", color: "white" }}>
              <div style={{ fontSize: "13px", letterSpacing: "2px", opacity: .8 }}>
                WELCOME TO THE FUTURE OF LEARNING
              </div>

              <h1 style={{ fontSize: "clamp(28px,4vw,42px)", margin: "15px 0" }}>
                Learn smarter with MHN AI
              </h1>

              <p style={{ maxWidth: "620px", lineHeight: 1.7, opacity: .9 }}>
                Explore learning resources, discover new concepts and prepare for your academic goals in one place.
              </p>

              <div style={{ display: "flex", gap: "10px", marginTop: "22px", flexWrap: "wrap" }}>
                <button
                  style={{ ...styles.button, background: "white", color: "#2448b9" }}
                  onClick={() => goTo("Digital Library")}
                >
                  Explore Digital Library <ArrowRight size={16} style={{ verticalAlign: "middle" }} />
                </button>

                <button
                  style={{ ...styles.button, background: "#ffffff25", border: "1px solid #ffffff66" }}
                  onClick={() => goTo("AI Search")}
                >
                  Try AI Search
                </button>
              </div>
            </section>

            <section style={{ marginTop: "30px" }}>
              <h2 style={styles.heading}>AI Learning Search</h2>
              <p style={{ color: "#68748b" }}>
                Search for a topic, subject or learning concept.
              </p>

              <div style={{ ...styles.panel, display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <input
                  style={{ ...styles.input, flex: 1, minWidth: "180px" }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  placeholder="Search anything you want to learn..."
                />

                <button style={styles.button} onClick={handleSearch}>
                  <Search size={16} style={{ verticalAlign: "middle" }} /> Search
                </button>
              </div>

              {answer && <div style={{ ...styles.panel, marginTop: "12px" }}>{answer}</div>}
            </section>

            <section style={{ marginTop: "32px" }}>
              <h2 style={styles.heading}>Explore AI Tools</h2>
              <div style={{ ...styles.grid, marginTop: "18px" }}>
                {features.map((item) => (
                  <FeatureCard key={item.name} item={item} />
                ))}
              </div>
            </section>

            <section style={{ marginTop: "32px" }}>
              <h2 style={styles.heading}>Learning Portals</h2>
              <div style={{ ...styles.grid, marginTop: "18px" }}>
                {portals.map((portal) => {
                  const Icon = portal.icon;

                  return (
                    <div key={portal.name} style={styles.panel}>
                      <Icon size={26} color="#315efb" />
                      <div style={styles.cardTitle}>{portal.name}</div>
                      <div style={{ color: "#68748b", fontSize: "13px" }}>
                        Learning and education portal
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {active === "Digital Library" && (
          <section>
            <h1 style={styles.heading}>Digital Library</h1>

            <p style={{ color: "#68748b" }}>
              Explore learning resources for school and entrance examinations.
            </p>

            <div style={{ ...styles.panel, marginTop: "20px" }}>
              <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "15px" }}>
                <Search size={19} color="#315efb" />

                <input
                  style={styles.input}
                  placeholder="Search books, subjects or resources..."
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <select
                  style={{ ...styles.input, flex: 1, minWidth: "140px" }}
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                >
                  <option value="All">All Classes / Exams</option>
                  {classes.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>

                <select
                  style={{ ...styles.input, flex: 1, minWidth: "140px" }}
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                >
                  <option value="All">All Subjects</option>
                  {subjects.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </div>
            </div>

            {libraryLoading && (
              <div style={{ ...styles.panel, marginTop: "20px" }}>
                Loading resources from Supabase...
              </div>
            )}

            {libraryError && (
              <div style={{ ...styles.panel, marginTop: "20px", color: "#b42318" }}>
                Could not load library resources: {libraryError}
              </div>
            )}

            {!libraryLoading && !libraryError && (
              <>
                <div style={{ margin: "22px 0 12px", color: "#68748b", fontSize: "13px" }}>
                  <Filter size={15} style={{ verticalAlign: "middle" }} /> {filteredItems.length} resources found
                </div>

                <div style={styles.grid}>
                  {filteredItems.map((item) => (
                    <div key={item.id} style={styles.panel}>
                      <FileText size={27} color="#315efb" />

                      <div style={styles.cardTitle}>{item.title}</div>

                      <div style={{ fontSize: "13px", color: "#68748b" }}>
                        {item.class_name || "General"} · {item.subject || "General"}
                      </div>

                      {item.description && (
                        <p style={{ fontSize: "13px", color: "#68748b", lineHeight: 1.5 }}>
                          {item.description}
                        </p>
                      )}

                      <div style={{ marginTop: "15px", fontSize: "12px", color: "#315efb", fontWeight: "700" }}>
                        Library resource <ChevronRight size={14} style={{ verticalAlign: "middle" }} />
                      </div>
                    </div>
                  ))}
                </div>

                {filteredItems.length === 0 && (
                  <div style={{ ...styles.panel, marginTop: "15px" }}>
                    No resources found yet. Upload and register resources to see them here.
                  </div>
                )}
              </>
            )}

            <p style={{ color: "#68748b", fontSize: "12px", marginTop: "22px" }}>
              MHN Digital Library · Connected to Supabase.
            </p>
          </section>
        )}

        {active !== "Home" && active !== "Digital Library" && (
          <section style={styles.panel}>
            <Sparkles size={30} color="#315efb" />

            <h1 style={styles.heading}>{active}</h1>

            <p style={{ color: "#68748b", lineHeight: 1.7 }}>
              Welcome to {active} in MHN AI Super App. This section is currently a demonstration. Its full features and connected services will be added in a future development phase.
            </p>

            {active === "AI Search" && (
              <>
                <input
                  style={styles.input}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter your question..."
                />

                <button
                  style={{ ...styles.button, marginTop: "12px" }}
                  onClick={handleSearch}
                >
                  Search <ArrowRight size={15} style={{ verticalAlign: "middle" }} />
                </button>

                {answer && <p>{answer}</p>}
              </>
            )}

            <button
              style={{ ...styles.button, marginTop: "20px" }}
              onClick={() => goTo("Home")}
            >
              Back to Home
            </button>
          </section>
        )}

        <footer style={{ marginTop: "45px", padding: "20px 0", borderTop: "1px solid #e1e6ef", color: "#68748b", fontSize: "12px" }}>
          <strong style={{ color: "#172033" }}>MHN AI SUPER APP</strong>
          <p>Building smarter learning experiences with AI.</p>
          <span>© 2026 MHN EdTech · All rights reserved.</span>
        </footer>
      </main>

      <style>{`
        .desktop-sidebar { display: block; }
        .mobile-sidebar { display: none; }

        @media (max-width: 760px) {
          .desktop-sidebar { display: none; }
          .mobile-sidebar {
            display: block;
            position: fixed;
            z-index: 10;
            top: 0;
            left: 0;
            bottom: 0;
            overflow-y: auto;
          }
        }
      `}</style>
    </div>
  );
}
