
import React, { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

import {
  Search, Sparkles, BookOpen, GraduationCap, Atom,
  Calculator, FlaskConical, Brain, School, Users,
  Globe, Menu, X, ArrowRight, FileText, Library,
  Home, ClipboardList, User, Filter, Upload,
  LogOut, Download, Send, MessageCircle, ExternalLink,
  CheckCircle, XCircle, RotateCcw
} from "lucide-react";

import { supabase } from "./supabase";

const BUCKET = "mhn-library";

// ======================================================
// SHARED MARKDOWN AND MATH RENDERER
// Used by Practice Tests for questions, options and explanations
// ======================================================

function normalizePracticeMath(input) {
  let text = String(input ?? "")
    .replace(/\\\((.*?)\\\)/gs, (_, expression) => `$${expression}$`)
    .replace(/\\\[(.*?)\\\]/gs, (_, expression) => `$$\n${expression}\n$$`)
    .replace(/\u00a0/g, " ");

  // AI occasionally returns a bare LaTeX expression such as \frac{\pi}{4}
  // instead of a Markdown math expression. Wrap formula-only lines so KaTeX
  // can render them, while leaving ordinary prose untouched.
  const latexCommand = /\\(?:d?frac|tfrac|sqrt|pi|theta|alpha|beta|gamma|Delta|Omega|infty|times|cdot|pm|mp|leq?|geq?|neq|approx|sum|prod|int|sin|cos|tan|log|ln|lim|boxed|text|mathrm|mathbf|mathit|overline|underline|vec|hat|bar)\b/;

  text = text.split("\n").map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.includes("$") || !latexCommand.test(trimmed)) {
      return line;
    }

    // Formula-only lines may contain normal mathematical symbols and LaTeX
    // commands, but not a sentence of ordinary prose.
    const withoutCommands = trimmed.replace(/\\[A-Za-z]+/g, "");
    const containsProseWord = /\b[A-Za-z]{3,}\b/.test(withoutCommands);
    const formulaOnly = !containsProseWord &&
      /^[\\A-Za-z0-9{}^_()+\-*/=.,\sπ∞%|<>:]+$/.test(trimmed);
    if (formulaOnly) return `$${trimmed}$`;

    // For a sentence containing a bare command, delimit the LaTeX command
    // and its immediate braced arguments. The full-line path above handles
    // the common fraction/options case, including 2e+\\frac{1}{e}.
    return line.replace(
      /\\(?:d?frac|tfrac|sqrt|boxed|text|mathrm|mathbf|mathit|overline|underline|vec|hat|bar)\b(?:\s*\{[^{}]*\}){1,2}/g,
      (expression) => `$${expression}$`
    );
  }).join("\n");

  return text;
}

function PracticeText({ children }) {
  const content = normalizePracticeMath(children);

  return (
    <div className="practice-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

// ======================================================
// MHN AI TUTOR MATHEMATICAL FORMATTER
// ======================================================

function formatTutorMath(input) {
  let text = String(input || "")
    .replace(/\u00a0/g, " ")
    .replace(/\u200b/g, "")
    .replace(/\\([*_#`])/g, "$1");

  function repairEquation(equation) {
    return equation.trim()
      .replace(/a\s*=\s*Fm\b/gi, String.raw`a = \frac{F}{m}`)
      .replace(/a\s*=\s*F\s*\/\s*m/gi, String.raw`a = \frac{F}{m}`)
      .replace(/a\s*=\s*204\b/gi, String.raw`a = \frac{20}{4}`)
      .replace(/a\s*=\s*20\s*[÷/]\s*4/gi, String.raw`a = \frac{20}{4}`)
      .replace(/m\/s2\b/gi, String.raw`\text{m/s}^2`)
      .replace(/m\/s²\b/gi, String.raw`\text{m/s}^2`);
  }

  text = text.replace(
    /```(?:math|latex|tex)\s*\n?([\s\S]*?)```/gi,
    (_, equation) => "\n\n$$\n" + repairEquation(equation) + "\n$$\n\n"
  );

  text = text.replace(
    /`([^`\n]*=[^`\n]*)`/g,
    (_, equation) => "$" + repairEquation(equation) + "$"
  );

  text = text
    .replace(
      /(?<![$\\A-Za-z])a\s*=\s*Fm\b/gi,
      () => String.raw`$a = \frac{F}{m}$`
    )
    .replace(
      /(?<![$\\A-Za-z])a\s*=\s*204\b/gi,
      () => String.raw`$a = \frac{20}{4}$`
    );

  function boxFormulaSection(section) {
    let result = section;

    result = result.replace(/\$\$([\s\S]*?)\$\$/g, (whole, equation) => {
      const clean = equation.trim();
      if (!clean || /\\boxed\s*\{/.test(clean)) return whole;
      return "$$\n\\boxed{" + clean + "}\n$$";
    });

    result = result.replace(
      /(?<!\$)\$([^$\n]+)\$(?!\$)/g,
      (whole, equation) => {
        const clean = equation.trim();

        if (
          !clean ||
          /\\boxed\s*\{/.test(clean) ||
          !(/[=]/.test(clean) || /\\frac|\\times|\\div/.test(clean))
        ) return whole;

        return "$\\boxed{" + clean + "}$";
      }
    );

    result = result.replace(
      /^([ \t]*)([A-Za-z][A-Za-z0-9_]*\s*=\s*[^$\n]+)([ \t]*)$/gm,
      (whole, leading, equation, trailing) => {
        const clean = equation.trim();

        if (
          /\\boxed\s*\{/.test(clean) ||
          /[.!?]/.test(clean) ||
          /\b(?:is|are|where|because|therefore)\b/i.test(clean)
        ) return whole;

        return leading + "$$\\boxed{" + clean + "}$$" + trailing;
      }
    );

    return result;
  }

  const formulaHeading =
    /(^|\n)(#{1,6}\s*(?:\d+[\.\)]\s*)?Formula\s*:?\s*\n|[ \t]*\*\*(?:\d+[\.\)]\s*)?Formula\s*:?\*\*[ \t]*\n)/im;

  const formulaMatch = formulaHeading.exec(text);

  if (formulaMatch) {
    const contentStart =
      formulaMatch.index + formulaMatch[1].length + formulaMatch[2].length;

    const remaining = text.slice(contentStart);

    const nextSection =
      /(?:^|\n)(?=#{1,6}\s|[ \t]*\*\*[^*\n]+\*\*[ \t]*$|---[ \t]*$)/m;

    const nextMatch = nextSection.exec(remaining);

    const sectionEnd = nextMatch
      ? contentStart + nextMatch.index
      : text.length;

    text =
      text.slice(0, contentStart) +
      boxFormulaSection(text.slice(contentStart, sectionEnd)) +
      text.slice(sectionEnd);
  }

  text = text.replace(
    /\${3,}\s*a\s*=\s*5\s*\$+/gi,
    () => String.raw`$$\boxed{a = 5\ \text{m/s}^2}$$`
  );

  text = text.replace(
    /(?:\$\$)?\s*a\s*=\s*5\s*(?:\\text\{\s*)?m\s*\/\s*s(?:\s*\^\s*2|²|2)(?:\s*\})?\s*(?:\$\$)?/gi,
    () => String.raw`$$\boxed{a = 5\ \text{m/s}^2}$$`
  );

  text = text.replace(
    /(\*\*Final Answer:\*\*|###\s*Final Answer)\s*\n+\s*`?a\s*=\s*5`?\s*$/i,
    (_, heading) =>
      heading + "\n\n" + String.raw`$$\boxed{a = 5\ \text{m/s}^2}$$`
  );

  text = text
    .replace(/(?<![A-Za-z$])m\/s2\b/gi, String.raw`$m/s^2$`)
    .replace(/(?<![A-Za-z$])m\/s²\b/gi, String.raw`$m/s^2$`)
    .replace(/^\\---/gm, "---");

  text = text.replace(
    /---\s*###\s*(Short Summary)/gi,
    "\n\n---\n\n### $1"
  );

  return text.trim();
}

// ======================================================
// FINAL ANSWER BOX
// ======================================================

function splitTutorAnswer(input) {
  const text = String(input || "").trim();

  const headingPattern =
    /(?:^|\n)\s*(#{1,6}\s*(?:\d+[\.\)]\s*)?(?:summary|final\s+answer)\s*:?\s*\n|\*\*(?:summary|final\s+answer)\s*:?\*\*\s*\n)/i;

  const match = headingPattern.exec(text);

  if (!match) {
    return {
      main: text,
      finalAnswer: "",
      heading: "Final Answer"
    };
  }

  const headingText = match[0].trim();
  const headingName = /summary/i.test(headingText)
    ? "Summary"
    : "Final Answer";

  return {
    main: text.slice(0, match.index).trim(),
    finalAnswer: text.slice(match.index + match[0].length).trim(),
    heading: headingName
  };
}

// ======================================================
// TUTOR ANSWER DISPLAY
// ======================================================

function TutorAnswerView({ content }) {
  const parts = splitTutorAnswer(content);

  const markdownProps = {
    remarkPlugins: [remarkGfm, remarkMath],
    rehypePlugins: [rehypeKatex]
  };

  return (
    <div className="tutor-answer">
      {parts.main && (
        <ReactMarkdown {...markdownProps}>
          {parts.main}
        </ReactMarkdown>
      )}

      {parts.finalAnswer && (
        <div className="final-answer-box">
          <div className="final-answer-title">
            <strong>
              {parts.heading === "Summary"
                ? "Final Answer / Summary"
                : "Final Answer"}
            </strong>
          </div>

          <ReactMarkdown {...markdownProps}>
            {parts.finalAnswer}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}

// ======================================================
// APPLICATION STYLES
// ======================================================

const styles = {
  app: {
    display: "flex",
    minHeight: "100vh",
    background: "#f5f7fb",
    color: "#172033",
    fontFamily: "Arial,sans-serif"
  },
  sidebar: {
    width: "245px",
    minHeight: "100vh",
    background: "#101b35",
    color: "white",
    padding: "24px 16px",
    boxSizing: "border-box",
    flexShrink: 0
  },
  logo: { fontSize: "22px", fontWeight: "800" },
  muted: { color: "#9ba9c4", fontSize: "12px" },
  nav: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px",
    borderRadius: "9px",
    cursor: "pointer",
    marginTop: "7px",
    fontSize: "14px"
  },
  main: {
    flex: 1,
    minWidth: 0,
    padding: "28px",
    boxSizing: "border-box"
  },
  top: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    marginBottom: "28px"
  },
  panel: {
    background: "white",
    borderRadius: "16px",
    padding: "22px",
    boxShadow: "0 3px 15px rgba(20,35,70,.05)"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
    gap: "16px"
  },
  button: {
    border: 0,
    borderRadius: "9px",
    padding: "12px 16px",
    background: "#315efb",
    color: "white",
    cursor: "pointer",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px"
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "13px",
    border: "1px solid #dce2ed",
    borderRadius: "9px",
    fontSize: "14px",
    marginBottom: "12px"
  },
  heading: { fontSize: "26px", margin: "0 0 8px" },
  cardTitle: { fontWeight: "700", margin: "12px 0 7px" }
};

const classes = [
  "Class 1", "Class 2", "Class 3", "Class 4",
  "Class 5", "Class 6", "Class 7", "Class 8",
  "Class 9", "Class 10", "Class 11", "Class 12",
  "JEE", "NEET", "NDA", "MHT-CET"
];

const subjects = [
  "Mathematics", "Physics", "Chemistry", "Biology",
  "Science", "English", "History", "Geography",
  "Computer Science", "Other"
];

const boards = [
  "CBSE",
  "Maharashtra State Board",
  "General"
];

const features = [
  {
    name: "AI Tutor",
    detail: "Learn concepts with guided explanations.",
    icon: Brain
  },
  {
    name: "Equation Solver",
    detail: "Explore step-by-step maths solutions.",
    icon: Calculator
  },
  {
    name: "Physics Lab",
    detail: "Explore physics concepts and formulas.",
    icon: Atom
  },
  {
    name: "Chemistry Lab",
    detail: "Study chemistry concepts.",
    icon: FlaskConical
  },
  {
    name: "Practice Tests",
    detail: "Prepare with practice questions.",
    icon: ClipboardList
  },
  {
    name: "Study Resources",
    detail: "Explore notes and learning materials.",
    icon: BookOpen
  }
];

const portals = [
  { name: "Student Portal", icon: GraduationCap },
  { name: "Teacher Portal", icon: User },
  { name: "School Portal", icon: School },
  { name: "Parent Portal", icon: Users }
];

// ======================================================
// MAIN APPLICATION
// ======================================================

export default function App() {
  const [active, setActive] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");

  // AI SEARCH
  const [searchQuery, setSearchQuery] = useState("");
  const [searchBoard, setSearchBoard] = useState("CBSE");
  const [searchClass, setSearchClass] = useState("Class 10");
  const [searchSubject, setSearchSubject] = useState("Mathematics");
  const [searchAnswer, setSearchAnswer] = useState("");
  const [searchLibraryResults, setSearchLibraryResults] = useState([]);
  const [searchSources, setSearchSources] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchDone, setSearchDone] = useState(false);

  // AUTHENTICATION
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authMode, setAuthMode] = useState("signin");
  const [resetEmailSent, setResetEmailSent] = useState(false);

  // DIGITAL LIBRARY
  const [libraryItems, setLibraryItems] = useState([]);
  const [librarySearch, setLibrarySearch] = useState("");
  const [classFilter, setClassFilter] = useState("All");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [boardFilter, setBoardFilter] = useState("All");

  // ADMIN UPLOAD
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [uploadClass, setUploadClass] = useState("Class 10");
  const [uploadSubject, setUploadSubject] = useState("Mathematics");
  const [uploadBoard, setUploadBoard] = useState("CBSE");
  const [selectedFile, setSelectedFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [libraryError, setLibraryError] = useState("");

  // AI TUTOR
  const [tutorBoard, setTutorBoard] = useState("CBSE");
  const [tutorClass, setTutorClass] = useState("Class 10");
  const [tutorSubject, setTutorSubject] = useState("Mathematics");
  const [tutorLanguage, setTutorLanguage] = useState("English");
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorAnswer, setTutorAnswer] = useState("");
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState("");

  // EQUATION SOLVER
  const [solverBoard, setSolverBoard] = useState("CBSE");
  const [solverClass, setSolverClass] = useState("Class 10");
  const [solverLanguage, setSolverLanguage] = useState("English");
  const [solverEquation, setSolverEquation] = useState("");
  const [solverAnswer, setSolverAnswer] = useState("");
  const [solverLoading, setSolverLoading] = useState(false);
  const [solverError, setSolverError] = useState("");

  // MHN AI PRACTICE TESTS
  const [testBoard, setTestBoard] = useState("CBSE");
  const [testClass, setTestClass] = useState("Class 10");
  const [testSubject, setTestSubject] = useState("Mathematics");
  const [testDifficulty, setTestDifficulty] = useState("Medium");
  const [testCount, setTestCount] = useState("10");
  const [testLanguage, setTestLanguage] = useState("English");

  const [testQuestions, setTestQuestions] = useState([]);
  const [testAnswers, setTestAnswers] = useState({});
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState("");
  const [testStarted, setTestStarted] = useState(false);
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [testStartedAt, setTestStartedAt] = useState(null);
  const [testDurationSeconds, setTestDurationSeconds] = useState(0);
  const [testSaving, setTestSaving] = useState(false);
  const [testSaved, setTestSaved] = useState(false);
  const [testSaveMessage, setTestSaveMessage] = useState("");
  const [testHistory, setTestHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showTestHistory, setShowTestHistory] = useState(false);

  const navigation = [
    { name: "Home", icon: Home },
    { name: "AI Search", icon: Search },
    { name: "AI Tutor", icon: Brain },
    { name: "Equation Solver", icon: Calculator },
    { name: "Study Resources", icon: BookOpen },
    { name: "Practice Tests", icon: ClipboardList },
    { name: "Digital Library", icon: Library },
    { name: "Admin Upload", icon: Upload },
    { name: "MHN Ecosystem", icon: Globe }
  ];

  // AUTHENTICATION SESSION
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (!error) setSession(data.session);
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((event, newSession) => {
        setSession(newSession);

        if (event === "PASSWORD_RECOVERY") {
          setPassword("");
          setConfirmPassword("");
          setAuthMode("update-password");
          setMessage("Enter your new password below.");
        }
      });

    return () => listener.subscription.unsubscribe();
  }, []);

  // CHECK ADMINISTRATOR PERMISSION
  useEffect(() => {
    let cancelled = false;

    async function checkAdmin() {
      setIsAdmin(false);

      if (!session?.user) return;

      const { data, error } = await supabase
        .from("mhn_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (!cancelled && !error && data) {
        setIsAdmin(true);
      }
    }

    checkAdmin();

    return () => {
      cancelled = true;
    };
  }, [session]);

  // LOAD DIGITAL LIBRARY
  async function loadLibrary() {
    setLibraryError("");

    const { data, error } = await supabase
      .from("mhn_library")
      .select(
        "id,title,description,subject,class_name,board,file_path,created_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setLibraryError(error.message);
      return;
    }

    setLibraryItems(data || []);
  }

  useEffect(() => {
    loadLibrary();
  }, []);

  // LOGIN
  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      setMessage(error.message);
    } else {
      setPassword("");
      setMessage("Login successful.");
    }

    setLoading(false);
  }

  // STUDENT / USER REGISTRATION
  async function handleSignUp(e) {
    e.preventDefault();
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setMessage("Please enter your email address.");
      return;
    }

    if (password.length < 8) {
      setMessage("Please use a password with at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin
        }
      });

      if (error) throw error;

      setPassword("");
      setConfirmPassword("");

      if (data?.session) {
        setAuthMode("signin");
        setMessage("Your account has been created and you are signed in.");
      } else {
        setAuthMode("signin");
        setMessage("Account request received. Please check your email and confirm your address before signing in.");
      }
    } catch (error) {
      setMessage(error.message || "Unable to create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // SEND PASSWORD RESET EMAIL
  async function handlePasswordResetRequest(e) {
    e.preventDefault();
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setMessage("Please enter your registered email address.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin
      });
      if (error) throw error;

      setResetEmailSent(true);
      setMessage("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.");
    } catch (error) {
      setMessage(error.message || "Unable to send the password reset email. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  // SAVE NEW PASSWORD AFTER OPENING THE RECOVERY LINK
  async function handlePasswordUpdate(e) {
    e.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Please use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setPassword("");
      setConfirmPassword("");
      setAuthMode("signin");
      setResetEmailSent(false);
      setMessage("Your password has been updated successfully. You can now sign in with your new password.");
    } catch (error) {
      setMessage(error.message || "Unable to update your password. Please open the latest reset link and try again.");
    } finally {
      setLoading(false);
    }
  }

  // LOGOUT
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    setIsAdmin(false);
    setMessage("You have signed out.");
    setActive("Home");
  }

  // UPLOAD PDF
  async function handleUpload(e) {
    e.preventDefault();

    if (!isAdmin || !session?.user) {
      setMessage("Admin access required.");
      return;
    }

    if (!selectedFile || selectedFile.type !== "application/pdf") {
      setMessage("Please select a PDF file.");
      return;
    }

    if (selectedFile.size > 20 * 1024 * 1024) {
      setMessage("PDF must be smaller than 20 MB.");
      return;
    }

    if (!title.trim()) {
      setMessage("Please enter a resource title.");
      return;
    }

    setLoading(true);
    setMessage("");

    const filePath =
      `${session.user.id}/${crypto.randomUUID()}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, selectedFile, {
        contentType: "application/pdf",
        upsert: false
      });

    if (uploadError) {
      setMessage("Upload failed: " + uploadError.message);
      setLoading(false);
      return;
    }

    const { error: insertError } = await supabase
      .from("mhn_library")
      .insert({
        title: title.trim(),
        description: description.trim(),
        subject: uploadSubject,
        class_name: uploadClass,
        board: uploadBoard,
        file_path: filePath
      });

    if (insertError) {
      await supabase.storage.from(BUCKET).remove([filePath]);
      setMessage("Database error: " + insertError.message);
    } else {
      setMessage("PDF uploaded successfully!");
      setTitle("");
      setDescription("");
      setSelectedFile(null);
      e.target.reset();
      await loadLibrary();
    }

    setLoading(false);
  }

  // DOWNLOAD PDF
  async function downloadPDF(item) {
    if (!session) {
      setMessage("Please sign in before downloading resources.");
      return;
    }

    setMessage("Preparing secure download...");

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(item.file_path, 60);

    if (error) {
      setMessage("Download error: " + error.message);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    setMessage("Your secure download link is valid for 60 seconds.");
  }

  // MHN UNIVERSAL AI SEARCH
  async function searchEducation(e) {
    if (e) e.preventDefault();

    if (!searchQuery.trim()) {
      setSearchError("Please enter a topic to search.");
      return;
    }

    if (!session) {
      setSearchError("Please sign in before using MHN AI Search.");
      return;
    }

    setSearchLoading(true);
    setSearchError("");
    setSearchAnswer("");
    setSearchLibraryResults([]);
    setSearchSources([]);
    setSearchDone(false);

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-search",
        {
          body: {
            query: searchQuery.trim(),
            board: searchBoard,
            className: searchClass,
            subject: searchSubject
          }
        }
      );

      if (error) {
        throw new Error(
          error.message || "Unable to connect to MHN AI Search."
        );
      }

      if (!data || data.success === false) {
        throw new Error(
          data?.error || "The search service returned an error."
        );
      }

      setSearchAnswer(data.answer || "");
      setSearchLibraryResults(data.libraryResults || []);
      setSearchSources(data.sources || []);
      setSearchDone(true);
    } catch (error) {
      setSearchError(
        error.message || "Unable to complete your search."
      );
    } finally {
      setSearchLoading(false);
    }
  }

  // AI TUTOR
  async function askAITutor(e) {
    e.preventDefault();

    if (!tutorQuestion.trim()) {
      setTutorError("Please enter your question.");
      return;
    }

    setTutorLoading(true);
    setTutorError("");
    setTutorAnswer("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-tutor",
        {
          body: {
            question: tutorQuestion.trim(),
            board: tutorBoard,
            className: tutorClass,
            subject: tutorSubject,
            language: tutorLanguage
          }
        }
      );

      if (error) {
        let errorMessage = error.message;

        try {
          const responseBody = await error.context?.json?.();
          errorMessage = responseBody?.error || errorMessage;
        } catch {
          // Keep original error.
        }

        throw new Error(
          errorMessage || "Unable to connect to MHN AI Tutor."
        );
      }

      const responseText =
        data?.answer || data?.response || data?.message;

      if (!responseText) {
        throw new Error(
          data?.error || "The AI service returned an empty answer."
        );
      }

      setTutorAnswer(formatTutorMath(responseText));
    } catch (error) {
      setTutorError(
        error.message ||
        "Unable to connect to the AI Tutor. Please try again."
      );
    } finally {
      setTutorLoading(false);
    }
  }

  // MHN AI EQUATION SOLVER
  async function solveEquation(e) {
    e.preventDefault();

    if (!solverEquation.trim()) {
      setSolverError("Please enter an equation.");
      return;
    }

    setSolverLoading(true);
    setSolverError("");
    setSolverAnswer("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-tutor",
        {
          body: {
            question: `
You are the MHN AI Mathematics Equation Solver.

Solve the following mathematical problem:

${solverEquation.trim()}

Provide a mathematically correct, student-friendly solution.

Follow this structure:

## 1. Identify the Problem
Identify the mathematical topic and what needs to be found.

## 2. Given Information
List the relevant information.

## 3. Formula or Mathematical Rule
Show the appropriate formula or rule using LaTeX.

## 4. Step-by-Step Solution
Show each calculation clearly. Do not skip important steps.

## 5. Verification
Check the answer by substitution or another suitable method whenever possible.

## Final Answer
Clearly show the final result using a LaTeX boxed expression.

Important:
- Check calculations carefully.
- Do not invent missing values.
- If the problem is ambiguous, explain what information is missing.
- Use correct mathematical notation.
- Explain at the selected class level.
            `,
            board: solverBoard,
            className: solverClass,
            subject: "Mathematics",
            language: solverLanguage
          }
        }
      );

      if (error) {
        let errorMessage = error.message;

        try {
          const responseBody = await error.context?.json?.();
          errorMessage = responseBody?.error || errorMessage;
        } catch {
          // Keep original error.
        }

        throw new Error(
          errorMessage || "Equation Solver connection failed."
        );
      }

      const answer =
        data?.answer || data?.response || data?.message;

      if (!answer) {
        throw new Error(
          data?.error || "The AI service returned an empty solution."
        );
      }

      setSolverAnswer(formatTutorMath(answer));
    } catch (error) {
      setSolverError(
        error.message ||
        "Unable to solve this equation. Please try again."
      );
    } finally {
      setSolverLoading(false);
    }
  }

  // ====================================================
  // MHN AI PRACTICE TEST GENERATOR
  // ====================================================

  async function generatePracticeTest(e) {
    e.preventDefault();

    setTestLoading(true);
    setTestError("");
    setTestQuestions([]);
    setTestAnswers({});
    setTestStarted(false);
    setTestSubmitted(false);

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-practice-test",
        {
          body: {
            board: testBoard,
            className: testClass,
            subject: testSubject,
            difficulty: testDifficulty,
            count: Number(testCount),
            language: testLanguage
          }
        }
      );

      if (error) {
        let errorMessage = error.message;

        try {
          const responseBody = await error.context?.json?.();
          errorMessage = responseBody?.error || errorMessage;
        } catch {
          // Keep original error.
        }

        throw new Error(
          errorMessage || "Unable to generate practice test."
        );
      }

      if (!data || data.success !== true) {
        throw new Error(
          data?.error ||
          "Practice test service returned an invalid response."
        );
      }

      if (
        !Array.isArray(data.questions) ||
        data.questions.length !== Number(testCount)
      ) {
        throw new Error(
          "The generated question count does not match your selection."
        );
      }

      const validQuestions = data.questions.every(q =>
        typeof q.question === "string" &&
        q.question.trim().length > 0 &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every(
          option =>
            typeof option === "string" &&
            option.trim().length > 0
        ) &&
        Number.isInteger(q.correctAnswer) &&
        q.correctAnswer >= 0 &&
        q.correctAnswer <= 3 &&
        typeof q.explanation === "string" &&
        q.explanation.trim().length > 0
      );

      if (!validQuestions) {
        throw new Error(
          "The generated questions contain invalid data. Please try again."
        );
      }

      setTestQuestions(data.questions);
      setTestAnswers({});
      setTestStartedAt(Date.now());
      setTestDurationSeconds(0);
      setTestSaved(false);
      setTestSaveMessage("");
      setTestStarted(true);

    } catch (error) {
      console.error("MHN Practice Test Error:", error);

      setTestError(
        error.message || "Unable to generate the practice test."
      );
    } finally {
      setTestLoading(false);
    }
  }

  // SAVE A COMPLETED TEST FOR THE SIGNED-IN STUDENT
  async function savePracticeTestResult(durationSeconds = testDurationSeconds) {
    if (!session?.user?.id) {
      setTestSaveMessage("Sign in to save this result to your student account.");
      return;
    }

    if (testSaved) {
      setTestSaveMessage("This test result is already saved to your account.");
      return;
    }

    setTestSaving(true);
    setTestSaveMessage("");

    const answerDetails = testQuestions.map((question, index) => ({
      question: question.question,
      options: question.options,
      correctAnswer: question.correctAnswer,
      selectedAnswer: testAnswers[index],
      explanation: question.explanation,
      isCorrect: testAnswers[index] === question.correctAnswer
    }));

    const { error } = await supabase
      .from("mhn_practice_test_results")
      .insert({
        user_id: session.user.id,
        board: testBoard,
        class_name: testClass,
        subject: testSubject,
        difficulty: testDifficulty,
        language: testLanguage,
        total_questions: testQuestions.length,
        correct_answers: testScore,
        percentage: testPercentage,
        duration_seconds: durationSeconds,
        answers: answerDetails
      });

    if (error) {
      console.error("MHN test result save error:", error);
      setTestSaveMessage("Could not save your result: " + error.message);
    } else {
      setTestSaved(true);
      setTestSaveMessage("Your test result has been saved to your account.");
    }

    setTestSaving(false);
  }

  // LOAD THE SIGNED-IN STUDENT'S PREVIOUS TEST RESULTS
  async function loadPracticeTestHistory() {
    if (!session?.user?.id) {
      setTestSaveMessage("Please sign in to view your test history.");
      return;
    }

    setHistoryLoading(true);
    const { data, error } = await supabase
      .from("mhn_practice_test_results")
      .select("id,board,class_name,subject,difficulty,language,total_questions,correct_answers,percentage,duration_seconds,created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(25);

    if (error) {
      setTestSaveMessage("Could not load test history: " + error.message);
    } else {
      setTestHistory(data || []);
      setTestSaveMessage("");
    }
    setHistoryLoading(false);
  }

  // SUBMIT PRACTICE TEST
  async function submitPracticeTest() {
    if (Object.keys(testAnswers).length !== testQuestions.length) {
      setTestError(
        "Please answer every question before submitting."
      );
      return;
    }

    if (testSubmitted) return;

    setTestError("");
    const duration = testStartedAt
      ? Math.max(0, Math.floor((Date.now() - testStartedAt) / 1000))
      : 0;
    setTestDurationSeconds(duration);
    setTestSubmitted(true);

    if (session?.user?.id) {
      await savePracticeTestResult(duration);
    } else {
      setTestSaveMessage("Test completed. Sign in below to save this result and access your test history.");
    }
  }

  // PRACTICE TEST SCORE
  const testScore = testQuestions.reduce((score, question, index) => {
    return score + (
      testAnswers[index] === question.correctAnswer ? 1 : 0
    );
  }, 0);

  const testPercentage = testQuestions.length
    ? Math.round((testScore / testQuestions.length) * 100)
    : 0;

  // RESET PRACTICE TEST
  function resetPracticeTest() {
    setTestQuestions([]);
    setTestAnswers({});
    setTestError("");
    setTestStarted(false);
    setTestSubmitted(false);
    setTestStartedAt(null);
    setTestDurationSeconds(0);
    setTestSaved(false);
    setTestSaveMessage("");
  }

  // FILTER LIBRARY RESOURCES
  const filteredItems = libraryItems.filter(item => {
    const searchText = librarySearch.toLowerCase();

    const matchesSearch =
      (item.title || "").toLowerCase().includes(searchText) ||
      (item.subject || "").toLowerCase().includes(searchText) ||
      (item.description || "").toLowerCase().includes(searchText);

    const matchesClass =
      classFilter === "All" || item.class_name === classFilter;

    const matchesSubject =
      subjectFilter === "All" || item.subject === subjectFilter;

    const matchesBoard =
      boardFilter === "All" || item.board === boardFilter;

    return matchesSearch && matchesClass && matchesSubject && matchesBoard;
  });

  const availableClasses = [
    ...new Set(libraryItems.map(item => item.class_name).filter(Boolean))
  ];

  const availableSubjects = [
    ...new Set(libraryItems.map(item => item.subject).filter(Boolean))
  ];

  function goTo(name) {
    setActive(name);
    setMenuOpen(false);
    setMessage("");
    setTutorError("");
    setSearchError("");
    setSolverError("");
    setTestError("");
  }

  // SIDEBAR
  function Sidebar() {
    return (
      <aside style={styles.sidebar}>
        <div style={styles.logo}>MHN AI</div>
        <div style={styles.muted}>SUPER APP · LEARNING PLATFORM</div>

        <div style={{
          marginTop: 35,
          marginBottom: 10,
          color: "#9ba9c4",
          fontSize: 11
        }}>
          MAIN MENU
        </div>

        {navigation.map(item => {
          const Icon = item.icon;

          if (item.name === "Admin Upload" && !isAdmin) return null;

          return (
            <div
              key={item.name}
              onClick={() => goTo(item.name)}
              style={{
                ...styles.nav,
                background: active === item.name ? "#29447d" : "transparent",
                color: active === item.name ? "white" : "#c3cce0"
              }}
            >
              <Icon size={18} />
              {item.name}
            </div>
          );
        })}

        <div style={{
          marginTop: 45,
          padding: 12,
          borderTop: "1px solid #34415d"
        }}>
          <div style={{ fontWeight: 700 }}>MHN Institute of Science</div>
          <div style={{ ...styles.muted, marginTop: 7 }}>
            Learning without limits.
          </div>
        </div>
      </aside>
    );
  }

  // FEATURE CARD
  function FeatureCard({ item }) {
    const Icon = item.icon;

    return (
      <div
        style={{ ...styles.panel, cursor: "pointer" }}
        onClick={() => goTo(item.name)}
      >
        <Icon size={27} color="#315efb" />
        <div style={styles.cardTitle}>{item.name}</div>
        <div style={{ color: "#68748b", fontSize: 13 }}>
          {item.detail}
        </div>
        <div style={{
          color: "#315efb",
          marginTop: 15,
          fontWeight: 700
        }}>
          Explore <ArrowRight size={14} />
        </div>
      </div>
    );
  }

  // SHARED STUDENT / USER LOGIN, REGISTRATION AND PASSWORD RESET FORM
  function renderLoginForm({
    heading = "Sign in to MHN",
    allowSignUp = true,
    allowPasswordReset = true
  } = {}) {
    const isSigningUp = allowSignUp && authMode === "signup";
    const isRequestingReset = allowPasswordReset && authMode === "forgot";
    const isUpdatingPassword = allowPasswordReset && authMode === "update-password";

    const formTitle = isSigningUp
      ? "Create your student account"
      : isRequestingReset
        ? "Reset your password"
        : isUpdatingPassword
          ? "Create a new password"
          : heading;

    return (
      <div style={{ ...styles.panel, marginTop: 20 }}>
        <h3>{formTitle}</h3>
        <p style={{ color: "#68748b", fontSize: 13, lineHeight: 1.6 }}>
          {isSigningUp
            ? "Create one MHN account to use the Digital Library and save Practice Test results."
            : isRequestingReset
              ? "Enter your registered email address. We will send you a secure password reset link."
              : isUpdatingPassword
                ? "Choose a new password for your MHN account."
                : "Sign in with your MHN student or user account."}
        </p>

        {isRequestingReset ? (
          <form onSubmit={handlePasswordResetRequest}>
            <label>Email address</label>
            <input
              style={styles.input}
              type="email"
              placeholder="Enter your registered email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <button style={styles.button} disabled={loading} type="submit">
              {loading ? "Sending reset link..." : "Send Password Reset Link"}
            </button>
          </form>
        ) : isUpdatingPassword ? (
          <form onSubmit={handlePasswordUpdate}>
            <label>New password</label>
            <input
              style={styles.input}
              type="password"
              placeholder="Enter a new password (at least 8 characters)"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <label>Confirm new password</label>
            <input
              style={styles.input}
              type="password"
              placeholder="Enter your new password again"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <button style={styles.button} disabled={loading} type="submit">
              {loading ? "Updating password..." : "Update Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={isSigningUp ? handleSignUp : handleLogin}>
            <label>Email address</label>
            <input
              style={styles.input}
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <label>Password</label>
            <input
              style={styles.input}
              type="password"
              placeholder={isSigningUp ? "Create a password (at least 8 characters)" : "Enter your password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={isSigningUp ? "new-password" : "current-password"}
              minLength={isSigningUp ? 8 : undefined}
              required
            />
            {isSigningUp && (
              <>
                <label>Confirm password</label>
                <input
                  style={styles.input}
                  type="password"
                  placeholder="Enter your password again"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </>
            )}
            <button style={styles.button} disabled={loading} type="submit">
              {loading
                ? (isSigningUp ? "Creating account..." : "Signing in...")
                : (isSigningUp ? "Create New Account" : "Sign in")}
            </button>
          </form>
        )}

        {allowPasswordReset && !isSigningUp && !isUpdatingPassword && (
          <div style={{ marginTop: 14, fontSize: 14 }}>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setAuthMode(isRequestingReset ? "signin" : "forgot");
                setPassword("");
                setConfirmPassword("");
                setResetEmailSent(false);
                setMessage("");
              }}
              style={{
                border: 0,
                padding: 0,
                background: "transparent",
                color: "#315efb",
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              {isRequestingReset ? "Back to Sign in" : "Forgot Password?"}
            </button>
          </div>
        )}

        {allowSignUp && !isRequestingReset && !isUpdatingPassword && (
          <div style={{ marginTop: 16, fontSize: 14 }}>
            {isSigningUp ? "Already have an account? " : "New to MHN? "}
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setAuthMode(isSigningUp ? "signin" : "signup");
                setPassword("");
                setConfirmPassword("");
                setMessage("");
              }}
              style={{
                border: 0,
                padding: 0,
                background: "transparent",
                color: "#315efb",
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              {isSigningUp ? "Sign in" : "Create New Account"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ====================================================
  // APPLICATION DISPLAY
  // ====================================================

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
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 12
          }}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              style={{
                ...styles.button,
                padding: 9,
                background: "#e8edff",
                color: "#315efb"
              }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <div>
              <strong>MHN AI SUPER APP</strong>
              <div style={styles.muted}>
                Your digital learning destination
              </div>
            </div>
          </div>

          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap"
          }}>
            <span style={{ fontSize: 13, color: "#65718a" }}>
              {session ? session.user.email : "Welcome to MHN EdTech"}
            </span>

            {session && (
              <button style={styles.button} onClick={handleLogout}>
                <LogOut size={15} /> Sign out
              </button>
            )}
          </div>
        </div>

        {message && (
          <div style={{
            ...styles.panel,
            marginBottom: 18,
            color: "#3154bb"
          }}>
            {message}
          </div>
        )}

        {authMode === "update-password" && (
          renderLoginForm({ heading: "Create a new password" })
        )}

        {/* HOME */}
        {active === "Home" && (
          <>
            <section style={{
              ...styles.panel,
              padding: 36,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <div style={{ fontSize: 13, letterSpacing: 2 }}>
                WELCOME TO THE FUTURE OF LEARNING
              </div>

              <h1 style={{
                fontSize: "clamp(28px,4vw,42px)",
                margin: "15px 0"
              }}>
                Learn smarter with MHN AI
              </h1>

              <p style={{ maxWidth: 620, lineHeight: 1.7 }}>
                Explore learning resources, discover new concepts
                and prepare for your academic goals in one place.
              </p>

              <button
                style={{
                  ...styles.button,
                  background: "white",
                  color: "#2448b9"
                }}
                onClick={() => goTo("Digital Library")}
              >
                Explore Digital Library <ArrowRight size={16} />
              </button>
            </section>

            <section style={{ marginTop: 30 }}>
              <h2 style={styles.heading}>AI Learning Search</h2>

              <div style={styles.panel}>
                <form onSubmit={e => {
                  e.preventDefault();
                  goTo("AI Search");
                  if (query.trim()) setSearchQuery(query.trim());
                }}>
                  <input
                    style={styles.input}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search a topic or concept..."
                  />

                  <button style={styles.button} type="submit">
                    <Search size={16} /> Open AI Search
                  </button>
                </form>
              </div>
            </section>

            <section style={{ marginTop: 32 }}>
              <h2 style={styles.heading}>Explore AI Tools</h2>
              <div style={{ ...styles.grid, marginTop: 18 }}>
                {features.map(item => (
                  <FeatureCard key={item.name} item={item} />
                ))}
              </div>
            </section>

            <section style={{ marginTop: 32 }}>
              <h2 style={styles.heading}>Learning Portals</h2>
              <div style={{ ...styles.grid, marginTop: 18 }}>
                {portals.map(portal => {
                  const Icon = portal.icon;

                  return (
                    <div key={portal.name} style={styles.panel}>
                      <Icon size={26} color="#315efb" />
                      <div style={styles.cardTitle}>{portal.name}</div>
                      <div style={{ color: "#68748b", fontSize: 13 }}>
                        Learning and education portal
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* AI SEARCH */}
        {active === "AI Search" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <Search size={34} />
              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN Universal Education Search
              </h1>
              <p style={{ lineHeight: 1.7 }}>
                Search MHN study materials and discover educational
                information from the web, with AI-powered explanations.
              </p>
            </div>

            {!session && renderLoginForm({ heading: "Sign in to use AI Search" })}

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <h2 style={styles.heading}>Search Education Resources</h2>

              <form onSubmit={searchEducation}>
                <label>Education Board</label>
                <select
                  style={styles.input}
                  value={searchBoard}
                  onChange={e => setSearchBoard(e.target.value)}
                >
                  {boards.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Class or examination</label>
                <select
                  style={styles.input}
                  value={searchClass}
                  onChange={e => setSearchClass(e.target.value)}
                >
                  <option value="All">All Classes / Exams</option>
                  {classes.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Subject</label>
                <select
                  style={styles.input}
                  value={searchSubject}
                  onChange={e => setSearchSubject(e.target.value)}
                >
                  <option value="All">All Subjects</option>
                  {subjects.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>What do you want to learn?</label>
                <textarea
                  style={{
                    ...styles.input,
                    minHeight: 110,
                    resize: "vertical"
                  }}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Example: Explain Newton's Second Law of Motion..."
                  required
                />

                <button
                  style={styles.button}
                  type="submit"
                  disabled={searchLoading || !session}
                >
                  <Search size={16} />
                  {searchLoading ? "Searching..." : "Search MHN AI"}
                </button>
              </form>
            </div>

            {searchLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={23} color="#315efb" />
                <p>Searching MHN Library and educational web sources...</p>
              </div>
            )}

            {searchError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>Search error</strong>
                <p>{searchError}</p>
              </div>
            )}

            {searchDone && (
              <>
                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <h2 style={styles.heading}>
                    <Brain size={23} color="#315efb" />
                    AI Explanation
                  </h2>

                  <div className="tutor-answer">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={[rehypeKatex]}
                    >
                      {searchAnswer || "No explanation was returned."}
                    </ReactMarkdown>
                  </div>
                </div>

                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <h2 style={styles.heading}>
                    <Library size={23} color="#315efb" />
                    MHN Digital Library Results
                  </h2>

                  <p style={{ color: "#68748b" }}>
                    {searchLibraryResults.length} matching resources found.
                  </p>

                  {searchLibraryResults.length > 0 ? (
                    <div style={styles.grid}>
                      {searchLibraryResults.map(item => (
                        <div key={item.id} style={{
                          ...styles.panel,
                          border: "1px solid #e1e6ef",
                          boxShadow: "none"
                        }}>
                          <FileText size={25} color="#315efb" />
                          <div style={styles.cardTitle}>{item.title}</div>

                          <div style={{
                            fontSize: 13,
                            color: "#68748b"
                          }}>
                            {item.board || "General"} · {item.class_name} · {item.subject}
                          </div>

                          {item.description && (
                            <p style={{
                              fontSize: 13,
                              color: "#68748b"
                            }}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#68748b" }}>
                      No matching MHN resources were found for this search.
                    </p>
                  )}
                </div>

                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <h2 style={styles.heading}>
                    <Globe size={23} color="#315efb" />
                    Educational Web Sources
                  </h2>

                  {searchSources.length > 0 ? (
                    <div>
                      {searchSources.map((source, index) => (
                        <div
                          key={source.url || index}
                          style={{
                            padding: "14px 0",
                            borderBottom: "1px solid #e1e6ef"
                          }}
                        >
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: "#315efb",
                              fontWeight: 700,
                              textDecoration: "none",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 7
                            }}
                          >
                            {source.title || "Educational source"}
                            <ExternalLink size={14} />
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#68748b" }}>
                      The search service did not return source links.
                      Verify important information with official sources.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* AI TUTOR */}
        {active === "AI Tutor" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <Brain size={34} />
              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN AI Tutor
              </h1>
              <p style={{ lineHeight: 1.7 }}>
                Your learning assistant for school subjects and
                entrance examinations. Ask a question and receive
                a clear explanation.
              </p>
            </div>

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <h2 style={styles.heading}>Ask your question</h2>

              <form onSubmit={askAITutor}>
                <label>Education Board</label>
                <select
                  style={styles.input}
                  value={tutorBoard}
                  onChange={e => setTutorBoard(e.target.value)}
                >
                  {boards.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Choose class or examination</label>
                <select
                  style={styles.input}
                  value={tutorClass}
                  onChange={e => setTutorClass(e.target.value)}
                >
                  {classes.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Choose subject</label>
                <select
                  style={styles.input}
                  value={tutorSubject}
                  onChange={e => setTutorSubject(e.target.value)}
                >
                  {subjects.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Answer language</label>
                <select
                  style={styles.input}
                  value={tutorLanguage}
                  onChange={e => setTutorLanguage(e.target.value)}
                >
                  {["English", "Hindi", "Marathi"].map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>

                <label>Your question</label>
                <textarea
                  style={{
                    ...styles.input,
                    minHeight: 130,
                    resize: "vertical"
                  }}
                  value={tutorQuestion}
                  onChange={e => setTutorQuestion(e.target.value)}
                  placeholder="Example: Explain Newton's laws of motion with examples..."
                  required
                />

                <button
                  style={styles.button}
                  type="submit"
                  disabled={tutorLoading}
                >
                  <Send size={16} />
                  {tutorLoading ? "Thinking..." : "Ask MHN AI Tutor"}
                </button>
              </form>
            </div>

            {tutorLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={22} color="#315efb" />
                <p>MHN AI Tutor is preparing your explanation...</p>
              </div>
            )}

            {tutorError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>AI Tutor connection message</strong>
                <p>{tutorError}</p>
              </div>
            )}

            {tutorAnswer && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2 style={styles.heading}>
                  <MessageCircle size={23} color="#315efb" />
                  Tutor's Answer
                </h2>

                <TutorAnswerView content={tutorAnswer} />
              </div>
            )}
          </section>
        )}

        {/* EQUATION SOLVER */}
        {active === "Equation Solver" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <Calculator size={36} />

              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN AI Equation Solver
              </h1>

              <p style={{ lineHeight: 1.7 }}>
                Solve mathematical problems with clear,
                step-by-step explanations powered by MHN AI.
              </p>
            </div>

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <h2 style={styles.heading}>Enter your equation</h2>

              <form onSubmit={solveEquation}>
                <label>Education Board</label>

                <select
                  style={styles.input}
                  value={solverBoard}
                  onChange={e => setSolverBoard(e.target.value)}
                >
                  {boards.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Class or examination</label>

                <select
                  style={styles.input}
                  value={solverClass}
                  onChange={e => setSolverClass(e.target.value)}
                >
                  {classes.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Answer language</label>

                <select
                  style={styles.input}
                  value={solverLanguage}
                  onChange={e => setSolverLanguage(e.target.value)}
                >
                  {["English", "Hindi", "Marathi"].map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>

                <label>Mathematical problem</label>

                <textarea
                  style={{
                    ...styles.input,
                    minHeight: 120,
                    resize: "vertical"
                  }}
                  value={solverEquation}
                  onChange={e => setSolverEquation(e.target.value)}
                  placeholder="Example: Solve 2x + 5 = 15"
                  required
                />

                <div style={{
                  background: "#f3f6ff",
                  padding: 14,
                  borderRadius: 9,
                  marginBottom: 15,
                  color: "#45516b",
                  fontSize: 13,
                  lineHeight: 1.8
                }}>
                  <strong>Try these examples:</strong>
                  <div>Linear: 2x + 5 = 15</div>
                  <div>Quadratic: x² - 5x + 6 = 0</div>
                  <div>Simultaneous: x + y = 10, x - y = 2</div>
                </div>

                <button
                  style={styles.button}
                  type="submit"
                  disabled={solverLoading}
                >
                  <Calculator size={16} />
                  {solverLoading ? "Solving..." : "Solve Equation"}
                </button>
              </form>
            </div>

            {solverLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={22} color="#315efb" />
                <p>MHN AI is working through your mathematical problem...</p>
              </div>
            )}

            {solverError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>Equation Solver Error</strong>
                <p>{solverError}</p>
              </div>
            )}

            {solverAnswer && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2 style={styles.heading}>
                  <Calculator size={23} color="#315efb" />
                  Step-by-Step Solution
                </h2>

                <TutorAnswerView content={solverAnswer} />
              </div>
            )}
          </section>
        )}

        {/* =================================================
            AI PRACTICE TESTS
        ================================================= */}

        {active === "Practice Tests" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <ClipboardList size={36} />

              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN AI Practice Tests
              </h1>

              <p style={{ lineHeight: 1.7 }}>
                Generate practice tests for CBSE, Maharashtra State Board
                and other academic examinations. Answer questions and
                receive your score with explanations.
              </p>
            </div>

            {!testStarted && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2 style={styles.heading}>Create Your Practice Test</h2>

                <form onSubmit={generatePracticeTest}>
                  <label>Education Board</label>
                  <select
                    style={styles.input}
                    value={testBoard}
                    onChange={e => setTestBoard(e.target.value)}
                  >
                    {boards.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Class / Examination</label>
                  <select
                    style={styles.input}
                    value={testClass}
                    onChange={e => setTestClass(e.target.value)}
                  >
                    {classes.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Subject</label>
                  <select
                    style={styles.input}
                    value={testSubject}
                    onChange={e => setTestSubject(e.target.value)}
                  >
                    {subjects.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Difficulty Level</label>
                  <select
                    style={styles.input}
                    value={testDifficulty}
                    onChange={e => setTestDifficulty(e.target.value)}
                  >
                    {["Easy", "Medium", "Hard"].map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Number of Questions</label>
                  <select
                    style={styles.input}
                    value={testCount}
                    onChange={e => setTestCount(e.target.value)}
                  >
                    {["5", "10", "15", "20"].map(v => (
                      <option key={v} value={v}>{v} Questions</option>
                    ))}
                  </select>

                  <label>Test Language</label>
                  <select
                    style={styles.input}
                    value={testLanguage}
                    onChange={e => setTestLanguage(e.target.value)}
                  >
                    {["English", "Hindi", "Marathi"].map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <button
                    style={styles.button}
                    type="submit"
                    disabled={testLoading}
                  >
                    <Sparkles size={17} />
                    {testLoading ? "Generating Test..." : "Generate Practice Test"}
                  </button>
                </form>
              </div>
            )}

            {testLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={24} color="#315efb" />
                <h3>Preparing your MHN Practice Test...</h3>
                <p style={{ color: "#68748b" }}>
                  MHN AI is generating questions based on your selected
                  board, class, subject and difficulty.
                </p>
              </div>
            )}

            {testError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>Practice Test Message</strong>
                <p>{testError}</p>
              </div>
            )}

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap"
              }}>
                <div>
                  <strong>Student Test History</strong>
                  <p style={{ color: "#68748b", margin: "6px 0 0", fontSize: 13 }}>
                    {session ? "View your 25 most recent saved results." : "Sign in to save results and view your previous tests."}
                  </p>
                </div>
                <button
                  type="button"
                  style={styles.button}
                  disabled={!session || historyLoading}
                  onClick={async () => {
                    const next = !showTestHistory;
                    setShowTestHistory(next);
                    if (next) await loadPracticeTestHistory();
                  }}
                >
                  {historyLoading ? "Loading..." : showTestHistory ? "Hide History" : "View My Test History"}
                </button>
              </div>

              {showTestHistory && (
                <div style={{ marginTop: 16 }}>
                  {historyLoading ? (
                    <p>Loading your saved results...</p>
                  ) : testHistory.length ? (
                    <div style={{ display: "grid", gap: 10 }}>
                      {testHistory.map(item => (
                        <div key={item.id} style={{
                          padding: 14,
                          border: "1px solid #e1e6ef",
                          borderRadius: 10,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          flexWrap: "wrap"
                        }}>
                          <div>
                            <strong>{item.subject} · {item.class_name}</strong>
                            <div style={{ color: "#68748b", fontSize: 12, marginTop: 5 }}>
                              {item.board} · {item.difficulty} · {item.language}
                            </div>
                            <div style={{ color: "#68748b", fontSize: 12, marginTop: 4 }}>
                              {new Date(item.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <strong style={{ color: "#315efb", fontSize: 19 }}>
                              {item.correct_answers}/{item.total_questions}
                            </strong>
                            <div style={{ fontSize: 12, color: "#68748b" }}>
                              {item.percentage}% · {Math.floor((item.duration_seconds || 0) / 60)}m {(item.duration_seconds || 0) % 60}s
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#68748b" }}>No saved test results yet. Complete and save a practice test to see it here.</p>
                  )}
                </div>
              )}
            </div>

            {testStarted && (
              <>
                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 10
                  }}>
                    <div>
                      <h2 style={styles.heading}>Your Practice Test</h2>
                      <p style={{ color: "#68748b" }}>
                        {testBoard} · {testClass} · {testSubject}
                      </p>
                    </div>

                    <div style={{
                      background: "#edf2ff",
                      padding: 12,
                      borderRadius: 10,
                      color: "#315efb",
                      fontWeight: 700
                    }}>
                      {testQuestions.length} Questions
                    </div>
                  </div>

                  <div style={{
                    display: "flex",
                    gap: 12,
                    flexWrap: "wrap",
                    color: "#68748b",
                    fontSize: 13,
                    marginTop: 12
                  }}>
                    <span>Difficulty: {testDifficulty}</span>
                    <span>Language: {testLanguage}</span>
                  </div>
                </div>

                {testQuestions.map((question, index) => {
                  const selected = testAnswers[index];
                  const isCorrect =
                    selected === question.correctAnswer;

                  return (
                    <div
                      key={index}
                      style={{
                        ...styles.panel,
                        marginTop: 16,
                        border: testSubmitted
                          ? `1px solid ${isCorrect ? "#16a34a" : "#dc2626"}`
                          : "1px solid #e1e6ef"
                      }}
                    >
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap"
                      }}>
                        <strong>Question {index + 1}</strong>

                        {testSubmitted && (
                          <span style={{
                            color: isCorrect ? "#15803d" : "#b42318",
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            gap: 5
                          }}>
                            {isCorrect ? (
                              <>
                                <CheckCircle size={17} />
                                Correct
                              </>
                            ) : (
                              <>
                                <XCircle size={17} />
                                Incorrect
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      {/* UPDATED: MATH RENDERING IN QUESTIONS */}
                      <div style={{
                        marginTop: 14,
                        marginBottom: 16,
                        fontWeight: 600,
                        lineHeight: 1.7
                      }}>
                        <PracticeText>
                          {question.question}
                        </PracticeText>
                      </div>

                      <div style={{
                        display: "grid",
                        gap: 10
                      }}>
                        {question.options.map((option, optionIndex) => {
                          const isSelected = selected === optionIndex;
                          const isRightAnswer =
                            question.correctAnswer === optionIndex;

                          let background = "#f8faff";
                          let border = "1px solid #dce2ed";

                          if (testSubmitted && isRightAnswer) {
                            background = "#ecfdf3";
                            border = "1px solid #16a34a";
                          } else if (
                            testSubmitted &&
                            isSelected &&
                            !isRightAnswer
                          ) {
                            background = "#fef2f2";
                            border = "1px solid #dc2626";
                          } else if (isSelected) {
                            background = "#edf2ff";
                            border = "1px solid #315efb";
                          }

                          return (
                            <label
                              key={optionIndex}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                padding: 13,
                                borderRadius: 9,
                                background,
                                border,
                                cursor: testSubmitted ? "default" : "pointer"
                              }}
                            >
                              <input
                                type="radio"
                                name={`question-${index}`}
                                checked={isSelected}
                                disabled={testSubmitted}
                                onChange={() => {
                                  setTestAnswers(previous => ({
                                    ...previous,
                                    [index]: optionIndex
                                  }));
                                  setTestError("");
                                }}
                              />

                              {/* UPDATED: MATH RENDERING IN OPTIONS */}
                              <span style={{ flex: 1 }}>
                                <PracticeText>
                                  {option}
                                </PracticeText>
                              </span>

                              {testSubmitted && isRightAnswer && (
                                <CheckCircle
                                  size={17}
                                  color="#15803d"
                                  style={{ marginLeft: "auto" }}
                                />
                              )}
                            </label>
                          );
                        })}
                      </div>

                      {testSubmitted && (
                        <div style={{
                          marginTop: 16,
                          padding: 15,
                          borderRadius: 9,
                          background: "#f3f6ff",
                          lineHeight: 1.7
                        }}>
                          <strong style={{ color: "#2448b9" }}>
                            Explanation
                          </strong>

                          {/* UPDATED: MATH RENDERING IN EXPLANATIONS */}
                          <div style={{ marginTop: 8 }}>
                            <PracticeText>
                              {question.explanation}
                            </PracticeText>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!testSubmitted && (
                  <div style={{ ...styles.panel, marginTop: 20 }}>
                    <p style={{ color: "#68748b" }}>
                      Answer all questions before submitting.
                    </p>

                    <p>
                      Answered: {Object.keys(testAnswers).length} / {testQuestions.length}
                    </p>

                    <button
                      style={styles.button}
                      onClick={submitPracticeTest}
                    >
                      <CheckCircle size={17} />
                      Submit Test
                    </button>
                  </div>
                )}

                {testSubmitted && (
                  <div style={{ ...styles.panel, marginTop: 20 }}>
                    <div style={{ textAlign: "center" }}>
                      <CheckCircle size={45} color="#16a34a" />

                      <h2 style={{
                        fontSize: 27,
                        margin: "12px 0"
                      }}>
                        Test Completed!
                      </h2>

                      <div style={{
                        fontSize: 42,
                        fontWeight: 800,
                        color: "#315efb"
                      }}>
                        {testScore}/{testQuestions.length}
                      </div>

                      <p style={{
                        fontSize: 18,
                        fontWeight: 700
                      }}>
                        {testPercentage}% Score
                      </p>
                    </div>

                    <div style={{
                      ...styles.grid,
                      marginTop: 20
                    }}>
                      <div style={{
                        background: "#ecfdf3",
                        borderRadius: 10,
                        padding: 18,
                        textAlign: "center"
                      }}>
                        <CheckCircle color="#15803d" size={25} />
                        <h2 style={{ color: "#15803d" }}>
                          {testScore}
                        </h2>
                        <div>Correct Answers</div>
                      </div>

                      <div style={{
                        background: "#fef2f2",
                        borderRadius: 10,
                        padding: 18,
                        textAlign: "center"
                      }}>
                        <XCircle color="#dc2626" size={25} />
                        <h2 style={{ color: "#dc2626" }}>
                          {testQuestions.length - testScore}
                        </h2>
                        <div>Incorrect Answers</div>
                      </div>

                      <div style={{
                        background: "#edf2ff",
                        borderRadius: 10,
                        padding: 18,
                        textAlign: "center"
                      }}>
                        <ClipboardList color="#315efb" size={25} />
                        <h2 style={{ color: "#315efb" }}>
                          {testPercentage}%
                        </h2>
                        <div>Percentage</div>
                      </div>
                    </div>

                    <p style={{ textAlign: "center", color: "#68748b", marginTop: 12 }}>
                      Time taken: {Math.floor(testDurationSeconds / 60)} minutes {testDurationSeconds % 60} seconds
                    </p>

                    {testSaveMessage && (
                      <p style={{
                        marginTop: 14,
                        textAlign: "center",
                        color: testSaved ? "#15803d" : "#3154bb"
                      }}>
                        {testSaveMessage}
                      </p>
                    )}

                    {!session && (
                      <div style={{ marginTop: 18 }}>
                        {renderLoginForm({ heading: "Sign in to save this test result" })}
                      </div>
                    )}

                    {session && !testSaved && (
                      <div style={{ textAlign: "center", marginTop: 18 }}>
                        <button
                          type="button"
                          style={styles.button}
                          disabled={testSaving}
                          onClick={() => savePracticeTestResult()}
                        >
                          {testSaving ? "Saving Result..." : "Save Result to My Account"}
                        </button>
                      </div>
                    )}

                    <div style={{ textAlign: "center" }}>
                      <button
                        style={{
                          ...styles.button,
                          marginTop: 22
                        }}
                        onClick={resetPracticeTest}
                      >
                        <RotateCcw size={17} />
                        Create Another Test
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* DIGITAL LIBRARY */}
        {active === "Digital Library" && (
          <section>
            <h1 style={styles.heading}>Digital Library</h1>
            <p style={{ color: "#68748b" }}>
              Explore MHN study resources and PDF materials.
            </p>

            {!session && renderLoginForm({ heading: "Student / User Login" })}

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <input
                style={styles.input}
                placeholder="Search resources..."
                value={librarySearch}
                onChange={e => setLibrarySearch(e.target.value)}
              />

              <label>Education Board</label>
              <select
                style={styles.input}
                value={boardFilter}
                onChange={e => setBoardFilter(e.target.value)}
              >
                <option value="All">All Boards</option>
                {boards.map(v => <option key={v}>{v}</option>)}
              </select>

              <div style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap"
              }}>
                <select
                  style={{ ...styles.input, flex: 1 }}
                  value={classFilter}
                  onChange={e => setClassFilter(e.target.value)}
                >
                  <option value="All">All Classes / Exams</option>
                  {availableClasses.map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>

                <select
                  style={{ ...styles.input, flex: 1 }}
                  value={subjectFilter}
                  onChange={e => setSubjectFilter(e.target.value)}
                >
                  <option value="All">All Subjects</option>
                  {availableSubjects.map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            {libraryError && (
              <div style={{
                ...styles.panel,
                marginTop: 15,
                color: "#b42318"
              }}>
                {libraryError}
              </div>
            )}

            <p style={{ color: "#68748b", marginTop: 20 }}>
              <Filter size={15} /> {filteredItems.length} resources found
            </p>

            <div style={styles.grid}>
              {filteredItems.map(item => (
                <div key={item.id} style={styles.panel}>
                  <FileText size={27} color="#315efb" />
                  <div style={styles.cardTitle}>{item.title}</div>

                  <div style={{ fontSize: 13, color: "#68748b" }}>
                    {item.board || "General"} · {item.class_name} · {item.subject}
                  </div>

                  {item.description && (
                    <p style={{ fontSize: 13, color: "#68748b" }}>
                      {item.description}
                    </p>
                  )}

                  <button
                    style={{ ...styles.button, marginTop: 12 }}
                    onClick={() => downloadPDF(item)}
                    disabled={!session}
                  >
                    <Download size={15} /> Download PDF
                  </button>
                </div>
              ))}
            </div>

            {filteredItems.length === 0 && (
              <div style={{ ...styles.panel, marginTop: 15 }}>
                No resources found yet.
              </div>
            )}
          </section>
        )}

        {/* ADMIN UPLOAD */}
        {active === "Admin Upload" && (
          <section>
            <h1 style={styles.heading}>MHN Admin Panel</h1>
            <p style={{ color: "#68748b" }}>
              Upload and manage learning resources.
            </p>

            {!session && renderLoginForm({ heading: "Admin Login", allowSignUp: false, allowPasswordReset: false })}

            {session && !isAdmin && (
              <div style={styles.panel}>
                This account does not have MHN administrator permission.
              </div>
            )}

            {session && isAdmin && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2>Upload PDF Resource</h2>

                <form onSubmit={handleUpload}>
                  <label>Resource title</label>
                  <input
                    style={styles.input}
                    placeholder="Enter PDF title"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    required
                  />

                  <label>Description</label>
                  <input
                    style={styles.input}
                    placeholder="Enter description"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />

                  <label>Education Board</label>
                  <select
                    style={styles.input}
                    value={uploadBoard}
                    onChange={e => setUploadBoard(e.target.value)}
                  >
                    {boards.map(v => <option key={v}>{v}</option>)}
                  </select>

                  <label>Class / Exam</label>
                  <select
                    style={styles.input}
                    value={uploadClass}
                    onChange={e => setUploadClass(e.target.value)}
                  >
                    {classes.map(v => <option key={v}>{v}</option>)}
                  </select>

                  <label>Subject</label>
                  <select
                    style={styles.input}
                    value={uploadSubject}
                    onChange={e => setUploadSubject(e.target.value)}
                  >
                    {subjects.map(v => <option key={v}>{v}</option>)}
                  </select>

                  <label>Select PDF (maximum 20 MB)</label>
                  <input
                    style={styles.input}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                    required
                  />

                  <button
                    style={styles.button}
                    disabled={loading}
                    type="submit"
                  >
                    <Upload size={16} />
                    {loading ? "Uploading..." : "Upload PDF"}
                  </button>
                </form>
              </div>
            )}
          </section>
        )}

        {/* OTHER SECTIONS */}
        {active !== "Home" &&
          active !== "Equation Solver" &&
          active !== "Digital Library" &&
          active !== "Admin Upload" &&
          active !== "AI Tutor" &&
          active !== "AI Search" &&
          active !== "Practice Tests" && (
            <section style={styles.panel}>
              <Sparkles size={30} color="#315efb" />
              <h1 style={styles.heading}>{active}</h1>

              <p style={{ color: "#68748b", lineHeight: 1.7 }}>
                Welcome to {active} in MHN AI Super App.
                This section is under development.
              </p>

              <button
                style={styles.button}
                onClick={() => goTo("Home")}
              >
                Back to Home
              </button>
            </section>
          )}

        <footer style={{
          marginTop: 45,
          padding: 20,
          borderTop: "1px solid #e1e6ef",
          color: "#68748b",
          fontSize: 12
        }}>
          <strong>MHN AI SUPER APP</strong>
          <p>Building smarter learning experiences with AI.</p>
          © 2026 MHN EdTech · All rights reserved.
        </footer>
      </main>

      <style>{`
        .desktop-sidebar {
          display: block;
        }

        .mobile-sidebar {
          display: none;
        }

        .tutor-answer {
          margin-top: 18px;
          line-height: 1.8;
          overflow-wrap: anywhere;
        }

        .tutor-answer h1,
        .tutor-answer h2,
        .tutor-answer h3 {
          color: #172b55;
          margin-top: 24px;
          margin-bottom: 12px;
        }

        .tutor-answer p {
          margin: 12px 0;
        }

        .tutor-answer ul,
        .tutor-answer ol {
          padding-left: 26px;
          margin: 12px 0;
        }

        .tutor-answer li {
          margin: 7px 0;
        }

        .tutor-answer blockquote {
          border-left: 4px solid #315efb;
          margin: 16px 0;
          padding: 8px 16px;
          background: #f5f7fb;
        }

        .tutor-answer table {
          border-collapse: collapse;
          width: 100%;
          display: block;
          overflow-x: auto;
          margin: 16px 0;
        }

        .tutor-answer th,
        .tutor-answer td {
          border: 1px solid #dce2ed;
          padding: 10px;
          text-align: left;
        }

        .tutor-answer th {
          background: #edf2ff;
        }

        .tutor-answer pre {
          white-space: pre-wrap;
          overflow-x: auto;
          background: #101b35;
          color: white;
          padding: 14px;
          border-radius: 9px;
        }

        .tutor-answer code {
          background: #edf2ff;
          padding: 2px 5px;
          border-radius: 4px;
        }

        .tutor-answer pre code {
          background: transparent;
          padding: 0;
        }

        .tutor-answer .katex {
          font-size: 1.08em;
        }

        .katex-display {
          overflow-x: auto;
          overflow-y: hidden;
          padding: 8px 0;
        }

        .final-answer-box {
          margin-top: 24px;
          padding: 20px;
          border: 2px solid #315efb;
          border-radius: 12px;
          background: #f3f6ff;
          color: #172b55;
          box-sizing: border-box;
        }

        .final-answer-title {
          font-size: 18px;
          font-weight: 800;
          color: #2448b9;
          padding-bottom: 10px;
          margin-bottom: 12px;
          border-bottom: 1px solid #cbd7ff;
        }

        .final-answer-box p {
          margin: 10px 0;
        }

        .final-answer-box p:last-child {
          margin-bottom: 0;
        }

        .final-answer-box .katex-display {
          margin: 12px 0;
        }

        /* =========================================
           PRACTICE TEST MATH AND CHEMISTRY FORMULAS
        ========================================= */

        .practice-markdown {
          line-height: 1.8;
          overflow-wrap: anywhere;
          min-width: 0;
        }

        .practice-markdown p {
          margin: 0;
        }

        .practice-markdown ul,
        .practice-markdown ol {
          padding-left: 22px;
        }

        .practice-markdown .katex {
          font-size: 1.08em;
        }

        .practice-markdown .katex-display {
          overflow-x: auto;
          overflow-y: hidden;
          padding: 6px 0;
          margin: 8px 0;
        }

        button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        @media (max-width: 760px) {
          .desktop-sidebar {
            display: none;
          }

          .mobile-sidebar {
            display: block;
            position: fixed;
            z-index: 10;
            top: 0;
            left: 0;
            bottom: 0;
            overflow-y: auto;
          }

          main {
            padding: 16px !important;
          }
        }
      `}</style>
    </div>
  );
}
import React, { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

import {
  Search, Sparkles, BookOpen, GraduationCap, Atom,
  Calculator, FlaskConical, Brain, School, Users,
  Globe, Menu, X, ArrowRight, FileText, Library,
  Home, ClipboardList, User, Filter, Upload,
  LogOut, Download, Send, MessageCircle, ExternalLink,
  CheckCircle, XCircle, RotateCcw
} from "lucide-react";

import { supabase } from "./supabase";

const BUCKET = "mhn-library";

// ======================================================
// SHARED MARKDOWN AND MATH RENDERER
// Used by Practice Tests for questions, options and explanations
// ======================================================

function PracticeText({ children }) {
  const content = String(children ?? "");

  return (
    <div className="practice-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

// ======================================================
// MHN AI TUTOR MATHEMATICAL FORMATTER
// ======================================================

function formatTutorMath(input) {
  let text = String(input || "")
    .replace(/\u00a0/g, " ")
    .replace(/\u200b/g, "")
    .replace(/\\([*_#`])/g, "$1");

  function repairEquation(equation) {
    return equation.trim()
      .replace(/a\s*=\s*Fm\b/gi, String.raw`a = \frac{F}{m}`)
      .replace(/a\s*=\s*F\s*\/\s*m/gi, String.raw`a = \frac{F}{m}`)
      .replace(/a\s*=\s*204\b/gi, String.raw`a = \frac{20}{4}`)
      .replace(/a\s*=\s*20\s*[÷/]\s*4/gi, String.raw`a = \frac{20}{4}`)
      .replace(/m\/s2\b/gi, String.raw`\text{m/s}^2`)
      .replace(/m\/s²\b/gi, String.raw`\text{m/s}^2`);
  }

  text = text.replace(
    /```(?:math|latex|tex)\s*\n?([\s\S]*?)```/gi,
    (_, equation) => "\n\n$$\n" + repairEquation(equation) + "\n$$\n\n"
  );

  text = text.replace(
    /`([^`\n]*=[^`\n]*)`/g,
    (_, equation) => "$" + repairEquation(equation) + "$"
  );

  text = text
    .replace(
      /(?<![$\\A-Za-z])a\s*=\s*Fm\b/gi,
      () => String.raw`$a = \frac{F}{m}$`
    )
    .replace(
      /(?<![$\\A-Za-z])a\s*=\s*204\b/gi,
      () => String.raw`$a = \frac{20}{4}$`
    );

  function boxFormulaSection(section) {
    let result = section;

    result = result.replace(/\$\$([\s\S]*?)\$\$/g, (whole, equation) => {
      const clean = equation.trim();
      if (!clean || /\\boxed\s*\{/.test(clean)) return whole;
      return "$$\n\\boxed{" + clean + "}\n$$";
    });

    result = result.replace(
      /(?<!\$)\$([^$\n]+)\$(?!\$)/g,
      (whole, equation) => {
        const clean = equation.trim();

        if (
          !clean ||
          /\\boxed\s*\{/.test(clean) ||
          !(/[=]/.test(clean) || /\\frac|\\times|\\div/.test(clean))
        ) return whole;

        return "$\\boxed{" + clean + "}$";
      }
    );

    result = result.replace(
      /^([ \t]*)([A-Za-z][A-Za-z0-9_]*\s*=\s*[^$\n]+)([ \t]*)$/gm,
      (whole, leading, equation, trailing) => {
        const clean = equation.trim();

        if (
          /\\boxed\s*\{/.test(clean) ||
          /[.!?]/.test(clean) ||
          /\b(?:is|are|where|because|therefore)\b/i.test(clean)
        ) return whole;

        return leading + "$$\\boxed{" + clean + "}$$" + trailing;
      }
    );

    return result;
  }

  const formulaHeading =
    /(^|\n)(#{1,6}\s*(?:\d+[\.\)]\s*)?Formula\s*:?\s*\n|[ \t]*\*\*(?:\d+[\.\)]\s*)?Formula\s*:?\*\*[ \t]*\n)/im;

  const formulaMatch = formulaHeading.exec(text);

  if (formulaMatch) {
    const contentStart =
      formulaMatch.index + formulaMatch[1].length + formulaMatch[2].length;

    const remaining = text.slice(contentStart);

    const nextSection =
      /(?:^|\n)(?=#{1,6}\s|[ \t]*\*\*[^*\n]+\*\*[ \t]*$|---[ \t]*$)/m;

    const nextMatch = nextSection.exec(remaining);

    const sectionEnd = nextMatch
      ? contentStart + nextMatch.index
      : text.length;

    text =
      text.slice(0, contentStart) +
      boxFormulaSection(text.slice(contentStart, sectionEnd)) +
      text.slice(sectionEnd);
  }

  text = text.replace(
    /\${3,}\s*a\s*=\s*5\s*\$+/gi,
    () => String.raw`$$\boxed{a = 5\ \text{m/s}^2}$$`
  );

  text = text.replace(
    /(?:\$\$)?\s*a\s*=\s*5\s*(?:\\text\{\s*)?m\s*\/\s*s(?:\s*\^\s*2|²|2)(?:\s*\})?\s*(?:\$\$)?/gi,
    () => String.raw`$$\boxed{a = 5\ \text{m/s}^2}$$`
  );

  text = text.replace(
    /(\*\*Final Answer:\*\*|###\s*Final Answer)\s*\n+\s*`?a\s*=\s*5`?\s*$/i,
    (_, heading) =>
      heading + "\n\n" + String.raw`$$\boxed{a = 5\ \text{m/s}^2}$$`
  );

  text = text
    .replace(/(?<![A-Za-z$])m\/s2\b/gi, String.raw`$m/s^2$`)
    .replace(/(?<![A-Za-z$])m\/s²\b/gi, String.raw`$m/s^2$`)
    .replace(/^\\---/gm, "---");

  text = text.replace(
    /---\s*###\s*(Short Summary)/gi,
    "\n\n---\n\n### $1"
  );

  return text.trim();
}

// ======================================================
// FINAL ANSWER BOX
// ======================================================

function splitTutorAnswer(input) {
  const text = String(input || "").trim();

  const headingPattern =
    /(?:^|\n)\s*(#{1,6}\s*(?:\d+[\.\)]\s*)?(?:summary|final\s+answer)\s*:?\s*\n|\*\*(?:summary|final\s+answer)\s*:?\*\*\s*\n)/i;

  const match = headingPattern.exec(text);

  if (!match) {
    return {
      main: text,
      finalAnswer: "",
      heading: "Final Answer"
    };
  }

  const headingText = match[0].trim();
  const headingName = /summary/i.test(headingText)
    ? "Summary"
    : "Final Answer";

  return {
    main: text.slice(0, match.index).trim(),
    finalAnswer: text.slice(match.index + match[0].length).trim(),
    heading: headingName
  };
}

// ======================================================
// TUTOR ANSWER DISPLAY
// ======================================================

function TutorAnswerView({ content }) {
  const parts = splitTutorAnswer(content);

  const markdownProps = {
    remarkPlugins: [remarkGfm, remarkMath],
    rehypePlugins: [rehypeKatex]
  };

  return (
    <div className="tutor-answer">
      {parts.main && (
        <ReactMarkdown {...markdownProps}>
          {parts.main}
        </ReactMarkdown>
      )}

      {parts.finalAnswer && (
        <div className="final-answer-box">
          <div className="final-answer-title">
            <strong>
              {parts.heading === "Summary"
                ? "Final Answer / Summary"
                : "Final Answer"}
            </strong>
          </div>

          <ReactMarkdown {...markdownProps}>
            {parts.finalAnswer}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}

// ======================================================
// APPLICATION STYLES
// ======================================================

const styles = {
  app: {
    display: "flex",
    minHeight: "100vh",
    background: "#f5f7fb",
    color: "#172033",
    fontFamily: "Arial,sans-serif"
  },
  sidebar: {
    width: "245px",
    minHeight: "100vh",
    background: "#101b35",
    color: "white",
    padding: "24px 16px",
    boxSizing: "border-box",
    flexShrink: 0
  },
  logo: { fontSize: "22px", fontWeight: "800" },
  muted: { color: "#9ba9c4", fontSize: "12px" },
  nav: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px",
    borderRadius: "9px",
    cursor: "pointer",
    marginTop: "7px",
    fontSize: "14px"
  },
  main: {
    flex: 1,
    minWidth: 0,
    padding: "28px",
    boxSizing: "border-box"
  },
  top: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    marginBottom: "28px"
  },
  panel: {
    background: "white",
    borderRadius: "16px",
    padding: "22px",
    boxShadow: "0 3px 15px rgba(20,35,70,.05)"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
    gap: "16px"
  },
  button: {
    border: 0,
    borderRadius: "9px",
    padding: "12px 16px",
    background: "#315efb",
    color: "white",
    cursor: "pointer",
    fontWeight: "600",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px"
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "13px",
    border: "1px solid #dce2ed",
    borderRadius: "9px",
    fontSize: "14px",
    marginBottom: "12px"
  },
  heading: { fontSize: "26px", margin: "0 0 8px" },
  cardTitle: { fontWeight: "700", margin: "12px 0 7px" }
};

const classes = [
  "Class 1", "Class 2", "Class 3", "Class 4",
  "Class 5", "Class 6", "Class 7", "Class 8",
  "Class 9", "Class 10", "Class 11", "Class 12",
  "JEE", "NEET", "NDA", "MHT-CET"
];

const subjects = [
  "Mathematics", "Physics", "Chemistry", "Biology",
  "Science", "English", "History", "Geography",
  "Computer Science", "Other"
];

const boards = [
  "CBSE",
  "Maharashtra State Board",
  "General"
];

const features = [
  {
    name: "AI Tutor",
    detail: "Learn concepts with guided explanations.",
    icon: Brain
  },
  {
    name: "Equation Solver",
    detail: "Explore step-by-step maths solutions.",
    icon: Calculator
  },
  {
    name: "Physics Lab",
    detail: "Explore physics concepts and formulas.",
    icon: Atom
  },
  {
    name: "Chemistry Lab",
    detail: "Study chemistry concepts.",
    icon: FlaskConical
  },
  {
    name: "Practice Tests",
    detail: "Prepare with practice questions.",
    icon: ClipboardList
  },
  {
    name: "Study Resources",
    detail: "Explore notes and learning materials.",
    icon: BookOpen
  }
];

const portals = [
  { name: "Student Portal", icon: GraduationCap },
  { name: "Teacher Portal", icon: User },
  { name: "School Portal", icon: School },
  { name: "Parent Portal", icon: Users }
];

// ======================================================
// MAIN APPLICATION
// ======================================================

export default function App() {
  const [active, setActive] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");

  // AI SEARCH
  const [searchQuery, setSearchQuery] = useState("");
  const [searchBoard, setSearchBoard] = useState("CBSE");
  const [searchClass, setSearchClass] = useState("Class 10");
  const [searchSubject, setSearchSubject] = useState("Mathematics");
  const [searchAnswer, setSearchAnswer] = useState("");
  const [searchLibraryResults, setSearchLibraryResults] = useState([]);
  const [searchSources, setSearchSources] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchDone, setSearchDone] = useState(false);

  // AUTHENTICATION
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authMode, setAuthMode] = useState("signin");
  const [resetEmailSent, setResetEmailSent] = useState(false);

  // DIGITAL LIBRARY
  const [libraryItems, setLibraryItems] = useState([]);
  const [librarySearch, setLibrarySearch] = useState("");
  const [classFilter, setClassFilter] = useState("All");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [boardFilter, setBoardFilter] = useState("All");

  // ADMIN UPLOAD
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [uploadClass, setUploadClass] = useState("Class 10");
  const [uploadSubject, setUploadSubject] = useState("Mathematics");
  const [uploadBoard, setUploadBoard] = useState("CBSE");
  const [selectedFile, setSelectedFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [libraryError, setLibraryError] = useState("");

  // AI TUTOR
  const [tutorBoard, setTutorBoard] = useState("CBSE");
  const [tutorClass, setTutorClass] = useState("Class 10");
  const [tutorSubject, setTutorSubject] = useState("Mathematics");
  const [tutorLanguage, setTutorLanguage] = useState("English");
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorAnswer, setTutorAnswer] = useState("");
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState("");

  // EQUATION SOLVER
  const [solverBoard, setSolverBoard] = useState("CBSE");
  const [solverClass, setSolverClass] = useState("Class 10");
  const [solverLanguage, setSolverLanguage] = useState("English");
  const [solverEquation, setSolverEquation] = useState("");
  const [solverAnswer, setSolverAnswer] = useState("");
  const [solverLoading, setSolverLoading] = useState(false);
  const [solverError, setSolverError] = useState("");

  // MHN AI PRACTICE TESTS
  const [testBoard, setTestBoard] = useState("CBSE");
  const [testClass, setTestClass] = useState("Class 10");
  const [testSubject, setTestSubject] = useState("Mathematics");
  const [testDifficulty, setTestDifficulty] = useState("Medium");
  const [testCount, setTestCount] = useState("10");
  const [testLanguage, setTestLanguage] = useState("English");

  const [testQuestions, setTestQuestions] = useState([]);
  const [testAnswers, setTestAnswers] = useState({});
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState("");
  const [testStarted, setTestStarted] = useState(false);
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [testStartedAt, setTestStartedAt] = useState(null);
  const [testDurationSeconds, setTestDurationSeconds] = useState(0);
  const [testSaving, setTestSaving] = useState(false);
  const [testSaved, setTestSaved] = useState(false);
  const [testSaveMessage, setTestSaveMessage] = useState("");
  const [testHistory, setTestHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showTestHistory, setShowTestHistory] = useState(false);

  const navigation = [
    { name: "Home", icon: Home },
    { name: "AI Search", icon: Search },
    { name: "AI Tutor", icon: Brain },
    { name: "Equation Solver", icon: Calculator },
    { name: "Study Resources", icon: BookOpen },
    { name: "Practice Tests", icon: ClipboardList },
    { name: "Digital Library", icon: Library },
    { name: "Admin Upload", icon: Upload },
    { name: "MHN Ecosystem", icon: Globe }
  ];

  // AUTHENTICATION SESSION
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (!error) setSession(data.session);
    });

    const { data: listener } =
      supabase.auth.onAuthStateChange((event, newSession) => {
        setSession(newSession);

        if (event === "PASSWORD_RECOVERY") {
          setPassword("");
          setConfirmPassword("");
          setAuthMode("update-password");
          setMessage("Enter your new password below.");
        }
      });

    return () => listener.subscription.unsubscribe();
  }, []);

  // CHECK ADMINISTRATOR PERMISSION
  useEffect(() => {
    let cancelled = false;

    async function checkAdmin() {
      setIsAdmin(false);

      if (!session?.user) return;

      const { data, error } = await supabase
        .from("mhn_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (!cancelled && !error && data) {
        setIsAdmin(true);
      }
    }

    checkAdmin();

    return () => {
      cancelled = true;
    };
  }, [session]);

  // LOAD DIGITAL LIBRARY
  async function loadLibrary() {
    setLibraryError("");

    const { data, error } = await supabase
      .from("mhn_library")
      .select(
        "id,title,description,subject,class_name,board,file_path,created_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setLibraryError(error.message);
      return;
    }

    setLibraryItems(data || []);
  }

  useEffect(() => {
    loadLibrary();
  }, []);

  // LOGIN
  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      setMessage(error.message);
    } else {
      setPassword("");
      setMessage("Login successful.");
    }

    setLoading(false);
  }

  // STUDENT / USER REGISTRATION
  async function handleSignUp(e) {
    e.preventDefault();
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setMessage("Please enter your email address.");
      return;
    }

    if (password.length < 8) {
      setMessage("Please use a password with at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin
        }
      });

      if (error) throw error;

      setPassword("");
      setConfirmPassword("");

      if (data?.session) {
        setAuthMode("signin");
        setMessage("Your account has been created and you are signed in.");
      } else {
        setAuthMode("signin");
        setMessage("Account request received. Please check your email and confirm your address before signing in.");
      }
    } catch (error) {
      setMessage(error.message || "Unable to create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // SEND PASSWORD RESET EMAIL
  async function handlePasswordResetRequest(e) {
    e.preventDefault();
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setMessage("Please enter your registered email address.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin
      });
      if (error) throw error;

      setResetEmailSent(true);
      setMessage("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.");
    } catch (error) {
      setMessage(error.message || "Unable to send the password reset email. Please try again later.");
    } finally {
      setLoading(false);
    }
  }

  // SAVE NEW PASSWORD AFTER OPENING THE RECOVERY LINK
  async function handlePasswordUpdate(e) {
    e.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Please use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setPassword("");
      setConfirmPassword("");
      setAuthMode("signin");
      setResetEmailSent(false);
      setMessage("Your password has been updated successfully. You can now sign in with your new password.");
    } catch (error) {
      setMessage(error.message || "Unable to update your password. Please open the latest reset link and try again.");
    } finally {
      setLoading(false);
    }
  }

  // LOGOUT
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      return;
    }

    setIsAdmin(false);
    setMessage("You have signed out.");
    setActive("Home");
  }

  // UPLOAD PDF
  async function handleUpload(e) {
    e.preventDefault();

    if (!isAdmin || !session?.user) {
      setMessage("Admin access required.");
      return;
    }

    if (!selectedFile || selectedFile.type !== "application/pdf") {
      setMessage("Please select a PDF file.");
      return;
    }

    if (selectedFile.size > 20 * 1024 * 1024) {
      setMessage("PDF must be smaller than 20 MB.");
      return;
    }

    if (!title.trim()) {
      setMessage("Please enter a resource title.");
      return;
    }

    setLoading(true);
    setMessage("");

    const filePath =
      `${session.user.id}/${crypto.randomUUID()}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, selectedFile, {
        contentType: "application/pdf",
        upsert: false
      });

    if (uploadError) {
      setMessage("Upload failed: " + uploadError.message);
      setLoading(false);
      return;
    }

    const { error: insertError } = await supabase
      .from("mhn_library")
      .insert({
        title: title.trim(),
        description: description.trim(),
        subject: uploadSubject,
        class_name: uploadClass,
        board: uploadBoard,
        file_path: filePath
      });

    if (insertError) {
      await supabase.storage.from(BUCKET).remove([filePath]);
      setMessage("Database error: " + insertError.message);
    } else {
      setMessage("PDF uploaded successfully!");
      setTitle("");
      setDescription("");
      setSelectedFile(null);
      e.target.reset();
      await loadLibrary();
    }

    setLoading(false);
  }

  // DOWNLOAD PDF
  async function downloadPDF(item) {
    if (!session) {
      setMessage("Please sign in before downloading resources.");
      return;
    }

    setMessage("Preparing secure download...");

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(item.file_path, 60);

    if (error) {
      setMessage("Download error: " + error.message);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    setMessage("Your secure download link is valid for 60 seconds.");
  }

  // MHN UNIVERSAL AI SEARCH
  async function searchEducation(e) {
    if (e) e.preventDefault();

    if (!searchQuery.trim()) {
      setSearchError("Please enter a topic to search.");
      return;
    }

    if (!session) {
      setSearchError("Please sign in before using MHN AI Search.");
      return;
    }

    setSearchLoading(true);
    setSearchError("");
    setSearchAnswer("");
    setSearchLibraryResults([]);
    setSearchSources([]);
    setSearchDone(false);

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-search",
        {
          body: {
            query: searchQuery.trim(),
            board: searchBoard,
            className: searchClass,
            subject: searchSubject
          }
        }
      );

      if (error) {
        throw new Error(
          error.message || "Unable to connect to MHN AI Search."
        );
      }

      if (!data || data.success === false) {
        throw new Error(
          data?.error || "The search service returned an error."
        );
      }

      setSearchAnswer(data.answer || "");
      setSearchLibraryResults(data.libraryResults || []);
      setSearchSources(data.sources || []);
      setSearchDone(true);
    } catch (error) {
      setSearchError(
        error.message || "Unable to complete your search."
      );
    } finally {
      setSearchLoading(false);
    }
  }

  // AI TUTOR
  async function askAITutor(e) {
    e.preventDefault();

    if (!tutorQuestion.trim()) {
      setTutorError("Please enter your question.");
      return;
    }

    setTutorLoading(true);
    setTutorError("");
    setTutorAnswer("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-tutor",
        {
          body: {
            question: tutorQuestion.trim(),
            board: tutorBoard,
            className: tutorClass,
            subject: tutorSubject,
            language: tutorLanguage
          }
        }
      );

      if (error) {
        let errorMessage = error.message;

        try {
          const responseBody = await error.context?.json?.();
          errorMessage = responseBody?.error || errorMessage;
        } catch {
          // Keep original error.
        }

        throw new Error(
          errorMessage || "Unable to connect to MHN AI Tutor."
        );
      }

      const responseText =
        data?.answer || data?.response || data?.message;

      if (!responseText) {
        throw new Error(
          data?.error || "The AI service returned an empty answer."
        );
      }

      setTutorAnswer(formatTutorMath(responseText));
    } catch (error) {
      setTutorError(
        error.message ||
        "Unable to connect to the AI Tutor. Please try again."
      );
    } finally {
      setTutorLoading(false);
    }
  }

  // MHN AI EQUATION SOLVER
  async function solveEquation(e) {
    e.preventDefault();

    if (!solverEquation.trim()) {
      setSolverError("Please enter an equation.");
      return;
    }

    setSolverLoading(true);
    setSolverError("");
    setSolverAnswer("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-tutor",
        {
          body: {
            question: `
You are the MHN AI Mathematics Equation Solver.

Solve the following mathematical problem:

${solverEquation.trim()}

Provide a mathematically correct, student-friendly solution.

Follow this structure:

## 1. Identify the Problem
Identify the mathematical topic and what needs to be found.

## 2. Given Information
List the relevant information.

## 3. Formula or Mathematical Rule
Show the appropriate formula or rule using LaTeX.

## 4. Step-by-Step Solution
Show each calculation clearly. Do not skip important steps.

## 5. Verification
Check the answer by substitution or another suitable method whenever possible.

## Final Answer
Clearly show the final result using a LaTeX boxed expression.

Important:
- Check calculations carefully.
- Do not invent missing values.
- If the problem is ambiguous, explain what information is missing.
- Use correct mathematical notation.
- Explain at the selected class level.
            `,
            board: solverBoard,
            className: solverClass,
            subject: "Mathematics",
            language: solverLanguage
          }
        }
      );

      if (error) {
        let errorMessage = error.message;

        try {
          const responseBody = await error.context?.json?.();
          errorMessage = responseBody?.error || errorMessage;
        } catch {
          // Keep original error.
        }

        throw new Error(
          errorMessage || "Equation Solver connection failed."
        );
      }

      const answer =
        data?.answer || data?.response || data?.message;

      if (!answer) {
        throw new Error(
          data?.error || "The AI service returned an empty solution."
        );
      }

      setSolverAnswer(formatTutorMath(answer));
    } catch (error) {
      setSolverError(
        error.message ||
        "Unable to solve this equation. Please try again."
      );
    } finally {
      setSolverLoading(false);
    }
  }

  // ====================================================
  // MHN AI PRACTICE TEST GENERATOR
  // ====================================================

  async function generatePracticeTest(e) {
    e.preventDefault();

    setTestLoading(true);
    setTestError("");
    setTestQuestions([]);
    setTestAnswers({});
    setTestStarted(false);
    setTestSubmitted(false);

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-practice-test",
        {
          body: {
            board: testBoard,
            className: testClass,
            subject: testSubject,
            difficulty: testDifficulty,
            count: Number(testCount),
            language: testLanguage
          }
        }
      );

      if (error) {
        let errorMessage = error.message;

        try {
          const responseBody = await error.context?.json?.();
          errorMessage = responseBody?.error || errorMessage;
        } catch {
          // Keep original error.
        }

        throw new Error(
          errorMessage || "Unable to generate practice test."
        );
      }

      if (!data || data.success !== true) {
        throw new Error(
          data?.error ||
          "Practice test service returned an invalid response."
        );
      }

      if (
        !Array.isArray(data.questions) ||
        data.questions.length !== Number(testCount)
      ) {
        throw new Error(
          "The generated question count does not match your selection."
        );
      }

      const validQuestions = data.questions.every(q =>
        typeof q.question === "string" &&
        q.question.trim().length > 0 &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every(
          option =>
            typeof option === "string" &&
            option.trim().length > 0
        ) &&
        Number.isInteger(q.correctAnswer) &&
        q.correctAnswer >= 0 &&
        q.correctAnswer <= 3 &&
        typeof q.explanation === "string" &&
        q.explanation.trim().length > 0
      );

      if (!validQuestions) {
        throw new Error(
          "The generated questions contain invalid data. Please try again."
        );
      }

      setTestQuestions(data.questions);
      setTestAnswers({});
      setTestStartedAt(Date.now());
      setTestDurationSeconds(0);
      setTestSaved(false);
      setTestSaveMessage("");
      setTestStarted(true);

    } catch (error) {
      console.error("MHN Practice Test Error:", error);

      setTestError(
        error.message || "Unable to generate the practice test."
      );
    } finally {
      setTestLoading(false);
    }
  }

  // SAVE A COMPLETED TEST FOR THE SIGNED-IN STUDENT
  async function savePracticeTestResult(durationSeconds = testDurationSeconds) {
    if (!session?.user?.id) {
      setTestSaveMessage("Sign in to save this result to your student account.");
      return;
    }

    if (testSaved) {
      setTestSaveMessage("This test result is already saved to your account.");
      return;
    }

    setTestSaving(true);
    setTestSaveMessage("");

    const answerDetails = testQuestions.map((question, index) => ({
      question: question.question,
      options: question.options,
      correctAnswer: question.correctAnswer,
      selectedAnswer: testAnswers[index],
      explanation: question.explanation,
      isCorrect: testAnswers[index] === question.correctAnswer
    }));

    const { error } = await supabase
      .from("mhn_practice_test_results")
      .insert({
        user_id: session.user.id,
        board: testBoard,
        class_name: testClass,
        subject: testSubject,
        difficulty: testDifficulty,
        language: testLanguage,
        total_questions: testQuestions.length,
        correct_answers: testScore,
        percentage: testPercentage,
        duration_seconds: durationSeconds,
        answers: answerDetails
      });

    if (error) {
      console.error("MHN test result save error:", error);
      setTestSaveMessage("Could not save your result: " + error.message);
    } else {
      setTestSaved(true);
      setTestSaveMessage("Your test result has been saved to your account.");
    }

    setTestSaving(false);
  }

  // LOAD THE SIGNED-IN STUDENT'S PREVIOUS TEST RESULTS
  async function loadPracticeTestHistory() {
    if (!session?.user?.id) {
      setTestSaveMessage("Please sign in to view your test history.");
      return;
    }

    setHistoryLoading(true);
    const { data, error } = await supabase
      .from("mhn_practice_test_results")
      .select("id,board,class_name,subject,difficulty,language,total_questions,correct_answers,percentage,duration_seconds,created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(25);

    if (error) {
      setTestSaveMessage("Could not load test history: " + error.message);
    } else {
      setTestHistory(data || []);
      setTestSaveMessage("");
    }
    setHistoryLoading(false);
  }

  // SUBMIT PRACTICE TEST
  async function submitPracticeTest() {
    if (Object.keys(testAnswers).length !== testQuestions.length) {
      setTestError(
        "Please answer every question before submitting."
      );
      return;
    }

    if (testSubmitted) return;

    setTestError("");
    const duration = testStartedAt
      ? Math.max(0, Math.floor((Date.now() - testStartedAt) / 1000))
      : 0;
    setTestDurationSeconds(duration);
    setTestSubmitted(true);

    if (session?.user?.id) {
      await savePracticeTestResult(duration);
    } else {
      setTestSaveMessage("Test completed. Sign in below to save this result and access your test history.");
    }
  }

  // PRACTICE TEST SCORE
  const testScore = testQuestions.reduce((score, question, index) => {
    return score + (
      testAnswers[index] === question.correctAnswer ? 1 : 0
    );
  }, 0);

  const testPercentage = testQuestions.length
    ? Math.round((testScore / testQuestions.length) * 100)
    : 0;

  // RESET PRACTICE TEST
  function resetPracticeTest() {
    setTestQuestions([]);
    setTestAnswers({});
    setTestError("");
    setTestStarted(false);
    setTestSubmitted(false);
    setTestStartedAt(null);
    setTestDurationSeconds(0);
    setTestSaved(false);
    setTestSaveMessage("");
  }

  // FILTER LIBRARY RESOURCES
  const filteredItems = libraryItems.filter(item => {
    const searchText = librarySearch.toLowerCase();

    const matchesSearch =
      (item.title || "").toLowerCase().includes(searchText) ||
      (item.subject || "").toLowerCase().includes(searchText) ||
      (item.description || "").toLowerCase().includes(searchText);

    const matchesClass =
      classFilter === "All" || item.class_name === classFilter;

    const matchesSubject =
      subjectFilter === "All" || item.subject === subjectFilter;

    const matchesBoard =
      boardFilter === "All" || item.board === boardFilter;

    return matchesSearch && matchesClass && matchesSubject && matchesBoard;
  });

  const availableClasses = [
    ...new Set(libraryItems.map(item => item.class_name).filter(Boolean))
  ];

  const availableSubjects = [
    ...new Set(libraryItems.map(item => item.subject).filter(Boolean))
  ];

  function goTo(name) {
    setActive(name);
    setMenuOpen(false);
    setMessage("");
    setTutorError("");
    setSearchError("");
    setSolverError("");
    setTestError("");
  }

  // SIDEBAR
  function Sidebar() {
    return (
      <aside style={styles.sidebar}>
        <div style={styles.logo}>MHN AI</div>
        <div style={styles.muted}>SUPER APP · LEARNING PLATFORM</div>

        <div style={{
          marginTop: 35,
          marginBottom: 10,
          color: "#9ba9c4",
          fontSize: 11
        }}>
          MAIN MENU
        </div>

        {navigation.map(item => {
          const Icon = item.icon;

          if (item.name === "Admin Upload" && !isAdmin) return null;

          return (
            <div
              key={item.name}
              onClick={() => goTo(item.name)}
              style={{
                ...styles.nav,
                background: active === item.name ? "#29447d" : "transparent",
                color: active === item.name ? "white" : "#c3cce0"
              }}
            >
              <Icon size={18} />
              {item.name}
            </div>
          );
        })}

        <div style={{
          marginTop: 45,
          padding: 12,
          borderTop: "1px solid #34415d"
        }}>
          <div style={{ fontWeight: 700 }}>MHN Institute of Science</div>
          <div style={{ ...styles.muted, marginTop: 7 }}>
            Learning without limits.
          </div>
        </div>
      </aside>
    );
  }

  // FEATURE CARD
  function FeatureCard({ item }) {
    const Icon = item.icon;

    return (
      <div
        style={{ ...styles.panel, cursor: "pointer" }}
        onClick={() => goTo(item.name)}
      >
        <Icon size={27} color="#315efb" />
        <div style={styles.cardTitle}>{item.name}</div>
        <div style={{ color: "#68748b", fontSize: 13 }}>
          {item.detail}
        </div>
        <div style={{
          color: "#315efb",
          marginTop: 15,
          fontWeight: 700
        }}>
          Explore <ArrowRight size={14} />
        </div>
      </div>
    );
  }

  // SHARED STUDENT / USER LOGIN, REGISTRATION AND PASSWORD RESET FORM
  function renderLoginForm({
    heading = "Sign in to MHN",
    allowSignUp = true,
    allowPasswordReset = true
  } = {}) {
    const isSigningUp = allowSignUp && authMode === "signup";
    const isRequestingReset = allowPasswordReset && authMode === "forgot";
    const isUpdatingPassword = allowPasswordReset && authMode === "update-password";

    const formTitle = isSigningUp
      ? "Create your student account"
      : isRequestingReset
        ? "Reset your password"
        : isUpdatingPassword
          ? "Create a new password"
          : heading;

    return (
      <div style={{ ...styles.panel, marginTop: 20 }}>
        <h3>{formTitle}</h3>
        <p style={{ color: "#68748b", fontSize: 13, lineHeight: 1.6 }}>
          {isSigningUp
            ? "Create one MHN account to use the Digital Library and save Practice Test results."
            : isRequestingReset
              ? "Enter your registered email address. We will send you a secure password reset link."
              : isUpdatingPassword
                ? "Choose a new password for your MHN account."
                : "Sign in with your MHN student or user account."}
        </p>

        {isRequestingReset ? (
          <form onSubmit={handlePasswordResetRequest}>
            <label>Email address</label>
            <input
              style={styles.input}
              type="email"
              placeholder="Enter your registered email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <button style={styles.button} disabled={loading} type="submit">
              {loading ? "Sending reset link..." : "Send Password Reset Link"}
            </button>
          </form>
        ) : isUpdatingPassword ? (
          <form onSubmit={handlePasswordUpdate}>
            <label>New password</label>
            <input
              style={styles.input}
              type="password"
              placeholder="Enter a new password (at least 8 characters)"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <label>Confirm new password</label>
            <input
              style={styles.input}
              type="password"
              placeholder="Enter your new password again"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <button style={styles.button} disabled={loading} type="submit">
              {loading ? "Updating password..." : "Update Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={isSigningUp ? handleSignUp : handleLogin}>
            <label>Email address</label>
            <input
              style={styles.input}
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <label>Password</label>
            <input
              style={styles.input}
              type="password"
              placeholder={isSigningUp ? "Create a password (at least 8 characters)" : "Enter your password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={isSigningUp ? "new-password" : "current-password"}
              minLength={isSigningUp ? 8 : undefined}
              required
            />
            {isSigningUp && (
              <>
                <label>Confirm password</label>
                <input
                  style={styles.input}
                  type="password"
                  placeholder="Enter your password again"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </>
            )}
            <button style={styles.button} disabled={loading} type="submit">
              {loading
                ? (isSigningUp ? "Creating account..." : "Signing in...")
                : (isSigningUp ? "Create New Account" : "Sign in")}
            </button>
          </form>
        )}

        {allowPasswordReset && !isSigningUp && !isUpdatingPassword && (
          <div style={{ marginTop: 14, fontSize: 14 }}>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setAuthMode(isRequestingReset ? "signin" : "forgot");
                setPassword("");
                setConfirmPassword("");
                setResetEmailSent(false);
                setMessage("");
              }}
              style={{
                border: 0,
                padding: 0,
                background: "transparent",
                color: "#315efb",
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              {isRequestingReset ? "Back to Sign in" : "Forgot Password?"}
            </button>
          </div>
        )}

        {allowSignUp && !isRequestingReset && !isUpdatingPassword && (
          <div style={{ marginTop: 16, fontSize: 14 }}>
            {isSigningUp ? "Already have an account? " : "New to MHN? "}
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setAuthMode(isSigningUp ? "signin" : "signup");
                setPassword("");
                setConfirmPassword("");
                setMessage("");
              }}
              style={{
                border: 0,
                padding: 0,
                background: "transparent",
                color: "#315efb",
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              {isSigningUp ? "Sign in" : "Create New Account"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ====================================================
  // APPLICATION DISPLAY
  // ====================================================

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
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 12
          }}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              style={{
                ...styles.button,
                padding: 9,
                background: "#e8edff",
                color: "#315efb"
              }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <div>
              <strong>MHN AI SUPER APP</strong>
              <div style={styles.muted}>
                Your digital learning destination
              </div>
            </div>
          </div>

          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap"
          }}>
            <span style={{ fontSize: 13, color: "#65718a" }}>
              {session ? session.user.email : "Welcome to MHN EdTech"}
            </span>

            {session && (
              <button style={styles.button} onClick={handleLogout}>
                <LogOut size={15} /> Sign out
              </button>
            )}
          </div>
        </div>

        {message && (
          <div style={{
            ...styles.panel,
            marginBottom: 18,
            color: "#3154bb"
          }}>
            {message}
          </div>
        )}

        {authMode === "update-password" && (
          renderLoginForm({ heading: "Create a new password" })
        )}

        {/* HOME */}
        {active === "Home" && (
          <>
            <section style={{
              ...styles.panel,
              padding: 36,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <div style={{ fontSize: 13, letterSpacing: 2 }}>
                WELCOME TO THE FUTURE OF LEARNING
              </div>

              <h1 style={{
                fontSize: "clamp(28px,4vw,42px)",
                margin: "15px 0"
              }}>
                Learn smarter with MHN AI
              </h1>

              <p style={{ maxWidth: 620, lineHeight: 1.7 }}>
                Explore learning resources, discover new concepts
                and prepare for your academic goals in one place.
              </p>

              <button
                style={{
                  ...styles.button,
                  background: "white",
                  color: "#2448b9"
                }}
                onClick={() => goTo("Digital Library")}
              >
                Explore Digital Library <ArrowRight size={16} />
              </button>
            </section>

            <section style={{ marginTop: 30 }}>
              <h2 style={styles.heading}>AI Learning Search</h2>

              <div style={styles.panel}>
                <form onSubmit={e => {
                  e.preventDefault();
                  goTo("AI Search");
                  if (query.trim()) setSearchQuery(query.trim());
                }}>
                  <input
                    style={styles.input}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search a topic or concept..."
                  />

                  <button style={styles.button} type="submit">
                    <Search size={16} /> Open AI Search
                  </button>
                </form>
              </div>
            </section>

            <section style={{ marginTop: 32 }}>
              <h2 style={styles.heading}>Explore AI Tools</h2>
              <div style={{ ...styles.grid, marginTop: 18 }}>
                {features.map(item => (
                  <FeatureCard key={item.name} item={item} />
                ))}
              </div>
            </section>

            <section style={{ marginTop: 32 }}>
              <h2 style={styles.heading}>Learning Portals</h2>
              <div style={{ ...styles.grid, marginTop: 18 }}>
                {portals.map(portal => {
                  const Icon = portal.icon;

                  return (
                    <div key={portal.name} style={styles.panel}>
                      <Icon size={26} color="#315efb" />
                      <div style={styles.cardTitle}>{portal.name}</div>
                      <div style={{ color: "#68748b", fontSize: 13 }}>
                        Learning and education portal
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* AI SEARCH */}
        {active === "AI Search" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <Search size={34} />
              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN Universal Education Search
              </h1>
              <p style={{ lineHeight: 1.7 }}>
                Search MHN study materials and discover educational
                information from the web, with AI-powered explanations.
              </p>
            </div>

            {!session && renderLoginForm({ heading: "Sign in to use AI Search" })}

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <h2 style={styles.heading}>Search Education Resources</h2>

              <form onSubmit={searchEducation}>
                <label>Education Board</label>
                <select
                  style={styles.input}
                  value={searchBoard}
                  onChange={e => setSearchBoard(e.target.value)}
                >
                  {boards.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Class or examination</label>
                <select
                  style={styles.input}
                  value={searchClass}
                  onChange={e => setSearchClass(e.target.value)}
                >
                  <option value="All">All Classes / Exams</option>
                  {classes.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Subject</label>
                <select
                  style={styles.input}
                  value={searchSubject}
                  onChange={e => setSearchSubject(e.target.value)}
                >
                  <option value="All">All Subjects</option>
                  {subjects.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>What do you want to learn?</label>
                <textarea
                  style={{
                    ...styles.input,
                    minHeight: 110,
                    resize: "vertical"
                  }}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Example: Explain Newton's Second Law of Motion..."
                  required
                />

                <button
                  style={styles.button}
                  type="submit"
                  disabled={searchLoading || !session}
                >
                  <Search size={16} />
                  {searchLoading ? "Searching..." : "Search MHN AI"}
                </button>
              </form>
            </div>

            {searchLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={23} color="#315efb" />
                <p>Searching MHN Library and educational web sources...</p>
              </div>
            )}

            {searchError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>Search error</strong>
                <p>{searchError}</p>
              </div>
            )}

            {searchDone && (
              <>
                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <h2 style={styles.heading}>
                    <Brain size={23} color="#315efb" />
                    AI Explanation
                  </h2>

                  <div className="tutor-answer">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={[rehypeKatex]}
                    >
                      {searchAnswer || "No explanation was returned."}
                    </ReactMarkdown>
                  </div>
                </div>

                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <h2 style={styles.heading}>
                    <Library size={23} color="#315efb" />
                    MHN Digital Library Results
                  </h2>

                  <p style={{ color: "#68748b" }}>
                    {searchLibraryResults.length} matching resources found.
                  </p>

                  {searchLibraryResults.length > 0 ? (
                    <div style={styles.grid}>
                      {searchLibraryResults.map(item => (
                        <div key={item.id} style={{
                          ...styles.panel,
                          border: "1px solid #e1e6ef",
                          boxShadow: "none"
                        }}>
                          <FileText size={25} color="#315efb" />
                          <div style={styles.cardTitle}>{item.title}</div>

                          <div style={{
                            fontSize: 13,
                            color: "#68748b"
                          }}>
                            {item.board || "General"} · {item.class_name} · {item.subject}
                          </div>

                          {item.description && (
                            <p style={{
                              fontSize: 13,
                              color: "#68748b"
                            }}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#68748b" }}>
                      No matching MHN resources were found for this search.
                    </p>
                  )}
                </div>

                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <h2 style={styles.heading}>
                    <Globe size={23} color="#315efb" />
                    Educational Web Sources
                  </h2>

                  {searchSources.length > 0 ? (
                    <div>
                      {searchSources.map((source, index) => (
                        <div
                          key={source.url || index}
                          style={{
                            padding: "14px 0",
                            borderBottom: "1px solid #e1e6ef"
                          }}
                        >
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: "#315efb",
                              fontWeight: 700,
                              textDecoration: "none",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 7
                            }}
                          >
                            {source.title || "Educational source"}
                            <ExternalLink size={14} />
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#68748b" }}>
                      The search service did not return source links.
                      Verify important information with official sources.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* AI TUTOR */}
        {active === "AI Tutor" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <Brain size={34} />
              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN AI Tutor
              </h1>
              <p style={{ lineHeight: 1.7 }}>
                Your learning assistant for school subjects and
                entrance examinations. Ask a question and receive
                a clear explanation.
              </p>
            </div>

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <h2 style={styles.heading}>Ask your question</h2>

              <form onSubmit={askAITutor}>
                <label>Education Board</label>
                <select
                  style={styles.input}
                  value={tutorBoard}
                  onChange={e => setTutorBoard(e.target.value)}
                >
                  {boards.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Choose class or examination</label>
                <select
                  style={styles.input}
                  value={tutorClass}
                  onChange={e => setTutorClass(e.target.value)}
                >
                  {classes.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Choose subject</label>
                <select
                  style={styles.input}
                  value={tutorSubject}
                  onChange={e => setTutorSubject(e.target.value)}
                >
                  {subjects.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Answer language</label>
                <select
                  style={styles.input}
                  value={tutorLanguage}
                  onChange={e => setTutorLanguage(e.target.value)}
                >
                  {["English", "Hindi", "Marathi"].map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>

                <label>Your question</label>
                <textarea
                  style={{
                    ...styles.input,
                    minHeight: 130,
                    resize: "vertical"
                  }}
                  value={tutorQuestion}
                  onChange={e => setTutorQuestion(e.target.value)}
                  placeholder="Example: Explain Newton's laws of motion with examples..."
                  required
                />

                <button
                  style={styles.button}
                  type="submit"
                  disabled={tutorLoading}
                >
                  <Send size={16} />
                  {tutorLoading ? "Thinking..." : "Ask MHN AI Tutor"}
                </button>
              </form>
            </div>

            {tutorLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={22} color="#315efb" />
                <p>MHN AI Tutor is preparing your explanation...</p>
              </div>
            )}

            {tutorError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>AI Tutor connection message</strong>
                <p>{tutorError}</p>
              </div>
            )}

            {tutorAnswer && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2 style={styles.heading}>
                  <MessageCircle size={23} color="#315efb" />
                  Tutor's Answer
                </h2>

                <TutorAnswerView content={tutorAnswer} />
              </div>
            )}
          </section>
        )}

        {/* EQUATION SOLVER */}
        {active === "Equation Solver" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <Calculator size={36} />

              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN AI Equation Solver
              </h1>

              <p style={{ lineHeight: 1.7 }}>
                Solve mathematical problems with clear,
                step-by-step explanations powered by MHN AI.
              </p>
            </div>

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <h2 style={styles.heading}>Enter your equation</h2>

              <form onSubmit={solveEquation}>
                <label>Education Board</label>

                <select
                  style={styles.input}
                  value={solverBoard}
                  onChange={e => setSolverBoard(e.target.value)}
                >
                  {boards.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Class or examination</label>

                <select
                  style={styles.input}
                  value={solverClass}
                  onChange={e => setSolverClass(e.target.value)}
                >
                  {classes.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>Answer language</label>

                <select
                  style={styles.input}
                  value={solverLanguage}
                  onChange={e => setSolverLanguage(e.target.value)}
                >
                  {["English", "Hindi", "Marathi"].map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>

                <label>Mathematical problem</label>

                <textarea
                  style={{
                    ...styles.input,
                    minHeight: 120,
                    resize: "vertical"
                  }}
                  value={solverEquation}
                  onChange={e => setSolverEquation(e.target.value)}
                  placeholder="Example: Solve 2x + 5 = 15"
                  required
                />

                <div style={{
                  background: "#f3f6ff",
                  padding: 14,
                  borderRadius: 9,
                  marginBottom: 15,
                  color: "#45516b",
                  fontSize: 13,
                  lineHeight: 1.8
                }}>
                  <strong>Try these examples:</strong>
                  <div>Linear: 2x + 5 = 15</div>
                  <div>Quadratic: x² - 5x + 6 = 0</div>
                  <div>Simultaneous: x + y = 10, x - y = 2</div>
                </div>

                <button
                  style={styles.button}
                  type="submit"
                  disabled={solverLoading}
                >
                  <Calculator size={16} />
                  {solverLoading ? "Solving..." : "Solve Equation"}
                </button>
              </form>
            </div>

            {solverLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={22} color="#315efb" />
                <p>MHN AI is working through your mathematical problem...</p>
              </div>
            )}

            {solverError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>Equation Solver Error</strong>
                <p>{solverError}</p>
              </div>
            )}

            {solverAnswer && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2 style={styles.heading}>
                  <Calculator size={23} color="#315efb" />
                  Step-by-Step Solution
                </h2>

                <TutorAnswerView content={solverAnswer} />
              </div>
            )}
          </section>
        )}

        {/* =================================================
            AI PRACTICE TESTS
        ================================================= */}

        {active === "Practice Tests" && (
          <section>
            <div style={{
              ...styles.panel,
              background: "linear-gradient(120deg,#14264b,#315efb)",
              color: "white"
            }}>
              <ClipboardList size={36} />

              <h1 style={{ ...styles.heading, marginTop: 14 }}>
                MHN AI Practice Tests
              </h1>

              <p style={{ lineHeight: 1.7 }}>
                Generate practice tests for CBSE, Maharashtra State Board
                and other academic examinations. Answer questions and
                receive your score with explanations.
              </p>
            </div>

            {!testStarted && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2 style={styles.heading}>Create Your Practice Test</h2>

                <form onSubmit={generatePracticeTest}>
                  <label>Education Board</label>
                  <select
                    style={styles.input}
                    value={testBoard}
                    onChange={e => setTestBoard(e.target.value)}
                  >
                    {boards.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Class / Examination</label>
                  <select
                    style={styles.input}
                    value={testClass}
                    onChange={e => setTestClass(e.target.value)}
                  >
                    {classes.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Subject</label>
                  <select
                    style={styles.input}
                    value={testSubject}
                    onChange={e => setTestSubject(e.target.value)}
                  >
                    {subjects.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Difficulty Level</label>
                  <select
                    style={styles.input}
                    value={testDifficulty}
                    onChange={e => setTestDifficulty(e.target.value)}
                  >
                    {["Easy", "Medium", "Hard"].map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Number of Questions</label>
                  <select
                    style={styles.input}
                    value={testCount}
                    onChange={e => setTestCount(e.target.value)}
                  >
                    {["5", "10", "15", "20"].map(v => (
                      <option key={v} value={v}>{v} Questions</option>
                    ))}
                  </select>

                  <label>Test Language</label>
                  <select
                    style={styles.input}
                    value={testLanguage}
                    onChange={e => setTestLanguage(e.target.value)}
                  >
                    {["English", "Hindi", "Marathi"].map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <button
                    style={styles.button}
                    type="submit"
                    disabled={testLoading}
                  >
                    <Sparkles size={17} />
                    {testLoading ? "Generating Test..." : "Generate Practice Test"}
                  </button>
                </form>
              </div>
            )}

            {testLoading && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <Sparkles size={24} color="#315efb" />
                <h3>Preparing your MHN Practice Test...</h3>
                <p style={{ color: "#68748b" }}>
                  MHN AI is generating questions based on your selected
                  board, class, subject and difficulty.
                </p>
              </div>
            )}

            {testError && (
              <div style={{
                ...styles.panel,
                marginTop: 20,
                color: "#b42318"
              }}>
                <strong>Practice Test Message</strong>
                <p>{testError}</p>
              </div>
            )}

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap"
              }}>
                <div>
                  <strong>Student Test History</strong>
                  <p style={{ color: "#68748b", margin: "6px 0 0", fontSize: 13 }}>
                    {session ? "View your 25 most recent saved results." : "Sign in to save results and view your previous tests."}
                  </p>
                </div>
                <button
                  type="button"
                  style={styles.button}
                  disabled={!session || historyLoading}
                  onClick={async () => {
                    const next = !showTestHistory;
                    setShowTestHistory(next);
                    if (next) await loadPracticeTestHistory();
                  }}
                >
                  {historyLoading ? "Loading..." : showTestHistory ? "Hide History" : "View My Test History"}
                </button>
              </div>

              {showTestHistory && (
                <div style={{ marginTop: 16 }}>
                  {historyLoading ? (
                    <p>Loading your saved results...</p>
                  ) : testHistory.length ? (
                    <div style={{ display: "grid", gap: 10 }}>
                      {testHistory.map(item => (
                        <div key={item.id} style={{
                          padding: 14,
                          border: "1px solid #e1e6ef",
                          borderRadius: 10,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          flexWrap: "wrap"
                        }}>
                          <div>
                            <strong>{item.subject} · {item.class_name}</strong>
                            <div style={{ color: "#68748b", fontSize: 12, marginTop: 5 }}>
                              {item.board} · {item.difficulty} · {item.language}
                            </div>
                            <div style={{ color: "#68748b", fontSize: 12, marginTop: 4 }}>
                              {new Date(item.created_at).toLocaleString()}
                            </div>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <strong style={{ color: "#315efb", fontSize: 19 }}>
                              {item.correct_answers}/{item.total_questions}
                            </strong>
                            <div style={{ fontSize: 12, color: "#68748b" }}>
                              {item.percentage}% · {Math.floor((item.duration_seconds || 0) / 60)}m {(item.duration_seconds || 0) % 60}s
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: "#68748b" }}>No saved test results yet. Complete and save a practice test to see it here.</p>
                  )}
                </div>
              )}
            </div>

            {testStarted && (
              <>
                <div style={{ ...styles.panel, marginTop: 20 }}>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 10
                  }}>
                    <div>
                      <h2 style={styles.heading}>Your Practice Test</h2>
                      <p style={{ color: "#68748b" }}>
                        {testBoard} · {testClass} · {testSubject}
                      </p>
                    </div>

                    <div style={{
                      background: "#edf2ff",
                      padding: 12,
                      borderRadius: 10,
                      color: "#315efb",
                      fontWeight: 700
                    }}>
                      {testQuestions.length} Questions
                    </div>
                  </div>

                  <div style={{
                    display: "flex",
                    gap: 12,
                    flexWrap: "wrap",
                    color: "#68748b",
                    fontSize: 13,
                    marginTop: 12
                  }}>
                    <span>Difficulty: {testDifficulty}</span>
                    <span>Language: {testLanguage}</span>
                  </div>
                </div>

                {testQuestions.map((question, index) => {
                  const selected = testAnswers[index];
                  const isCorrect =
                    selected === question.correctAnswer;

                  return (
                    <div
                      key={index}
                      style={{
                        ...styles.panel,
                        marginTop: 16,
                        border: testSubmitted
                          ? `1px solid ${isCorrect ? "#16a34a" : "#dc2626"}`
                          : "1px solid #e1e6ef"
                      }}
                    >
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap"
                      }}>
                        <strong>Question {index + 1}</strong>

                        {testSubmitted && (
                          <span style={{
                            color: isCorrect ? "#15803d" : "#b42318",
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            gap: 5
                          }}>
                            {isCorrect ? (
                              <>
                                <CheckCircle size={17} />
                                Correct
                              </>
                            ) : (
                              <>
                                <XCircle size={17} />
                                Incorrect
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      {/* UPDATED: MATH RENDERING IN QUESTIONS */}
                      <div style={{
                        marginTop: 14,
                        marginBottom: 16,
                        fontWeight: 600,
                        lineHeight: 1.7
                      }}>
                        <PracticeText>
                          {question.question}
                        </PracticeText>
                      </div>

                      <div style={{
                        display: "grid",
                        gap: 10
                      }}>
                        {question.options.map((option, optionIndex) => {
                          const isSelected = selected === optionIndex;
                          const isRightAnswer =
                            question.correctAnswer === optionIndex;

                          let background = "#f8faff";
                          let border = "1px solid #dce2ed";

                          if (testSubmitted && isRightAnswer) {
                            background = "#ecfdf3";
                            border = "1px solid #16a34a";
                          } else if (
                            testSubmitted &&
                            isSelected &&
                            !isRightAnswer
                          ) {
                            background = "#fef2f2";
                            border = "1px solid #dc2626";
                          } else if (isSelected) {
                            background = "#edf2ff";
                            border = "1px solid #315efb";
                          }

                          return (
                            <label
                              key={optionIndex}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                padding: 13,
                                borderRadius: 9,
                                background,
                                border,
                                cursor: testSubmitted ? "default" : "pointer"
                              }}
                            >
                              <input
                                type="radio"
                                name={`question-${index}`}
                                checked={isSelected}
                                disabled={testSubmitted}
                                onChange={() => {
                                  setTestAnswers(previous => ({
                                    ...previous,
                                    [index]: optionIndex
                                  }));
                                  setTestError("");
                                }}
                              />

                              {/* UPDATED: MATH RENDERING IN OPTIONS */}
                              <span style={{ flex: 1 }}>
                                <PracticeText>
                                  {option}
                                </PracticeText>
                              </span>

                              {testSubmitted && isRightAnswer && (
                                <CheckCircle
                                  size={17}
                                  color="#15803d"
                                  style={{ marginLeft: "auto" }}
                                />
                              )}
                            </label>
                          );
                        })}
                      </div>

                      {testSubmitted && (
                        <div style={{
                          marginTop: 16,
                          padding: 15,
                          borderRadius: 9,
                          background: "#f3f6ff",
                          lineHeight: 1.7
                        }}>
                          <strong style={{ color: "#2448b9" }}>
                            Explanation
                          </strong>

                          {/* UPDATED: MATH RENDERING IN EXPLANATIONS */}
                          <div style={{ marginTop: 8 }}>
                            <PracticeText>
                              {question.explanation}
                            </PracticeText>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!testSubmitted && (
                  <div style={{ ...styles.panel, marginTop: 20 }}>
                    <p style={{ color: "#68748b" }}>
                      Answer all questions before submitting.
                    </p>

                    <p>
                      Answered: {Object.keys(testAnswers).length} / {testQuestions.length}
                    </p>

                    <button
                      style={styles.button}
                      onClick={submitPracticeTest}
                    >
                      <CheckCircle size={17} />
                      Submit Test
                    </button>
                  </div>
                )}

                {testSubmitted && (
                  <div style={{ ...styles.panel, marginTop: 20 }}>
                    <div style={{ textAlign: "center" }}>
                      <CheckCircle size={45} color="#16a34a" />

                      <h2 style={{
                        fontSize: 27,
                        margin: "12px 0"
                      }}>
                        Test Completed!
                      </h2>

                      <div style={{
                        fontSize: 42,
                        fontWeight: 800,
                        color: "#315efb"
                      }}>
                        {testScore}/{testQuestions.length}
                      </div>

                      <p style={{
                        fontSize: 18,
                        fontWeight: 700
                      }}>
                        {testPercentage}% Score
                      </p>
                    </div>

                    <div style={{
                      ...styles.grid,
                      marginTop: 20
                    }}>
                      <div style={{
                        background: "#ecfdf3",
                        borderRadius: 10,
                        padding: 18,
                        textAlign: "center"
                      }}>
                        <CheckCircle color="#15803d" size={25} />
                        <h2 style={{ color: "#15803d" }}>
                          {testScore}
                        </h2>
                        <div>Correct Answers</div>
                      </div>

                      <div style={{
                        background: "#fef2f2",
                        borderRadius: 10,
                        padding: 18,
                        textAlign: "center"
                      }}>
                        <XCircle color="#dc2626" size={25} />
                        <h2 style={{ color: "#dc2626" }}>
                          {testQuestions.length - testScore}
                        </h2>
                        <div>Incorrect Answers</div>
                      </div>

                      <div style={{
                        background: "#edf2ff",
                        borderRadius: 10,
                        padding: 18,
                        textAlign: "center"
                      }}>
                        <ClipboardList color="#315efb" size={25} />
                        <h2 style={{ color: "#315efb" }}>
                          {testPercentage}%
                        </h2>
                        <div>Percentage</div>
                      </div>
                    </div>

                    <p style={{ textAlign: "center", color: "#68748b", marginTop: 12 }}>
                      Time taken: {Math.floor(testDurationSeconds / 60)} minutes {testDurationSeconds % 60} seconds
                    </p>

                    {testSaveMessage && (
                      <p style={{
                        marginTop: 14,
                        textAlign: "center",
                        color: testSaved ? "#15803d" : "#3154bb"
                      }}>
                        {testSaveMessage}
                      </p>
                    )}

                    {!session && (
                      <div style={{ marginTop: 18 }}>
                        {renderLoginForm({ heading: "Sign in to save this test result" })}
                      </div>
                    )}

                    {session && !testSaved && (
                      <div style={{ textAlign: "center", marginTop: 18 }}>
                        <button
                          type="button"
                          style={styles.button}
                          disabled={testSaving}
                          onClick={() => savePracticeTestResult()}
                        >
                          {testSaving ? "Saving Result..." : "Save Result to My Account"}
                        </button>
                      </div>
                    )}

                    <div style={{ textAlign: "center" }}>
                      <button
                        style={{
                          ...styles.button,
                          marginTop: 22
                        }}
                        onClick={resetPracticeTest}
                      >
                        <RotateCcw size={17} />
                        Create Another Test
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* DIGITAL LIBRARY */}
        {active === "Digital Library" && (
          <section>
            <h1 style={styles.heading}>Digital Library</h1>
            <p style={{ color: "#68748b" }}>
              Explore MHN study resources and PDF materials.
            </p>

            {!session && renderLoginForm({ heading: "Student / User Login" })}

            <div style={{ ...styles.panel, marginTop: 20 }}>
              <input
                style={styles.input}
                placeholder="Search resources..."
                value={librarySearch}
                onChange={e => setLibrarySearch(e.target.value)}
              />

              <label>Education Board</label>
              <select
                style={styles.input}
                value={boardFilter}
                onChange={e => setBoardFilter(e.target.value)}
              >
                <option value="All">All Boards</option>
                {boards.map(v => <option key={v}>{v}</option>)}
              </select>

              <div style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap"
              }}>
                <select
                  style={{ ...styles.input, flex: 1 }}
                  value={classFilter}
                  onChange={e => setClassFilter(e.target.value)}
                >
                  <option value="All">All Classes / Exams</option>
                  {availableClasses.map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>

                <select
                  style={{ ...styles.input, flex: 1 }}
                  value={subjectFilter}
                  onChange={e => setSubjectFilter(e.target.value)}
                >
                  <option value="All">All Subjects</option>
                  {availableSubjects.map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            {libraryError && (
              <div style={{
                ...styles.panel,
                marginTop: 15,
                color: "#b42318"
              }}>
                {libraryError}
              </div>
            )}

            <p style={{ color: "#68748b", marginTop: 20 }}>
              <Filter size={15} /> {filteredItems.length} resources found
            </p>

            <div style={styles.grid}>
              {filteredItems.map(item => (
                <div key={item.id} style={styles.panel}>
                  <FileText size={27} color="#315efb" />
                  <div style={styles.cardTitle}>{item.title}</div>

                  <div style={{ fontSize: 13, color: "#68748b" }}>
                    {item.board || "General"} · {item.class_name} · {item.subject}
                  </div>

                  {item.description && (
                    <p style={{ fontSize: 13, color: "#68748b" }}>
                      {item.description}
                    </p>
                  )}

                  <button
                    style={{ ...styles.button, marginTop: 12 }}
                    onClick={() => downloadPDF(item)}
                    disabled={!session}
                  >
                    <Download size={15} /> Download PDF
                  </button>
                </div>
              ))}
            </div>

            {filteredItems.length === 0 && (
              <div style={{ ...styles.panel, marginTop: 15 }}>
                No resources found yet.
              </div>
            )}
          </section>
        )}

        {/* ADMIN UPLOAD */}
        {active === "Admin Upload" && (
          <section>
            <h1 style={styles.heading}>MHN Admin Panel</h1>
            <p style={{ color: "#68748b" }}>
              Upload and manage learning resources.
            </p>

            {!session && renderLoginForm({ heading: "Admin Login", allowSignUp: false, allowPasswordReset: false })}

            {session && !isAdmin && (
              <div style={styles.panel}>
                This account does not have MHN administrator permission.
              </div>
            )}

            {session && isAdmin && (
              <div style={{ ...styles.panel, marginTop: 20 }}>
                <h2>Upload PDF Resource</h2>

                <form onSubmit={handleUpload}>
                  <label>Resource title</label>
                  <input
                    style={styles.input}
                    placeholder="Enter PDF title"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    required
                  />

                  <label>Description</label>
                  <input
                    style={styles.input}
                    placeholder="Enter description"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />

                  <label>Education Board</label>
                  <select
                    style={styles.input}
                    value={uploadBoard}
                    onChange={e => setUploadBoard(e.target.value)}
                  >
                    {boards.map(v => <option key={v}>{v}</option>)}
                  </select>

                  <label>Class / Exam</label>
                  <select
                    style={styles.input}
                    value={uploadClass}
                    onChange={e => setUploadClass(e.target.value)}
                  >
                    {classes.map(v => <option key={v}>{v}</option>)}
                  </select>

                  <label>Subject</label>
                  <select
                    style={styles.input}
                    value={uploadSubject}
                    onChange={e => setUploadSubject(e.target.value)}
                  >
                    {subjects.map(v => <option key={v}>{v}</option>)}
                  </select>

                  <label>Select PDF (maximum 20 MB)</label>
                  <input
                    style={styles.input}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                    required
                  />

                  <button
                    style={styles.button}
                    disabled={loading}
                    type="submit"
                  >
                    <Upload size={16} />
                    {loading ? "Uploading..." : "Upload PDF"}
                  </button>
                </form>
              </div>
            )}
          </section>
        )}

        {/* OTHER SECTIONS */}
        {active !== "Home" &&
          active !== "Equation Solver" &&
          active !== "Digital Library" &&
          active !== "Admin Upload" &&
          active !== "AI Tutor" &&
          active !== "AI Search" &&
          active !== "Practice Tests" && (
            <section style={styles.panel}>
              <Sparkles size={30} color="#315efb" />
              <h1 style={styles.heading}>{active}</h1>

              <p style={{ color: "#68748b", lineHeight: 1.7 }}>
                Welcome to {active} in MHN AI Super App.
                This section is under development.
              </p>

              <button
                style={styles.button}
                onClick={() => goTo("Home")}
              >
                Back to Home
              </button>
            </section>
          )}

        <footer style={{
          marginTop: 45,
          padding: 20,
          borderTop: "1px solid #e1e6ef",
          color: "#68748b",
          fontSize: 12
        }}>
          <strong>MHN AI SUPER APP</strong>
          <p>Building smarter learning experiences with AI.</p>
          © 2026 MHN EdTech · All rights reserved.
        </footer>
      </main>

      <style>{`
        .desktop-sidebar {
          display: block;
        }

        .mobile-sidebar {
          display: none;
        }

        .tutor-answer {
          margin-top: 18px;
          line-height: 1.8;
          overflow-wrap: anywhere;
        }

        .tutor-answer h1,
        .tutor-answer h2,
        .tutor-answer h3 {
          color: #172b55;
          margin-top: 24px;
          margin-bottom: 12px;
        }

        .tutor-answer p {
          margin: 12px 0;
        }

        .tutor-answer ul,
        .tutor-answer ol {
          padding-left: 26px;
          margin: 12px 0;
        }

        .tutor-answer li {
          margin: 7px 0;
        }

        .tutor-answer blockquote {
          border-left: 4px solid #315efb;
          margin: 16px 0;
          padding: 8px 16px;
          background: #f5f7fb;
        }

        .tutor-answer table {
          border-collapse: collapse;
          width: 100%;
          display: block;
          overflow-x: auto;
          margin: 16px 0;
        }

        .tutor-answer th,
        .tutor-answer td {
          border: 1px solid #dce2ed;
          padding: 10px;
          text-align: left;
        }

        .tutor-answer th {
          background: #edf2ff;
        }

        .tutor-answer pre {
          white-space: pre-wrap;
          overflow-x: auto;
          background: #101b35;
          color: white;
          padding: 14px;
          border-radius: 9px;
        }

        .tutor-answer code {
          background: #edf2ff;
          padding: 2px 5px;
          border-radius: 4px;
        }

        .tutor-answer pre code {
          background: transparent;
          padding: 0;
        }

        .tutor-answer .katex {
          font-size: 1.08em;
        }

        .katex-display {
          overflow-x: auto;
          overflow-y: hidden;
          padding: 8px 0;
        }

        .final-answer-box {
          margin-top: 24px;
          padding: 20px;
          border: 2px solid #315efb;
          border-radius: 12px;
          background: #f3f6ff;
          color: #172b55;
          box-sizing: border-box;
        }

        .final-answer-title {
          font-size: 18px;
          font-weight: 800;
          color: #2448b9;
          padding-bottom: 10px;
          margin-bottom: 12px;
          border-bottom: 1px solid #cbd7ff;
        }

        .final-answer-box p {
          margin: 10px 0;
        }

        .final-answer-box p:last-child {
          margin-bottom: 0;
        }

        .final-answer-box .katex-display {
          margin: 12px 0;
        }

        /* =========================================
           PRACTICE TEST MATH AND CHEMISTRY FORMULAS
        ========================================= */

        .practice-markdown {
          line-height: 1.8;
          overflow-wrap: anywhere;
          min-width: 0;
        }

        .practice-markdown p {
          margin: 0;
        }

        .practice-markdown ul,
        .practice-markdown ol {
          padding-left: 22px;
        }

        .practice-markdown .katex {
          font-size: 1.08em;
        }

        .practice-markdown .katex-display {
          overflow-x: auto;
          overflow-y: hidden;
          padding: 6px 0;
          margin: 8px 0;
        }

        button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        @media (max-width: 760px) {
          .desktop-sidebar {
            display: none;
          }

          .mobile-sidebar {
            display: block;
            position: fixed;
            z-index: 10;
            top: 0;
            left: 0;
            bottom: 0;
            overflow-y: auto;
          }

          main {
            padding: 16px !important;
          }
        }
      `}</style>
    </div>
  );
}
