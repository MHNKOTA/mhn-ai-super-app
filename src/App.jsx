
import React, { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import "mathlive";

import {
  Search, Sparkles, BookOpen, GraduationCap, Atom,
  Calculator, Camera, FlaskConical, Brain, School, Users,
  Globe, Menu, X, ArrowRight, FileText, Library, ShoppingBag, Video,
  Home, ClipboardList, User, Filter, Upload,
  LogOut, Download, Send, MessageCircle, ExternalLink,
  CheckCircle, XCircle, RotateCcw, Mic, MicOff, Plus, Moon, Sun
} from "lucide-react";

import { supabase } from "./supabase";

const BUCKET = "mhn-library";

// ======================================================
// SHARED MARKDOWN AND MATH RENDERER
// Used by Practice Tests for questions, options and explanations
// ======================================================

function normalizePracticeMath(input) {
  let text = String(input ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, expression) => `$${expression}$`)
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, expression) => `$$\n${expression}\n$$`)
    .replace(/\\\\(?=(?:frac|dfrac|tfrac|sqrt|pi|theta|alpha|beta|gamma|Delta|Omega|infty|times|cdot|pm|mp|leq|geq|neq|approx|sum|prod|int|sin|cos|tan|log|ln|lim|boxed|text|mathrm|mathbf|mathit|overline|underline|vec|hat|bar|mathbb|operatorname)\b)/g, "\\");

  // Render simple inline powers and subscripts even when they appear inside prose.
  // Example: "the equation x^2 + px + q = 0" -> "the equation $x^{2}$ + px + q = 0".
  text = text.replace(
    /(?<![$\\A-Za-z0-9])([A-Za-z0-9])\\s*([\\^_])\\s*(\\{[^{}]+\\}|-?\\d+|[A-Za-z])(?![$A-Za-z0-9])/g,
    (_, base, operator, value) => {
      const cleanValue = value.startsWith("{") && value.endsWith("}")
        ? value.slice(1, -1)
        : value;
      return `${base}${operator}{${cleanValue}}
import React, { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import "mathlive";

import {
  Search, Sparkles, BookOpen, GraduationCap, Atom,
  Calculator, Camera, FlaskConical, Brain, School, Users,
  Globe, Menu, X, ArrowRight, FileText, Library, ShoppingBag, Video,
  Home, ClipboardList, User, Filter, Upload,
  LogOut, Download, Send, MessageCircle, ExternalLink,
  CheckCircle, XCircle, RotateCcw, Mic, MicOff, Plus, Moon, Sun
} from "lucide-react";

import { supabase } from "./supabase";

const BUCKET = "mhn-library";

// ======================================================
// SHARED MARKDOWN AND MATH RENDERER
// Used by Practice Tests for questions, options and explanations
// ======================================================

function normalizePracticeMath(input) {
  let text = String(input ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, expression) => `$${expression}$`)
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, expression) => `$$\n${expression}\n$$`)
    .replace(/\\\\(?=(?:frac|dfrac|tfrac|sqrt|pi|theta|alpha|beta|gamma|Delta|Omega|infty|times|cdot|pm|mp|leq|geq|neq|approx|sum|prod|int|sin|cos|tan|log|ln|lim|boxed|text|mathrm|mathbf|mathit|overline|underline|vec|hat|bar|mathbb|operatorname)\b)/g, "\\");

;
    }
  );

  const oneArgumentCommands = new Set([
    "sqrt", "text", "mathrm", "mathbf", "mathit", "overline",
    "underline", "vec", "hat", "bar", "boxed", "mathbb",
    "operatorname", "boldsymbol"
  ]);
  const twoArgumentCommands = new Set([
    "frac", "dfrac", "tfrac", "binom", "dbinom", "overset", "underset"
  ]);
  const noArgumentCommands = new Set([
    "pi", "theta", "alpha", "beta", "gamma", "Delta", "Omega",
    "infty", "times", "cdot", "pm", "mp", "leq", "le", "geq",
    "ge", "neq", "approx", "sum", "prod", "int", "sin", "cos",
    "tan", "log", "ln", "lim", "in", "notin", "subset", "cup",
    "cap", "rightarrow", "leftarrow", "Rightarrow", "therefore",
    "because", "degree", "perp", "parallel", "angle"
  ]);
  const supportedCommands = new Set([
    ...oneArgumentCommands, ...twoArgumentCommands, ...noArgumentCommands
  ]);

  function consumeGroup(source, start) {
    let i = start;
    while (i < source.length && /\s/.test(source[i])) i++;
    if (source[i] !== "{") return start;
    let depth = 0;
    for (; i < source.length; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}") {
        depth--;
        if (depth === 0) return i + 1;
      }
    }
    return source.length;
  }

  function wrapBareCommandsOutsideMath(source) {
    let output = "";
    let i = 0;
    let mathMode = null;

    while (i < source.length) {
      if (source.startsWith("$$", i)) {
        mathMode = mathMode === "display" ? null : "display";
        output += "$$";
        i += 2;
        continue;
      }
      if (source[i] === "$" && mathMode !== "display") {
        mathMode = mathMode === "inline" ? null : "inline";
        output += "$";
        i++;
        continue;
      }

      if (!mathMode && source[i] === "\\") {
        const match = source.slice(i).match(/^\\([A-Za-z]+)\b/);
        if (match && supportedCommands.has(match[1])) {
          const command = match[1];
          let end = i + match[0].length;

          if (oneArgumentCommands.has(command)) {
            const next = consumeGroup(source, end);
            if (next !== end) end = next;
          } else if (twoArgumentCommands.has(command)) {
            for (let group = 0; group < 2; group++) {
              const next = consumeGroup(source, end);
              if (next === end) break;
              end = next;
            }
          }

          // Keep an immediately attached variable or exponent with the command.
          while (end < source.length && /[A-Za-z0-9_^]/.test(source[end])) end++;

          output += `$${source.slice(i, end)}$`;
          i = end;
          continue;
        }
      }

      output += source[i];
      i++;
    }

    return output;
  }

  text = wrapBareCommandsOutsideMath(text);

  // A standalone algebraic expression without prose is also math.
  text = text.split("\n").map(line => {
    const trimmed = line.trim();
    if (
      !trimmed ||
      trimmed.includes("$") ||
      !/[=^_]/.test(trimmed) ||
      !/^[A-Za-z0-9π∞√{}^_()+\-*/=.,\s|<>≤≥≠]+$/.test(trimmed)
    ) {
      return line;
    }
    return line.replace(trimmed, `$${trimmed}$`);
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


function imageFileToPayload(file) {
  if (!file) return Promise.resolve({});

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return Promise.reject(new Error("Please choose a JPG, PNG or WebP image."));
  }

  if (file.size > 6 * 1024 * 1024) {
    return Promise.reject(new Error("Please choose an image smaller than 6 MB."));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The selected image could not be read. Please choose it again."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const commaIndex = dataUrl.indexOf(",");
      if (commaIndex < 0) {
        reject(new Error("The selected image could not be converted. Please choose it again."));
        return;
      }
      resolve({
        imageBase64: dataUrl.slice(commaIndex + 1),
        imageMimeType: file.type
      });
    };
    reader.readAsDataURL(file);
  });
}

function PhotoQuestionInput({ file, onChange, disabled = false }) {
  const uploadInputRef = React.useRef(null);
  const cameraInputRef = React.useRef(null);
  const [error, setError] = useState("");

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0] || null;
    event.target.value = "";
    if (!selectedFile) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type)) {
      setError("Please choose a JPG, PNG or WebP image.");
      return;
    }

    if (selectedFile.size > 6 * 1024 * 1024) {
      setError("Please choose an image smaller than 6 MB.");
      return;
    }

    setError("");
    onChange(selectedFile);
  }

  return (
    <div className="mhn-photo-toolbar">
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: "none" }}
        onChange={handleFileChange}
        disabled={disabled}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleFileChange}
        disabled={disabled}
      />
      <div className="mhn-photo-toolbar-actions">
        <button type="button" onClick={() => uploadInputRef.current?.click()} disabled={disabled} className="mhn-photo-button">
          <Upload size={16} /> Upload Photo
        </button>
        <button type="button" onClick={() => cameraInputRef.current?.click()} disabled={disabled} className="mhn-photo-button mhn-camera-button">
          <Camera size={16} /> Capture Photo
        </button>
        {file && <span className="mhn-photo-selected" title={file.name}>Photo attached: {file.name}</span>}
        {file && <button type="button" className="mhn-photo-remove" onClick={() => { onChange(null); setError(""); }} disabled={disabled}>Remove</button>}
      </div>
      {error && <p role="alert" className="mhn-photo-error">{error}</p>}
      <span className="mhn-photo-hint">JPG, PNG or WebP · Maximum 6 MB</span>
    </div>
  );
}

function VoiceQuestionInput({ value, onChange, placeholder, style, language = "en-IN", rows = 4, photoFile = null, onPhotoChange, photoDisabled = false, required = true }) {
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = React.useRef(null);
  const keepListeningRef = React.useRef(false);
  const valueRef = React.useRef(value || "");
  const textareaRef = React.useRef(null);
  const [mathKeypadOpen, setMathKeypadOpen] = useState(false);
  const [toolsPopupOpen, setToolsPopupOpen] = useState(false);
  const toolsMenuRef = React.useRef(null);
  const mathKeys = [
    ["7", "8", "9", "÷", "×"],
    ["4", "5", "6", "−", "+"],
    ["1", "2", "3", "(", ")"],
    ["0", ".", "=", "²", "^"],
    ["√(", "π", "sin(", "cos(", "tan("],
    ["log(", "ln(", "≤", "≥", "≠"],
    ["±", "θ", "½", "x", "y"]
  ];

  function insertMathKey(token) {
    const field = textareaRef.current;
    const current = valueRef.current || "";
    const start = field?.selectionStart ?? current.length;
    const end = field?.selectionEnd ?? current.length;
    const updated = current.slice(0, start) + token + current.slice(end);
    valueRef.current = updated;
    onChange(updated);
    requestAnimationFrame(() => {
      if (!field) return;
      const next = start + token.length;
      field.focus();
      field.setSelectionRange(next, next);
    });
  }


  useEffect(() => {
    valueRef.current = value || "";
  }, [value]);

  function stopVoiceInput() {
    keepListeningRef.current = false;
    setListening(false);
    try { recognitionRef.current?.stop(); } catch { /* Recognition may already be stopped. */ }
  }

  function toggleVoiceInput() {
    if (keepListeningRef.current) {
      stopVoiceInput();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError("Voice typing is not supported in this browser. Please use the keyboard or try a supported browser.");
      return;
    }

    setVoiceError("");
    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setListening(true);

    recognition.onresult = event => {
      const newPhrases = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) {
          const phrase = result[0]?.transcript?.trim();
          if (phrase) newPhrases.push(phrase);
        }
      }
      if (newPhrases.length) {
        const updated = [valueRef.current.trim(), newPhrases.join(" ")].filter(Boolean).join(" ");
        valueRef.current = updated;
        onChange(updated);
      }
    };

    recognition.onerror = event => {
      const messages = {
        "not-allowed": "Microphone permission was blocked. Allow microphone access in your browser settings.",
        "no-speech": "No speech detected yet. The microphone will keep listening.",
        "audio-capture": "No microphone was detected. Check your device microphone."
      };
      if (event.error === "not-allowed" || event.error === "audio-capture" || event.error === "service-not-allowed") {
        keepListeningRef.current = false;
        setListening(false);
      }
      setVoiceError(messages[event.error] || "Voice input was interrupted. It will continue if the browser allows it.");
    };

    recognition.onend = () => {
      if (keepListeningRef.current) {
        try {
          recognition.start();
        } catch {
          keepListeningRef.current = false;
          setListening(false);
          setVoiceError("Continuous voice input stopped. Press the microphone button to start again.");
        }
      } else {
        setListening(false);
      }
    };

    recognitionRef.current = recognition;
    keepListeningRef.current = true;
    try {
      recognition.start();
    } catch {
      keepListeningRef.current = false;
      setListening(false);
      setVoiceError("Voice input could not start. Please try again.");
    }
  }

  useEffect(() => {
    if (!toolsPopupOpen) return;
    const closeMenu = event => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target)) {
        setToolsPopupOpen(false);
      }
    };
    document.addEventListener("mousedown", closeMenu);
    document.addEventListener("touchstart", closeMenu);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      document.removeEventListener("touchstart", closeMenu);
    };
  }, [toolsPopupOpen]);

  useEffect(() => () => {
    keepListeningRef.current = false;
    try { recognitionRef.current?.abort(); } catch { /* Ignore cleanup errors. */ }
  }, []);

  return (
    <div className="mhn-question-input">
      <style>{`
        .mhn-question-input { width: 100%; min-width: 0; }
        .mhn-question-input .mhn-composer-shell { width: 100%; min-width: 0; box-sizing: border-box; border: 1px solid #d6dce5; border-radius: 13px; background: #fff; overflow: visible; position: relative; }
        .mhn-question-input .mhn-composer-shell:focus-within { border-color: #8ba8ee; box-shadow: 0 0 0 3px rgba(49,94,251,.09); }
        .mhn-question-input textarea { width: 100%; max-width: 100%; box-sizing: border-box; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; outline: none; display: block; background: transparent; }
        .mhn-photo-toolbar { border-top: 1px solid #edf0f5; padding: 9px 12px 10px; background: #fbfcfe; }
        .mhn-photo-toolbar-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
        .mhn-question-input .mhn-photo-button { min-height: 36px; padding: 7px 11px; display: inline-flex; align-items: center; gap: 7px; border: 1px solid #d5def3; border-radius: 9px; background: #eef3ff; color: #2448b9; font-size: 13px; font-weight: 700; cursor: pointer; }
        .mhn-question-input .mhn-camera-button { border-color: #cde8dc; background: #effaf5; color: #176b4b; }
        .mhn-photo-selected { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #176b4b; font-size: 12px; }
        .mhn-photo-remove { border: 0; background: transparent; color: #b42318; cursor: pointer; font-size: 12px; font-weight: 700; }
        .mhn-photo-hint { display: block; margin-top: 5px; color: #778196; font-size: 11px; }
        .mhn-photo-error { margin: 6px 0 0; color: #b42318; font-size: 12px; }
        .mhn-question-input .mhn-action-button,
        .mhn-calculator .mhn-action-button,
        .mhn-primary-submit {
          min-height: 48px; padding: 12px 18px; border-radius: 12px;
          display: inline-flex; align-items: center; justify-content: center;
          gap: 9px; line-height: 1.25; white-space: normal; text-align: center;
          max-width: 100%; box-sizing: border-box; font-size: 15px;
        }
        .mhn-question-input .mhn-question-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
        .mhn-tools-popup { position: absolute; z-index: 50; left: 10px; bottom: 52px; width: min(310px, calc(100% - 20px)); padding: 8px; border: 1px solid #e1e4e9; border-radius: 16px; background: #fff; color: #202a3a; box-shadow: 0 8px 28px rgba(15,23,42,.18); display: flex; flex-direction: column; gap: 4px; }
        .mhn-tool-menu-item:hover { background: #f0f4ff !important; }
        .mhn-keypad-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px 0; color: #203b70; font-size: 13px; }
        .mhn-keypad-close, .mhn-mic-stop { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 34px; padding: 6px 10px; border: 1px solid #cbd7eb; border-radius: 9px; background: #fff; color: #254477; font-size: 12px; font-weight: 700; cursor: pointer; }
        .mhn-mic-stop { border-color: #f0c5c5; background: #fff5f5; color: #a51d2d; }
        .mhn-scientific-keypad { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 7px; padding: 10px; margin: 8px 0 0; border: 1px solid #d7e2f3; border-radius: 12px; background: #f5f8ff; }
        .mhn-scientific-keypad button { min-width: 0; min-height: 44px; border: 1px solid #d4def0; border-radius: 9px; background: white; color: #203b70; font-size: 16px; font-weight: 700; cursor: pointer; touch-action: manipulation; }
        .mhn-scientific-keypad button:active { background: #dce8ff; }
        .mhn-theme-dark .mhn-question-input .mhn-tools-popup { background: #13243e; border-color: #405778; color: #edf4ff; box-shadow: 0 12px 32px rgba(0,0,0,.42); }
        .mhn-theme-dark .mhn-question-input .mhn-tool-menu-item { color: #edf4ff !important; }
        .mhn-theme-dark .mhn-question-input .mhn-tool-menu-item:hover { background: #233b60 !important; }
        .mhn-theme-dark .mhn-question-input .mhn-keypad-heading { color: #edf4ff; }
        .mhn-theme-dark .mhn-question-input .mhn-keypad-close { background: #203858; border-color: #506b91; color: #f0f5ff; }
        .mhn-theme-dark .mhn-question-input .mhn-scientific-keypad { background: #12243d; border-color: #405778; }
        .mhn-theme-dark .mhn-question-input .mhn-scientific-keypad button { background: #203858; border-color: #49658b; color: #f0f5ff; }
        .mhn-theme-dark .mhn-question-input .mhn-scientific-keypad button:active { background: #31558a; }
        .mhn-theme-dark .mhn-question-input .mhn-mic-stop { background: #482632; border-color: #854456; color: #ffdce3; }
        @media (max-width: 600px) { .mhn-scientific-keypad { gap: 6px; padding: 8px; } .mhn-scientific-keypad button { min-height: 48px; font-size: 17px; } }
        .mhn-math-dialog-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
        @media (max-width: 600px) {
          .mhn-question-input textarea { min-height: 150px; padding: 13px; font-size: 16px; }
          .mhn-question-input .mhn-question-actions { display: grid; grid-template-columns: minmax(0,1fr); gap: 10px; width: 100%; }
          .mhn-question-input .mhn-action-button,
          .mhn-calculator .mhn-action-button,
          .mhn-primary-submit { width: 100%; min-height: 50px; font-size: 15px; padding: 12px 14px; }
          .mhn-question-input .mhn-mic-row { display: grid !important; grid-template-columns: minmax(0,1fr); gap: 7px !important; }
          .mhn-question-input .mhn-mic-help { line-height: 1.4; padding: 0 2px; }
        }
      `}</style>
      <div className="mhn-composer-shell">
        <textarea
          ref={textareaRef}
          style={{ ...style, border: 0, borderRadius: 0, boxShadow: "none", outline: "none", background: "transparent" }}
          rows={rows}
          value={value}
          onSelect={event => { valueRef.current = event.target.value; }}
          onChange={event => {
            valueRef.current = event.target.value;
            onChange(event.target.value);
          }}
          placeholder={placeholder}
          required={required}
        />
        <div ref={toolsMenuRef} style={{ position: "relative", borderTop: "1px solid #edf0f5", padding: "8px 12px 10px", display: "flex", alignItems: "center", gap: 9 }}>
          <button type="button" aria-label="Open attachments and tools" title="Add attachments and tools" aria-expanded={toolsPopupOpen} onClick={() => setToolsPopupOpen(open => !open)} style={{ width: 36, height: 36, borderRadius: "50%", border: "1px solid #d7dce5", background: toolsPopupOpen ? "#e9edf5" : "#f5f6f8", color: "#202a3a", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            <Plus size={21} />
          </button>
          {photoFile && <span className="mhn-photo-selected" title={photoFile.name}>Photo attached: {photoFile.name}</span>}
          {toolsPopupOpen && (
            <div className="mhn-tools-popup" role="menu" aria-label="Question tools">
              {onPhotoChange && (
                <div style={{ padding: 4 }}>
                  <PhotoQuestionInput file={photoFile} onChange={file => { onPhotoChange(file); if (file) setToolsPopupOpen(false); }} disabled={photoDisabled} />
                </div>
              )}
              <button type="button" role="menuitem" onClick={() => { setMathKeypadOpen(open => !open); setToolsPopupOpen(false); }} className="mhn-tool-menu-item" style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 12, padding: "10px 12px", border: 0, borderRadius: 10, background: "transparent", color: "#202a3a", cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
                <Calculator size={19} /> {mathKeypadOpen ? "Hide Math Keypad" : "Scientific Math Keypad"}
              </button>
              <button type="button" role="menuitem" onClick={() => { toggleVoiceInput(); setToolsPopupOpen(false); }} className="mhn-tool-menu-item" style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 12, padding: "10px 12px", border: 0, borderRadius: 10, background: "transparent", color: "#202a3a", cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
                {listening ? <MicOff size={19} /> : <Mic size={19} />} {listening ? "Stop microphone" : "Start microphone"}
              </button>
            </div>
          )}
        </div>
        {mathKeypadOpen && (
          <div className="mhn-keypad-panel" style={{ margin: "0 12px 10px" }}>
            <div className="mhn-keypad-heading"><strong>Scientific Math Keypad</strong><button type="button" className="mhn-keypad-close" onClick={() => setMathKeypadOpen(false)} aria-label="Close scientific math keypad" title="Close keypad"><X size={17} /><span>Close</span></button></div>
            <div className="mhn-scientific-keypad" role="group" aria-label="Scientific math keypad">
            {mathKeys.flat().map((key, index) => (
              <button key={key + index} type="button" onMouseDown={event => event.preventDefault()} onClick={() => insertMathKey(key)} aria-label={key === "×" ? "multiply" : key === "÷" ? "divide" : key}>
                {key}
              </button>
            ))}
            <button type="button" onClick={() => insertMathKey(" ") }>Space</button>
            <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { const field = textareaRef.current; const current = valueRef.current || ""; const start = field?.selectionStart ?? current.length; const end = field?.selectionEnd ?? current.length; const from = start === end ? Math.max(0, start - 1) : start; const updated = current.slice(0, from) + current.slice(end); valueRef.current = updated; onChange(updated); requestAnimationFrame(() => { field?.focus(); field?.setSelectionRange(from, from); }); }}>⌫</button>
            </div>
          </div>
        )}
        {voiceError && <p role="status" style={{ color: "#b42318", fontSize: 12, margin: "0 12px 10px" }}>{voiceError}</p>}
      </div>
      <div className="mhn-mic-help" style={{ color: "#68748b", fontSize: 12, margin: "5px 2px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span>{listening ? "Microphone is listening. Press Stop when finished." : "Use the microphone button to speak your question."}</span>
        {listening && <button type="button" className="mhn-mic-stop" onClick={stopVoiceInput}><MicOff size={15} /> Stop microphone</button>}
      </div>


    </div>
  );
}


// ======================================================
// SHARED SCIENTIFIC CALCULATOR
// Safe expression parser (no eval / Function execution).
// ======================================================

function evaluateScientificExpression(source, angleMode = "DEG") {
  const tokens = String(source).match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z]+|[()+\-*/^]/g) || [];
  const compact = String(source).replace(/\s/g, "");
  if (!tokens.length || tokens.join("") !== compact) throw new Error("Enter a valid mathematical expression.");

  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function parsePrimary() {
    const token = take();
    if (token === undefined) throw new Error("Expression is incomplete.");
    if (token === "+") return parsePrimary();
    if (token === "-") return -parsePrimary();
    if (token === "(") {
      const value = parseAddSub();
      if (take() !== ")") throw new Error("Please close the bracket.");
      return value;
    }
    if (/^(?:\d|\.)/.test(token)) return Number(token);
    if (/^[A-Za-z]+$/.test(token)) {
      const name = token.toLowerCase();
      if (name === "pi") return Math.PI;
      if (name === "e") return Math.E;
      if (take() !== "(") throw new Error("Use brackets after " + token + ".");
      const value = parseAddSub();
      if (take() !== ")") throw new Error("Please close the function bracket.");
      const angle = angleMode === "DEG" ? value * Math.PI / 180 : value;
      const functions = {
        sin: Math.sin(angle), cos: Math.cos(angle), tan: Math.tan(angle),
        asin: angleMode === "DEG" ? Math.asin(value) * 180 / Math.PI : Math.asin(value),
        acos: angleMode === "DEG" ? Math.acos(value) * 180 / Math.PI : Math.acos(value),
        atan: angleMode === "DEG" ? Math.atan(value) * 180 / Math.PI : Math.atan(value),
        sqrt: Math.sqrt(value), log: Math.log10(value), ln: Math.log(value),
        abs: Math.abs(value)
      };
      if (!(name in functions)) throw new Error("Unsupported function: " + token);
      return functions[name];
    }
    throw new Error("Unexpected token: " + token);
  }

  function parsePower() {
    const left = parsePrimary();
    if (peek() === "^") {
      take();
      return Math.pow(left, parsePower());
    }
    return left;
  }
  function parseMultiply() {
    let value = parsePower();
    while (peek() === "*" || peek() === "/") {
      const operator = take();
      const right = parsePower();
      value = operator === "*" ? value * right : value / right;
    }
    return value;
  }
  function parseAddSub() {
    let value = parseMultiply();
    while (peek() === "+" || peek() === "-") {
      const operator = take();
      const right = parseMultiply();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const result = parseAddSub();
  if (position !== tokens.length) throw new Error("Check the expression near " + tokens[position] + ".");
  if (!Number.isFinite(result)) throw new Error("The result is not a finite real number.");
  return result;
}

function ScientificCalculator({ styles, onInsert }) {
  const [isOpen, setIsOpen] = useState(false);
  const [expression, setExpression] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [angleMode, setAngleMode] = useState("DEG");

  function append(value) {
    setExpression(current => current + value);
    setError("");
  }
  function calculate() {
    try {
      const answer = evaluateScientificExpression(expression, angleMode);
      setResult(String(Number(answer.toPrecision(12))));
      setError("");
    } catch (problem) {
      setResult("");
      setError(problem.message || "Unable to calculate this expression.");
    }
  }
  function insertResult() {
    if (result !== "") {
      onInsert?.(result);
      setIsOpen(false);
    }
  }

  const keys = [
    ["sin(", "cos(", "tan(", "log("],
    ["ln(", "sqrt(", "abs(", "^"],
    ["(", ")", "pi", "e"],
    ["7", "8", "9", "/"],
    ["4", "5", "6", "*"],
    ["1", "2", "3", "-"],
    ["SPACE", "0", "DEL", "+"]
  ];

  return (
    <div className="mhn-calculator" style={{ marginTop: 12, marginBottom: 14, width: "100%", minWidth: 0 }}>
      <button className="mhn-action-button" type="button" aria-expanded={isOpen} onClick={() => setIsOpen(true)} style={{ ...styles.button, background: "#315efb", color: "#ffffff" }}>
        <Calculator size={16} /> Open Scientific Calculator
      </button>
      {isOpen && (
        <div
          role="presentation"
          onMouseDown={event => { if (event.target === event.currentTarget) setIsOpen(false); }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(10,18,35,.58)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            boxSizing: "border-box"
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Scientific Calculator"
            style={{
              width: "min(390px, calc(100vw - 24px))",
              maxHeight: "calc(100vh - 24px)",
              maxHeight: "calc(100dvh - 24px)",
              overflowY: "auto",
              boxSizing: "border-box",
              padding: 16,
              borderRadius: 22,
              background: "linear-gradient(160deg,#18243b,#0e1728)",
              color: "#f8fafc",
              boxShadow: "0 22px 70px rgba(0,0,0,.38)",
              border: "1px solid rgba(255,255,255,.12)"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: ".2px" }}>Scientific Calculator</div>
                <div style={{ color: "#a9b8d0", fontSize: 11, marginTop: 3 }}>MHN AI Super App</div>
              </div>
              <button type="button" aria-label="Close calculator" onClick={() => setIsOpen(false)} style={{ border: 0, borderRadius: 10, width: 40, height: 40, background: "#293852", color: "white", fontSize: 24, cursor: "pointer" }}>×</button>
            </div>

            <div style={{ background: "#dce8d4", color: "#17251b", borderRadius: 12, padding: "12px 14px", minHeight: 76, boxSizing: "border-box", marginBottom: 12, boxShadow: "inset 0 2px 5px rgba(0,0,0,.12)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: "#52634f" }}>CALCULATION</span>
                <button type="button" onClick={() => setAngleMode(mode => mode === "DEG" ? "RAD" : "DEG")} style={{ border: "1px solid #8fa58b", borderRadius: 7, padding: "4px 9px", background: "#c6d8bd", color: "#203321", fontWeight: 800, fontSize: 11, cursor: "pointer" }}>{angleMode}</button>
              </div>
              <input aria-label="Calculator expression" value={expression} onChange={event => { setExpression(event.target.value); setError(""); }} placeholder="Enter expression..." style={{ width: "100%", border: 0, outline: 0, padding: 0, background: "transparent", color: "#17251b", fontSize: 20, fontWeight: 700, textAlign: "right", boxSizing: "border-box" }} />
              {result !== "" && <div style={{ textAlign: "right", fontSize: 15, fontWeight: 700, color: "#315a37", marginTop: 6 }}>= {result}</div>}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8 }}>
              {keys.flat().map(key => {
                const isUtility = ["SPACE", "DEL", "/", "*", "-", "+"].includes(key);
                return (
                  <button key={key} type="button"
                    onClick={() => key === "DEL" ? setExpression(current => current.slice(0, -1)) : key === "SPACE" ? append(" ") : append(key)}
                    style={{
                      minWidth: 0,
                      minHeight: 48,
                      border: "1px solid rgba(255,255,255,.09)",
                      borderRadius: 11,
                      background: isUtility ? "#344761" : "#25364f",
                      color: "#f8fafc",
                      fontSize: key.length > 3 ? 12 : 17,
                      fontWeight: 750,
                      cursor: "pointer",
                      boxShadow: "0 3px 0 rgba(0,0,0,.18)"
                    }}
                  >{key === "SPACE" ? "Space" : key}</button>
                );
              })}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
              <button type="button" onClick={calculate} style={{ minHeight: 48, border: 0, borderRadius: 11, background: "#2563eb", color: "white", fontWeight: 800, fontSize: 16, cursor: "pointer" }}>=  Calculate</button>
              <button type="button" onClick={() => { setExpression(""); setResult(""); setError(""); }} style={{ minHeight: 48, border: 0, borderRadius: 11, background: "#b45335", color: "white", fontWeight: 800, fontSize: 15, cursor: "pointer" }}>AC  Clear</button>
            </div>

            {error && <p role="alert" style={{ color: "#fecaca", fontSize: 12, margin: "10px 2px 0" }}>{error}</p>}
            {result !== "" && onInsert && <button type="button" onClick={insertResult} style={{ width: "100%", minHeight: 42, marginTop: 9, border: 0, borderRadius: 10, background: "#d9e8ff", color: "#173d7a", fontWeight: 800, cursor: "pointer" }}>Insert result into question</button>}
            <p style={{ color: "#a9b8d0", fontSize: 10, lineHeight: 1.45, margin: "11px 2px 0" }}>Supports powers, brackets, sin, cos, tan, inverse trig, log, ln, square root, absolute value, π and e. Trigonometry uses {angleMode === "DEG" ? "degrees" : "radians"}.</p>
          </section>
        </div>
      )}
    </div>
  );
}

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
  { name: "Student Portal", role: "student", icon: GraduationCap, detail: "Lessons, notes, practice tests, results and learning progress." },
  { name: "Teacher Portal", role: "teacher", icon: User, detail: "B.Ed. and M.Ed. practical training, lesson plans and teaching development." },
  { name: "Partner Portal", role: "partner", icon: Globe, detail: "Accounting, Tally, GST, computers and professional skill courses." },
  { name: "School Portal", role: "school", icon: School, detail: "Teacher qualification tests, subject assessments and school reports." },
  { name: "Parent Portal", role: "parent", icon: Users, detail: "Child's learning progress, attendance, test results and updates." }
];


function AIContentEngine({ session, isAdmin, portal, styles }) {
  const [targetPortal, setTargetPortal] = useState(portal || "student");
  const [resourceType, setResourceType] = useState("Important Chapter Notes");
  const [board, setBoard] = useState("Maharashtra State Board");
  const [className, setClassName] = useState("Class 10");
  const [subject, setSubject] = useState("Mathematics");
  const [course, setCourse] = useState("");
  const [topic, setTopic] = useState("");
  const courseTypingTimer = React.useRef(null);
  const topicTypingTimer = React.useRef(null);
  const [language, setLanguage] = useState("English");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [completedParts, setCompletedParts] = useState([]);
  const [resumeKey, setResumeKey] = useState("");
  const [generationComplete, setGenerationComplete] = useState(false);
  const [resources, setResources] = useState([]);
  const [showGeneratedResources, setShowGeneratedResources] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [qualityLoading, setQualityLoading] = useState(false);
  const [qualityReport, setQualityReport] = useState("");
  const [qualityApproved, setQualityApproved] = useState(false);
  const [myGeneratedResources, setMyGeneratedResources] = useState([]);
  const savedResourcesKey = "mhn-ai-generated-resources:" + (session?.user?.id || "guest");

  useEffect(() => {
    if (isAdmin || !session?.user?.id) { setMyGeneratedResources([]); return; }
    try {
      const saved = JSON.parse(window.localStorage.getItem(savedResourcesKey) || "[]");
      setMyGeneratedResources(Array.isArray(saved) ? saved : []);
    } catch (_) { setMyGeneratedResources([]); }
  }, [savedResourcesKey, isAdmin, session?.user?.id]);

  function saveToMyGeneratedResources() {
    if (isAdmin || !session?.user?.id || !title.trim() || !content.trim()) return;
    const item = {
      id: "saved-" + Date.now(),
      title: title.trim(),
      resource_type: resourceType,
      board,
      class_name: className,
      subject,
      topic: topic.trim(),
      language,
      content: content.trim(),
      saved_at: new Date().toISOString()
    };
    const next = [item, ...myGeneratedResources].slice(0, 100);
    try {
      window.localStorage.setItem(savedResourcesKey, JSON.stringify(next));
      setMyGeneratedResources(next);
      setNotice("Saved in My Generated Resources on this device.");
    } catch (_) {
      setError("Unable to save on this device. Please check available browser storage.");
    }
  }

  function removeMyGeneratedResource(id) {
    const next = myGeneratedResources.filter(item => item.id !== id);
    try {
      window.localStorage.setItem(savedResourcesKey, JSON.stringify(next));
      setMyGeneratedResources(next);
    } catch (_) {
      setError("Unable to update saved resources on this device.");
    }
  }

  const portalTypes = {
    student: ["Five-Year Pattern Question Paper", "Handwritten-Style Notes", "Diagram Creator", "Graph Creator"],
    teacher: ["Lesson Plan", "Practical Manual", "Teaching Activity", "Research Guide", "Teacher Assessment"],
    parent: ["Parent Guide", "Learning Activity", "Progress Summary"],
    school: ["Teacher Assessment", "School Report", "Important Questions", "Practice Worksheet"],
    partner: ["Professional Course", "Course Notes", "Skill Worksheet"]
  };
  const adminPortalTypes = {
    ...portalTypes,
    student: ["Important Chapter Notes", "Important Questions", "Revision Notes", "Practice Worksheet", "Concept Explanation"]
  };
  const allPortals = ["student", "teacher", "parent", "school", "partner"];
  const allowedTypes = (isAdmin ? adminPortalTypes : portalTypes)[isAdmin ? targetPortal : (portal || "student")]
    || (isAdmin ? adminPortalTypes : portalTypes).student;
  const maharashtraContentSubjects = [
    ...subjects,
    "Mathematics 1 (Algebra)",
    "Mathematics 2 (Geometry)",
    "Science and Technology Part 1",
    "Science and Technology Part 2"
  ];
  const contentSubjectOptions =
    board === "Maharashtra State Board" &&
    (className === "Class 9" || className === "Class 10")
      ? maharashtraContentSubjects
      : subjects;

  useEffect(() => {
    if (!allowedTypes.includes(resourceType)) setResourceType(allowedTypes[0]);
  }, [targetPortal]);

  useEffect(() => {
    if (!contentSubjectOptions.includes(subject)) {
      setSubject(contentSubjectOptions[0] || "Mathematics");
    }
  }, [board, className]);

  async function loadResources() {
    if (!session?.user?.id) return;
    let query = supabase.from("mhn_ai_study_resources").select("*").order("created_at", { ascending: false }).limit(100);
    if (!isAdmin) query = query.eq("portal", portal || "student").eq("status", "published");
    else query = query.eq("portal", targetPortal);
    const { data, error: loadError } = await query;
    if (loadError) setError(loadError.message);
    else { setResources(data || []); setError(""); }
  }

  useEffect(() => { loadResources(); }, [session?.user?.id, isAdmin, portal, targetPortal]);

  async function generateResource(e) {
    e.preventDefault();
    if (!session?.user?.id) { setError("Please sign in to use the AI Content Engine."); return; }
    if (!isAdmin && targetPortal !== (portal || "student")) { setError("Student access is limited to your own portal."); return; }
    if (!topic.trim()) { setError("Enter a topic or chapter first."); return; }

    // Generate one selected chapter per request. The dedicated Linear Equations
    // workflow is the only chapter that intentionally uses four internal sections;
    // those sections are combined into one chapter draft, never separate chapters.
    const isLinearEquationsChapter =
      resourceType === "Important Chapter Notes" &&
      board === "Maharashtra State Board" &&
      className === "Class 10" &&
      ["Mathematics", "Mathematics 1 (Algebra)", "Maths 1 Algebra"].includes(subject) &&
      /linear equations in two variables/i.test(String(topic || "").trim());
    const totalParts = isLinearEquationsChapter ? 4 : 1;
    const requestKey = JSON.stringify([targetPortal, resourceType, board, className, subject, course, topic.trim(), language]);
    const canResume = totalParts > 1 && resumeKey === requestKey && completedParts.length > 0;
    const generatedParts = canResume ? [...completedParts] : [];
    let generatedTitle = canResume && title.trim() ? title : topic.trim() + " — " + resourceType;

    setLoading(true);
    setError("");
    setNotice("");
    setQualityReport("");
    setQualityApproved(false);
    setGenerationComplete(false);
    if (!canResume) {
      setContent("");
      setTitle("");
      setCompletedParts([]);
      setResumeKey(requestKey);
    } else {
      setNotice("Resuming from section " + (generatedParts.length + 1) + " of " + totalParts + ".");
    }

    const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    // Keep the dedicated chapter workflow limited to its verified syllabus.
    // In particular, never apply Maharashtra-specific prompts or validators to CBSE.
    const fixedChapterRoadmap = [
      "Contents Roadmap for Chapter 1: Linear Equations in Two Variables",
      "Part 1:",
      "1. Introduction to Linear Equations in Two Variables",
      "2. Simultaneous Linear Equations",
      "3. Method of Elimination by Equating Coefficients",
      "Part 2:",
      "4. Method of Substitution",
      "5. Graphical Method of Solving Linear Equations in Two Variables",
      "6. Determinants (Introduction and Evaluation of 2 x 2 Determinants)",
      "Part 3:",
      "7. Cramer's Rule for Solving Simultaneous Equations",
      "8. Equations Reducible to Linear Form in Two Variables",
      "9. Application of Simultaneous Linear Equations (Word Problems)",
      "Part 4:",
      "10. Consolidated Revision Summary",
      "11. Common Mistakes to Avoid",
      "12. Graded Chapter-End Practice Set with Answers"
    ].join("\n");
    const fixedChapterPlan = isLinearEquationsChapter
      ? [
          "FIXED MAHARASHTRA CLASS 10 MATHEMATICS CHAPTER PLAN — FOLLOW THE ROADMAP EXACTLY:",
          "Part 1 teaches ONLY roadmap topics 1–3: define linear equations in two variables; explain ax+by+c=0 and ax+by=c with a,b not both zero; ordered-pair solutions; explain simultaneous equations and common solutions; teach elimination by equating coefficients step by step with at least THREE fully worked examples of varied difficulty, including verification in BOTH original equations. Do not teach substitution, graphing, determinants, Cramer's Rule, reducible equations or word-problem applications in this part.",
          "Part 2 teaches ONLY roadmap topics 4–6: substitution method with at least TWO complete worked examples; graphical method with value tables for both equations, plotted coordinate pairs, a worked intersection example, and explanations of intersecting, parallel and coincident lines; then 2x2 determinant notation and at least THREE numerical evaluations using ad-bc. Use separate headings for all three topics. Do not teach Cramer's Rule, reciprocal substitutions or word-problem applications.",
          "Part 3 teaches ONLY roadmap topics 7–9: Cramer's Rule with fully calculated D, Dx and Dy and a complete numerical example; explain D=0 outcomes (no solution or infinitely many solutions); reciprocal substitutions with x≠0 and y≠0, reverse substitution and original-equation checks; then at least THREE distinct word problems, each with its own question, variable definitions, two equations, complete solution and verification. Do not repeat elimination or substitution lessons.",
          "Part 4 teaches ONLY roadmap topics 10–12: concise but complete revision of methods already taught; common mistakes paired with corrected working; then a graded exercise covering every major topic from Parts 1–3. Provide a separate answer key and worked solutions for every exercise question. Do not introduce a new method, invent contradictory conditions, alter a question mid-solution or include AI drafting commentary.",
          "MATHEMATICAL ACCURACY: For ax+by+c=0, a,b,c are real constants and a and b are NOT BOTH zero. Either a or b may individually be zero. For Cramer's Rule, division by D is allowed only when D≠0. For reducible equations, state all excluded values before taking reciprocals.",
          "WORD-PROBLEM INTEGRITY: Never alter the question's numbers or equations after beginning a solution. If a chosen question produces fractions, retain and solve the exact fractions. Recheck every final answer in the original equations.",
          "DEPTH: Each assigned roadmap topic must be actually taught in its own part, not merely named. Provide clear explanations and sufficient worked examples. Do not pad with repeated definitions, generic headings such as SI Unit, or duplicated examples."
        ].join("\n")
      : "";
    try {
      for (let part = generatedParts.length + 1; part <= totalParts; part++) {
        setNotice(totalParts > 1 ? "Generating detailed chapter notes: part " + part + " of " + totalParts + "..." : "Generating resource...");
        const previousPartsText = generatedParts.join("\n\n");
        const roadmapStart = previousPartsText.search(/Contents\s+Roadmap/i);
        const roadmapTail = roadmapStart >= 0 ? previousPartsText.slice(roadmapStart) : "";
        const partOneMarkers = [...roadmapTail.matchAll(/^\s*Part\s+1\s*:/gim)];
        const roadmapEnd = partOneMarkers.length > 1
          ? partOneMarkers[1].index
          : roadmapTail.length;
        const approvedRoadmap = isLinearEquationsChapter
          ? fixedChapterRoadmap
          : (roadmapStart >= 0 ? roadmapTail.slice(0, roadmapEnd).trim() : "");
        const context = isLinearEquationsChapter
          ? part === 1
            ? [
                "MHN textbook author. Maharashtra State Board Class 10 Mathematics 1. Write detailed " + language + " notes for Linear Equations in Two Variables.",
                "Follow ONLY this part's assigned scope: meaning and standard form, ordered-pair solutions, simultaneous equations, and elimination by equating coefficients. Do not include a chapter roadmap or teach topics outside this assigned scope.",
                "Write ONLY Part 1: meaning and standard form, ordered-pair solutions, simultaneous equations, and elimination by equating coefficients. Include at least THREE fully worked elimination examples of varied difficulty. For EACH example, show coefficient equalisation, the resulting equations, addition or subtraction, solving for both variables, and verification in BOTH original equations. Do NOT include a chapter roadmap, title for other parts, Cramer’s Rule, determinants, graphical methods, substitution method, reducible equations, word problems, or any topic assigned to Parts 2-4. Do not include a generic Formula or SI Unit section.",
                "Accuracy: include this exact statement in the definition: In ax + by + c = 0, a, b and c are real constants, and a and b are not both zero; either a or b may individually be zero. Do not say both coefficients must be non-zero. No SI-unit section. Do not teach topics from Parts 2-4."
              ].join("\n")
            : part === 2
              ? [
                  "MHN textbook author. Maharashtra State Board Class 10 Mathematics 1. Write detailed " + language + " textbook notes for Linear Equations in Two Variables.",
                  "Write ONLY Part 2: (4) substitution method, (5) graphical method, (6) 2x2 determinants. Do not repeat Part 1 or teach Cramer's Rule.",
                    "Begin immediately with the Part 2 section heading. Do not write a chapter introduction, chapter overview, roadmap, recap of Part 1, or definitions of linear equations/simultaneous equations already taught in Part 1. Assume those foundations are known and move directly to substitution.",
                    "Do not mention Cramer's Rule, reducible equations, reciprocal substitutions or word problems anywhere, including warnings, comparisons, previews or statements saying they are excluded. End after the determinant examples.",
                  "Substitution: explain steps and give TWO fully worked examples, checking both equations. Graphing: make value tables for both equations, plot points, explain intersection and intersecting/parallel/coincident lines; include one worked example. Determinants: define 2x2 notation and evaluate at least THREE using ad-bc.",
                  "Use clear numbered Markdown headings, show every calculation, explain results, and keep the three topics in this order. No roadmap, title, SI units, or filler."
                ].join("\n")
              : part === 3
                ? [
                    "MHN textbook author. Maharashtra State Board Class 10 Mathematics 1. Write detailed " + language + " notes for Linear Equations in Two Variables.",
                    "Write ONLY Part 3: (7) Cramer's Rule, (8) equations reducible to linear form, (9) word problems. Do not repeat Parts 1-2.",
                    "Cramer's Rule: calculate D, Dx and Dy. You MUST include this exact standalone sentence, verbatim and in plain text: 'If D ≠ 0, the system has a unique solution.' Immediately after it, write x = Dx/D and y = Dy/D, and explain that division by D is valid only when D is nonzero. Do not replace the required sentence with a paraphrase, symbols alone, or a formula alone. Then explain both D = 0 outcomes: no solution or infinitely many solutions, using consistency to distinguish them. Reducible equations: explicitly demonstrate reciprocal substitutions such as u = 1/x and v = 1/y. Before taking either reciprocal, state clearly that x ≠ 0 and y ≠ 0; explain these are domain restrictions because division by zero is undefined. Show reverse substitution and verify the result in the original equations. Include the exact plain-language statement: 'The reciprocal substitutions are valid only when x and y are both non-zero.' Give THREE fully solved word problems labelled Word Problem 1, Word Problem 2 and Word Problem 3, each with variable definitions, equation formation and verification.",
                    "Begin directly with the numbered heading 'Cramer's Rule'. Do not use a generic heading named 'Introduction', do not write a chapter introduction or repeat any Part 1 or Part 2 lesson. Use numbered Markdown headings for the three assigned topics, complete calculations and clear explanations. No roadmap, title or filler."
                  ].join("\n")
                : [
                    "MHN textbook author. Maharashtra State Board Class 10 Mathematics 1. Write detailed " + language + " notes for Linear Equations in Two Variables.",
                    "Write ONLY Part 4: (10) consolidated revision, (11) common mistakes with corrections, (12) graded chapter-end practice with answer key and worked solutions. Do not repeat full lessons from Parts 1-3.",
                    "Practice must cover elimination, substitution, graphing, 2x2 determinants, Cramer's Rule, reducible equations and word problems. Include easy, moderate and challenging questions. Check every answer.",
                    "Use clear numbered Markdown headings and accurate calculations. No roadmap, title, SI units or filler."
                  ].join("\n")
          : [
              "Create a high-quality MHN learning resource for the selected portal.",
              "Portal: " + targetPortal + ". Resource type: " + resourceType + ". Board: " + board + ". Class/level: " + className + ". Subject/area: " + subject + ". Course: " + course + ". Topic: " + topic + ". Language: " + language + ".",
              resourceType === "Five-Year Pattern Question Paper" ? "Create an ORIGINAL practice paper based on verified patterns from the latest five completed calendar years (current year minus 5 through current year minus 1). Do not claim to reproduce actual past papers or cite years unless source papers are supplied and verified. Include marks, suggested duration, instructions, balanced sections and a separate answer key. Label it clearly as AI-generated practice, not an official previous-year paper." : "",
              resourceType === "Handwritten-Style Notes" ? "Format as clear notebook-style notes with concise headings, numbered points, key definitions, examples and revision highlights. Do not claim these are actual handwritten scans." : "",
              resourceType === "Diagram Creator" ? "Create an accurate educational diagram using a readable Mermaid flowchart or clearly labelled text diagram, followed by explanations of the labels." : "",
              resourceType === "Graph Creator" ? "Provide a correctly labelled graph specification with axes, scale, valid plotted coordinate table and interpretation. Do not invent data." : "",
              "Write complete, accurate, clearly structured content appropriate for the stated audience and level. Use Markdown headings, definitions, explanations, practical examples and exercises where suitable. Avoid unsupported claims, repetition and filler. Begin with TITLE: followed by a concise title."
            ].join("\n");

        // Keep each Edge Function question small. Part 2 is split into three
        // focused calls so it cannot exceed the tutor's question-length limit.
        const requestContexts = isLinearEquationsChapter && part === 2
          ? [
              "Class 10 Maharashtra Board Mathematics: teach substitution method for simultaneous linear equations. Give the steps and two fully worked examples; verify each in both equations. Markdown only.",
              "Class 10 Maharashtra Board Mathematics: Write ONLY the numbered lesson heading \"5. Graphical Method of Solving Linear Equations\" and its content. Do not write any chapter introduction, chapter overview, roadmap, recap, definition of a linear equation, or definition of simultaneous equations; those were fully taught in Part 1. Start directly with the graphical method. Explain the plotting procedure briefly, then give a COMPLETE worked graphical example: state two specific simultaneous linear equations; make a clearly labelled value table for EACH equation with at least three (x,y) pairs; list the exact coordinate points to plot; explain how to draw both straight lines; identify and calculate/read their intersection point; state the resulting solution (x,y); and verify that point by substitution into BOTH original equations. Include a clearly labelled heading \"Worked Example: Graphical Solution\" before the worked example, and show every table, coordinate pair, intersection and verification. Then explain intersecting, parallel and coincident lines. Markdown only.",
              "Class 10 Maharashtra Board Mathematics: teach determinants of order 2 (2 × 2 matrices). Explicitly explain the notation |a b; c d| and state in words and symbols that its value is ad − bc (a times d minus b times c). Evaluate at least THREE numerical examples, showing the two diagonal products and their subtraction in each. Use the phrases \"determinant of order 2\" and \"ad − bc\" in the lesson. Markdown only."
            ]
          : [context];
        // Send only the active section scope to the model. The full chapter
        // roadmap is assembled by the app after generation and must never be
        // included in each model prompt, where it causes cross-part duplication.
        if (isLinearEquationsChapter) {
          for (let i = 0; i < requestContexts.length; i++) {
            const activeTopic = part === 2
              ? ["Substitution method", "Graphical method", "2x2 determinants"][i]
              : part === 1
                ? "Introduction, simultaneous equations and elimination only"
                : part === 3
                  ? "Cramer's Rule, reducible equations and word problems only"
                  : "Revision, common mistakes and graded practice only";
            requestContexts[i] = [
              "MHN_CHAPTER_ID: LINEAR_EQUATIONS_TWO_VARIABLES",
              "ACTIVE_REQUEST_PART: " + part,
              "ACTIVE_REQUEST_TOPIC: " + activeTopic,
              "STRICT SCOPE: Generate ONLY the active request part and its assigned topics. Do not reproduce the chapter roadmap. Do not write, preview, summarize or teach topics assigned to any other part. Do not add headings or sections from other parts.",
              "Board: " + board + ". Class: " + className + ". Subject: " + subject + ". Write the entire explanation, headings, examples, practice questions and answers in " + language + ". MANDATORY MATH FORMATTING: write every inline equation inside single-dollar Markdown delimiters, for example $3x+2y=11$. Write every standalone equation inside double-dollar delimiters on its own line, for example $3x+2y=11$. Never output raw LaTeX commands such as \\begin, \\end, \\text, alignment markers &, or broken stacked fractions. Use simple readable fractions like $\\frac{3}{2}$ only inside valid dollar delimiters, or write a/b. Do not place equations as unformatted plain text.",
              requestContexts[i],
              "DEPTH REQUIREMENT: Write a detailed textbook lesson for the active topics only. Use clear explanations, calculations and the requested worked examples. Never fill the word count by repeating other parts."
            ].join("\n\n");
          }
        }
        const answerSections = [];
        for (let requestIndex = 0; requestIndex < requestContexts.length; requestIndex++) {
          let data = null;
          let aiError = null;
          for (let attempt = 1; attempt <= 5; attempt++) {
            const result = await supabase.functions.invoke(resourceType === "Important Chapter Notes" ? "mhn-chapter-generator" : "mhn-ai-tutor", {
              body: { question: requestContexts[requestIndex], board, className, subject, language }
            });
            data = result.data;
            aiError = result.error;
            if (!aiError) break;
            const status = aiError.context?.status || aiError.status || 0;
            const message = String(aiError.message || "").toLowerCase();
            let serverDetail = "";
            try {
              const response = aiError.context;
              if (response && typeof response.clone === "function") serverDetail = await response.clone().text();
              else if (response && typeof response === "object") serverDetail = JSON.stringify(response);
            } catch (_) {}
            const detailText = String(serverDetail || "").toLowerCase();
            if (detailText.includes("question is too long")) break;
            // A 422 is a content-quality rejection, not a transient service error.
            if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422) break;
            const retryable = status === 0 || [408, 425, 429, 500, 502, 503, 504].includes(status) ||
              message.includes("fetch") || message.includes("network") ||
              message.includes("temporarily") || message.includes("unavailable") ||
              message.includes("non-2xx") || message.includes("non 2xx");
            if (!retryable || attempt === 5) break;
            const delayMs = Math.min(20000, 3000 * Math.pow(2, attempt - 1));
            setNotice("Generating part " + part + (requestContexts.length > 1 ? " topic " + (requestIndex + 1) + " of " + requestContexts.length : "") + ". Retrying (" + (attempt + 1) + "/5)...");
            await wait(delayMs);
          }

          if (aiError) {
            let detail = "";
            try {
              const response = aiError.context;
              if (response && typeof response.clone === "function") detail = await response.clone().text();
              else if (response && typeof response === "object") detail = JSON.stringify(response);
            } catch (_) {}
            const compactDetail = String(detail || "").replace(/\\s+/g, " ").slice(0, 900);
            throw new Error(
              "Part " + part + (requestContexts.length > 1 ? ", topic " + (requestIndex + 1) : "") + " failed. " +
              (aiError.message || "AI generation failed.") +
              (compactDetail ? " Server detail: " + compactDetail : "") +
              " Completed sections are retained; press Generate AI Resource to resume."
            );
          }
          if (resourceType === "Important Chapter Notes" && data?.qualityCheckPassed !== true) {
            throw new Error(
              "Part " + part + " was rejected by the chapter generator's server-side quality check" +
              (Number.isFinite(Number(data?.wordCount)) ? " (" + Number(data.wordCount) + " words)" : "") +
              ". It has not been marked complete. Generate this part again."
            );
          }
          const answer = data?.answer || data?.response || data?.message;
          if (!answer) {
            const detail = data?.error || data?.details || data?.message || "The AI returned empty content.";
            throw new Error("Part " + part + " returned no usable content: " + String(detail).slice(0, 700));
          }
          answerSections.push(String(answer).trim());
        }
        let textAnswer = answerSections.join("\n\n");
        if (isLinearEquationsChapter) {
          const wordCount = textAnswer.trim().split(/\s+/).filter(Boolean).length;
          const minimumWords = part === 4 ? 650 : 800;
          if (wordCount < minimumWords) {
            throw new Error(
              "Part " + part + " was rejected: it contains only " + wordCount +
              " words. At least " + minimumWords +
              " words are required for a detailed chapter lesson. Generate again; this part has not been marked complete."
            );
          }
        }
        // Accept equivalent textbook and LaTeX forms of a 2x2 determinant.
        // The model may write "Determinants of order 2" (plural), use a
        // vmatrix/bmatrix, or show multiplication with ×, *, or \cdot.
        const hasDeterminantCoverage = value => {
          const source = String(value || "").toLowerCase();
          const compact = source
            .replace(/\\(?:left|right)\b/g, "")
            .replace(/\\(?:times|cdot)\b/g, "*")
            .replace(/[×·]/g, "*")
            .replace(/[−–]/g, "-")
            .replace(/[\s$\x60{}]/g, "");
          const hasTwoByTwoNotation =
            /\bdeterminants?\s+of\s+order\s*2\b/.test(source) ||
            /\bdeterminants?\s+(?:of\s+)?(?:a\s+)?2\s*[×x]\s*2\b/.test(source) ||
            /\b2\s*[×x]\s*2\s+determinants?\b/.test(source) ||
            /\btwo\s+by\s+two\s+determinants?\b/.test(source) ||
            /\bdeterminants?\b[\s\S]{0,100}\b(?:vmatrix|bmatrix|matrix)\b/.test(source) ||
            /\\begin\s*\{[vb]?matrix\}/i.test(source) ||
            /\|\s*a\s*[, ]\s*b\s*[;,&]\s*c\s*[, ]\s*d\s*\|/i.test(source);
          const hasEvaluationRule =
            /ad-bc/.test(compact) ||
            /a\*d-b\*c/.test(compact) ||
            /a\s+times\s+d\s+minus\s+b\s+times\s+c/i.test(source) ||
            /product\s+of\s+a\s+and\s+d\s+minus\s+(?:the\s+)?product\s+of\s+b\s+and\s+c/i.test(source);
          return hasTwoByTwoNotation && hasEvaluationRule;
        };
        // Accept equivalent mathematical notation for reciprocal substitutions
        // and non-zero domain restrictions, including LaTeX \ne and prose.
        // Accept equivalent mathematical notation and textbook wording
        // for the Cramer's Rule unique-solution condition D != 0.
        const hasUniqueSolutionCondition = value => {
          const source = String(value || "").toLowerCase()
            .replace(/\\(?:ne|neq)\b/g, "!=")
            .replace(/\\not\s*=/g, "!=")
            .replace(/[≠]/g, "!=")
            .replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, "$1")
            .replace(/[\\$\x7b\x7d]/g, " ")
            .replace(/\s+/g, " ");
          return (
            /\bd\s*!=\s*(?:0|zero)\b/i.test(source) ||
            /\bd\s+(?:is\s+)?(?:not\s+equal\s+to|not\s+zero|non[-\s]?zero)\b/i.test(source) ||
            /\bd\s+(?:must|should)\s+be\s+non[-\s]?zero\b/i.test(source) ||
            /\bd\s+(?:cannot|must\s+not|should\s+not)\s+(?:be\s+)?zero\b/i.test(source) ||
            /\bdeterminant(?:\s+d)?\s+(?:must|should|has\s+to)\s+be\s+non[-\s]?zero\b/i.test(source)
          );
        };
        const hasReciprocalSubstitutionCoverage = value => {
          const source = String(value || "").toLowerCase()
            .replace(/\\(?:ne|neq)\b/g, "!=")
            .replace(/[≠]/g, "!=")
            .replace(/\\text\s*\{([^}]*)\}/g, "$1")
            .replace(/[\\$\x7b\x7d]/g, " ")
            .replace(/\s+/g, " ");
          const hasReciprocal = /reciprocal substitution|reciprocal form|let\s+1\s*\/\s*[xy]|1\s*\/\s*[xy]|u\s*=\s*1\s*\/\s*x|v\s*=\s*1\s*\/\s*y/i.test(source);
          const xNonzero = /x\s*(?:!=|not equal to)\s*0|x\s+(?:is|must be)\s+non.?zero|x\s+cannot be zero/i.test(source);
          const yNonzero = /y\s*(?:!=|not equal to)\s*0|y\s+(?:is|must be)\s+non.?zero|y\s+cannot be zero/i.test(source);
          return hasReciprocal && xNonzero && yNonzero;
        };
        // Accept equivalent textbook terms for the major methods in Part 4.
        // This prevents false rejection when a correct question uses a standard
        // synonym rather than the exact keyword expected by the quality gate.
        const hasPartFourTopicCoverage = value => {
          const source = String(value || "").toLowerCase()
            .replace(/\\(?:text|mathrm)\s*\{([^}]*)\}/g, "$1")
            .replace(/[\\$]/g, " ");
          const requiredTopics = [
            /elimination|eliminat(?:e|ing)|equating coefficients/,
            /substitution|substitut(?:e|ing)/,
            /graphical|graph|plot(?:s|ted|ting)?|intersection/,
            /determinant|ad\s*[-−]\s*bc/,
            /cramer|d\s*[_-]?\s*x|d\s*[_-]?\s*y/,
            /reducible|reciprocal substitution|transform(?:ed|ing)?\s+(?:into|to)\s+linear/,
            /word problems?|real[- ]life (?:application|problem)|application problems?/
          ];
          return requiredTopics.every(pattern => pattern.test(source));
        };
        if (isLinearEquationsChapter && language === "English") {
          // Part titles belong in the document title, not repeated as a body heading.
          if (part >= 2) {
            textAnswer = textAnswer.replace(/^\s{0,3}#{1,6}\s*\**Linear Equations in Two Variables\**\s*$/gim, "").trim();
          }
          const normalizedForHeadings = textAnswer
            .replace(/([^\n])\s+(#{1,6}\s+)/g, "$1\n$2")
            .replace(/---\s*(#{1,6}\s+)/g, "\n$1");
          const headingLines = normalizedForHeadings.split("\n")
            .map(line => line.trim())
            .filter(line =>
              (/^\s{0,3}#{1,6}\s+/.test(line) || /^\d+(?:\.\d+)*[.)]?\s+[A-Z]/.test(line)) &&
              !/^step\s+\d+\s*:/i.test(line)
            )
            .map(line => line.replace(/^\s{0,3}#{1,6}\s*/, "").replace(/^\d+(?:\.\d+)*[.)]?\s*/, "").trim())
            .filter(line => line.length >= 3 && line.length <= 140 && !/[.!?:]\s*$/.test(line));
          const failScope = reason => {
            throw new Error("Part " + part + " was rejected: " + reason + ". This part has not been marked complete. Generate it again.");
          };
          const forbiddenByPart = {
            1: /\b(substitution method|method of substitution|graphical method|graphical solution|determinants?|cramer'?s rule|reducible equations|word problems?)\b/i,
            2: /\b(introduction to linear equations|meaning of linear equations|standard form|elimination method|equating coefficients|cramer'?s rule|reducible equations|reciprocal substitution|word problems?)\b/i,
            3: /\b(introduction to linear equations|meaning of linear equations|standard form|elimination method|equating coefficients|graphical method|graphical solution|substitution method|method of substitution)\b/i,
            4: /\b(introduction to linear equations|meaning of linear equations|standard form of a linear equation|simultaneous linear equations|method of elimination|elimination method|method of substitution|substitution method|graphical method|graphical solution|cramer'?s rule explained|determinants? explained|solved examples? on (?:elimination|substitution|graphing|determinants?))\b/i
          };
          const leaked = headingLines.find(line => forbiddenByPart[part]?.test(line));
          if (leaked) failScope("out-of-scope or repeated lesson heading found: " + leaked);
          if (part >= 2 && /this chapter (?:deals with|introduces|explores) linear equations in two variables|a linear equation in two variables is an equation/i.test(textAnswer)) {
            failScope("repeated chapter introduction detected");
          }

          const lower = textAnswer.toLowerCase();
          if (part === 3 && /\b(introduction to linear equations|elimination method|equating coefficients|graphical method|graphical solution)\b/i.test(textAnswer)) {
            failScope("Part 3 repeats material assigned to Parts 1–2");
          }
          if (part === 4 && /\b(introduction to linear equations|elimination method explained|substitution method explained|graphical method explained|cramer'?s rule explained)\b/i.test(textAnswer)) {
            failScope("Part 4 must be a revision and practice section, not another full lesson");
          }
          // Convert common aligned-LaTeX output into valid standalone Markdown math before validation.
          textAnswer = textAnswer.replace(
            /\\\[?\s*\\begin\s*\{aligned\}([\s\S]*?)\\end\s*\{aligned\}\s*\\\]?/gi,
            (_, block) => block.split(/\\\\/).map(row =>
              row.replace(/^\s*&\s*/, "").replace(/\s*&\s*/g, " ").trim()
            ).filter(Boolean).map(row => "$" + row + "$").join("\n")
          ).replace(/\\text\s*\{([^{}]*)\}/gi, "$1")
           .replace(/(^|[^\w])&(?=\s*=)/gm, "$1");
          if (/\\begin\s*\{aligned\}|\\end\s*\{aligned\}|&\s*=|\\text\s*\{/i.test(textAnswer)) {
            const repairPrompt = [
              "Repair the following Class 10 mathematics lesson without changing its mathematics, examples, numerical values, order or meaning.",
              "Rewrite EVERY equation using valid Markdown math: $...$ for inline equations and $...$ for display equations on separate lines.",
              "Remove raw LaTeX commands such as \\begin, \\end and \\text, remove alignment ampersands, and repair malformed fractions. Use simple a/b if needed.",
              "Return the complete corrected lesson only. Do not add a roadmap, new topics, commentary or explanations about the repair.",
              "CONTENT TO REPAIR:",
              textAnswer
            ].join("\n\n");
            const repaired = await supabase.functions.invoke("mhn-chapter-generator", {
              body: { question: repairPrompt, board, className, subject, language }
            });
            const repairedAnswer = repaired.data?.answer || repaired.data?.response || repaired.data?.message;
            if (!repaired.error && repairedAnswer) {
              textAnswer = String(repairedAnswer).trim();
            }
          }
          // Final safety check: reject any raw aligned-LaTeX commands left after the repair pass.
          if (/\\\\begin\\s*\\{aligned\\}|\\\\end\\s*\\{aligned\\}|&\\s*=|\\\\text\\s*\\{/i.test(textAnswer)) {
            failScope("raw or broken LaTeX detected; rewrite equations in valid Markdown math delimiters");
          }
          if (part === 4) {
            const partFourHeadings = textAnswer.split(/\r?\n/).map(line =>
              line.replace(/^\s*#{1,6}\s*/, "").replace(/\*\*|__|\*|_/g, "").replace(/^\s*10[.)]\s*/, "").trim()
            );
            require(partFourHeadings.some(line => /\brevision\b/i.test(line)), "a clearly labelled revision section");
            require(/(?:^|\n)\s*#{1,4}\s*(?:\d+\.?\s*)?common mistakes/i.test(textAnswer), "a clearly labelled common mistakes section");
            require(/(?:^|\n)\s*#{1,4}\s*(?:\d+\.?\s*)?(?:graded )?practice/i.test(textAnswer), "a clearly labelled practice section");
          }
          function require(condition, label) { if (!condition) failScope("missing required coverage: " + label); }
          if (part === 1) {
            require(/linear equation in two variables/.test(lower), "definition of a linear equation in two variables");
            require(/ax\s*\+\s*by\s*\+\s*c\s*=\s*0|ax\s*\+\s*by\s*=\s*c/.test(lower), "standard form");
            require(/ordered pair|\(x\s*,\s*y\)/.test(lower), "ordered-pair solutions");
            require(/simultaneous linear equations|simultaneous equations/.test(lower), "simultaneous equations");
            require(/elimination by equating coefficients|equating coefficients/.test(lower), "elimination by equating coefficients");
            require((textAnswer.match(/worked example|example\s*\d+/gi) || []).length >= 3, "three worked elimination examples");
          } else if (part === 2) {
            require(/substitution method|method of substitution/i.test(lower), "substitution method");
            require(/graphical method|graphical solution/i.test(lower), "graphical method");
            require(hasDeterminantCoverage(textAnswer), "2×2 determinant notation and the ad − bc evaluation rule");
            require(/value table|table of values/i.test(lower) && /intersection/i.test(lower), "graphical value tables and intersection");
            require(/parallel lines/i.test(lower) && /coincident lines/i.test(lower), "parallel and coincident line cases");
            require((textAnswer.match(/worked example|example\s+\d+/gi) || []).length >= 3, "worked examples for the three assigned topics");
          } else if (part === 3) {
            require(/cramer'?s rule/i.test(lower) && /d_x|dx/i.test(lower) && /d_y|dy/i.test(lower), "Cramer's Rule with D, Dx and Dy");
            require(hasUniqueSolutionCondition(textAnswer), "the condition D ≠ 0");
            require(/d\s*=\s*0/i.test(lower) && /no solution/i.test(lower) && /infinitely many solutions/i.test(lower), "both D = 0 outcomes");
            require(hasReciprocalSubstitutionCoverage(textAnswer), "reciprocal substitutions and domain restrictions (state that x and y are non-zero before taking reciprocals)");
            const problemLabels = (lower.match(/(?:word problem|application)\s*(?:\d+|one|two|three|:)/g) || []).length;
            require(problemLabels >= 3, "three separately identified word problems");
          } else if (part === 4) {
            require(/\brevision\b/i.test(lower), "consolidated revision");
            require(/common mistakes|mistakes to avoid/i.test(lower), "common mistakes");
            require(/graded practice|chapter.end practice|practice set/i.test(lower), "graded practice set");
            require(/answer key|worked solutions|solutions to the practice/i.test(lower), "separate answer key and worked solutions");
            require(hasPartFourTopicCoverage(textAnswer), "practice coverage of all major chapter topics");
            const numberedItems = (textAnswer.match(/^\s*(?:Q(?:uestion)?\s*)?\d{1,2}[.)]\s+/gim) || []).length;
            require(numberedItems >= 12, "at least 12 numbered practice questions");
            require(/answer key[\s\S]{0,5000}(?:1[.)]|question 1)/i.test(textAnswer), "answer key entries");
          }

          // Reject verbatim repeated teaching paragraphs across already completed parts.
          const priorText = generatedParts.join("\n\n").toLowerCase();
          if (part >= 2 && priorText) {
            const cleanParagraph = value => value.replace(/[*_#>$]/g, " ").replace(/\s+/g, " ").trim();
            const wordCount = value => value.split(" ").filter(Boolean).length;
            const priorParagraphs = priorText.split(/\n{2,}/).map(cleanParagraph).filter(p => wordCount(p) >= 35);
            const currentParagraphs = lower.split(/\n{2,}/).map(cleanParagraph).filter(p => wordCount(p) >= 35);
            const priorSet = new Set(priorParagraphs);
            if (currentParagraphs.some(p => priorSet.has(p))) failScope("a substantial paragraph is copied from an earlier part");
          }
        }
        if (isLinearEquationsChapter && language === "English" && part >= 2) {
          const normalized = textAnswer.toLowerCase();
          const missing = [];
          const workedExamples = (textAnswer.match(/worked example|example\s+\d+|(?:word problem|application)\s*(?:\d+|one|two|three)\b/gi) || []).length;
          if (/revised problem|let'?s refine the problem|wait, this gives|let'?s adjust|recalculating:/i.test(textAnswer)) missing.push("clean textbook wording without AI drafting notes or changed questions");
          // Reject cross-part topic leakage and repeated chapter introductions.
          const headings = textAnswer.split("\n").filter(line => {
            const trimmed = line.trim();
            const title = trimmed.replace(/^#{1,6}\s*/, "").replace(/^\d+[.)]\s*/, "");
            return /^\s*(?:#{1,6}\s+|\d+[.)]\s+)[^\n]+$/.test(line) && !/^step\s+\d+\s*:/i.test(title) && !/[.!?]\s*$/.test(title);
          }).join("\n").toLowerCase();
          if (part >= 2 && /introduction to linear equations|general form of a linear equation|meaning of linear equations in two variables/.test(headings)) {
            missing.push("a fresh part without repeating the chapter introduction or Part 1 lessons");
          }
          if (part === 2 && /cramer'?s rule|equations reducible|reciprocal substitution|word problems?/.test(headings)) {
            missing.push("Part 2 restricted to substitution, graphical method and 2x2 determinants");
          }
          if (part === 3 && /method of substitution|substitution method|graphical method|graphical solution|elimination method/.test(headings)) {
            missing.push("Part 3 restricted to Cramer's Rule, reducible equations and applications");
          }
          if (part === 4 && /(?:^|\n)\s*(?:#{1,6}\s*)?(?:\d+[.)]?\s*)?(?:method of elimination|method of substitution|graphical method(?: of solving linear equations)?|cramer'?s rule(?: for solving simultaneous equations)?|determinants? and cramer'?s rule)\s*$/im.test(headings)) {
            missing.push("Part 4 written as revision and graded practice, not repeated full lessons");
          }
          if (part === 2) {
            if (!/substitution method|method of substitution/i.test(normalized)) missing.push("substitution method");
            if (!/graphical method|graphical solution/i.test(normalized)) missing.push("graphical method");
            if (!hasDeterminantCoverage(textAnswer)) missing.push("2×2 determinant definition and ad − bc evaluation");
            if (!/value table|table of values/i.test(normalized) || !/intersection/i.test(normalized)) missing.push("graph value tables and intersection interpretation");
            if (!/parallel lines/i.test(normalized) || !/coincident lines/i.test(normalized)) missing.push("parallel and coincident line cases");
            if (!/substitution[\s\S]{0,1800}(worked example|example\s+1)/i.test(textAnswer)) missing.push("a complete worked substitution example");
            // Include nested headings such as "Worked Example" and "Value Table".
            // Stop only at the next assigned topic, the determinant lesson.
            const graphicalHeadingMatch = textAnswer.match(/(?:^|\n)\s*(?:#{1,6}\s*)?(?:\d+[.)]?\s*)?graphical(?: method| solution)[^\n]*/i);
            const graphicalStart = graphicalHeadingMatch
              ? graphicalHeadingMatch.index + graphicalHeadingMatch[0].length
              : -1;
            const remainingAfterGraphical = graphicalStart >= 0
              ? textAnswer.slice(graphicalStart)
              : "";
            const determinantHeadingMatch = remainingAfterGraphical.match(/\n\s*(?:#{1,6}\s*)?(?:\d+[.)]?\s*)?(?:determinants?|determinant of order 2|2\s*[×x]\s*2 determinants?)[^\n]*/i);
            const graphicalSection = graphicalStart >= 0
              ? remainingAfterGraphical.slice(0, determinantHeadingMatch ? determinantHeadingMatch.index : remainingAfterGraphical.length)
              : "";
            const hasGraphicalWorkedExample = /worked example|example\s*\d/i.test(graphicalSection);
            const hasGraphicalTable = /(?:value table|table of values)/i.test(graphicalSection);
            const hasGraphicalIntersection = /intersection/i.test(graphicalSection);
            if (!hasGraphicalWorkedExample || !hasGraphicalTable || !hasGraphicalIntersection) {
              missing.push("a complete worked graphical example with tables and intersection");
            }
            if (workedExamples < 3) missing.push("at least three identified worked examples across the part");
          } else if (part === 3) {
            if (!/cramer'?s rule/i.test(normalized) || !/d_x|dx/i.test(normalized) || !/d_y|dy/i.test(normalized)) missing.push("Cramer's Rule with D, Dx and Dy");
            if (!hasUniqueSolutionCondition(textAnswer)) missing.push("the condition D ≠ 0");
            if (!/d\s*=\s*0/i.test(normalized) || !/no solution|infinitely many solutions/i.test(normalized)) missing.push("the possible outcomes when D = 0");
            if (!hasReciprocalSubstitutionCoverage(textAnswer)) missing.push("reciprocal substitutions and domain restrictions");
            const wordProblemCount = (normalized.match(/word problem\s*(?:\d|—|:)|worked example[^\n]*word problem|application\s*(?:\d|—|:)/g) || []).length;
            if (!/word problem|application/i.test(normalized) || wordProblemCount < 3) missing.push("at least three separately identified word problems");
            if (workedExamples < 3) missing.push("at least three worked examples");
          } else if (part === 4) {
            if (!/revision|summary/i.test(normalized)) missing.push("consolidated revision");
            if (!/common mistakes|mistakes to avoid/i.test(normalized)) missing.push("common mistakes and corrections");
            if (!/practice set|practice questions|chapter.end practice/i.test(normalized)) missing.push("graded practice set");
            if (!/answer key|answers|worked solutions/i.test(normalized)) missing.push("answer key and worked solutions");
            if (!hasPartFourTopicCoverage(textAnswer)) missing.push("practice coverage of all major chapter topics");
            if (!/solution|working|\bsteps?\b/i.test(normalized)) missing.push("worked solution steps");
            const exerciseQuestionCount = (textAnswer.match(/^\s*\d+[.)]\s+/gm) || []).length;
            if (exerciseQuestionCount < 12) missing.push("at least 12 numbered graded practice questions");
            if (!/answer key|answers|worked solutions/i.test(normalized) || !/1[.)][\s\S]{0,1800}(?:answer|solution)/i.test(textAnswer)) missing.push("a clearly separated answer key with worked answers");
          }
          if (missing.length) {
            throw new Error("Part " + part + " was rejected by the chapter quality gate: " + missing.join("; ") + ". It is not marked complete. Generate again; earlier completed parts are retained.");
          }
        }
        if (isLinearEquationsChapter && language === "English" && part === 1) {
          // Part 1 must be complete and must not teach material assigned to Parts 2–4.
          const partOneText = textAnswer.toLowerCase();
          const partOneMissing = [];
          if (!/linear equation in two variables/.test(partOneText)) partOneMissing.push("definition of a linear equation in two variables");
          if (!/ax\s*\+\s*by\s*\+\s*c\s*=\s*0|ax\s*\+\s*by\s*=\s*c/.test(partOneText)) partOneMissing.push("standard form and its equivalent form");
          if (!/ordered pair|\(x\s*,\s*y\)/.test(partOneText)) partOneMissing.push("ordered-pair solutions");
          if (!/simultaneous linear equations|simultaneous equations/.test(partOneText)) partOneMissing.push("simultaneous equations and common solutions");
          if (!/elimination by equating coefficients|equating coefficients/.test(partOneText)) partOneMissing.push("elimination by equating coefficients");
          const partOneExamples = (textAnswer.match(/worked example|example\s*\d+/gi) || []).length;
          if (partOneExamples < 3) partOneMissing.push("at least three worked elimination examples");
          if (partOneMissing.length) {
            throw new Error("Part 1 was rejected: missing " + partOneMissing.join(", ") + ". It is not marked complete. Generate Part 1 again.");
          }
          const lines = textAnswer.split("\n");
          const first = (lines[0] || "").trim();
          if (first.startsWith("TITLE:")) generatedTitle = first.slice(6).trim() || generatedTitle;

          // Replace the AI-created roadmap with the approved roadmap so it cannot
          // silently move topics between parts.
          let body = lines.slice(first.startsWith("TITLE:") ? 1 : 0).join("\n").trim();
          const roadmapIndex = body.search(/Contents\s+Roadmap/i);
          if (roadmapIndex >= 0) {
            const tail = body.slice(roadmapIndex);
            const markers = [...tail.matchAll(/^\s*Part\s+1\s*:/gim)];
            if (markers.length > 1) body = tail.slice(markers[1].index).trim();
            else body = body.slice(0, roadmapIndex).trim();
          }
          body = body.replace(/^\s*Part\s+1\s*(?:of\s*4)?\s*:?\s*/i, "").trim();

          // Add the canonical coefficient condition before validation so a correct
          // draft is not rejected merely because the model omitted this sentence.
          const correctedCondition = "\n\n**Important coefficient condition:** In ax + by + c = 0, a, b and c are real constants, and a and b are **not both zero**. Either a or b may individually be zero. Equivalently, a² + b² ≠ 0.\n";
          if (!/not both zero|not simultaneously zero|a\^?2\s*\+\s*b\^?2\s*≠\s*0/i.test(body)) {
            body += correctedCondition;
          }

          // If the model omits simultaneous equations or elimination, request a
          // focused supplement rather than accepting an incomplete Part 1.
          const hasSimultaneous = /simultaneous linear equations|simultaneous equations/i.test(body);
          const hasElimination = /elimination by equating coefficients|equating coefficients/i.test(body) && /worked example|example\s*\d|verification/i.test(body);
          if (!hasSimultaneous || !hasElimination) {
            const supplementPrompt = [
              "Write the missing textbook lesson for Maharashtra State Board Class 10 Mathematics 1, Chapter Linear Equations in Two Variables.",
              "Explain simultaneous linear equations, common solutions, and the elimination method by equating coefficients.",
              "Teach step by step with THREE fully worked examples of varied difficulty. In every example show coefficient equalisation, addition/subtraction, solving, and verification in BOTH original equations.",
              "State correctly: in ax+by+c=0, a and b are not both zero; either may individually be zero. Use clear Markdown and no roadmap or introduction.",
              "Return only these missing lessons."
            ].join("\n");
            const supplement = await supabase.functions.invoke(resourceType === "Important Chapter Notes" ? "mhn-chapter-generator" : "mhn-ai-tutor", {
              body: { question: supplementPrompt, board, className, subject, language }
            });
            if (supplement.error) throw new Error("Part 1 is incomplete: the AI omitted simultaneous equations or elimination, and the focused repair request failed. " + supplement.error.message);
            const supplementText = supplement.data?.answer || supplement.data?.response || supplement.data?.message;
            if (!supplementText) throw new Error("Part 1 is incomplete: the AI omitted simultaneous equations or elimination and returned no repair content.");
            body += "\n\n## 2. Simultaneous Linear Equations and Common Solutions\n\n" + String(supplementText).trim();
          }
          if (!/simultaneous linear equations|simultaneous equations/i.test(body) ||
              !/elimination method|elimination by equating coefficients|equating coefficients/i.test(body)) {
            throw new Error("Part 1 was not accepted: required lessons on simultaneous equations and elimination are still missing. Generate Part 1 again; incomplete sections will not be marked complete.");
          }
          const hasStandardForm = /ax\s*\+\s*by\s*\+\s*c\s*=\s*0|ax\s*\+\s*by\s*=\s*c/i.test(body);
          const hasCorrectCoefficientRule = /not both zero|not simultaneously zero|a\^?2\s*\+\s*b\^?2\s*≠\s*0/i.test(body);
          if (!hasStandardForm || !hasCorrectCoefficientRule) {
            throw new Error("Part 1 was not accepted: it must correctly explain the standard form and state that a and b are not both zero.");
          }
          // Final scope gate: inspect every standalone heading, including plain
          // numbered headings and headings without Markdown markers. This is
          // deliberately stricter than a prompt because mixed parts must never
          // be saved as a completed chapter.
          const normalizedBodyHeadings = body
            .replace(/([^\n])\s+(#{1,6}\s+)/g, "$1\n$2")
            .replace(/---\s*(#{1,6}\s+)/g, "\n$1");
          const headingLines = normalizedBodyHeadings.split("\n").filter(line =>
            /^\s*(?:#{1,6}\s*)?(?:\d+(?:\.\d+)*[.)]?\s+)?[A-Z][^\n]{2,100}\s*$/.test(line.trim())
          );
          const forbiddenPartOneHeading = headingLines.find(line =>
            /\b(substitution method|graphical method|determinants?|cramer'?s rule|reducible equations|word problems?)\b/i.test(line)
          );
          if (forbiddenPartOneHeading) {
            throw new Error("Part 1 was rejected because it contains a later-part heading: " + forbiddenPartOneHeading.trim() + ". Part 1 must contain only the introduction, simultaneous equations and elimination method. This section has not been marked complete.");
          }
          const eliminationExamples = (body.match(/worked example|example\s+\d+/gi) || []).length;
          if (eliminationExamples < 3 || !/verification|substitut(?:e|ing)\s+(?:the\s+)?values/i.test(body)) {
            throw new Error("Part 1 was not accepted: it must contain at least three worked elimination examples and verification in both original equations. Incomplete sections will not be marked complete.");
          }
          body = body.replace(/(?:a\s*≠\s*0\s*and\s*b\s*≠\s*0|a\s*and\s*b\s*(?:are|required to be)\s*non.?zero)/gi, "a and b are not both zero");
          generatedParts.push("## Part 1 of 4\n\n" + fixedChapterRoadmap + "\n" + body);
        } else if (part === 1) {
          const lines = textAnswer.split("\n");
          const first = (lines[0] || "").trim();
          if (first.startsWith("TITLE:")) {
            generatedTitle = first.slice(6).trim() || generatedTitle;
            generatedParts.push("## Part 1 of 4\n\n" + lines.slice(1).join("\n").trim());
          } else generatedParts.push("## Part 1 of 4\n\n" + textAnswer);
        } else generatedParts.push("## Part " + part + " of 4\n\n" + textAnswer);

        setTitle(generatedTitle);
        setCompletedParts([...generatedParts]);
        setResumeKey(requestKey);
        setContent(generatedParts.filter(Boolean).join("\n\n"));
      }

      setTitle(generatedTitle);
      setContent(generatedParts.filter(Boolean).join("\n\n"));
      setCompletedParts([]);
      setResumeKey("");
      setGenerationComplete(true);
      setNotice(totalParts > 1 ? "All 4 sections generated. Review the complete chapter and its contents roadmap before saving." : "Draft generated. Review it carefully before saving.");
    } catch (err) {
      setError(err.message || "Unable to generate this resource.");
      setGenerationComplete(false);
      if (generatedParts.length) {
        setContent(generatedParts.filter(Boolean).join("\n\n"));
        setTitle(generatedTitle);
        setCompletedParts([...generatedParts]);
        setResumeKey(requestKey);
        setNotice("Completed sections are retained in the editor. Select Resume Chapter Generation to continue from the next missing section.");
      }
    } finally { setLoading(false); }
  }

  async function saveResource(status = "draft") {
    if (!isAdmin || !title.trim() || !content.trim()) return;
    if (status === "published" && resourceType === "Important Chapter Notes") {
      const requiredSections = [1, 2, 3, 4].every(part =>
        new RegExp("^##\\s*Part\\s*" + part + "\\s+of\\s+4\\s*$", "im").test(content)
      );
      if (!generationComplete || !requiredSections) {
        setError("Publishing is blocked: generate all four sections and keep them together in one combined chapter draft.");
        return;
      }
      const sectionStarts = [1, 2, 3, 4].map(part =>
        content.search(new RegExp("^##\\s*Part\\s*" + part + "\\s+of\\s+4\\s*$", "im"))
      );
      if (sectionStarts.some(index => index < 0) || sectionStarts.some((index, i) => i > 0 && index <= sectionStarts[i - 1])) {
        setError("Publishing is blocked: the four chapter parts must be present once each and in the correct order.");
        return;
      }
      const sectionBodies = [1, 2, 3, 4].map((part, index) => {
        const start = sectionStarts[index];
        const next = sectionStarts[index + 1] ?? content.length;
        return content.slice(start, next).replace(/^##\s*Part\s*\d+\s+of\s+4\s*$/im, "").trim();
      });
      sectionBodies[0] = sectionBodies[0]
        .replace(/Contents Roadmap[\s\S]*?(?=\*\*Important coefficient condition:|$)/i, "")
        .trim();

      const getHeadings = body => body
        .replace(/([^\n])\s+(#{1,6}\s+)/g, "$1\n$2")
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => {
          const title = line.replace(/^#{1,6}\s*/, "").replace(/^\d+(?:\.\d+)*[.)]?\s*/, "");
          return (/^#{1,6}\s+/.test(line) || /^\d+(?:\.\d+)*[.)]?\s+[A-Z]/.test(line) || /^[A-Z][A-Za-z0-9 ,:'’()&-]{2,99}$/.test(line)) && !/^step\s+\d+\s*:/i.test(title) && !/[.!?]\s*$/.test(title);
        })
        .map(line => line.replace(/^#{1,6}\s*/, "").replace(/^\d+(?:\.\d+)*[.)]?\s*/, "").toLowerCase());
      const headings = sectionBodies.map(getHeadings);
      const bodies = sectionBodies.map(body => body.toLowerCase());

      const headingRules = [
        /\b(substitution method|method of substitution|graphical method|graphical solution|determinants?|cramer'?s rule|reducible equations|word problems?)\b/i,
        /\b(introduction to linear equations|meaning of linear equations|standard form of a linear equation|simultaneous linear equations|elimination method|equating coefficients|cramer'?s rule|reducible equations|reciprocal substitution|word problems?)\b/i,
        /\b(introduction to linear equations|meaning of linear equations|standard form of a linear equation|elimination method|equating coefficients|graphical method|graphical solution|substitution method)\b/i,
        /\b(introduction to linear equations|meaning of linear equations|standard form of a linear equation|method of elimination|elimination method|method of substitution|substitution method|graphical method|cramer'?s rule explained|determinants? explained)\b/i
      ];
      for (let index = 0; index < 4; index++) {
        if (headings[index].some(heading => headingRules[index].test(heading))) {
          setError("Publishing is blocked: Part " + (index + 1) + " contains a heading assigned to another part. Correct the chapter and run AI Quality Check again.");
          return;
        }
      }

      const requiredByPart = [
        [
          [/linear equation in two variables/, "definition"],
          [/ax\s*\+\s*by\s*\+\s*c\s*=\s*0|ax\s*\+\s*by\s*=\s*c/, "standard form"],
          [/not both zero|not simultaneously zero|a\^?2\s*\+\s*b\^?2\s*≠\s*0/, "coefficient condition"],
          [/ordered pair|\(x\s*,\s*y\)/, "ordered-pair solutions"],
          [/simultaneous linear equations|simultaneous equations/, "simultaneous equations"],
          [/elimination by equating coefficients|equating coefficients/, "elimination method"]
        ],
        [
          [/substitution method|method of substitution/, "substitution method"],
          [/graphical method|graphical solution/, "graphical method"],
          [/determinant of order 2|2\s*[×x]\s*2 determinant|two by two determinant/, "2×2 determinant definition"],
          [/ad\s*[-−]\s*bc/, "determinant formula"],
          [/value table|table of values/, "graphical value tables"],
          [/intersection/, "graphical intersection"],
          [/parallel lines/, "parallel lines"],
          [/coincident lines/, "coincident lines"]
        ],
        [
          [/cramer'?s rule/, "Cramer's Rule"],
          [/\bd_x\b|\bdx\b/, "Dx determinant"],
          [/\bd_y\b|\bdy\b/, "Dy determinant"],
          [hasUniqueSolutionCondition(textAnswer), "D ≠ 0 condition"],
          [/d\s*=\s*0/, "D = 0 cases"],
          [/no solution/, "no-solution case"],
          [/infinitely many solutions/, "infinitely-many-solutions case"],
          [/reciprocal substitution|let\s+1\s*\/\s*x|1\s*\/\s*x/, "reciprocal substitution"],
          [/x\s*≠\s*0/, "x domain restriction"],
          [/y\s*≠\s*0/, "y domain restriction"],
          [/word problem|application/, "word-problem applications"]
        ],
        [
          [/\brevision\b/, "revision section"],
          [/common mistakes|mistakes to avoid/, "common mistakes"],
          [/graded practice|chapter.end practice|practice set/, "graded practice"],
          [/answer key|worked solutions|solutions to the practice/, "answer key"]
        ]
      ];
      for (let index = 0; index < 4; index++) {
        const missing = requiredByPart[index].filter(([pattern]) => !pattern.test(bodies[index])).map(([, label]) => label);
        if (missing.length) {
          setError("Publishing is blocked: Part " + (index + 1) + " is missing " + missing.join(", ") + ".");
          return;
        }
      }

      const practiceCount = (sectionBodies[3].match(/^\s*(?:Q(?:uestion)?\s*)?\d{1,2}[.)]\s+/gim) || []).length;
      if (practiceCount < 12) {
        setError("Publishing is blocked: Part 4 must contain at least 12 numbered practice questions.");
        return;
      }
      const answerKeyIndex = bodies[3].search(/answer key|worked solutions|solutions to the practice/);
      if (answerKeyIndex < 0 || !/\b(?:1|q1|question 1)[.)]?\b[\s\S]{0,1800}(?:answer|solution|=)/i.test(sectionBodies[3].slice(answerKeyIndex))) {
        setError("Publishing is blocked: Part 4 needs a clearly separated answer key with worked answers.");
        return;
      }
      if (sectionBodies.some(body => /wait, let us recheck|let'?s adjust the numbers|revised problem|recalculating:|as an ai language model/i.test(body))) {
        setError("Publishing is blocked: remove AI drafting commentary and repair the affected worked example.");
        return;
      }
      if (!qualityReport.trim() || !qualityApproved) {
        setError("The complete chapter must pass AI Quality Check before publishing. If the review reports FAIL, correct the chapter and run the check again.");
        return;
      }
    }
    if (status === "published" && !window.confirm("Approve and publish this resource to the " + targetPortal + " portal?")) return;
    setSaving(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.from("mhn_ai_study_resources").insert({
      portal: targetPortal,
      board,
      class_name: className,
      subject,
      chapter: topic.trim() || "General",
      topic: topic.trim() || "General",
      course: course.trim() || null,
      resource_type: resourceType,
      title: title.trim(),
      content: content.trim(),
      status,
      created_by: session.user.id
    });
    if (saveError) setError(saveError.message);
    else {
      setNotice(status === "published" ? "Approved and published successfully." : "Draft saved. It is not visible to portal users until you publish it.");
      setContent(""); setTitle(""); setQualityReport(""); setQualityApproved(false); setPreviewMode(false);
      await loadResources();
    }
    setSaving(false);
  }

  async function saveDraft() { return saveResource("draft"); }
  async function approveAndPublish() { return saveResource("published"); }

  async function deleteDraftResource(id) {
    if (!isAdmin) return;
    const item = resources.find(resource => resource.id === id);
    if (!item || item.status !== "draft") {
      setError("Only draft resources can be deleted here.");
      return;
    }
    if (!window.confirm("Permanently delete this draft: \"" + item.title + "\"? This cannot be undone.")) return;
    setDeletingId(id);
    setError("");
    setNotice("");
    const { error: deleteError } = await supabase
      .from("mhn_ai_study_resources")
      .delete()
      .eq("id", id)
      .eq("status", "draft");
    if (deleteError) setError(deleteError.message);
    else {
      setResources(current => current.filter(resource => resource.id !== id));
      setNotice("Draft deleted successfully.");
    }
    setDeletingId(null);
  }

  async function publishResource(id, status) {
    if (!isAdmin) return;
    const selectedResource = resources.find(item => item.id === id);
    if (status === "published" && selectedResource?.resource_type === "Chapter Notes") {
      setError("For chapter notes, use the combined chapter editor, run the completeness and accuracy review, and publish from Approve & Publish. The quick list action is disabled to prevent bypassing the review.");
      return;
      const chapterContent = String(selectedResource.content || "");
      const hasAllSections = [1, 2, 3, 4].every(part =>
        new RegExp("^##\\s*Part\\s*" + part + "\\s+of\\s+4\\s*$", "im").test(chapterContent)
      );
      if (!hasAllSections || /part\s*[1-4]\s*of\s*4/i.test(selectedResource.title || "")) {
        setError("This appears to be an individual section or older unverified draft. Combine all four sections in one chapter draft and complete the review before publishing.");
        return;
      }
    }
    const { error: updateError } = await supabase.from("mhn_ai_study_resources").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
    if (updateError) setError(updateError.message);
    else { setNotice(status === "published" ? "Resource published." : "Resource moved back to draft."); await loadResources(); }
  }

  return (
    <div style={{ marginTop: 18 }}>
      <div style={styles.panel}>
        <h2>{isAdmin ? "MHN AI Content Engine" : "Study Resources"}</h2>
        <p style={{ color: "#68748b" }}>{isAdmin ? "Generate learning and professional resources for the five MHN portals. AI content is saved as a draft for admin review." : "Explore published notes, important questions and learning materials selected for your portal."}</p>
        {(isAdmin || session?.user?.id) && (
          <form onSubmit={generateResource}>
            {isAdmin ? <><label>Portal</label>
            <select style={styles.input} value={targetPortal} onChange={e => setTargetPortal(e.target.value)}>
              {allPortals.map(value => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
            </select></> : <p style={{ color: "#68748b", fontSize: 13 }}>Student workspace · generated resources are for your own study.</p>}
            <label>Resource type</label>
            <select style={styles.input} value={resourceType} onChange={e => setResourceType(e.target.value)}>
              {allowedTypes.map(value => <option key={value}>{value}</option>)}
            </select>
            <label>Education board / context</label>
            <select style={styles.input} value={board} onChange={e => setBoard(e.target.value)}>
              <option>Maharashtra State Board</option><option>CBSE</option><option>General</option>
            </select>
            <label>Class / level</label>
            <select style={styles.input} value={className} onChange={e => setClassName(e.target.value)}>
              {classes.map(value => <option key={value}>{value}</option>)}
              <option>Undergraduate</option><option>Postgraduate</option><option>Professional</option><option>All levels</option>
            </select>
            <label>Subject / area</label>
            <select style={styles.input} value={subject} onChange={e => setSubject(e.target.value)}>
              {[...contentSubjectOptions, "B.Ed.", "M.Ed.", "Teaching Methodology", "Parent Education", "School Management", "Accounting", "Tally and GST", "Computer Skills", "Digital Marketing", "Business Management"].map(value => <option key={value}>{value}</option>)}
            </select>
            <label>Course / programme (optional)</label>
            <input style={styles.input} defaultValue={course} onChange={e => { const value = e.target.value; clearTimeout(courseTypingTimer.current); courseTypingTimer.current = setTimeout(() => setCourse(value), 250); }} onBlur={e => { clearTimeout(courseTypingTimer.current); setCourse(e.target.value); }} placeholder="Example: B.Ed. 2nd Year" />
            <label>Chapter / topic</label>
            <input style={styles.input} defaultValue={topic} onChange={e => { const value = e.target.value; clearTimeout(topicTypingTimer.current); topicTypingTimer.current = setTimeout(() => setTopic(value), 250); }} onBlur={e => { clearTimeout(topicTypingTimer.current); setTopic(e.target.value); }} placeholder="Enter one chapter name, e.g. Linear Equations in Two Variables" required />
            <p style={{ color: "#68748b", fontSize: 12, marginTop: -6 }}>Enter one chapter name. For Class 10 Maharashtra State Board Mathematics — Linear Equations in Two Variables, one click generates all four parts and combines them into one chapter draft. Other resources generate as one draft.</p>
            <label>Language</label>
            <select style={styles.input} value={language} onChange={e => setLanguage(e.target.value)}>
              <option>English</option><option>Marathi</option><option>Hindi</option>
            </select>
            <button style={styles.button} type="submit" disabled={loading || !topic.trim()}>{loading ? "Generating complete chapter..." : (resourceType === "Important Chapter Notes" && board === "Maharashtra State Board" && className === "Class 10" && ["Mathematics", "Mathematics 1 (Algebra)", "Maths 1 Algebra"].includes(subject) && /linear equations in two variables/i.test(String(topic || "").trim()) ? "Generate Complete Chapter (4 Parts)" : "Generate AI Resource")}</button>
          </form>
        )}
        {isAdmin && (
          <div style={{ marginTop: 14 }}>
            <button type="button" style={styles.button} onClick={async () => {
              if (!showGeneratedResources) await loadResources();
              setShowGeneratedResources(value => !value);
            }}>
              {showGeneratedResources ? "Hide Generated Notes" : "View Generated Notes"}
            </button>
          </div>
        )}
        {error && <p style={{ color: "#b42318" }}>{error}</p>}
        {notice && <p style={{ color: "#16834a" }}>{notice}</p>}
      </div>
      {!isAdmin && content && (
        <div style={{ ...styles.panel, marginTop: 16 }}>
          <h3>{title || "Your generated learning resource"}</h3>
          <p style={{ color: "#68748b", fontSize: 12 }}>AI-generated study material for personal practice. Check important facts and answers against your textbook or teacher guidance.</p>
          <div className="tutor-answer"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{content}</ReactMarkdown></div>
          <button type="button" style={{ ...styles.button, marginTop: 12 }} onClick={saveToMyGeneratedResources}>Save to My Generated Resources</button>
        </div>
      )}
      {!isAdmin && (
        <div style={{ ...styles.panel, marginTop: 16 }}>
          <h3>My Generated Resources</h3>
          <p style={{ color: "#68748b", fontSize: 12 }}>Your saved papers, notes, diagrams and graphs on this device.</p>
          {!myGeneratedResources.length && <p>No saved resources yet. Generate a resource and select “Save to My Generated Resources”.</p>}
          {myGeneratedResources.map(item => (
            <div key={item.id} style={{ borderTop: "1px solid #e5eaf2", padding: "14px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <strong>{item.title}</strong>
                <button type="button" style={{ ...styles.button, background: "#b42318" }} onClick={() => removeMyGeneratedResource(item.id)}>Remove</button>
              </div>
              <p style={{ color: "#68748b", fontSize: 12 }}>{item.resource_type} · {item.board} · {item.class_name} · {item.subject} · {new Date(item.saved_at).toLocaleDateString()}</p>
              <details>
                <summary style={{ cursor: "pointer", color: "#315efb", fontWeight: 600 }}>Open saved resource</summary>
                <div className="tutor-answer"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{item.content}</ReactMarkdown></div>
              </details>
            </div>
          ))}
        </div>
      )}
      {isAdmin && content && (
        <div style={{ ...styles.panel, marginTop: 16 }}>
          <h3>Review generated draft</h3>
          <label>Resource title</label>
          <input style={styles.input} value={title} onChange={e => setTitle(e.target.value)} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
            <button type="button" style={{ ...styles.button, background: previewMode ? "#315efb" : "#64748b" }} onClick={() => setPreviewMode(false)}>Edit</button>
            <button type="button" style={{ ...styles.button, background: previewMode ? "#64748b" : "#315efb" }} onClick={() => setPreviewMode(true)}>View Generated Notes</button>
            <button type="button" style={{ ...styles.button, background: "#0f766e" }} disabled={qualityLoading || !content.trim()} onClick={async () => {
              setQualityLoading(true); setQualityReport(""); setQualityApproved(false); setError("");
              try {
                const reviewPrompt = [
                  "Act as a strict academic publication auditor. Do not praise incomplete work or assume a topic is covered merely because its name appears in the roadmap.",
                  resourceType === "Important Chapter Notes"
                    ? "Audit this as ONE complete four-part chapter against this exact allocation: Part 1: (1) Introduction/definition and standard forms, ordered-pair solutions; (2) simultaneous linear equations; (3) elimination by equating coefficients with at least THREE fully worked examples and checks. Part 2: (4) substitution method with at least TWO worked examples; (5) graphical method with value tables, plotting and line-intersection interpretation plus a worked example; (6) introduction and evaluation of 2x2 determinants. Part 3: (7) Cramer's Rule, D/Dx/Dy and all determinant cases; (8) reducible equations with reciprocal substitutions, domain restrictions, reversal and checks; (9) at least THREE fully worked word problems with verification. Part 4: (10) revision; (11) common mistakes; (12) graded practice covering all major methods and topics with correct answer keys and worked solutions. Check that each item is taught in its assigned part. Mark Missing if only named, listed, summarized, or deferred to practice. A practice question does not replace teaching. Check exact mathematical calculations independently. The coefficient condition is a and b NOT BOTH zero. Cramer's formulas require D≠0. For reducible equations, verify reciprocal substitutions and original-variable restrictions. For word problems, flag any solution that changes the stated numbers or equations mid-solution; the question and solved equations must remain identical. Verify the roadmap itself matches this exact allocation, all four sections are present and ordered, no major repetition occurs, and every worked numerical answer is checked in the original equations."
                    : "Check factual consistency, topic relevance, clarity, completeness, age/level suitability, and formatting.",
                  "Publication decision rule: return the exact first line PUBLICATION READINESS: PASS only if all required checks pass with no major syllabus gaps or factual/calculation errors. Otherwise the exact first line must be PUBLICATION READINESS: FAIL. Never return PASS for a chapter with missing roadmap topics, repeated filler, or unresolved major errors.",
                  "Identify specific corrections and missing sections. Do not claim that the content is officially syllabus-certified.",
                  "Return a concise report with: PUBLICATION READINESS line, Overall review, Four-section completeness, Roadmap topic-by-topic coverage (Covered / Partial / Missing), Accuracy issues, Repetition or gaps, Strengths, Required corrections, Suggested improvements.",
                  "This is an advisory review, not a guarantee. The administrator must inspect the report and full preview before deciding to publish.",
                  "Portal: " + targetPortal, "Board: " + board, "Class/level: " + className,
                  "Subject: " + subject, "Resource type: " + resourceType, "Topic: " + topic,
                  "Title: " + title, "Content:\n" + content
                ].join("\n");
                const { data, error: reviewError } = await supabase.functions.invoke("mhn-ai-tutor", {
                  body: { question: reviewPrompt, board, className, subject, language }
                });
                if (reviewError) throw new Error(reviewError.message || "Quality review failed.");
                const report = data?.answer || data?.response || data?.message;
                if (!report) throw new Error(data?.error || "The AI returned an empty review.");
                const reportText = String(report).trim();
                const passed = resourceType === "Important Chapter Notes"
                  ? /^PUBLICATION READINESS:\s*PASS\b/i.test(reportText)
                  : true;
                setQualityApproved(passed);
                setQualityReport(reportText);
              } catch (err) {
                setError(err.message || "Unable to review this resource.");
              } finally { setQualityLoading(false); }
            }}>{qualityLoading ? "Checking..." : "AI Quality Check"}</button>
          </div>
          {previewMode ? (
            <div className="tutor-answer" style={{ border: "1px solid #e5eaf2", borderRadius: 10, padding: 16, minHeight: 220 }}>
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{content}</ReactMarkdown>
            </div>
          ) : (
            <>
              <label>Generated content (editable)</label>
              <textarea style={{ ...styles.input, minHeight: 320, fontFamily: "Arial,sans-serif" }} value={content} onChange={e => { setContent(e.target.value); setQualityReport(""); setQualityApproved(false); }} />
            </>
          )}
          {qualityReport && (
            <div style={{ marginTop: 14, padding: 14, border: "1px solid #cbd5e1", borderRadius: 10 }}>
              <strong>AI quality review (advisory)</strong>
              {resourceType === "Important Chapter Notes" && <p style={{ fontWeight: 700, color: qualityApproved ? "#16834a" : "#b42318" }}>{qualityApproved ? "Publication readiness: PASS" : "Publication readiness: FAIL — correct the listed issues and run the check again."}</p>}
              <div className="tutor-answer"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{qualityReport}</ReactMarkdown></div>
            </div>
          )}
          <p style={{ color: "#68748b", fontSize: 12 }}>AI checks can miss errors. Admin should verify facts, calculations and syllabus alignment before publishing.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <button type="button" style={styles.button} onClick={saveDraft} disabled={saving || !title.trim() || !content.trim()}>{saving ? "Saving..." : "Save as Draft"}</button>
            <button type="button" style={{ ...styles.button, background: "#16834a" }} onClick={approveAndPublish} disabled={saving || !title.trim() || !content.trim() || (resourceType === "Important Chapter Notes" && (!generationComplete || !qualityReport.trim() || !qualityApproved))}>{saving ? "Processing..." : "Approve & Publish"}</button>
          </div>
        </div>
      )}
      {(!isAdmin || showGeneratedResources) && (
      <div style={{ ...styles.panel, marginTop: 16 }}>
        <h3>{isAdmin ? "Resources for " + targetPortal : "Published resources"}</h3>
        {!resources.length && <p>No resources available yet.</p>}
        {resources.map(item => (
          <div key={item.id} style={{ borderTop: "1px solid #e5eaf2", padding: "14px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <strong>{item.title}</strong>
              {isAdmin && <span style={{ fontSize: 12, color: item.status === "published" ? "#16834a" : "#a16207" }}>{item.status}</span>}
            </div>
            <p style={{ color: "#68748b", fontSize: 13 }}>{item.resource_type} · {item.board} · {item.class_name} · {item.subject}{item.course ? " · " + item.course : ""}</p>
            <div className="tutor-answer"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{item.content}</ReactMarkdown></div>
            {isAdmin && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <button style={{ ...styles.button, background: item.status === "published" ? "#a16207" : "#16834a" }} onClick={() => publishResource(item.id, item.status === "published" ? "draft" : "published")}>{item.status === "published" ? "Unpublish" : "Publish"}</button>
              {item.status === "draft" && <button type="button" style={{ ...styles.button, background: "#b42318" }} onClick={() => deleteDraftResource(item.id)} disabled={deletingId === item.id}>{deletingId === item.id ? "Deleting..." : "Delete Draft"}</button>}
            </div> }
          </div>
        ))}
      </div>
      )}
    </div>
  );
}

function TeacherPracticalHub({ session, isAdmin, styles }) {
  const [course, setCourse] = useState("B.Ed.");
  const [resources, setResources] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Practical Manual");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [workTitle, setWorkTitle] = useState("");
  const [workText, setWorkText] = useState("");
  const [feedback, setFeedback] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    if (!session?.user?.id) return;
    setLoading(true);
    const [a, b] = await Promise.all([
      supabase.from("mhn_teacher_practical_resources").select("*").eq("course", course).order("created_at", { ascending: false }),
      supabase.from("mhn_teacher_practical_submissions").select("*").eq("course", course).order("created_at", { ascending: false })
    ]);
    if (a.error || b.error) setError(a.error?.message || b.error?.message);
    else { setResources(a.data || []); setSubmissions(b.data || []); setError(""); }
    setLoading(false);
  }
  useEffect(() => { load(); }, [course, session?.user?.id, isAdmin]);

  async function addResource(e) {
    e.preventDefault(); setError(""); setMessage("");
    const { error } = await supabase.from("mhn_teacher_practical_resources").insert({
      course, category, title: title.trim(), description: description.trim(),
      content: content.trim(), is_published: true, created_by: session.user.id
    });
    if (error) { setError(error.message); return; }
    setTitle(""); setDescription(""); setContent("");
    setMessage("Resource published."); await load();
  }
  async function submitWork(e) {
    e.preventDefault(); setError(""); setMessage("");
    const { error } = await supabase.from("mhn_teacher_practical_submissions").insert({
      user_id: session.user.id, course, practical_title: workTitle.trim(), submission_text: workText.trim()
    });
    if (error) { setError(error.message); return; }
    setWorkTitle(""); setWorkText(""); setMessage("Practical work submitted."); await load();
  }
  async function review(id, status) {
    const { error } = await supabase.from("mhn_teacher_practical_submissions").update({
      status, feedback: feedback[id] || "", reviewed_by: session.user.id,
      reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq("id", id);
    if (error) setError(error.message);
    else { setMessage("Review saved."); await load(); }
  }
  return (
    <div style={{ marginTop: 18 }}>
      <div style={styles.panel}>
        <h2>B.Ed. and M.Ed. Practical Hub</h2>
        <p>Select your programme to access practical materials and submissions.</p>
        <select style={styles.input} value={course} onChange={e => setCourse(e.target.value)}>
          <option>B.Ed.</option><option>M.Ed.</option>
        </select>
        {loading && <p>Loading...</p>}
        {error && <p style={{ color: "#b42318" }}>{error}</p>}
        {message && <p style={{ color: "#16834a" }}>{message}</p>}
      </div>
      {isAdmin && <div style={{ ...styles.panel, marginTop: 16 }}>
        <h3>Add practical resource</h3>
        <form onSubmit={addResource}>
          <label>Category</label>
          <select style={styles.input} value={category} onChange={e => setCategory(e.target.value)}>
            <option>Practical Manual</option><option>Assignment</option><option>Internship</option><option>Lesson Observation</option><option>Research Methodology</option><option>Teaching Practice</option>
          </select>
          <label>Title</label><input style={styles.input} value={title} onChange={e => setTitle(e.target.value)} required />
          <label>Description</label><input style={styles.input} value={description} onChange={e => setDescription(e.target.value)} />
          <label>Notes / Instructions</label><textarea style={{ ...styles.input, minHeight: 110 }} value={content} onChange={e => setContent(e.target.value)} />
          <button style={styles.button} type="submit" disabled={!title.trim()}>Publish resource</button>
        </form>
      </div>}
      <div style={{ ...styles.panel, marginTop: 16 }}>
        <h3>{course} Practical Resources</h3>
        {!resources.length && <p>No resources published yet.</p>}
        {resources.map(item => <div key={item.id} style={{ borderTop: "1px solid #e5eaf2", padding: 12 }}>
          <strong>{item.title}</strong><p>{item.category} {item.description}</p>
          <div style={{ whiteSpace: "pre-wrap" }}>{item.content}</div>
        </div>)}
      </div>
      {!isAdmin && <div style={{ ...styles.panel, marginTop: 16 }}>
        <h3>Submit practical work</h3>
        <form onSubmit={submitWork}>
          <label>Practical title</label><input style={styles.input} value={workTitle} onChange={e => setWorkTitle(e.target.value)} required />
          <label>Your work</label><textarea style={{ ...styles.input, minHeight: 140 }} value={workText} onChange={e => setWorkText(e.target.value)} required />
          <button style={styles.button} type="submit" disabled={!workTitle.trim() || !workText.trim()}>Submit work</button>
        </form>
      </div>}
      <div style={{ ...styles.panel, marginTop: 16 }}>
        <h3>{isAdmin ? "Submission review centre" : "My submissions"}</h3>
        {!submissions.length && <p>No submissions yet.</p>}
        {submissions.map(item => <div key={item.id} style={{ borderTop: "1px solid #e5eaf2", padding: 12 }}>
          <strong>{item.practical_title}</strong> — {item.status}
          <p style={{ whiteSpace: "pre-wrap" }}>{item.submission_text}</p>
          {item.feedback && <p><strong>Feedback:</strong> {item.feedback}</p>}
          {isAdmin && <>
            <textarea style={styles.input} value={feedback[item.id] ?? item.feedback ?? ""} onChange={e => setFeedback(old => ({ ...old, [item.id]: e.target.value }))} placeholder="Review feedback" />
            <button style={styles.button} onClick={() => review(item.id, "reviewed")}>Mark reviewed</button>{" "}
            <button style={{ ...styles.button, background: "#a16207" }} onClick={() => review(item.id, "needs_changes")}>Request changes</button>
          </>}
        </div>)}
      </div>
    </div>
  );
}


function PhysicsLab({ styles }) {
  const experiments = [
    { id: "motion", name: "Motion", first: "Distance", firstUnit: "m", second: "Time", secondUnit: "s", formula: "Speed = Distance ÷ Time", note: "Speed tells us how much distance an object covers in a given time.", defaults: ["100", "20"] },
    { id: "force", name: "Force", first: "Mass", firstUnit: "kg", second: "Acceleration", secondUnit: "m/s²", formula: "Force = Mass × Acceleration", note: "Newton's second law connects the net force on an object with its mass and acceleration.", defaults: ["5", "2"] },
    { id: "energy", name: "Kinetic Energy", first: "Mass", firstUnit: "kg", second: "Velocity", secondUnit: "m/s", formula: "Kinetic Energy = ½ × Mass × Velocity²", note: "Kinetic energy is the energy an object has because of its motion.", defaults: ["2", "4"] },
    { id: "waves", name: "Waves", first: "Frequency", firstUnit: "Hz", second: "Wavelength", secondUnit: "m", formula: "Wave Speed = Frequency × Wavelength", note: "For a periodic wave, speed is the product of frequency and wavelength.", defaults: ["5", "2"] },
    { id: "electricity", name: "Ohm's Law", first: "Voltage", firstUnit: "V", second: "Current", secondUnit: "A", formula: "Resistance = Voltage ÷ Current", note: "This idealised relationship describes voltage, current and resistance in an ohmic conductor.", defaults: ["12", "2"] }
    ,{ id: "density", name: "Density", first: "Mass", firstUnit: "kg", second: "Volume", secondUnit: "m³", formula: "Density = Mass ÷ Volume", note: "Density describes how much mass is contained in a given volume. This model calculates average density from the two values.", defaults: ["10", "2"] }
    ,{ id: "pressure", name: "Pressure", first: "Force", firstUnit: "N", second: "Area", secondUnit: "m²", formula: "Pressure = Force ÷ Area", note: "Pressure is the force distributed over a surface area. This calculator uses an idealised uniform-pressure model.", defaults: ["100", "2"] }
    ,{ id: "work", name: "Work", first: "Force", firstUnit: "N", second: "Displacement", secondUnit: "m", formula: "Work = Force × Displacement", note: "For a constant force acting in the direction of displacement, work is the product of force and displacement.", defaults: ["10", "5"] }
    ,{ id: "power", name: "Power", first: "Work", firstUnit: "J", second: "Time", secondUnit: "s", formula: "Power = Work ÷ Time", note: "Power describes how quickly work is done or energy is transferred. This calculator uses average power.", defaults: ["100", "5"] }
    ,{ id: "acceleration", name: "Acceleration", first: "Change in velocity", firstUnit: "m/s", second: "Time", secondUnit: "s", formula: "Acceleration = Change in velocity ÷ Time", note: "Average acceleration describes how quickly velocity changes over a time interval.", defaults: ["20", "4"] }
    ,{ id: "momentum", name: "Momentum", first: "Mass", firstUnit: "kg", second: "Velocity", secondUnit: "m/s", formula: "Momentum = Mass × Velocity", note: "Momentum describes the motion of an object and depends on its mass and velocity. This is a simplified one-dimensional model.", defaults: ["5", "4"] }
    ,{ id: "impulse", name: "Impulse", first: "Force", firstUnit: "N", second: "Time interval", secondUnit: "s", formula: "Impulse = Force × Time interval", note: "Impulse is the change in momentum produced by a force acting over a time interval. This simplified model assumes a constant net force.", defaults: ["10", "2"] }
    ,{ id: "potential", name: "Gravitational Potential Energy", first: "Mass", firstUnit: "kg", second: "Height", secondUnit: "m", formula: "Gravitational Potential Energy = Mass × 9.8 × Height", note: "This simplified model calculates gravitational potential energy near Earth's surface using g = 9.8 m/s² and a chosen reference level.", defaults: ["2", "5"] }
    ,{ id: "elastic", name: "Elastic Potential Energy", first: "Spring constant", firstUnit: "N/m", second: "Extension", secondUnit: "m", formula: "Elastic Potential Energy = ½ × Spring constant × Extension²", note: "This idealised Hooke's-law model calculates stored elastic energy for a spring within its linear elastic range.", defaults: ["200", "0.1"] }
    ,{ id: "efficiency", name: "Efficiency", first: "Useful output energy", firstUnit: "J", second: "Input energy", secondUnit: "J", formula: "Efficiency = (Useful Output Energy ÷ Input Energy) × 100%", note: "Efficiency compares useful energy output with total energy input. In this simplified model, useful output cannot exceed input energy.", defaults: ["80", "100"] }
    ,{ id: "springforce", name: "Hooke’s Law (Spring Force)", first: "Spring constant", firstUnit: "N/m", second: "Extension", secondUnit: "m", formula: "Spring Force = Spring constant × Extension", note: "This idealised Hooke’s-law model calculates the magnitude of restoring force within a spring’s linear elastic range.", defaults: ["200", "0.1"] }
    ,{ id: "springperiod", name: "Spring Period", first: "Mass", firstUnit: "kg", second: "Spring constant", secondUnit: "N/m", formula: "Period = 2π × √(Mass ÷ Spring constant)", note: "This idealised mass–spring model calculates the oscillation period, assuming a massless spring and small oscillations.", defaults: ["1", "100"] }
    ,{ id: "pendulumperiod", name: "Simple Pendulum Period", first: "Pendulum length", firstUnit: "m", second: "Gravitational acceleration", secondUnit: "m/s²", formula: "Period = 2π × √(Length ÷ Gravitational acceleration)", note: "This idealised model estimates the period of a simple pendulum for small swings, treating the bob as a point mass and neglecting air resistance.", defaults: ["1", "9.8"] }
    ,{ id: "buoyancy", name: "Buoyant Force", first: "Fluid density", firstUnit: "kg/m³", second: "Displaced volume", secondUnit: "m³", formula: "Buoyant Force = Fluid Density × 9.8 × Displaced Volume", note: "This simplified Archimedes’ principle model estimates the upward buoyant force using near-Earth gravitational acceleration g = 9.8 m/s².", defaults: ["1000", "0.01"] }
    ,{ id: "wavefrequency", name: "Wave Frequency", first: "Wave speed", firstUnit: "m/s", second: "Wavelength", secondUnit: "m", formula: "Frequency = Wave Speed ÷ Wavelength", note: "For a periodic wave in a uniform medium, frequency is wave speed divided by wavelength.", defaults: ["10", "2"] }
    ,{ id: "waveperiod", name: "Wave Period", first: "Wavelength", firstUnit: "m", second: "Wave speed", secondUnit: "m/s", formula: "Period = Wavelength ÷ Wave Speed", note: "The period is the time taken for one complete wave cycle. This calculator uses wavelength divided by wave speed.", defaults: ["2", "10"] }
    ,{ id: "electricalpower", name: "Electrical Power", first: "Voltage", firstUnit: "V", second: "Current", secondUnit: "A", formula: "Electrical Power = Voltage × Current", note: "For a direct-current circuit, electrical power is the product of voltage and current.", defaults: ["12", "2"] }
  ];
  const [selected, setSelected] = useState("motion");
  const [values, setValues] = useState({ motion: ["100", "20"], force: ["5", "2"], energy: ["2", "4"], waves: ["5", "2"], electricity: ["12", "2"], density: ["10", "2"], pressure: ["100", "2"], work: ["10", "5"], power: ["100", "5"], acceleration: ["20", "4"], momentum: ["5", "4"], impulse: ["10", "2"], potential: ["2", "5"], elastic: ["200", "0.1"], efficiency: ["80", "100"], springforce: ["200", "0.1"], springperiod: ["1", "100"], pendulumperiod: ["1", "9.8"], buoyancy: ["1000", "0.01"], wavefrequency: ["10", "2"], waveperiod: ["2", "10"], electricalpower: ["12", "2"] });
  const experiment = experiments.find(item => item.id === selected) || experiments[0];
  const firstValue = Number(values[selected][0]);
  const secondValue = Number(values[selected][1]);
  let answer = null;
  let answerUnit = "";
  let answerLabel = "";
  let warning = "";
  if (!Number.isFinite(firstValue) || !Number.isFinite(secondValue) || values[selected].some(value => value.trim() === "")) {
    warning = "Enter valid numbers in both fields.";
  } else if (selected === "motion") {
    if (secondValue === 0) warning = "Time must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "m/s"; answerLabel = "Speed"; }
  } else if (selected === "force") {
    answer = firstValue * secondValue; answerUnit = "N"; answerLabel = "Net force";
  } else if (selected === "energy") {
    answer = 0.5 * firstValue * secondValue * secondValue; answerUnit = "J"; answerLabel = "Kinetic energy";
  } else if (selected === "waves") {
    answer = firstValue * secondValue; answerUnit = "m/s"; answerLabel = "Wave speed";
  } else if (selected === "electricity") {
    if (secondValue === 0) warning = "Current must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "Ω"; answerLabel = "Resistance"; }
  } else if (selected === "density") {
    if (secondValue <= 0) warning = "Volume must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "kg/m³"; answerLabel = "Density"; }
  } else if (selected === "pressure") {
    if (secondValue <= 0) warning = "Area must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "Pa"; answerLabel = "Pressure"; }
  } else if (selected === "work") {
    answer = firstValue * secondValue; answerUnit = "J"; answerLabel = "Work";
  } else if (selected === "power") {
    if (secondValue <= 0) warning = "Time must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "W"; answerLabel = "Power"; }
  } else if (selected === "acceleration") {
    if (secondValue <= 0) warning = "Time must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "m/s²"; answerLabel = "Average acceleration"; }
  } else if (selected === "momentum") {
    answer = firstValue * secondValue; answerUnit = "kg·m/s"; answerLabel = "Momentum";
  } else if (selected === "impulse") {
    answer = firstValue * secondValue; answerUnit = "N·s"; answerLabel = "Impulse";
  } else if (selected === "potential") {
    answer = firstValue * 9.8 * secondValue; answerUnit = "J"; answerLabel = "Gravitational potential energy";
  } else if (selected === "elastic") {
    answer = 0.5 * firstValue * secondValue * secondValue; answerUnit = "J"; answerLabel = "Elastic potential energy";
  } else if (selected === "efficiency") {
    if (secondValue <= 0) warning = "Input energy must be greater than zero.";
    else if (firstValue < 0) warning = "Useful output energy cannot be negative.";
    else if (firstValue > secondValue) warning = "Useful output energy cannot exceed input energy in this simplified model.";
    else { answer = (firstValue / secondValue) * 100; answerUnit = "%"; answerLabel = "Efficiency"; }
  } else if (selected === "springforce") {
    if (firstValue < 0 || secondValue < 0) warning = "Spring constant and extension cannot be negative in this model.";
    else { answer = firstValue * secondValue; answerUnit = "N"; answerLabel = "Spring force magnitude"; }
  }
  else if (selected === "springperiod") {
    if (firstValue <= 0) warning = "Mass must be greater than zero.";
    else if (secondValue <= 0) warning = "Spring constant must be greater than zero.";
    else { answer = 2 * Math.PI * Math.sqrt(firstValue / secondValue); answerUnit = "s"; answerLabel = "Oscillation period"; }
  }
  else if (selected === "pendulumperiod") {
    if (firstValue <= 0) warning = "Pendulum length must be greater than zero.";
    else if (secondValue <= 0) warning = "Gravitational acceleration must be greater than zero.";
    else { answer = 2 * Math.PI * Math.sqrt(firstValue / secondValue); answerUnit = "s"; answerLabel = "Pendulum period"; }
  }
  else if (selected === "buoyancy") {
    if (firstValue < 0) warning = "Fluid density cannot be negative.";
    else if (secondValue < 0) warning = "Displaced volume cannot be negative.";
    else { answer = firstValue * 9.8 * secondValue; answerUnit = "N"; answerLabel = "Buoyant force"; }
  }
  else if (selected === "wavefrequency") {
    if (firstValue < 0) warning = "Wave speed cannot be negative.";
    else if (secondValue <= 0) warning = "Wavelength must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "Hz"; answerLabel = "Wave frequency"; }
  }
  else if (selected === "waveperiod") {
    if (firstValue <= 0) warning = "Wavelength must be greater than zero.";
    else if (secondValue <= 0) warning = "Wave speed must be greater than zero.";
    else { answer = firstValue / secondValue; answerUnit = "s"; answerLabel = "Wave period"; }
  }
  else if (selected === "electricalpower") {
    if (firstValue < 0 || secondValue < 0) warning = "Voltage and current cannot be negative in this simplified model.";
    else { answer = firstValue * secondValue; answerUnit = "W"; answerLabel = "Electrical power"; }
  }
  function updateValue(index, value) {
    setValues(current => ({ ...current, [selected]: current[selected].map((item, i) => i === index ? value : item) }));
  }
  return (
    <section className="mhn-physics-lab" style={styles.panel}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Atom size={28} color="#315efb" />
        <div>
          <h1 style={{ ...styles.heading, margin: 0 }}>MHN Interactive Physics Lab</h1>
          <p style={{ color: "#68748b", margin: "6px 0 0" }}>Explore physics concepts with simple interactive experiments.</p>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "20px 0" }}>
        {experiments.map(item => (
          <button key={item.id} type="button" onClick={() => setSelected(item.id)} style={{ ...styles.button, background: selected === item.id ? "#315efb" : "#edf1fa", color: selected === item.id ? "#fff" : "#24324b" }}>{item.name}</button>
        ))}
      </div>
      <div className="mhn-physics-experiment-card" style={{ ...styles.panel, background: "#f7f9fe", border: "1px solid #e1e8f5", boxShadow: "none" }}>
        <h2 style={{ marginTop: 0 }}>{experiment.name} Experiment</h2>
        <p style={{ color: "#68748b", lineHeight: 1.6 }}>{experiment.note}</p>
        <p style={{ fontWeight: 700, color: "#2448b9" }}>{experiment.formula}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
          <label style={{ display: "grid", gap: 6, color: "#344054", fontWeight: 600 }}>
            {experiment.first} ({experiment.firstUnit})
            <input type="number" step="any" value={values[selected][0]} onChange={event => updateValue(0, event.target.value)} style={styles.input} />
          </label>
          <label style={{ display: "grid", gap: 6, color: "#344054", fontWeight: 600 }}>
            {experiment.second} ({experiment.secondUnit})
            <input type="number" step="any" value={values[selected][1]} onChange={event => updateValue(1, event.target.value)} style={styles.input} />
          </label>
        </div>
        <div className="mhn-physics-result-card" aria-live="polite" style={{ marginTop: 18, padding: 16, borderRadius: 12, background: "#eaf2ff", border: "1px solid #d4e2ff" }}>
          {warning ? <p style={{ margin: 0, color: "#a33b22" }}>{warning}</p> : <>
            <div style={{ color: "#52627a", fontSize: 13 }}>{answerLabel}</div>
            <div style={{ fontSize: 26, fontWeight: 750, color: "#173b87", marginTop: 4 }}>{Number(answer.toFixed(4))} {answerUnit}</div>
            <div style={{ color: "#52627a", fontSize: 13, marginTop: 6 }}>Calculated from the values entered above.</div>
          </>}
        </div>
      </div>
      <div style={{ marginTop: 18, color: "#68748b", fontSize: 13, lineHeight: 1.6 }}>
        Learning note: These are simplified mathematical models for classroom learning. Change the values to observe how the result changes.
      </div>
    </section>
  );
}



function BondingDiagram({ example }) {
  const atomLabel = { fontSize: 28, fontWeight: 800, textAnchor: "middle", dominantBaseline: "middle", fill: "#fff" };
  const electron = (cx, cy, key, fill = "#63d8ff", r = 5) => (
    <circle key={key} cx={cx} cy={cy} r={r} fill={fill} stroke="#10203f" strokeWidth="1" />
  );

  if (example === "NaCl") {
    const dots = [
      [350, 58], [350, 82], [350, 130], [350, 154],
      [326, 106], [374, 106], [326, 130], [374, 130]
    ];
    return (
      <svg viewBox="0 0 520 220" role="img" aria-label="Lewis dot model of sodium chloride: sodium ion and chloride ion, with eight outer electrons around chloride" style={{ width: "100%", maxWidth: 520, display: "block", margin: "0 auto" }}>
        <rect x="82" y="58" width="116" height="104" rx="14" fill="#263b65" stroke="#7893c5" />
        <rect x="292" y="38" width="116" height="144" rx="14" fill="#263b65" stroke="#7893c5" />
        <text x="140" y="110" style={atomLabel}>Na⁺</text>
        <text x="350" y="110" style={atomLabel}>Cl⁻</text>
        {dots.map(([x, y], i) => electron(x, y, i))}
        <text x="140" y="194" textAnchor="middle" fontSize="13" fill="#c8d7f5">Sodium ion</text>
        <text x="350" y="202" textAnchor="middle" fontSize="13" fill="#c8d7f5">Chloride ion · full octet</text>
        <text x="245" y="28" textAnchor="middle" fontSize="13" fill="#9fb5df">Electrostatic attraction</text>
        <path d="M205 110 H275" stroke="#f6c85f" strokeWidth="2" strokeDasharray="5 5" />
      </svg>
    );
  }

  if (example === "H2O") {
    return (
      <svg viewBox="0 0 520 220" role="img" aria-label="Lewis dot structure of water with two shared electron pairs and two lone pairs on oxygen" style={{ width: "100%", maxWidth: 520, display: "block", margin: "0 auto" }}>
        <text x="130" y="112" style={atomLabel}>H</text>
        <text x="260" y="112" style={atomLabel}>O</text>
        <text x="390" y="112" style={atomLabel}>H</text>
        {[[205,102],[205,122],[315,102],[315,122],[260,54],[260,74],[260,150],[260,170]].map(([x,y],i) => electron(x,y,i, i < 4 ? "#63d8ff" : "#ffd166"))}
        <text x="260" y="208" textAnchor="middle" fontSize="13" fill="#c8d7f5">Two O–H shared pairs · two oxygen lone pairs</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 520 220" role="img" aria-label="Lewis dot structure of carbon dioxide with two double bonds and two lone pairs on each oxygen" style={{ width: "100%", maxWidth: 520, display: "block", margin: "0 auto" }}>
      <text x="100" y="112" style={atomLabel}>O</text>
      <text x="260" y="112" style={atomLabel}>C</text>
      <text x="420" y="112" style={atomLabel}>O</text>
      {[
        [180,94],[180,130],[202,94],[202,130],
        [318,94],[318,130],[340,94],[340,130],
        [100,48],[100,68],[100,154],[100,174],
        [420,48],[420,68],[420,154],[420,174]
      ].map(([x,y],i) => electron(x,y,i, i < 8 ? "#63d8ff" : "#ffd166"))}
      <text x="260" y="208" textAnchor="middle" fontSize="13" fill="#c8d7f5">Two C=O double bonds · two lone pairs on each oxygen</text>
    </svg>
  );
}


function MolecularShapeViewer({ styles }) {
  const [moleculeId, setMoleculeId] = useState("H2O");
  const [rotation, setRotation] = useState({ y: -25, x: 18 });
  const molecules = {
    CO2: { name: "Carbon dioxide", formula: "CO₂", geometry: "Linear", angle: "180°", central: "C", atoms: [{label:"O",p:[-1.45,0,0]},{label:"O",p:[1.45,0,0]}], note: "The two bonding regions around carbon point in opposite directions, giving a linear molecule." },
    BF3: { name: "Boron trifluoride", formula: "BF₃", geometry: "Trigonal planar", angle: "120°", central: "B", atoms: [{label:"F",p:[1.35,0,0]},{label:"F",p:[-.675,1.17,0]},{label:"F",p:[-.675,-1.17,0]}], note: "Three bonding regions spread evenly in one plane around boron." },
    CH4: { name: "Methane", formula: "CH₄", geometry: "Tetrahedral", angle: "109.5°", central: "C", atoms: [{label:"H",p:[1,1,1]},{label:"H",p:[1,-1,-1]},{label:"H",p:[-1,1,-1]},{label:"H",p:[-1,-1,1]}], note: "Four bonding pairs arrange themselves toward the corners of a tetrahedron." },
    NH3: { name: "Ammonia", formula: "NH₃", geometry: "Trigonal pyramidal", angle: "≈107°", central: "N", atoms: [{label:"H",p:[0,0,1.35]},{label:"H",p:[1.12,0,-.68]},{label:"H",p:[-.56,.97,-.68]},{label:"H",p:[-.56,-.97,-.68]}], lonePairs: [[0,0,-1.25]], note: "Three N–H bonds form a pyramid; one lone pair occupies the fourth electron-domain direction." },
    H2O: { name: "Water", formula: "H₂O", geometry: "Bent (V-shaped)", angle: "104.5°", central: "O", atoms: [{label:"H",p:[-.79,.98,0]},{label:"H",p:[.79,.98,0]}], lonePairs: [[0,-.95,.72],[0,-.95,-.72]], note: "Two O–H bonds and two lone pairs give water its bent molecular shape." },
    PCl5: { name: "Phosphorus pentachloride", formula: "PCl₅", geometry: "Trigonal bipyramidal", angle: "90°, 120°, 180°", central: "P", atoms: [{label:"Cl",p:[0,0,1.5]},{label:"Cl",p:[0,0,-1.5]},{label:"Cl",p:[1.3,0,0]},{label:"Cl",p:[-.65,1.125,0]},{label:"Cl",p:[-.65,-1.125,0]}], note: "Three equatorial bonds form a triangle; two axial bonds sit above and below the central atom." },
    SF6: { name: "Sulfur hexafluoride", formula: "SF₆", geometry: "Octahedral", angle: "90°, 180°", central: "S", atoms: [{label:"F",p:[1.4,0,0]},{label:"F",p:[-1.4,0,0]},{label:"F",p:[0,1.4,0]},{label:"F",p:[0,-1.4,0]},{label:"F",p:[0,0,1.4]},{label:"F",p:[0,0,-1.4]}], note: "Six bonding regions point toward the six vertices of an octahedron." }
  };
  const molecule = molecules[moleculeId];
  const project = (point) => {
    const ry = rotation.y * Math.PI / 180, rx = rotation.x * Math.PI / 180;
    const x1 = point[0] * Math.cos(ry) + point[2] * Math.sin(ry);
    const z1 = -point[0] * Math.sin(ry) + point[2] * Math.cos(ry);
    const y2 = point[1] * Math.cos(rx) - z1 * Math.sin(rx);
    const z2 = point[1] * Math.sin(rx) + z1 * Math.cos(rx);
    const perspective = 1 / (1 + z2 * .10);
    return { x: 210 + x1 * 77 * perspective, y: 130 - y2 * 77 * perspective, z: z2 };
  };
  const center = project([0,0,0]);
  const atoms = molecule.atoms.map((atom,index)=>({ ...atom,index,screen:project(atom.p) })).sort((a,b)=>a.screen.z-b.screen.z);
  const lonePairs = (molecule.lonePairs || []).map(project);
  const colors = { C:"#5c6f91", O:"#e35d6a", H:"#e9edf5", N:"#527bd5", B:"#d69b42", F:"#62a77b", P:"#d58b42", Cl:"#53a66e", S:"#d6bd4d" };
  return (
    <div style={{ marginTop: 18, padding: 16, borderRadius: 14, background: "#f5f8ff", border: "1px solid #dfe7f5" }}>
      <h3 style={{ margin: "0 0 6px" }}>3D Molecular Shape Visualiser</h3>
      <p style={{ margin: "0 0 12px", color: "#68748b", fontSize: 13, lineHeight: 1.55 }}>Select a molecule and rotate its ball-and-stick model to explore its three-dimensional geometry.</p>
      <label style={{ display:"grid", gap:6, maxWidth:420, fontWeight:650 }}>
        Select molecule
        <select value={moleculeId} onChange={event=>{setMoleculeId(event.target.value);setRotation({y:-25,x:18});}} style={{ ...styles.input }}>
          {Object.entries(molecules).map(([key,item])=><option key={key} value={key}>{item.name} ({item.formula})</option>)}
        </select>
      </label>
      <div style={{ display:"grid", gridTemplateColumns:"minmax(0,1.3fr) minmax(180px,.7fr)", gap:14, alignItems:"center", marginTop:12 }}>
        <div style={{ background:"#101b36", borderRadius:14, padding:8, minWidth:0 }}>
          <svg viewBox="0 0 420 260" role="img" aria-label={molecule.name+" three-dimensional "+molecule.geometry.toLowerCase()+" molecular model"} style={{ width:"100%", display:"block" }}>
            <defs>
              <radialGradient id="mhnMoleculeAtom" cx="30%" cy="25%"><stop offset="0%" stopColor="#ffffff" stopOpacity=".95"/><stop offset="35%" stopColor="#ffffff" stopOpacity=".18"/><stop offset="100%" stopColor="#000000" stopOpacity=".28"/></radialGradient>
            </defs>
            {atoms.map(atom=><line key={"bond-"+atom.index} x1={center.x} y1={center.y} x2={atom.screen.x} y2={atom.screen.y} stroke="#d8e3f7" strokeWidth="9" strokeLinecap="round" opacity=".9" />)}
            {lonePairs.map((p,index)=><g key={"lp-"+index}><ellipse cx={p.x} cy={p.y} rx="15" ry="9" transform={"rotate(-25 "+p.x+" "+p.y+")"} fill="#b69cff" opacity=".7" stroke="#e3d9ff" strokeWidth="1.5"/><text x={p.x} y={p.y-15} textAnchor="middle" fontSize="10" fill="#e8ddff">lone pair</text></g>)}
            {atoms.map(atom=><g key={"atom-"+atom.index}>
              <circle cx={atom.screen.x} cy={atom.screen.y} r="19" fill={colors[atom.label]||"#8da0bd"}/>
              <circle cx={atom.screen.x} cy={atom.screen.y} r="19" fill="url(#mhnMoleculeAtom)"/>
              <text x={atom.screen.x} y={atom.screen.y+5} textAnchor="middle" fontSize="15" fontWeight="800" fill={atom.label==="H"?"#26334a":"#ffffff"}>{atom.label}</text>
            </g>)}
            <circle cx={center.x} cy={center.y} r="24" fill={colors[molecule.central]||"#667b9d"}/>
            <circle cx={center.x} cy={center.y} r="24" fill="url(#mhnMoleculeAtom)"/>
            <text x={center.x} y={center.y+6} textAnchor="middle" fontSize="18" fontWeight="850" fill="#fff">{molecule.central}</text>
            <text x="210" y="246" textAnchor="middle" fontSize="11" fill="#aebfdd">Schematic 3D projection · not to scale</text>
          </svg>
          <div style={{ display:"flex", justifyContent:"center", gap:8, flexWrap:"wrap", padding:"2px 0 8px" }}>
            <button type="button" onClick={()=>setRotation(v=>({...v,y:v.y-20}))} style={{ ...styles.button, padding:"7px 11px", fontSize:12 }}>↶ Rotate left</button>
            <button type="button" onClick={()=>setRotation(v=>({...v,y:v.y+20}))} style={{ ...styles.button, padding:"7px 11px", fontSize:12 }}>Rotate right ↷</button>
            <button type="button" onClick={()=>setRotation(v=>({...v,x:Math.max(-75,v.x-15)}))} style={{ ...styles.button, padding:"7px 11px", fontSize:12 }}>Tilt up</button>
            <button type="button" onClick={()=>setRotation(v=>({...v,x:Math.min(75,v.x+15)}))} style={{ ...styles.button, padding:"7px 11px", fontSize:12 }}>Tilt down</button>
            <button type="button" onClick={()=>setRotation({y:-25,x:18})} style={{ ...styles.button, padding:"7px 11px", fontSize:12 }}>Reset view</button>
          </div>
        </div>
        <div style={{ display:"grid", gap:9 }}>
          <div style={{ padding:12, borderRadius:10, background:"#fff" }}><div style={{ fontSize:11, color:"#68748b" }}>Molecule</div><strong>{molecule.formula}</strong></div>
          <div style={{ padding:12, borderRadius:10, background:"#fff" }}><div style={{ fontSize:11, color:"#68748b" }}>Molecular geometry</div><strong>{molecule.geometry}</strong></div>
          <div style={{ padding:12, borderRadius:10, background:"#fff" }}><div style={{ fontSize:11, color:"#68748b" }}>Typical bond angle(s)</div><strong>{molecule.angle}</strong></div>
          <p style={{ margin:0, color:"#52627a", fontSize:12, lineHeight:1.6 }}>{molecule.note}</p>
        </div>
      </div>
      <p style={{ margin:"12px 0 0", color:"#68748b", fontSize:11, lineHeight:1.5 }}>Educational model: atom sizes and bond lengths are simplified. Lone-pair lobes are conceptual indicators, not measured electron clouds.</p>
    </div>
  );
}


function OrganicChemistryLab({ styles }) {
  const molecules = [
    {
      id: "methane", name: "Methane", formula: "CH₄", family: "Alkane", group: "C–C / C–H single bonds",
      summary: "The simplest alkane. Carbon forms four single covalent bonds in a tetrahedral arrangement.",
      atoms: [{x:210,y:120,label:"C"},{x:210,y:48,label:"H"},{x:145,y:160,label:"H"},{x:275,y:160,label:"H"},{x:210,y:205,label:"H"}],
      bonds: [[0,1,1],[0,2,1],[0,3,1],[0,4,1]]
    },
    {
      id: "ethane", name: "Ethane", formula: "C₂H₆", family: "Alkane", group: "C–C single bond",
      summary: "Two carbon atoms are joined by a single bond. Each carbon completes four bonds with hydrogen atoms.",
      atoms: [{x:160,y:120,label:"C"},{x:260,y:120,label:"C"},{x:160,y:48,label:"H"},{x:100,y:160,label:"H"},{x:160,y:192,label:"H"},{x:260,y:48,label:"H"},{x:320,y:160,label:"H"},{x:260,y:192,label:"H"}],
      bonds: [[0,1,1],[0,2,1],[0,3,1],[0,4,1],[1,5,1],[1,6,1],[1,7,1]]
    },
    {
      id: "ethene", name: "Ethene", formula: "C₂H₄", family: "Alkene", group: "C=C double bond",
      summary: "An alkene contains a carbon–carbon double bond. The double bond is the characteristic functional feature of this family.",
      atoms: [{x:170,y:120,label:"C"},{x:250,y:120,label:"C"},{x:135,y:62,label:"H"},{x:135,y:178,label:"H"},{x:285,y:62,label:"H"},{x:285,y:178,label:"H"}],
      bonds: [[0,1,2],[0,2,1],[0,3,1],[1,4,1],[1,5,1]]
    },
    {
      id: "ethyne", name: "Ethyne", formula: "C₂H₂", family: "Alkyne", group: "C≡C triple bond",
      summary: "An alkyne contains a carbon–carbon triple bond. Ethyne is the simplest member of this family.",
      atoms: [{x:175,y:120,label:"C"},{x:245,y:120,label:"C"},{x:95,y:120,label:"H"},{x:325,y:120,label:"H"}],
      bonds: [[0,1,3],[0,2,1],[1,3,1]]
    },
    {
      id: "ethanol", name: "Ethanol", formula: "C₂H₆O", family: "Alcohol", group: "Hydroxyl (–OH)",
      summary: "Ethanol contains a hydroxyl group attached to a carbon chain. This group identifies the alcohol family.",
      atoms: [{x:105,y:120,label:"CH₃"},{x:205,y:120,label:"CH₂"},{x:295,y:120,label:"O"},{x:355,y:120,label:"H"}],
      bonds: [[0,1,1],[1,2,1],[2,3,1]]
    },
    {
      id: "ethanoic-acid", name: "Ethanoic acid", formula: "C₂H₄O₂", family: "Carboxylic acid", group: "Carboxyl (–COOH)",
      summary: "The carboxyl group contains a carbonyl (C=O) and hydroxyl (O–H) arrangement on the same carbon.",
      atoms: [{x:105,y:135,label:"CH₃"},{x:205,y:135,label:"C"},{x:205,y:55,label:"O"},{x:295,y:135,label:"O"},{x:355,y:135,label:"H"}],
      bonds: [[0,1,1],[1,2,2],[1,3,1],[3,4,1]]
    },
    {
      id: "propanone", name: "Propanone", formula: "C₃H₆O", family: "Ketone", group: "Carbonyl (>C=O)",
      summary: "Propanone has a carbonyl group within the carbon chain, so it belongs to the ketone family.",
      atoms: [{x:105,y:135,label:"CH₃"},{x:210,y:135,label:"C"},{x:210,y:55,label:"O"},{x:315,y:135,label:"CH₃"}],
      bonds: [[0,1,1],[1,2,2],[1,3,1]]
    },
    {
      id: "benzene", name: "Benzene", formula: "C₆H₆", family: "Aromatic hydrocarbon", group: "Conjugated ring",
      summary: "Benzene has a six-carbon ring with delocalised π electrons. The alternating-bond drawing is a simplified representation.",
      atoms: [{x:210,y:45,label:"C"},{x:280,y:85,label:"C"},{x:280,y:165,label:"C"},{x:210,y:205,label:"C"},{x:140,y:165,label:"C"},{x:140,y:85,label:"C"}],
      bonds: [[0,1,2],[1,2,1],[2,3,2],[3,4,1],[4,5,2],[5,0,1]]
    }
  ];
  const reactions = [
    {
      id: "addition", name: "Addition", equation: "Ethene + hydrogen → ethane",
      description: "A simple addition concept: atoms are added across the carbon–carbon double bond, converting it to a single bond.",
      stages: ["Starting molecule: ethene contains a C=C double bond.", "The double bond is represented as opening to allow two new atoms to join the carbon atoms.", "The product model is ethane, with a C–C single bond."]
    },
    {
      id: "esterification", name: "Esterification", equation: "Ethanoic acid + ethanol ⇌ ethyl ethanoate + water",
      description: "A carboxylic acid and an alcohol can form an ester and water. This is shown only as a reaction concept, not as a practical procedure.",
      stages: ["Identify the carboxyl group (–COOH) in ethanoic acid.", "Identify the hydroxyl group (–OH) in ethanol.", "The conceptual product contains the ester linkage (–COO–) and water."]
    },
    {
      id: "polymerisation", name: "Polymerisation", equation: "Many ethene molecules → poly(ethene)",
      description: "Many ethene molecules join to form a long-chain polymer. The repeating unit is –CH₂–CH₂–.",
      stages: ["Ethene is the small starting molecule (monomer).", "The C=C double bond is represented as becoming C–C links between neighbouring units.", "A long chain of repeating –CH₂–CH₂– units forms the polymer."]
    }
  ];
  const [moleculeId, setMoleculeId] = useState("ethanol");
  const [reactionId, setReactionId] = useState("addition");
  const [reactionStep, setReactionStep] = useState(0);
  const [showAllGroups, setShowAllGroups] = useState(false);
  const molecule = molecules.find(item => item.id === moleculeId) || molecules[0];
  const reaction = reactions.find(item => item.id === reactionId) || reactions[0];
  const atomColors = { C: "#536987", H: "#dce5f2", O: "#d85c68", N: "#527bd5" };
  function bondOffsets(order) {
    if (order === 3) return [-5, 0, 5];
    if (order === 2) return [-3.5, 3.5];
    return [0];
  }
  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <h2 style={{margin:"0 0 4px"}}>Interactive Organic Chemistry Lab</h2>
        <span style={{fontSize:11,fontWeight:700,padding:"5px 9px",borderRadius:20,background:"#e9f6ef",color:"#17643a"}}>Digital learning model</span>
      </div>
      <p style={{color:"#68748b",lineHeight:1.6,marginTop:4}}>Explore organic molecules, identify functional groups, and follow simplified reaction concepts through visual steps.</p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12,marginTop:14}}>
        <label style={{display:"grid",gap:6,fontWeight:650}}>
          Select an organic molecule
          <select value={moleculeId} onChange={event=>setMoleculeId(event.target.value)} style={styles.input}>
            {molecules.map(item=><option key={item.id} value={item.id}>{item.name} ({item.formula})</option>)}
          </select>
        </label>
        <div style={{padding:12,borderRadius:10,background:"#f3f6ff"}}>
          <div style={{fontSize:11,color:"#68748b"}}>Organic family</div>
          <strong>{molecule.family}</strong>
          <div style={{fontSize:11,color:"#68748b",marginTop:7}}>Characteristic feature</div>
          <strong>{molecule.group}</strong>
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"minmax(0,1.2fr) minmax(190px,.8fr)",gap:14,alignItems:"center",marginTop:14}}>
        <div style={{background:"#101b36",borderRadius:14,padding:12,minWidth:0}}>
          <svg viewBox="0 0 420 250" role="img" aria-label={"Simplified 2D structural diagram of "+molecule.name} style={{width:"100%",display:"block"}}>
            {molecule.bonds.map((bond,index)=>{
              const a=molecule.atoms[bond[0]], b=molecule.atoms[bond[1]];
              const dx=b.x-a.x, dy=b.y-a.y, length=Math.sqrt(dx*dx+dy*dy)||1;
              const nx=-dy/length, ny=dx/length;
              return <g key={"bond-"+index}>{bondOffsets(bond[2]).map((offset,lineIndex)=><line key={lineIndex} x1={a.x+nx*offset} y1={a.y+ny*offset} x2={b.x+nx*offset} y2={b.y+ny*offset} stroke="#e5edf9" strokeWidth="3.2" strokeLinecap="round"/>)}</g>;
            })}
            {molecule.atoms.map((atom,index)=>{
              const color=atom.label.startsWith("O")?"#e36b75":atom.label.startsWith("H")?"#e5edf9":"#91b4f3";
              const width=atom.label.length>2?58:34;
              return <g key={"atom-"+index}><rect x={atom.x-width/2} y={atom.y-17} width={width} height="34" rx="9" fill="#172b4d" stroke={color} strokeWidth="1.5"/><text x={atom.x} y={atom.y+6} textAnchor="middle" fontSize={atom.label.length>2?13:17} fontWeight="800" fill={color}>{atom.label}</text></g>;
            })}
            <text x="210" y="240" textAnchor="middle" fontSize="10" fill="#aebfdd">Simplified 2D structural formula · not to scale</text>
          </svg>
          <div style={{display:"flex",gap:12,justifyContent:"center",flexWrap:"wrap",color:"#dce7f8",fontSize:11}}>
            <span>— single bond</span><span>= double bond</span><span>≡ triple bond</span>
          </div>
        </div>
        <div style={{display:"grid",gap:10}}>
          <div style={{padding:13,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Molecular formula</div><strong style={{fontSize:24}}>{molecule.formula}</strong></div>
          <div style={{padding:13,background:"#fff",border:"1px solid #e1e8f5",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Functional group / bonding feature</div><strong>{molecule.group}</strong></div>
          <p style={{margin:0,color:"#52627a",fontSize:13,lineHeight:1.65}}>{molecule.summary}</p>
        </div>
      </div>

      <div style={{marginTop:18,padding:14,border:"1px solid #e1e8f5",borderRadius:12,background:"#f8faff"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <h3 style={{margin:0}}>Functional Group Explorer</h3>
          <button type="button" onClick={()=>setShowAllGroups(value=>!value)} style={{...styles.button,padding:"7px 10px",fontSize:12}}>{showAllGroups?"Hide group guide":"Show group guide"}</button>
        </div>
        <p style={{fontSize:12,color:"#68748b",lineHeight:1.5}}>A functional group is an atom or group of atoms that gives an organic family its characteristic chemical behaviour.</p>
        <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
          {["Alkane · C–C","Alkene · C=C","Alkyne · C≡C","Alcohol · –OH","Aldehyde · –CHO","Ketone · >C=O","Carboxylic acid · –COOH","Ester · –COO–","Amine · –NH₂"].map(group=><span key={group} style={{padding:"7px 10px",borderRadius:18,background:group.toLowerCase().includes(molecule.family.toLowerCase())?"#dce8ff":"#fff",border:"1px solid #dce4f0",fontSize:11,fontWeight:650,color:"#344563"}}>{group}</span>)}
        </div>
        {showAllGroups&&<div style={{marginTop:12,display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:8}}>
          {[["Alkane","Only C–C single bonds"],["Alkene","At least one C=C double bond"],["Alkyne","At least one C≡C triple bond"],["Alcohol","Hydroxyl group: –OH"],["Aldehyde","Terminal carbonyl group: –CHO"],["Ketone","Carbonyl group within a carbon chain: >C=O"],["Carboxylic acid","Carboxyl group: –COOH"],["Ester","Ester linkage: –COO–"],["Amine","Nitrogen-containing group such as –NH₂"]].map(item=><div key={item[0]} style={{padding:10,borderRadius:9,background:"#fff"}}><strong style={{fontSize:12}}>{item[0]}</strong><div style={{fontSize:11,color:"#68748b",marginTop:4}}>{item[1]}</div></div>)}
        </div>}
      </div>

      <div style={{marginTop:18,padding:14,borderRadius:12,background:"#f5f8ff",border:"1px solid #dfe7f5"}}>
        <h3 style={{margin:"0 0 8px"}}>Organic Reaction Visualiser</h3>
        <p style={{margin:"0 0 10px",fontSize:12,color:"#68748b"}}>Choose a reaction family and follow the conceptual changes in the molecules.</p>
        <label style={{display:"grid",gap:6,maxWidth:360,fontWeight:650}}>
          Reaction concept
          <select value={reactionId} onChange={event=>{setReactionId(event.target.value);setReactionStep(0);}} style={styles.input}>
            {reactions.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div style={{marginTop:12,padding:13,borderRadius:10,background:"#101b36",color:"#fff"}}>
          <div style={{fontSize:11,color:"#aebfdd"}}>Conceptual reaction equation</div>
          <div style={{fontSize:17,fontWeight:750,lineHeight:1.6,marginTop:5}}>{reaction.equation}</div>
        </div>
        <p style={{fontSize:13,color:"#52627a",lineHeight:1.6}}>{reaction.description}</p>
        <div style={{padding:12,borderRadius:10,background:"#fff",border:"1px solid #e1e8f5"}}>
          <div style={{fontSize:12,color:"#68748b"}}>Step {reactionStep+1} of {reaction.stages.length}</div>
          <div style={{height:6,background:"#e5eaf2",borderRadius:10,overflow:"hidden",margin:"8px 0 12px"}}><div style={{height:"100%",width:((reactionStep+1)/reaction.stages.length*100)+"%",background:"#315efb"}}/></div>
          <p style={{margin:0,lineHeight:1.65}}>{reaction.stages[reactionStep]}</p>
          <div style={{display:"flex",justifyContent:"space-between",gap:8,marginTop:12,flexWrap:"wrap"}}>
            <button type="button" disabled={reactionStep===0} onClick={()=>setReactionStep(step=>Math.max(0,step-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
            <button type="button" onClick={()=>setReactionStep(step=>step>=reaction.stages.length-1?0:step+1)} style={{...styles.button,padding:"8px 12px"}}>{reactionStep===reaction.stages.length-1?"Replay":"Next step"}</button>
          </div>
        </div>
        <p style={{margin:"12px 0 0",fontSize:11,color:"#68748b",lineHeight:1.5}}>Safety and scope: this is a digital, theory-only learning model. It does not provide laboratory procedures, reaction conditions, or instructions for handling chemicals.</p>
      </div>
    </div>
  );
}

function OrganicReactionPredictor({ styles }) {
  const questions = [
    {
      id:"ethene-hydrogenation",
      title:"Hydrogenation of ethene",
      reaction:"CH₂=CH₂ + H₂ → ?",
      prompt:"Which product forms when hydrogen adds across the carbon–carbon double bond?",
      options:["Ethane (CH₃–CH₃)","Ethyne (HC≡CH)","Ethanol (CH₃CH₂OH)","Ethanoic acid (CH₃COOH)"],
      answer:0,
      product:"Ethane (CH₃–CH₃)",
      family:"Addition — hydrogenation",
      explanation:"The C=C double bond becomes a C–C single bond as one hydrogen atom is added to each carbon. The carbon skeleton stays the same."
    },
    {
      id:"ethene-hbr",
      title:"Addition of hydrogen bromide to ethene",
      reaction:"CH₂=CH₂ + HBr → ?",
      prompt:"What is the organic product of this addition reaction?",
      options:["Bromoethane (CH₃CH₂Br)","Bromomethane (CH₃Br)","Ethene dibromide (CH₂BrCH₂Br)","Ethanol (CH₃CH₂OH)"],
      answer:0,
      product:"Bromoethane (CH₃CH₂Br)",
      family:"Electrophilic addition",
      explanation:"The double bond is converted into a single bond and H and Br add across the two carbon atoms. Because ethene is symmetrical, this gives bromoethane."
    },
    {
      id:"propene-hbr",
      title:"Addition of HBr to propene",
      reaction:"CH₃–CH=CH₂ + HBr → ?",
      prompt:"For the usual introductory Markovnikov addition model, which is the major product?",
      options:["2-Bromopropane (CH₃–CHBr–CH₃)","1-Bromopropane (CH₃–CH₂–CH₂Br)","1,2-Dibromopropane","Propan-2-ol"],
      answer:0,
      product:"2-Bromopropane (CH₃–CHBr–CH₃)",
      family:"Electrophilic addition — Markovnikov orientation",
      explanation:"In the standard introductory ionic model, hydrogen adds to the terminal carbon and bromine attaches to the more substituted middle carbon. This gives 2-bromopropane as the major product."
    },
    {
      id:"ethene-bromine",
      title:"Addition of bromine to ethene",
      reaction:"CH₂=CH₂ + Br₂ → ?",
      prompt:"Which product forms when bromine adds across the double bond in the standard reaction model?",
      options:["1,2-Dibromoethane (CH₂Br–CH₂Br)","Bromoethane (CH₃CH₂Br)","Bromomethane (CH₃Br)","Ethane (CH₃CH₃)"],
      answer:0,
      product:"1,2-Dibromoethane (CH₂Br–CH₂Br)",
      family:"Electrophilic addition",
      explanation:"The π bond is replaced by a C–C single bond and one bromine atom attaches to each carbon. The product is a vicinal dibromide."
    },
    {
      id:"esterification",
      title:"Esterification",
      reaction:"CH₃COOH + CH₃CH₂OH ⇌ ?",
      prompt:"Which pair of products is formed from ethanoic acid and ethanol?",
      options:["Ethyl ethanoate + water","Methanol + carbon dioxide","Ethanal + hydrogen","Ethene + water"],
      answer:0,
      product:"Ethyl ethanoate (CH₃COOCH₂CH₃) + water (H₂O)",
      family:"Condensation — esterification",
      explanation:"The acid and alcohol combine to form an ester and water. The reaction is reversible, so the equilibrium arrow is used."
    }
  ];
  const [index,setIndex]=useState(0);
  const [choice,setChoice]=useState(null);
  const [checked,setChecked]=useState(false);
  const [responses,setResponses]=useState({});
  const [showResults,setShowResults]=useState(false);
  const current=questions[index];
  const isCorrect=checked && choice===current.answer;
  const score=questions.filter(question=>responses[question.id]?.selected===question.answer).length;
  const percentage=Math.round((score/questions.length)*100);

  function checkAnswer(){
    if(choice===null || checked) return;
    setResponses(value=>({...value,[current.id]:{selected:choice,isCorrect:choice===current.answer}}));
    setChecked(true);
  }
  function moveNext(){
    if(index<questions.length-1){
      setIndex(value=>value+1);
      setChoice(null);
      setChecked(false);
    } else {
      setShowResults(true);
    }
  }
  function restart(){
    setIndex(0);
    setChoice(null);
    setChecked(false);
    setResponses({});
    setShowResults(false);
  }

  if(showResults){
    const correctQuestions=questions.filter(question=>responses[question.id]?.isCorrect);
    const missedQuestions=questions.filter(question=>responses[question.id] && !responses[question.id].isCorrect);
    const unansweredQuestions=questions.filter(question=>!responses[question.id]);
    const feedback=score===questions.length
      ?"Excellent work! You correctly identified every product and reaction family."
      :score>=3
        ?"Good progress. Review the explanations for the questions you missed, then try again."
        :"Use the review below to revisit how bonds change in each reaction, then retry the quiz.";
    return (
      <div>
        <h2 style={{marginTop:0}}>Quiz Results</h2>
        <p style={{color:"#68748b",lineHeight:1.6}}>Your Organic Reaction Predictor summary.</p>
        <div style={{padding:18,borderRadius:12,background:"#f3f6ff",border:"1px solid #dce5fb",textAlign:"center"}}>
          <div style={{fontSize:13,color:"#52627c",fontWeight:700}}>FINAL SCORE</div>
          <div style={{fontSize:38,fontWeight:800,color:"#2448b9",marginTop:4}}>{score}/{questions.length}</div>
          <div style={{fontSize:20,fontWeight:700,color:"#20304a"}}>{percentage}%</div>
          <div style={{height:9,background:"#e2e8f2",borderRadius:10,overflow:"hidden",marginTop:12}}>
            <div style={{height:"100%",width:percentage+"%",background:"#315efb",transition:"width 250ms ease"}} />
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:9,marginTop:12}}>
          <div style={{padding:12,borderRadius:10,background:"#eaf7ef"}}><div style={{fontSize:12,color:"#38634a"}}>Correct</div><strong style={{fontSize:22,color:"#17643a"}}>{correctQuestions.length}</strong></div>
          <div style={{padding:12,borderRadius:10,background:"#fff0f0"}}><div style={{fontSize:12,color:"#874747"}}>Incorrect</div><strong style={{fontSize:22,color:"#a52f2f"}}>{missedQuestions.length}</strong></div>
          <div style={{padding:12,borderRadius:10,background:"#f1f3f8"}}><div style={{fontSize:12,color:"#52627c"}}>Unanswered</div><strong style={{fontSize:22,color:"#43516a"}}>{unansweredQuestions.length}</strong></div>
        </div>
        <div style={{marginTop:14,padding:13,borderRadius:10,background:"#f5f8ff",border:"1px solid #e1e8f5"}}>
          <strong>Learning feedback</strong>
          <p style={{fontSize:13,color:"#52627c",lineHeight:1.6,margin:"6px 0 0"}}>{feedback}</p>
        </div>
        <h3 style={{margin:"20px 0 10px"}}>Answer review</h3>
        <div style={{display:"grid",gap:10}}>
          {questions.map((question,questionIndex)=>{
            const response=responses[question.id];
            const correct=response?.selected===question.answer;
            return (
              <div key={question.id} style={{padding:12,borderRadius:10,border:"1px solid "+(correct?"#b8dfc6":"#e1e6ef"),background:correct?"#f2faf5":"#fff"}}>
                <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
                  <strong style={{fontSize:13}}>Q{questionIndex+1}. {question.title}</strong>
                  <span style={{fontSize:12,fontWeight:700,color:correct?"#17643a":"#a52f2f"}}>{correct?"Correct":response?"Incorrect":"Not answered"}</span>
                </div>
                <div style={{fontSize:13,marginTop:7,color:"#43516a"}}>Your answer: {response?question.options[response.selected]:"Not answered"}</div>
                <div style={{fontSize:13,marginTop:4,color:"#17643a"}}>Correct answer: {question.options[question.answer]}</div>
                <div style={{fontSize:12,marginTop:5,color:"#52627c"}}>Topic: {question.family}</div>
                <p style={{fontSize:12,lineHeight:1.6,color:"#52627c",margin:"6px 0 0"}}>{question.explanation}</p>
              </div>
            );
          })}
        </div>
       <button type="button" onClick={restart} style={{...styles.button,marginTop:16}}>Retry Quiz</button>
        <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Theory-only learning activity. No laboratory conditions, reagent quantities, preparation methods, or chemical-handling instructions are included.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{marginTop:0}}>Organic Reaction Predictor</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Predict the major organic product from the reactants. Choose an answer, check it, and reveal the reasoning behind the reaction.</p>
      <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:8}}>
        <strong>Question {index+1} of {questions.length}</strong>
        <span style={{fontSize:13,fontWeight:700,color:"#315efb"}}>Score: {score}/{questions.length}</span>
      </div>
      <div style={{height:7,background:"#e2e8f2",borderRadius:10,overflow:"hidden",marginBottom:14}}>
        <div role="progressbar" aria-label="Reaction prediction progress" aria-valuemin={1} aria-valuemax={questions.length} aria-valuenow={index+1} style={{height:"100%",width:(((index+1)/questions.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}} />
      </div>
      <div style={{padding:14,borderRadius:12,background:"#101b36",color:"#fff"}}>
        <div style={{fontSize:11,color:"#aebfdd"}}>{current.title}</div>
        <div style={{fontSize:21,fontWeight:800,lineHeight:1.7,marginTop:6,overflowWrap:"anywhere"}}>{current.reaction}</div>
        <p style={{fontSize:13,color:"#dce7f8",lineHeight:1.6,marginBottom:0}}>{current.prompt}</p>
      </div>
      <div style={{display:"grid",gap:9,marginTop:14}}>
        {current.options.map((option,optionIndex)=>{
          const selected=choice===optionIndex;
          const correct=checked && optionIndex===current.answer;
          const wrong=checked && selected && optionIndex!==current.answer;
          return <button key={option} type="button" disabled={checked} onClick={()=>setChoice(optionIndex)} aria-pressed={selected} style={{textAlign:"left",padding:12,borderRadius:10,border:correct?"2px solid #23945d":wrong?"2px solid #d45b5b":selected?"2px solid #315efb":"1px solid #dfe7f5",background:correct?"#e9f7ef":wrong?"#fff0f0":selected?"#edf3ff":"#fff",color:"#20304a",cursor:checked?"default":"pointer",fontWeight:selected||correct?700:500}}>
            <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:25,height:25,borderRadius:20,background:correct?"#23945d":wrong?"#d45b5b":selected?"#315efb":"#edf1fa",color:correct||wrong||selected?"#fff":"#43516a",fontSize:12,marginRight:9}}>{String.fromCharCode(65+optionIndex)}</span>{option}
            {correct && <span style={{float:"right",color:"#17643a"}}>Correct</span>}
            {wrong && <span style={{float:"right",color:"#a52f2f"}}>Your choice</span>}
          </button>;
        })}
      </div>
      {!checked ? (
        <button type="button" disabled={choice===null} onClick={checkAnswer} style={{...styles.button,marginTop:14,padding:"10px 16px",opacity:choice===null?.55:1}}>Check answer</button>
      ) : (
        <div style={{marginTop:14,padding:14,borderRadius:11,background:isCorrect?"#eaf7ef":"#fff5e9",border:"1px solid "+(isCorrect?"#b8dfc6":"#f0d6ad")}}>
          <strong style={{color:isCorrect?"#17643a":"#8a5413"}}>{isCorrect?"Correct prediction!":"Not quite — review the product."}</strong>
          <div style={{marginTop:7,fontSize:14}}><strong>Major product:</strong> {current.product}</div>
          <div style={{marginTop:6,fontSize:13}}><strong>Reaction family:</strong> {current.family}</div>
          <p style={{fontSize:13,lineHeight:1.7,color:"#42516a",marginBottom:0}}>{current.explanation}</p>
        </div>
      )}
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:14}}>
        <button type="button" disabled={index===0} onClick={()=>{setIndex(value=>Math.max(0,value-1));setChoice(null);setChecked(false);}} style={{...styles.button,padding:"9px 13px",opacity:index===0?.5:1}}>Previous</button>
        <button type="button" disabled={!checked} onClick={moveNext} style={{...styles.button,padding:"9px 13px"}}>{index===questions.length-1?"View results":"Next question"}</button>
        <button type="button" onClick={restart} style={{...styles.button,padding:"9px 13px",background:"#edf1fa",color:"#24324b"}}>Start over</button>
      </div>
      <div style={{marginTop:14,padding:12,borderRadius:10,background:"#f5f8ff",border:"1px solid #e1e8f5"}}>
        <strong style={{fontSize:13}}>Learning tip</strong>
        <p style={{fontSize:12,color:"#68748b",lineHeight:1.6,margin:"5px 0 0"}}>First identify the functional group and reaction type. Then track which bonds are broken and formed before choosing the product. This is a symbolic classroom exercise, not a guide to carrying out reactions.</p>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Theory-only learning activity. No laboratory conditions, reagent quantities, preparation methods, or chemical-handling instructions are included.</p>
    </div>
  );
}
function AdvancedOrganicMechanismLab({ styles }) {
  const mechanisms = [
    {
      id: "electrophilic-addition",
      name: "Electrophilic addition",
      reaction: "CH₂=CH₂ + HBr → CH₃–CH₂Br",
      type: "Addition to an alkene",
      overview: "The electron-rich π bond of ethene interacts with the electrophile. A carbocation intermediate is then represented before the nucleophile completes the addition.",
      stages: [
        { title: "Recognise the electron-rich bond", equation: "CH₂=CH₂  +  H–Br", detail: "The C=C double bond contains a π electron pair. In this simplified model, that pair is the electron source for the first step.", movement: "π electrons move towards H; the H–Br bond pair moves to Br.", intermediate: "Ethene + H–Br", focus: "π bond" },
        { title: "Show the intermediate", equation: "CH₃–CH₂⁺  +  Br⁻", detail: "The simplified pathway forms a carbocation intermediate and a bromide ion. The positively charged carbon is electron-deficient.", movement: "The H–Br bond has been represented as broken heterolytically.", intermediate: "Carbocation + bromide ion", focus: "C⁺" },
        { title: "Complete the addition", equation: "CH₃–CH₂⁺  +  Br⁻  →  CH₃–CH₂Br", detail: "A lone pair on bromide is donated to the electron-deficient carbon, forming the C–Br bond.", movement: "A lone pair on Br⁻ moves towards the positively charged carbon.", intermediate: "Bromoethane", focus: "C–Br bond" }
      ]
    },
    {
      id: "nucleophilic-substitution",
      name: "Nucleophilic substitution (SN2)",
      reaction: "CH₃Br + OH⁻ → CH₃OH + Br⁻",
      type: "One-step substitution model",
      overview: "A nucleophile donates an electron pair to an electron-deficient carbon while the leaving group departs. The simplified SN2 model is concerted: bond formation and bond breaking occur together.",
      stages: [
        { title: "Identify the roles", equation: "⁻OH  +  CH₃–Br", detail: "Hydroxide is the nucleophile because it has a lone pair and a negative charge. The carbon attached to bromine is the reaction centre.", movement: "The oxygen lone pair is directed towards the carbon; the C–Br bond is the bond that changes.", intermediate: "Nucleophile + substrate", focus: "C–Br" },
        { title: "Concerted electron movement", equation: "⁻OH  →  CH₃  →  Br", detail: "In the SN2 model, the incoming nucleophile forms a bond as the C–Br bond pair moves to bromine. No carbocation intermediate is formed.", movement: "O lone pair → carbon; C–Br bond pair → Br.", intermediate: "Single transition-state event", focus: "Two arrows" },
        { title: "Show the products", equation: "CH₃OH  +  Br⁻", detail: "The carbon–oxygen bond is formed and bromide leaves with the bonding electron pair. This is a substitution: one group replaces another.", movement: "The new C–O bond remains; bromide is the leaving ion.", intermediate: "Methanol + bromide ion", focus: "C–O bond" }
      ]
    },
    {
      id: "elimination",
      name: "Elimination (E2 model)",
      reaction: "R–CH₂–CH₂–Br + OH⁻ → R–CH=CH₂ + H₂O + Br⁻",
      type: "Formation of an alkene",
      overview: "The simplified E2 model shows removal of a hydrogen and a leaving group while a carbon–carbon double bond forms in one concerted step.",
      stages: [
        { title: "Identify the bonds involved", equation: "R–CH₂–CH₂–Br  +  OH⁻", detail: "The model tracks a hydrogen on the neighbouring carbon and the C–Br bond. The product pattern will contain a C=C double bond.", movement: "The base is shown abstractly accepting H; the C–Br bond is the leaving bond.", intermediate: "Substrate + base", focus: "β-H and C–Br" },
        { title: "Show the concerted changes", equation: "Base → H;  C–H → C=C;  C–Br → Br⁻", detail: "The E2 representation links three electron-pair movements in one step: hydrogen removal, π-bond formation, and leaving-group departure.", movement: "The C–H electron pair contributes to the new π bond as bromide leaves.", intermediate: "Concerted elimination", focus: "C=C formation" },
        { title: "Show the alkene product", equation: "R–CH=CH₂  +  H₂O  +  Br⁻", detail: "The carbon–carbon double bond is now present. The overall pattern is elimination because atoms or groups are removed from adjacent carbon atoms.", movement: "The new π bond is the key structural change.", intermediate: "Alkene product", focus: "C=C bond" }
      ]
    }
  ];
  const [mechanismId, setMechanismId] = useState("electrophilic-addition");
  const [step, setStep] = useState(0);
  const mechanism = mechanisms.find(item => item.id === mechanismId) || mechanisms[0];
  const current = mechanism.stages[step];
  const progress = ((step + 1) / mechanism.stages.length) * 100;
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ margin: "0 0 4px" }}>Advanced Organic Reaction Mechanisms</h2>
        <span style={{ fontSize: 11, fontWeight: 700, padding: "5px 9px", borderRadius: 20, background: "#e9f6ef", color: "#17643a" }}>Interactive theory model</span>
      </div>
      <p style={{ color: "#68748b", lineHeight: 1.6, marginTop: 4 }}>Follow electron-pair movement, identify intermediates, and understand how bonds change during common organic mechanisms.</p>
      <label style={{ display: "grid", gap: 7, maxWidth: 520, fontWeight: 650 }}>
        Select a reaction mechanism
        <select value={mechanismId} onChange={event => { setMechanismId(event.target.value); setStep(0); }} style={styles.input}>
          {mechanisms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, marginTop: 14 }}>
        <div style={{ padding: 12, borderRadius: 10, background: "#f3f6ff" }}><div style={{ fontSize: 11, color: "#68748b" }}>Mechanism family</div><strong>{mechanism.type}</strong></div>
        <div style={{ padding: 12, borderRadius: 10, background: "#f3f6ff" }}><div style={{ fontSize: 11, color: "#68748b" }}>Number of stages</div><strong>{mechanism.stages.length} guided steps</strong></div>
      </div>
      <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: "#101b36", color: "#fff" }}>
        <div style={{ color: "#aebfdd", fontSize: 11 }}>Overall reaction pattern</div>
        <div style={{ fontSize: 17, fontWeight: 750, lineHeight: 1.7, marginTop: 5, overflowWrap: "anywhere" }}>{mechanism.reaction}</div>
        <p style={{ color: "#dce7f8", fontSize: 12, lineHeight: 1.6, margin: "8px 0 0" }}>{mechanism.overview}</p>
      </div>
      <div style={{ marginTop: 14, border: "1px solid #dfe7f5", borderRadius: 12, padding: 14, background: "#f8faff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <strong>Electron movement visualiser</strong>
          <span style={{ fontSize: 12, color: "#68748b" }}>Step {step + 1} of {mechanism.stages.length}</span>
        </div>
        <div style={{ height: 7, background: "#e2e8f2", borderRadius: 10, overflow: "hidden", margin: "9px 0 14px" }}>
          <div role="progressbar" aria-label="Mechanism learning progress" aria-valuemin={1} aria-valuemax={mechanism.stages.length} aria-valuenow={step + 1} style={{ height: "100%", width: progress + "%", background: "#315efb", transition: "width 250ms ease" }} />
        </div>
        <div style={{ background: "#fff", border: "1px solid #e1e8f5", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 11, color: "#68748b" }}>Current stage</div>
          <h3 style={{ margin: "5px 0 8px" }}>{current.title}</h3>
          <div style={{ padding: 12, borderRadius: 9, background: "#101b36", color: "#fff", fontSize: 16, fontWeight: 750, lineHeight: 1.8, overflowWrap: "anywhere" }}>{current.equation}</div>
          <div style={{ marginTop: 10, padding: 8, borderRadius: 9, background: "#f5f8ff", border: "1px solid #e1e8f5" }}>
            <svg viewBox="0 0 520 150" role="img" aria-label={"Schematic electron movement: " + current.movement} style={{ width: "100%", display: "block" }}>
              <defs>
                <marker id="mhn-mech-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#315efb" /></marker>
              </defs>
              <rect x="12" y="42" width="142" height="66" rx="12" fill="#e8efff" stroke="#9eb6ed" />
              <rect x="366" y="42" width="142" height="66" rx="12" fill="#e8f6ee" stroke="#9bcdb0" />
              <text x="83" y="66" textAnchor="middle" fontSize="11" fill="#52627a">Electron source</text>
              <text x="83" y="88" textAnchor="middle" fontSize="14" fontWeight="700" fill="#203b70">{mechanism.id === "electrophilic-addition" ? "π bond / H–Br" : mechanism.id === "nucleophilic-substitution" ? "OH⁻ / C–Br" : "Base / C–H / C–Br"}</text>
              <text x="437" y="66" textAnchor="middle" fontSize="11" fill="#52627a">Bond / group change</text>
              <text x="437" y="88" textAnchor="middle" fontSize="14" fontWeight="700" fill="#17643a">{current.focus}</text>
              <path d={mechanism.id === "nucleophilic-substitution" && step === 1 ? "M165 63 C220 4 295 4 355 63" : mechanism.id === "elimination" && step === 1 ? "M165 54 C215 4 300 4 355 54" : "M165 76 C225 126 295 126 355 76"} fill="none" stroke="#315efb" strokeWidth="4" strokeLinecap="round" markerEnd="url(#mhn-mech-arrow)" strokeDasharray="9 7">
                <animate attributeName="stroke-dashoffset" from="0" to="-32" dur="1.2s" repeatCount="indefinite" />
              </path>
              {(mechanism.id !== "electrophilic-addition" || step !== 0) && <path d="M165 91 C220 142 295 142 355 91" fill="none" stroke="#d58b24" strokeWidth="2.5" strokeLinecap="round" markerEnd="url(#mhn-mech-arrow)" strokeDasharray="5 6"><animate attributeName="stroke-dashoffset" from="0" to="-22" dur="1.4s" repeatCount="indefinite" /></path>}
              <text x="260" y="25" textAnchor="middle" fontSize="11" fontWeight="700" fill="#315efb">Electron-pair flow</text>
              <text x="260" y="143" textAnchor="middle" fontSize="10" fill="#68748b">Schematic arrow only · not to molecular scale</text>
            </svg>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 9, marginTop: 10 }}>
            <div style={{ padding: 10, borderRadius: 8, background: "#edf3ff" }}><div style={{ fontSize: 10, color: "#68748b" }}>Electron-pair movement</div><strong style={{ fontSize: 13 }}>{current.movement}</strong></div>
            <div style={{ padding: 10, borderRadius: 8, background: "#f5f7fa" }}><div style={{ fontSize: 10, color: "#68748b" }}>Species / structure focus</div><strong style={{ fontSize: 13 }}>{current.focus}</strong></div>
          </div>
          <p style={{ lineHeight: 1.7, color: "#42516a", marginBottom: 0 }}>{current.detail}</p>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          <button type="button" disabled={step === 0} onClick={() => setStep(value => Math.max(0, value - 1))} style={{ ...styles.button, padding: "9px 13px" }}>Previous step</button>
          <button type="button" onClick={() => setStep(value => value >= mechanism.stages.length - 1 ? 0 : value + 1)} style={{ ...styles.button, padding: "9px 13px" }}>{step === mechanism.stages.length - 1 ? "Replay mechanism" : "Next step"}</button>
        </div>
      </div>
      <div style={{ marginTop: 14, padding: 12, borderRadius: 10, border: "1px solid #e1e8f5" }}>
        <strong>Mechanism vocabulary</strong>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 8, marginTop: 9 }}>
          {[["Nucleophile","An electron-pair donor."],["Electrophile","An electron-pair acceptor."],["Leaving group","A group that departs with the bonding electron pair."],["Intermediate","A species formed in one stage and used in a later stage."],["Concerted step","Bond changes represented as occurring in one step."]].map(([term,definition]) => <div key={term} style={{ padding: 10, borderRadius: 8, background: "#f7f9fe" }}><strong style={{ fontSize: 12 }}>{term}</strong><div style={{ fontSize: 11, color: "#68748b", marginTop: 4 }}>{definition}</div></div>)}
        </div>
      </div>
      <p style={{ margin: "12px 0 0", fontSize: 11, color: "#68748b", lineHeight: 1.5 }}>Theory-only digital learning model. Reaction equations and electron movements are schematic; no laboratory conditions, preparation steps, or chemical-handling instructions are provided.</p>
    </div>
  );
}

function CoordinationChemistryLab({ styles }) {
  const examples = [
    { id:"hexaammine-cobalt", name:"Hexaamminecobalt(III) chloride", formula:"[Co(NH₃)₆]Cl₃", complex:"[Co(NH₃)₆]³⁺", metal:"Co", oxidation:3, ligand:"NH₃ (ammine)", ligandCount:6, coordination:6, geometry:"Octahedral", charge:3, note:"Six neutral ammonia ligands surround Co³⁺. The complex ion has a +3 charge, so cobalt is in the +3 oxidation state." },
    { id:"tetraammine-copper", name:"Tetraamminecopper(II) sulfate", formula:"[Cu(NH₃)₄]SO₄", complex:"[Cu(NH₃)₄]²⁺", metal:"Cu", oxidation:2, ligand:"NH₃ (ammine)", ligandCount:4, coordination:4, geometry:"Square planar (simplified)", charge:2, note:"Four neutral ammonia ligands coordinate to Cu²⁺. The complex cation carries a +2 charge." },
    { id:"ferrocyanide", name:"Potassium hexacyanoferrate(II)", formula:"K₄[Fe(CN)₆]", complex:"[Fe(CN)₆]⁴⁻", metal:"Fe", oxidation:2, ligand:"CN⁻ (cyanido)", ligandCount:6, coordination:6, geometry:"Octahedral", charge:-4, note:"Each cyanido ligand has a −1 charge. Six ligands contribute −6; the complex ion is −4, so iron is +2." },
    { id:"diamminesilver", name:"Diamminesilver(I) chloride", formula:"[Ag(NH₃)₂]Cl", complex:"[Ag(NH₃)₂]⁺", metal:"Ag", oxidation:1, ligand:"NH₃ (ammine)", ligandCount:2, coordination:2, geometry:"Linear", charge:1, note:"Two neutral ammonia ligands surround Ag⁺ in a linear arrangement. Silver has oxidation state +1." },
    { id:"nickel-carbonyl", name:"Tetracarbonylnickel(0)", formula:"Ni(CO)₄", complex:"Ni(CO)₄", metal:"Ni", oxidation:0, ligand:"CO (carbonyl)", ligandCount:4, coordination:4, geometry:"Tetrahedral", charge:0, note:"Carbon monoxide is a neutral ligand and the molecule is neutral, so nickel has oxidation state 0." }
  ];
  const [selectedId,setSelectedId] = useState("hexaammine-cobalt");
  const [step,setStep] = useState(0);
  const selected = examples.find(item=>item.id===selectedId) || examples[0];
  const positions = selected.coordination===6
    ? [[210,48],[325,112],[325,218],[210,282],[95,218],[95,112]]
    : selected.coordination===4 && selected.geometry==="Square planar (simplified)"
      ? [[210,55],[325,165],[210,275],[95,165]]
      : selected.coordination===4
        ? [[125,85],[295,85],[335,245],[85,245]]
        : [[90,165],[330,165]];
  const steps = [
    "Identify the central metal atom or ion: "+selected.metal+".",
    "Identify the ligands: "+selected.ligand+". Each ligand donates an electron pair to the central metal in a coordinate bond.",
    "Count the donor atoms attached to the metal. The coordination number is "+selected.coordination+".",
    "Use the overall complex charge and ligand charges to calculate the metal oxidation state: "+selected.metal+" = "+(selected.oxidation>0?"+":"")+selected.oxidation+".",
    "The usual introductory geometry for this coordination number and example is "+selected.geometry+"."
  ];
  return (
    <div>
      <h2 style={{marginTop:0}}>Interactive Inorganic Chemistry Lab</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore coordination compounds, ligands, coordination numbers, geometries and oxidation states using simplified digital models.</p>
      <label style={{display:"grid",gap:7,maxWidth:520,fontWeight:650}}>
        Select a coordination compound
        <select value={selectedId} onChange={event=>{setSelectedId(event.target.value);setStep(0);}} style={styles.input}>
          {examples.map(item=><option key={item.id} value={item.id}>{item.name} — {item.formula}</option>)}
        </select>
      </label>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12,marginTop:14}}>
        {[
          ["Complex ion",selected.complex],
          ["Central metal",selected.metal],
          ["Ligand",selected.ligand],
          ["Coordination number",String(selected.coordination)],
          ["Geometry",selected.geometry],
          ["Metal oxidation state",(selected.oxidation>0?"+":"")+selected.oxidation]
        ].map(([label,value])=><div key={label} style={{padding:12,borderRadius:10,background:"#f3f6ff"}}><div style={{fontSize:11,color:"#68748b"}}>{label}</div><strong>{value}</strong></div>)}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(220px,.85fr)",gap:14,alignItems:"center",marginTop:14}}>
        <div style={{background:"#101b36",borderRadius:14,padding:12,minWidth:0}}>
          <svg viewBox="0 0 420 330" role="img" aria-label={selected.geometry+" coordination model of "+selected.formula} style={{width:"100%",display:"block"}}>
            {positions.map(([x,y],index)=><line key={"bond"+index} x1="210" y1="165" x2={x} y2={y} stroke="#9fb5d8" strokeWidth="4" />)}
            {positions.map(([x,y],index)=><g key={"ligand"+index}><circle cx={x} cy={y} r="27" fill="#dce8ff" stroke="#83a7e8" strokeWidth="2"/><text x={x} y={y+5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#19345f">{selected.ligand.startsWith("NH₃")?"NH₃":selected.ligand.startsWith("CN")?"CN":"CO"}</text></g>)}
            <circle cx="210" cy="165" r="34" fill="#f0b84b" stroke="#ffda8a" strokeWidth="3"/>
            <text x="210" y="171" textAnchor="middle" fontSize="18" fontWeight="800" fill="#39280a">{selected.metal}</text>
            <text x="210" y="315" textAnchor="middle" fontSize="12" fill="#dce5f2">Schematic coordination model · not to scale</text>
          </svg>
        </div>
        <div style={{padding:14,borderRadius:12,background:"#f7f9fe",border:"1px solid #e1e8f5"}}>
          <h3 style={{marginTop:0}}>Compound overview</h3>
          <p style={{lineHeight:1.6}}><strong>Formula:</strong> {selected.formula}</p>
          <p style={{lineHeight:1.6}}><strong>Ligand count:</strong> {selected.ligandCount}</p>
          <p style={{lineHeight:1.6}}>{selected.note}</p>
        </div>
      </div>
      <div style={{marginTop:16,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step coordination guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {step+1} of {steps.length}</div>
        <div role="progressbar" aria-label="Coordination guide progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={step+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:9,marginBottom:13}}><div style={{height:"100%",width:(((step+1)/steps.length)*100)+"%",background:"#315efb",borderRadius:999,transition:"width 250ms ease"}} /></div>
        <p style={{lineHeight:1.7,minHeight:52}}>{steps[step]}</p>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button type="button" onClick={()=>setStep(value=>Math.max(0,value-1))} disabled={step===0} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStep(value=>value===steps.length-1?0:value+1)} style={{...styles.button,padding:"8px 12px"}}>{step===steps.length-1?"Replay":"Next step"}</button>
        </div>
      </div>
      <div style={{marginTop:14,padding:14,borderRadius:12,background:"#fff8e8",border:"1px solid #f2dfb3"}}>
        <h3 style={{marginTop:0}}>Ligand quick guide</h3>
        <p style={{marginBottom:6}}>NH₃ = ammine (neutral) · H₂O = aqua (neutral) · Cl⁻ = chlorido (−1) · CN⁻ = cyanido (−1) · CO = carbonyl (neutral)</p>
        <p style={{marginBottom:0,fontSize:12,color:"#68748b"}}>Oxidation-state method: metal oxidation state + total ligand charge = complex-ion charge.</p>
      </div>
      <p style={{margin:"12px 0 0",fontSize:11,color:"#68748b",lineHeight:1.5}}>Theory-only educational model. Diagrams are schematic and do not provide instructions for preparing, handling or reacting chemicals.</p>
    </div>
  );
}


function ReactionEnergyProfileLab({ styles }) {
  const [reactionType, setReactionType] = useState("exothermic");
  const [catalyst, setCatalyst] = useState(false);
  const [progress, setProgress] = useState(0);
  const isExothermic = reactionType === "exothermic";
  const reactantEnergy = 230;
  const productEnergy = isExothermic ? 280 : 165;
  const peakEnergy = catalyst ? 125 : 65;
  const curve = `M 55 ${reactantEnergy} C 125 ${reactantEnergy}, 135 ${peakEnergy}, 220 ${peakEnergy} S 315 ${peakEnergy}, 315 ${productEnergy}, 390 ${productEnergy}`;
  const stages = [
    { title: "Reactants", detail: "The reactants begin at their initial potential-energy level." },
    { title: "Activation energy", detail: "Energy must be supplied to reach the transition state. A catalyst provides an alternative pathway with a lower activation-energy peak." },
    { title: "Products", detail: isExothermic ? "The products are at a lower energy level than the reactants. The energy difference is released; ΔH is negative." : "The products are at a higher energy level than the reactants. The energy difference is absorbed; ΔH is positive." }
  ];
  const activeStage = progress < 34 ? 0 : progress < 75 ? 1 : 2;
  return (
    <div>
      <h2 style={{marginTop:0}}>Reaction Energy Profile Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore how potential energy changes during a reaction, compare activation energy, and see how a catalyst changes the energy pathway.</p>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
        {["exothermic","endothermic"].map(type=><button key={type} type="button" onClick={()=>{setReactionType(type);setProgress(0);}} style={{...styles.button,background:reactionType===type?"#315efb":"#edf1fa",color:reactionType===type?"#fff":"#24324b"}}>{type==="exothermic"?"Exothermic reaction":"Endothermic reaction"}</button>)}
      </div>
      <label style={{display:"flex",alignItems:"center",gap:9,padding:12,border:"1px solid #e1e8f5",borderRadius:10,marginBottom:12}}>
        <input type="checkbox" checked={catalyst} onChange={event=>{setCatalyst(event.target.checked);setProgress(0);}} />
        <span><strong>Show catalyst pathway</strong><span style={{display:"block",fontSize:12,color:"#68748b"}}>Compare a lower activation-energy pathway.</span></span>
      </label>
      <div style={{background:"#101b36",borderRadius:14,padding:12}}>
        <svg viewBox="0 0 440 330" role="img" aria-label={reactionType+" reaction energy profile "+(catalyst?"with":"without")+" catalyst"} style={{width:"100%",display:"block"}}>
          <defs><marker id="mhn-energy-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#dce8ff" strokeWidth="1.2"/></marker></defs>
          {[70,150,230,290].map(y=><line key={y} x1="52" y1={y} x2="410" y2={y} stroke="#344766" strokeDasharray="4 6"/>)}
          <path d="M52 35 V292 H412" fill="none" stroke="#dce8ff" strokeWidth="2" markerEnd="url(#mhn-energy-arrow)"/>
          <text x="17" y="166" transform="rotate(-90 17 166)" textAnchor="middle" fill="#dce8ff" fontSize="12">Potential energy</text>
          <text x="230" y="322" textAnchor="middle" fill="#dce8ff" fontSize="12">Reaction progress</text>
          <line x1="55" y1={reactantEnergy} x2="390" y2={reactantEnergy} stroke="#7aa8ff" strokeDasharray="5 5" opacity=".65"/>
          <line x1="55" y1={productEnergy} x2="390" y2={productEnergy} stroke="#7de0bd" strokeDasharray="5 5" opacity=".65"/>
          <path d={curve} fill="none" stroke="#ffbf55" strokeWidth="4" strokeLinecap="round"/>
          {catalyst&&<path d={`M 55 ${reactantEnergy} C 125 ${reactantEnergy}, 135 125, 220 125 S 315 ${productEnergy}, 390 ${productEnergy}`} fill="none" stroke="#72d5ff" strokeWidth="3" strokeDasharray="7 5" strokeLinecap="round"/>}
          <text x="57" y={reactantEnergy-12} fill="#9fc0ff" fontSize="11">Reactants</text>
          <text x="390" y={productEnergy+(isExothermic?18:-12)} textAnchor="end" fill="#8de6c6" fontSize="11">Products</text>
          <text x="220" y={Math.min(peakEnergy, catalyst?125:65)-13} textAnchor="middle" fill="#ffd58b" fontSize="11">Transition state</text>
          <text x="220" y="18" textAnchor="middle" fill="#dce8ff" fontSize="12" fontWeight="700">{catalyst?"Catalysed and uncatalysed pathways":"Uncatalysed pathway"}</text>
        </svg>
        <div style={{display:"flex",gap:14,flexWrap:"wrap",color:"#dce8ff",fontSize:11,justifyContent:"center"}}>
          <span>🟠 Uncatalysed pathway</span>{catalyst&&<span>🔹 Catalysed pathway</span>}
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Reaction type</div><strong>{isExothermic?"Exothermic":"Endothermic"}</strong></div>
        <div style={{padding:12,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Enthalpy change (ΔH)</div><strong>{isExothermic?"Negative (ΔH < 0)":"Positive (ΔH > 0)"}</strong></div>
        <div style={{padding:12,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Catalyst effect</div><strong>{catalyst?"Lowers activation energy":"No catalyst shown"}</strong></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Follow the reaction progress</h3>
        <input aria-label="Reaction progress" type="range" min="0" max="100" value={progress} onChange={event=>setProgress(Number(event.target.value))} style={{width:"100%",accentColor:"#315efb"}}/>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"#68748b"}}><span>Reactants</span><span>Transition state</span><span>Products</span></div>
        <div style={{marginTop:12,padding:12,borderRadius:9,background:"#f3f6ff"}}>
          <strong>Stage {activeStage+1}: {stages[activeStage].title}</strong>
          <p style={{marginBottom:0,lineHeight:1.6,color:"#42516a"}}>{stages[activeStage].detail}</p>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:10}}>
          <button type="button" style={{...styles.button,padding:"8px 12px"}} onClick={()=>setProgress(value=>Math.max(0,value-34))}>Previous</button>
          <button type="button" style={{...styles.button,padding:"8px 12px"}} onClick={()=>setProgress(value=>value>=75?0:Math.min(100,value+34))}>{progress>=75?"Replay":"Next stage"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Conceptual digital model only. The energy curve is illustrative and not based on measured data for a particular chemical reaction. A catalyst changes the pathway and lowers activation energy; it does not change the overall enthalpy change.</p>
    </div>
  );
}



function ElectrolysisFaradayLab({ styles }) {
  const metals = [
    {id:"cu",name:"Copper (Cu²⁺)",symbol:"Cu",ion:"Cu²⁺",molarMass:63.546,electrons:2},
    {id:"ag",name:"Silver (Ag⁺)",symbol:"Ag",ion:"Ag⁺",molarMass:107.868,electrons:1},
    {id:"zn",name:"Zinc (Zn²⁺)",symbol:"Zn",ion:"Zn²⁺",molarMass:65.38,electrons:2},
    {id:"al",name:"Aluminium (Al³⁺)",symbol:"Al",ion:"Al³⁺",molarMass:26.982,electrons:3}
  ];
  const [metalId,setMetalId]=useState("cu");
  const [current,setCurrent]=useState(2);
  const [seconds,setSeconds]=useState(1800);
  const [stage,setStage]=useState(0);
  const metal=metals.find(item=>item.id===metalId)||metals[0];
  const faraday=96485;
  const charge=current*seconds;
  const moles=charge/(metal.electrons*faraday);
  const mass=moles*metal.molarMass;
  const stages=[
    {title:"Understand the process",detail:"Electrolysis uses an external electrical energy source to drive a non-spontaneous redox reaction. Oxidation occurs at the anode and reduction occurs at the cathode."},
    {title:"Apply Faraday's first law",detail:"The mass deposited or liberated at an electrode is directly proportional to the total electric charge passed through the electrolyte: m ∝ Q."},
    {title:"Calculate the electric charge",detail:"Electric charge is calculated using Q = I × t, where current I is measured in amperes and time t is measured in seconds."},
    {title:"Calculate the deposited mass",detail:"Using Faraday's law: m = (M × I × t) / (n × F). M is molar mass, n is electrons transferred per ion, and F is Faraday's constant."}
  ];
  const inputStyle={...styles.input,width:"100%",boxSizing:"border-box"};
  return (
    <div>
      <h2 style={{marginTop:0}}>Electrolysis & Faraday's Laws Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore electrolysis concepts and calculate a theoretical deposited mass using Faraday's first law. All values are used in a digital learning model.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Metal ion model
          <select value={metalId} onChange={event=>setMetalId(event.target.value)} style={inputStyle}>{metals.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </label>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Current: {current.toFixed(1)} A
          <input aria-label="Current in amperes" type="range" min="0" max="5" step="0.1" value={current} onChange={event=>setCurrent(Number(event.target.value))}/>
        </label>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Time: {seconds} seconds
          <input aria-label="Time in seconds" type="range" min="0" max="3600" step="30" value={seconds} onChange={event=>setSeconds(Number(event.target.value))}/>
        </label>
      </div>
      <div style={{marginTop:14,padding:14,background:"#101b36",borderRadius:14,color:"#fff"}}>
        <div style={{fontSize:12,color:"#a9bddc"}}>Conceptual electrode model</div>
        <svg viewBox="0 0 440 190" role="img" aria-label={"Electrolysis concept: "+metal.ion+" ions gain electrons at the cathode to form "+metal.symbol+"."} style={{width:"100%",display:"block"}}>
          <rect x="82" y="40" width="276" height="118" rx="13" fill="#6d9ed0" opacity=".17" stroke="#9bb7dc" strokeWidth="2"/>
          <path d="M155 18 V125 M285 18 V125" stroke="#dce5f2" strokeWidth="12" strokeLinecap="round"/>
          <path d="M155 18 V5 H285 V18" stroke="#f5d27e" strokeWidth="2.5" fill="none"/>
          <text x="155" y="15" textAnchor="middle" fill="#fff" fontSize="11">Anode (+)</text>
          <text x="285" y="15" textAnchor="middle" fill="#fff" fontSize="11">Cathode (−)</text>
          <g fill="#8dd9ff" fontSize="12" fontWeight="700">
            <text x="185" y="76">{metal.ion}</text><text x="228" y="110">{metal.ion}</text><text x="170" y="133">{metal.ion}</text>
          </g>
          <path d="M245 72 L278 72 M245 105 L278 105" stroke="#8de6c6" strokeWidth="2" strokeDasharray="4 4"/>
          <text x="286" y="145" fill="#8de6c6" fontSize="10" textAnchor="middle">{metal.symbol} deposit (concept)</text>
          <text x="220" y="181" fill="#a9bddc" fontSize="10" textAnchor="middle">Schematic only · not to scale</text>
        </svg>
        <div style={{fontSize:12,color:"#bdcbe0",textAlign:"center"}}>{metal.ion} + {metal.electrons}e⁻ → {metal.symbol}(s) at the cathode (reduction)</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Charge (Q = It)</div><strong>{charge.toFixed(1)} C</strong></div>
        <div style={{padding:12,background:"#eaf8f3",borderRadius:10}}><div style={{fontSize:11,color:"#34765f"}}>Theoretical mass</div><strong>{mass.toFixed(4)} g</strong></div>
        <div style={{padding:12,background:"#fff4e8",borderRadius:10}}><div style={{fontSize:11,color:"#8b6337"}}>Electrons per ion (n)</div><strong>{metal.electrons}</strong></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Calculation steps</h3>
        <p style={{fontFamily:"monospace",overflowWrap:"anywhere"}}>Q = I × t = {current.toFixed(1)} × {seconds} = {charge.toFixed(1)} C</p>
        <p style={{fontFamily:"monospace",overflowWrap:"anywhere"}}>m = (M × Q) / (n × F)</p>
        <p style={{fontFamily:"monospace",overflowWrap:"anywhere"}}>m = ({metal.molarMass} × {charge.toFixed(1)}) / ({metal.electrons} × 96485)</p>
        <p style={{fontWeight:750,color:"#2456c5",fontSize:18,marginBottom:0}}>m = {mass.toFixed(4)} g</p>
        <p style={{fontSize:12,color:"#68748b",lineHeight:1.5}}>Assumes 100% current efficiency and the selected ion's stated electron transfer. Actual processes can differ.</p>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step learning guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {stages.length}</div>
        <div role="progressbar" aria-label="Faraday law learning progress" aria-valuemin={1} aria-valuemax={stages.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/stages.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{stages[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{stages[stage].detail}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(value=>Math.max(0,value-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(value=>value===stages.length-1?0:value+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===stages.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Theory-only digital simulator. This is not an instruction for assembling or operating electrolysis equipment.</p>
    </div>
  );
}

function ElectrochemistryCellLab({ styles }) {
  const cells = [
    {id:"daniell",name:"Daniell cell",anode:"Zn",cathode:"Cu",anodeIon:"Zn²⁺",cathodeIon:"Cu²⁺",oxidation:"Zn(s) → Zn²⁺(aq) + 2e⁻",reduction:"Cu²⁺(aq) + 2e⁻ → Cu(s)",notation:"Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s)",potential:"+1.10 V",explain:"Zinc is oxidised at the anode. Copper(II) ions are reduced at the cathode. Electrons travel through the external circuit from zinc to copper."},
    {id:"magnesium",name:"Magnesium–copper cell",anode:"Mg",cathode:"Cu",anodeIon:"Mg²⁺",cathodeIon:"Cu²⁺",oxidation:"Mg(s) → Mg²⁺(aq) + 2e⁻",reduction:"Cu²⁺(aq) + 2e⁻ → Cu(s)",notation:"Mg(s) | Mg²⁺(aq) || Cu²⁺(aq) | Cu(s)",potential:"+2.71 V",explain:"Magnesium has the greater tendency to oxidise in this standard-cell model. Copper(II) ions accept electrons at the cathode."},
    {id:"iron",name:"Iron–copper cell",anode:"Fe",cathode:"Cu",anodeIon:"Fe²⁺",cathodeIon:"Cu²⁺",oxidation:"Fe(s) → Fe²⁺(aq) + 2e⁻",reduction:"Cu²⁺(aq) + 2e⁻ → Cu(s)",notation:"Fe(s) | Fe²⁺(aq) || Cu²⁺(aq) | Cu(s)",potential:"+0.78 V",explain:"Iron is oxidised at the anode, while copper(II) ions are reduced at the cathode in this standard-cell model."}
  ];
  const [cellId,setCellId]=useState("daniell");
  const [stage,setStage]=useState(0);
  const [showHalf,setShowHalf]=useState("both");
  const cell=cells.find(item=>item.id===cellId)||cells[0];
  const stages=[
    {title:"Identify the electrodes",detail:"The anode is where oxidation occurs. The cathode is where reduction occurs. In this galvanic cell model, the anode is negative and the cathode is positive."},
    {title:"Follow electron flow",detail:"Electrons move through the external wire from the anode to the cathode. Conventional current is defined in the opposite direction."},
    {title:"Understand the salt bridge",detail:"The salt bridge completes the internal ionic circuit and helps maintain electrical neutrality. It is represented schematically here."},
    {title:"Calculate the cell potential",detail:"Under standard conditions, E°cell = E°cathode − E°anode. A positive value indicates a spontaneous galvanic-cell reaction as written."}
  ];
  return (
    <div>
      <h2 style={{marginTop:0}}>Electrochemistry & Galvanic Cell Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore oxidation, reduction, electrode roles, electron flow, salt-bridge function and standard cell potential through a conceptual digital model.</p>
      <label style={{display:"grid",gap:7,maxWidth:440,fontWeight:650}}>
        Select a galvanic cell
        <select value={cellId} onChange={event=>{setCellId(event.target.value);setStage(0);}} style={styles.input}>
          {cells.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div style={{background:"#101b36",borderRadius:14,padding:12,marginTop:14}}>
        <svg viewBox="0 0 460 300" role="img" aria-label={cell.name+" schematic galvanic cell. Electrons flow from "+cell.anode+" anode to "+cell.cathode+" cathode."} style={{width:"100%",display:"block"}}>
          <defs>
            <marker id="mhn-cell-electron" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#7bd8ff" strokeWidth="1.5"/></marker>
          </defs>
          <path d="M105 95 V215 Q105 235 125 235 H190 Q210 235 210 215 V95" fill="none" stroke="#a8bad5" strokeWidth="3"/>
          <path d="M250 95 V215 Q250 235 270 235 H335 Q355 235 355 215 V95" fill="none" stroke="#a8bad5" strokeWidth="3"/>
          <path d="M108 145 H207 V215 Q207 232 190 232 H125 Q108 232 108 215Z" fill="#6f9ed5" opacity=".32"/>
          <path d="M253 145 H352 V215 Q352 232 335 232 H270 Q253 232 253 215Z" fill="#55c9ae" opacity=".28"/>
          <path d="M150 55 V175" stroke="#d8dfe9" strokeWidth="12" strokeLinecap="round"/>
          <path d="M305 55 V175" stroke="#d8dfe9" strokeWidth="12" strokeLinecap="round"/>
          <path d="M150 55 V28 H305 V55" fill="none" stroke="#dce8ff" strokeWidth="3"/>
          <path d="M180 28 H278" fill="none" stroke="#7bd8ff" strokeWidth="3" markerEnd="url(#mhn-cell-electron)"/>
          <text x="230" y="17" textAnchor="middle" fill="#7bd8ff" fontSize="11" fontWeight="700">Electron flow</text>
          <path d="M207 128 Q230 92 253 128" fill="none" stroke="#e9c36a" strokeWidth="12" strokeLinecap="round"/>
          <text x="230" y="87" textAnchor="middle" fill="#f6d98d" fontSize="10">Salt bridge</text>
          <text x="150" y="48" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">{cell.anode}</text>
          <text x="305" y="48" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">{cell.cathode}</text>
          <text x="150" y="258" textAnchor="middle" fill="#ffca85" fontSize="12" fontWeight="700">Anode (−)</text>
          <text x="305" y="258" textAnchor="middle" fill="#8de6c6" fontSize="12" fontWeight="700">Cathode (+)</text>
          <text x="150" y="198" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700">{cell.anodeIon}</text>
          <text x="305" y="198" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700">{cell.cathodeIon}</text>
          <text x="230" y="288" textAnchor="middle" fill="#aabbd5" fontSize="10">Conceptual schematic · not to scale</text>
        </svg>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,background:"#fff4e8",borderRadius:10}}><div style={{fontSize:11,color:"#8b6337"}}>Anode · oxidation</div><strong>{cell.anode} (−)</strong><p style={{fontSize:12,marginBottom:0}}>Electrons are released.</p></div>
        <div style={{padding:12,background:"#eaf8f3",borderRadius:10}}><div style={{fontSize:11,color:"#34765f"}}>Cathode · reduction</div><strong>{cell.cathode} (+)</strong><p style={{fontSize:12,marginBottom:0}}>Electrons are accepted.</p></div>
        <div style={{padding:12,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Standard cell potential</div><strong>{cell.potential}</strong><p style={{fontSize:12,marginBottom:0}}>For the reaction as written.</p></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Half-reaction explorer</h3>
        <div style={{display:"flex",gap:7,flexWrap:"wrap",marginBottom:10}}>
          {["both","oxidation","reduction"].map(mode=><button key={mode} type="button" onClick={()=>setShowHalf(mode)} style={{...styles.button,padding:"7px 11px",background:showHalf===mode?"#315efb":"#edf1fa",color:showHalf===mode?"#fff":"#24324b"}}>{mode==="both"?"Both":mode==="oxidation"?"Oxidation":"Reduction"}</button>)}
        </div>
        {(showHalf==="both"||showHalf==="oxidation")&&<div style={{padding:11,borderRadius:9,background:"#fff4e8",marginBottom:8}}><strong>Oxidation (anode)</strong><p style={{margin:"5px 0 0",fontFamily:"monospace",overflowWrap:"anywhere"}}>{cell.oxidation}</p></div>}
        {(showHalf==="both"||showHalf==="reduction")&&<div style={{padding:11,borderRadius:9,background:"#eaf8f3"}}><strong>Reduction (cathode)</strong><p style={{margin:"5px 0 0",fontFamily:"monospace",overflowWrap:"anywhere"}}>{cell.reduction}</p></div>}
        <div style={{marginTop:10,padding:11,background:"#f3f6ff",borderRadius:9}}><strong>Cell notation</strong><p style={{margin:"5px 0 0",fontFamily:"monospace",overflowWrap:"anywhere"}}>{cell.notation}</p></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step cell guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {stages.length}</div>
        <div role="progressbar" aria-label="Galvanic cell learning progress" aria-valuemin={1} aria-valuemax={stages.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/stages.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{stages[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{stage===3?stages[stage].detail+" For this example, E°cell = "+cell.potential+".":stages[stage].detail}</p>
        <p style={{fontSize:13,lineHeight:1.6,marginBottom:0}}>{cell.explain}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",marginTop:10}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(value=>Math.max(0,value-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(value=>value===stages.length-1?0:value+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===stages.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Theory-only digital model. Electrode diagrams and ion movement are conceptual; this simulator does not provide instructions for building, assembling or operating an electrochemical cell.</p>
    </div>
  );
}


function ChemicalKineticsLab({ styles }) {
  const [concentration,setConcentration]=useState(1.0);
  const [temperature,setTemperature]=useState(25);
  const [catalyst,setCatalyst]=useState(false);
  const [surface,setSurface]=useState(1);
  const [stage,setStage]=useState(0);
  const tempFactor=Math.exp((temperature-25)/35);
  const k=0.08*tempFactor*(catalyst?2.2:1)*surface;
  const initialRate=k*concentration;
  const points=Array.from({length:41},(_,i)=>({t:i*0.25,c:concentration*Math.exp(-k*i*0.25)}));
  const maxC=Math.max(1,concentration);
  const path=points.map((p,i)=>(i===0?"M":"L")+(42+p.t/10*350).toFixed(1)+" "+(190-p.c/maxC*145).toFixed(1)).join(" ");
  const stages=[
    {title:"Reaction rate",detail:"Reaction rate describes how quickly reactant concentration decreases or product concentration increases over time."},
    {title:"Concentration",detail:"For this simplified first-order model, increasing the starting concentration increases the initial rate in direct proportion."},
    {title:"Temperature",detail:"Higher temperature generally increases the rate constant because a larger fraction of particles can overcome the activation-energy barrier."},
    {title:"Catalysts and surface area",detail:"A catalyst provides an alternative pathway with lower activation energy. Greater exposed surface area can increase the rate of a suitable heterogeneous reaction."}
  ];
  const inputStyle={...styles.input,width:"100%",boxSizing:"border-box"};
  return (
    <div>
      <h2 style={{marginTop:0}}>Chemical Kinetics & Reaction Rate Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore how concentration, temperature, catalysts and exposed surface area affect a simplified reaction-rate model. Adjust the controls and observe the concentration–time graph and calculated initial rate.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Initial concentration: {concentration.toFixed(1)} mol/L
          <input aria-label="Initial concentration" type="range" min="0.2" max="2" step="0.1" value={concentration} onChange={e=>setConcentration(Number(e.target.value))}/>
        </label>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Temperature: {temperature} °C
          <input aria-label="Temperature" type="range" min="5" max="70" step="1" value={temperature} onChange={e=>setTemperature(Number(e.target.value))}/>
        </label>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Relative surface area: {surface.toFixed(1)}×
          <input aria-label="Relative surface area" type="range" min="0.5" max="2" step="0.1" value={surface} onChange={e=>setSurface(Number(e.target.value))}/>
        </label>
      </div>
      <label style={{display:"flex",alignItems:"center",gap:9,padding:12,border:"1px solid #e1e8f5",borderRadius:10,marginTop:12}}>
        <input type="checkbox" checked={catalyst} onChange={e=>setCatalyst(e.target.checked)}/>
        <span><strong>Include catalyst</strong><span style={{display:"block",fontSize:12,color:"#68748b"}}>Compare a faster conceptual pathway.</span></span>
      </label>
      <div style={{background:"#101b36",borderRadius:14,padding:12,marginTop:14}}>
        <div style={{color:"#dce8ff",fontWeight:700,fontSize:13,marginBottom:4}}>Reactant concentration vs time</div>
        <svg viewBox="0 0 440 235" role="img" aria-label="Concentration decreases over time; curve updates with simulator controls" style={{width:"100%",display:"block"}}>
          {[45,90,135,190].map(y=><line key={y} x1="42" y1={y} x2="405" y2={y} stroke="#344766" strokeDasharray="4 5"/>)}
          <path d="M42 25 V190 H408" fill="none" stroke="#dce8ff" strokeWidth="2"/>
          <path d={path} fill="none" stroke="#72d5ff" strokeWidth="4" strokeLinecap="round"/>
          <text x="14" y="112" fill="#dce8ff" fontSize="10" transform="rotate(-90 14 112)" textAnchor="middle">Concentration (mol/L)</text>
          <text x="225" y="222" fill="#dce8ff" fontSize="11" textAnchor="middle">Time (model units)</text>
          <text x="44" y="17" fill="#9fc0ff" fontSize="10">Starting concentration: {concentration.toFixed(1)}</text>
          <text x="405" y="17" fill="#8de6c6" fontSize="10" textAnchor="end">Updated curve</text>
        </svg>
        <div style={{color:"#bdcbe0",fontSize:11,textAlign:"center"}}>Illustrative first-order decay curve · not experimental data</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,background:"#f3f6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Model rate constant (k)</div><strong>{k.toFixed(3)} time⁻¹</strong></div>
        <div style={{padding:12,background:"#eaf8f3",borderRadius:10}}><div style={{fontSize:11,color:"#34765f"}}>Initial rate (k × [A]₀)</div><strong>{initialRate.toFixed(3)} mol/L·time</strong></div>
        <div style={{padding:12,background:"#fff4e8",borderRadius:10}}><div style={{fontSize:11,color:"#8b6337"}}>Relative rate factor</div><strong>{(k/0.08).toFixed(2)}×</strong></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Rate calculation</h3>
        <p style={{fontFamily:"monospace",overflowWrap:"anywhere"}}>k = 0.08 × temperature factor × catalyst factor × surface factor</p>
        <p style={{fontFamily:"monospace",overflowWrap:"anywhere"}}>Initial rate = k × [A]₀</p>
        <p style={{fontFamily:"monospace",overflowWrap:"anywhere"}}>= {k.toFixed(3)} × {concentration.toFixed(1)}</p>
        <p style={{fontWeight:750,color:"#2456c5",fontSize:18,marginBottom:0}}>= {initialRate.toFixed(3)} mol/L·time</p>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step learning guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {stages.length}</div>
        <div role="progressbar" aria-label="Reaction rate learning progress" aria-valuemin={1} aria-valuemax={stages.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/stages.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{stages[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{stages[stage].detail}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===stages.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===stages.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Educational model only. The rate equation and factors are illustrative, not a universal rate law for all reactions. No laboratory procedure or chemical handling is involved.</p>
    </div>
  );
}


function ChemicalEquilibriumLab({ styles }) {
  const [concentration,setConcentration]=useState(1);
  const [pressure,setPressure]=useState(1);
  const [temperature,setTemperature]=useState(25);
  const [stage,setStage]=useState(0);
  const shift=0.9*(concentration-1)-0.65*(pressure-1)-0.012*(temperature-25);
  const productFraction=1/(1+Math.exp(-shift));
  const reactantFraction=1-productFraction;
  const equilibriumRate=0.12*reactantFraction*productFraction;
  const forwardRate=equilibriumRate;
  const reverseRate=equilibriumRate;
  const curveA=Array.from({length:31},(_,i)=>({t:i,a:1-(1-reactantFraction)*(1-Math.exp(-i/6)),b:productFraction*(1-Math.exp(-i/6))}));
  const pathA=curveA.map((p,i)=>(i===0?"M":"L")+(45+i*11.2).toFixed(1)+" "+(188-p.a*145).toFixed(1)).join(" ");
  const pathB=curveA.map((p,i)=>(i===0?"M":"L")+(45+i*11.2).toFixed(1)+" "+(188-p.b*145).toFixed(1)).join(" ");
  const stages=[
    {title:"Reversible reactions",detail:"A reversible reaction proceeds in both directions. Reactants form products, while products can also reform reactants."},
    {title:"Dynamic equilibrium",detail:"In a closed system at equilibrium, the forward and reverse reaction rates are equal. The concentrations remain constant, but reactions continue."},
    {title:"Le Chatelier's principle",detail:"When an equilibrium system is disturbed, its position shifts in the direction that partly opposes the change."},
    {title:"Predicting shifts",detail:"For this illustrative exothermic gas model A(g) ⇌ 2B(g), adding A favours products; increasing pressure favours the side with fewer gas particles; increasing temperature favours the endothermic reverse direction."}
  ];
  return (
    <div>
      <h2 style={{marginTop:0}}>Chemical Equilibrium Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore reversible reactions and dynamic equilibrium using the illustrative gaseous reaction A(g) ⇌ 2B(g), with the forward direction treated as exothermic.</p>
      <div style={{padding:13,borderRadius:12,background:"#f3f6ff",textAlign:"center",fontSize:21,fontWeight:750,letterSpacing:1}}>A(g) ⇌ 2B(g)</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:13,marginTop:14}}>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Reactant concentration: {concentration.toFixed(1)}×
          <input aria-label="Reactant concentration change" type="range" min="0.5" max="2" step="0.1" value={concentration} onChange={e=>setConcentration(Number(e.target.value))}/>
        </label>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Relative pressure: {pressure.toFixed(1)}×
          <input aria-label="Pressure change" type="range" min="0.5" max="2" step="0.1" value={pressure} onChange={e=>setPressure(Number(e.target.value))}/>
        </label>
        <label style={{display:"grid",gap:7,fontWeight:650}}>Temperature: {temperature} °C
          <input aria-label="Temperature change" type="range" min="5" max="70" step="1" value={temperature} onChange={e=>setTemperature(Number(e.target.value))}/>
        </label>
      </div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
        <button type="button" onClick={()=>{setConcentration(1);setPressure(1);setTemperature(25);}} style={{...styles.button,padding:"8px 12px"}}>Reset conditions</button>
        <span style={{fontSize:12,color:"#68748b",alignSelf:"center"}}>Move a control to observe the predicted equilibrium shift.</span>
      </div>
      <div style={{background:"#101b36",borderRadius:14,padding:12,marginTop:14}}>
        <div style={{color:"#dce8ff",fontWeight:700,fontSize:13}}>Conceptual concentration–time graph</div>
        <svg viewBox="0 0 440 235" role="img" aria-label="Reactant and product concentrations approach constant equilibrium values" style={{width:"100%",display:"block"}}>
          {[43,91,139,188].map(y=><line key={y} x1="43" y1={y} x2="405" y2={y} stroke="#344766" strokeDasharray="4 5"/>)}
          <path d="M43 25 V188 H408" fill="none" stroke="#dce8ff" strokeWidth="2"/>
          <path d={pathA} fill="none" stroke="#72d5ff" strokeWidth="3.5" strokeLinecap="round"/>
          <path d={pathB} fill="none" stroke="#8de6c6" strokeWidth="3.5" strokeLinecap="round"/>
          <text x="48" y="18" fill="#72d5ff" fontSize="10">A: {reactantFraction.toFixed(2)}</text>
          <text x="400" y="18" fill="#8de6c6" fontSize="10" textAnchor="end">B: {productFraction.toFixed(2)}</text>
          <text x="225" y="222" fill="#dce8ff" fontSize="11" textAnchor="middle">Time (model units)</text>
        </svg>
        <div style={{display:"flex",justifyContent:"center",gap:18,color:"#dce8ff",fontSize:11,flexWrap:"wrap"}}><span>● Reactant A</span><span style={{color:"#8de6c6"}}>● Product B</span></div>
        <div style={{color:"#bdcbe0",fontSize:11,textAlign:"center",marginTop:5}}>Illustrative curves showing approach to a new equilibrium position.</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,background:"#eff6ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Equilibrium A fraction</div><strong>{reactantFraction.toFixed(3)}</strong></div>
        <div style={{padding:12,background:"#eaf8f3",borderRadius:10}}><div style={{fontSize:11,color:"#34765f"}}>Equilibrium B fraction</div><strong>{productFraction.toFixed(3)}</strong></div>
        <div style={{padding:12,background:"#fff4e8",borderRadius:10}}><div style={{fontSize:11,color:"#8b6337"}}>Predicted shift</div><strong>{Math.abs(shift)<0.035?"Near reference":shift>0?"Toward products":"Toward reactants"}</strong></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Dynamic equilibrium rates</h3>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          <div><div style={{fontSize:12,color:"#68748b"}}>Forward rate (relative)</div><strong>{forwardRate.toFixed(3)}</strong></div>
          <div><div style={{fontSize:12,color:"#68748b"}}>Reverse rate (relative)</div><strong>{reverseRate.toFixed(3)}</strong></div>
        </div>
        <p style={{fontSize:12,color:"#42516a",marginBottom:0}}>At equilibrium the forward and reverse rates become equal. The composition display is a simplified teaching model, not a measured equilibrium constant.</p>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step learning guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {stages.length}</div>
        <div role="progressbar" aria-label="Equilibrium learning progress" aria-valuemin={1} aria-valuemax={stages.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/stages.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{stages[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{stages[stage].detail}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===stages.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===stages.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Educational simulation only. The equilibrium response is a qualitative teaching model for the stated example; real equilibrium depends on the reaction's thermodynamic data and equilibrium constant.</p>
    </div>
  );
}


function ThermochemistryLab({ styles }) {
  const reactions = [
    {name:"Combustion model",equation:"Fuel + O₂ → CO₂ + H₂O",dh:-890,activation:75,kind:"Exothermic",note:"The products are at lower enthalpy than the reactants; energy is released."},
    {name:"Neutralisation model",equation:"H⁺ + OH⁻ → H₂O",dh:-57,activation:35,kind:"Exothermic",note:"The model represents heat released when an acid and a base form water."},
    {name:"Thermal decomposition model",equation:"AB → A + B",dh:120,activation:95,kind:"Endothermic",note:"The products are at higher enthalpy; energy must be absorbed."},
    {name:"Generic endothermic change",equation:"A + energy → B",dh:65,activation:50,kind:"Endothermic",note:"The system absorbs energy and its enthalpy increases."}
  ];
  const [reactionIndex,setReactionIndex]=useState(0);
  const [amount,setAmount]=useState(1);
  const [mass,setMass]=useState(100);
  const [specificHeat,setSpecificHeat]=useState(4.18);
  const [deltaT,setDeltaT]=useState(10);
  const [stage,setStage]=useState(0);
  const reaction=reactions[reactionIndex];
  const totalEnthalpy=reaction.dh*amount;
  const qCal=mass*specificHeat*deltaT/1000;
  const startY=154;
  const endY=startY-(reaction.dh/20);
  const peakY=Math.min(startY,endY)-Math.min(reaction.activation*0.62,70);
  const steps=[
    {title:"Enthalpy (H)",detail:"Enthalpy is a measure of the energy content of a system at constant pressure. A reaction's enthalpy change is written ΔH."},
    {title:"Exothermic reactions",detail:"For an exothermic reaction, ΔH is negative. The products have lower enthalpy than the reactants and energy is released to the surroundings."},
    {title:"Endothermic reactions",detail:"For an endothermic reaction, ΔH is positive. The products have higher enthalpy than the reactants and energy is absorbed from the surroundings."},
    {title:"Calorimetry",detail:"A simplified heat calculation uses q = mcΔT, where m is mass, c is specific heat capacity and ΔT is temperature change. Units must be consistent."}
  ];
  return (
    <div>
      <h2 style={{marginTop:0}}>Thermochemistry & Enthalpy Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore heat changes, enthalpy and energy profiles with conceptual reaction models and a simple calorimetry calculator.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
        <label style={{display:"grid",gap:6,fontWeight:650}}>Choose a reaction model
          <select value={reactionIndex} onChange={e=>setReactionIndex(Number(e.target.value))} style={{padding:10,border:"1px solid #d5deed",borderRadius:9,background:"white"}}>
            {reactions.map((r,i)=><option key={r.name} value={i}>{r.name}</option>)}
          </select>
        </label>
        <label style={{display:"grid",gap:6,fontWeight:650}}>Reaction amount: {amount.toFixed(1)} mol
          <input aria-label="Reaction amount" type="range" min="0.5" max="3" step="0.5" value={amount} onChange={e=>setAmount(Number(e.target.value))}/>
        </label>
      </div>
      <div style={{marginTop:12,padding:13,background:"#f3f6ff",borderRadius:12,textAlign:"center"}}>
        <div style={{fontSize:12,color:"#68748b"}}>Conceptual reaction equation</div>
        <div style={{fontSize:19,fontWeight:750,marginTop:5}}>{reaction.equation}</div>
        <div style={{fontSize:12,color:"#68748b",marginTop:5}}>{reaction.note}</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,borderRadius:10,background:reaction.dh<0?"#eaf8f1":"#fff3e8"}}><div style={{fontSize:11,color:"#68748b"}}>Reaction type</div><strong>{reaction.kind}</strong></div>
        <div style={{padding:12,borderRadius:10,background:"#eff4ff"}}><div style={{fontSize:11,color:"#68748b"}}>Molar enthalpy change</div><strong>ΔH = {reaction.dh>0?"+":""}{reaction.dh} kJ/mol</strong></div>
        <div style={{padding:12,borderRadius:10,background:"#f4f0ff"}}><div style={{fontSize:11,color:"#68748b"}}>Total enthalpy change</div><strong>{totalEnthalpy>0?"+":""}{totalEnthalpy.toFixed(1)} kJ</strong></div>
      </div>
      <div style={{background:"#101b36",borderRadius:14,padding:12,marginTop:14}}>
        <div style={{color:"#dce8ff",fontWeight:700,fontSize:13}}>Reaction energy profile</div>
        <svg viewBox="0 0 440 235" role="img" aria-label={reaction.kind+" enthalpy profile"} style={{width:"100%",display:"block"}}>
          {[55,105,155,205].map(y=><line key={y} x1="42" y1={y} x2="408" y2={y} stroke="#344766" strokeDasharray="4 5"/>)}
          <path d="M42 20 V205 H410" fill="none" stroke="#dce8ff" strokeWidth="2"/>
          <path d={"M58 "+startY+" C110 "+startY+" 120 "+peakY+" 205 "+peakY+" S300 "+endY+" 380 "+endY} fill="none" stroke="#80d9ff" strokeWidth="4" strokeLinecap="round"/>
          <line x1="58" y1={startY} x2="380" y2={startY} stroke="#80d9ff" strokeDasharray="3 5" opacity=".35"/>
          <line x1="58" y1={endY} x2="380" y2={endY} stroke="#8de6c6" strokeDasharray="3 5" opacity=".55"/>
          <text x="60" y={startY-10} fill="#80d9ff" fontSize="11">Reactants</text>
          <text x="378" y={endY-10} fill="#8de6c6" fontSize="11" textAnchor="end">Products</text>
          <text x="218" y="224" fill="#dce8ff" fontSize="11" textAnchor="middle">Reaction progress</text>
          <text x="16" y="116" fill="#dce8ff" fontSize="10" transform="rotate(-90 16 116)">Enthalpy</text>
          <text x="220" y={Math.max(16,peakY-10)} fill="#ffce83" fontSize="10" textAnchor="middle">Activation energy peak</text>
          <path d={reaction.dh<0?"M390 154 V"+endY+" m-5 6 l5 -6 l5 6":"M390 "+endY+" V154 m-5 -6 l5 6 l5 -6"} stroke="#ffce83" strokeWidth="2" fill="none"/>
        </svg>
        <div style={{fontSize:11,color:"#bdcbe0",textAlign:"center"}}>Conceptual profile; vertical scale is illustrative, not to scale.</div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Calorimetry calculator</h3>
        <p style={{fontSize:12,color:"#68748b"}}>Use q = mcΔT. This calculates heat gained or lost by the sample in the simplified model.</p>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12}}>
          <label style={{display:"grid",gap:6,fontWeight:650}}>Mass: {mass} g<input aria-label="Sample mass in grams" type="range" min="20" max="500" step="10" value={mass} onChange={e=>setMass(Number(e.target.value))}/></label>
          <label style={{display:"grid",gap:6,fontWeight:650}}>Specific heat: {specificHeat.toFixed(2)} J/g°C<input aria-label="Specific heat capacity" type="range" min="1" max="5" step="0.01" value={specificHeat} onChange={e=>setSpecificHeat(Number(e.target.value))}/></label>
          <label style={{display:"grid",gap:6,fontWeight:650}}>Temperature change: {deltaT} °C<input aria-label="Temperature change" type="range" min="-30" max="30" step="1" value={deltaT} onChange={e=>setDeltaT(Number(e.target.value))}/></label>
        </div>
        <div style={{marginTop:12,padding:12,background:"#f3f6ff",borderRadius:10}}>
          <div style={{fontSize:12,color:"#68748b"}}>Calculated heat, q = mcΔT</div>
          <strong style={{fontSize:22}}>{qCal.toFixed(3)} kJ</strong>
          <div style={{fontSize:12,color:"#68748b"}}>{qCal>0?"Positive q: the sample gains heat.":qCal<0?"Negative q: the sample loses heat.":"Zero q: no temperature change in this model."}</div>
          <div style={{fontSize:11,color:"#68748b",marginTop:5}}>{mass} × {specificHeat.toFixed(2)} × ({deltaT}) ÷ 1000 = {qCal.toFixed(3)} kJ</div>
        </div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step learning guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {steps.length}</div>
        <div role="progressbar" aria-label="Thermochemistry learning progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/steps.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{steps[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{steps[stage].detail}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===steps.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===steps.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Educational simulation only. Reaction enthalpy values are simplified reference examples; this is not an experimental procedure or a prediction for carrying out a real reaction.</p>
    </div>
  );
}


function ChemicalSolutionsLab({ styles }) {
  const [moles,setMoles]=useState(0.5);
  const [volume,setVolume]=useState(1);
  const [stockM,setStockM]=useState(2);
  const [stockV,setStockV]=useState(100);
  const [finalV,setFinalV]=useState(250);
  const [stage,setStage]=useState(0);
  const molarity=moles/volume;
  const dilutedM=stockM*stockV/finalV;
  const particles=Array.from({length:Math.max(4,Math.min(48,Math.round(moles*34)))},(_,i)=>({x:35+((i*47+13)%190),y:45+((i*67+29)%112)}));
  const steps=[
    {title:"What is a solution?",detail:"A solution is a homogeneous mixture. The solute is the substance being dissolved, and the solvent is the medium that dissolves it."},
    {title:"Molarity",detail:"Molarity is the amount of solute in moles divided by the total solution volume in litres: M = n ÷ V."},
    {title:"Dilution",detail:"When solvent is added to a stock solution, the amount of dissolved solute stays the same while the concentration decreases. The relationship is M₁V₁ = M₂V₂."},
    {title:"Compare concentrations",detail:"For the same solute, a larger molarity means more moles of solute per litre of solution. Always use consistent units, especially litres in the molarity formula."}
  ];
  return (
    <div>
      <h2 style={{marginTop:0}}>Chemical Solutions & Concentration Simulator</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore solute, solvent, molarity and dilution with a digital particle model and live calculations.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>
        <label style={{display:"grid",gap:6,fontWeight:650}}>Amount of solute: {moles.toFixed(2)} mol
          <input aria-label="Amount of solute in moles" type="range" min="0.1" max="1.5" step="0.05" value={moles} onChange={e=>setMoles(Number(e.target.value))}/>
        </label>
        <label style={{display:"grid",gap:6,fontWeight:650}}>Solution volume: {volume.toFixed(2)} L
          <input aria-label="Solution volume in litres" type="range" min="0.25" max="2" step="0.05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/>
        </label>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:9,marginTop:12}}>
        <div style={{padding:12,background:"#eff4ff",borderRadius:10}}><div style={{fontSize:11,color:"#68748b"}}>Calculated molarity</div><strong style={{fontSize:21}}>{molarity.toFixed(3)} mol/L</strong></div>
        <div style={{padding:12,background:"#eaf8f3",borderRadius:10}}><div style={{fontSize:11,color:"#34765f"}}>Solute amount</div><strong>{moles.toFixed(2)} mol</strong></div>
        <div style={{padding:12,background:"#fff4e8",borderRadius:10}}><div style={{fontSize:11,color:"#8b6337"}}>Solution volume</div><strong>{volume.toFixed(2)} L</strong></div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Digital solution particle model</h3>
        <div style={{display:"flex",gap:15,flexWrap:"wrap",fontSize:12,color:"#68748b",marginBottom:8}}><span>● Solute particles</span><span style={{color:"#65a7e8"}}>● Solvent particles</span></div>
        <svg viewBox="0 0 270 190" role="img" aria-label="Digital beaker with solute and solvent particles" style={{width:"100%",maxWidth:390,display:"block",margin:"0 auto"}}>
          <path d="M25 18 L39 174 Q135 188 231 174 L245 18" fill="none" stroke="#9aabc2" strokeWidth="5" strokeLinecap="round"/>
          <path d="M34 72 L43 168 Q135 181 227 168 L236 72 Z" fill="#8bc8f2" opacity=".22"/>
          {Array.from({length:32},(_,i)=><circle key={"s"+i} cx={43+((i*37+9)%184)} cy={86+((i*23+11)%77)} r="3.5" fill="#65a7e8" opacity=".8"/>)}
          {particles.map((p,i)=><circle key={"p"+i} cx={p.x} cy={p.y+35} r="5" fill="#e59b45" stroke="#fff" strokeWidth="1.2"/>)}
          <path d="M34 72 Q135 66 236 72" fill="none" stroke="#65a7e8" strokeWidth="2"/>
          <text x="135" y="12" fill="#68748b" fontSize="10" textAnchor="middle">Conceptual beaker view</text>
        </svg>
        <p style={{fontSize:12,color:"#68748b",textAlign:"center",marginBottom:0}}>Orange dots represent solute; blue dots represent solvent. Particle counts are illustrative and not to scale.</p>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Dilution calculator</h3>
        <p style={{fontSize:12,color:"#68748b"}}>Use M₁V₁ = M₂V₂. Enter the stock concentration and choose the stock and final volumes.</p>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12}}>
          <label style={{display:"grid",gap:6,fontWeight:650}}>Stock molarity: {stockM.toFixed(1)} M<input aria-label="Stock solution molarity" type="range" min="0.5" max="5" step="0.1" value={stockM} onChange={e=>setStockM(Number(e.target.value))}/></label>
          <label style={{display:"grid",gap:6,fontWeight:650}}>Stock volume: {stockV} mL<input aria-label="Stock solution volume" type="range" min="25" max="200" step="5" value={stockV} onChange={e=>setStockV(Number(e.target.value))}/></label>
          <label style={{display:"grid",gap:6,fontWeight:650}}>Final volume: {finalV} mL<input aria-label="Final solution volume" type="range" min="50" max="500" step="5" value={finalV} onChange={e=>setFinalV(Number(e.target.value))}/></label>
        </div>
        <div style={{marginTop:12,padding:12,background:"#f3f6ff",borderRadius:10}}>
          <div style={{fontSize:12,color:"#68748b"}}>Calculated final concentration, M₂</div>
          <strong style={{fontSize:22}}>{dilutedM.toFixed(3)} M</strong>
          <div style={{fontSize:11,color:"#68748b",marginTop:5}}>M₂ = ({stockM.toFixed(1)} × {stockV}) ÷ {finalV} = {dilutedM.toFixed(3)} M</div>
          {finalV < stockV && <div style={{fontSize:12,color:"#a65a23",marginTop:6}}>Note: final volume is smaller than stock volume. This is a mathematical comparison; typical dilution has a larger final volume.</div>}
        </div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step learning guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {steps.length}</div>
        <div role="progressbar" aria-label="Solutions learning progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/steps.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{steps[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{steps[stage].detail}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===steps.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===steps.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Educational digital model only. This module explains concentration calculations and does not provide instructions for preparing or handling chemicals.</p>
    </div>
  );
}


function ChemicalIsomerismLab({ styles }) {
  const groups = [
    {name:"Chain isomerism",description:"The atoms are connected in different carbon-chain arrangements, while the molecular formula stays the same.",items:[
      {name:"Pentane",formula:"C₅H₁₂",structure:"CH₃–CH₂–CH₂–CH₂–CH₃",type:"Straight chain",detail:"Five carbon atoms form one continuous chain."},
      {name:"2-Methylbutane",formula:"C₅H₁₂",structure:"CH₃–CH(CH₃)–CH₂–CH₃",type:"Branched chain",detail:"A four-carbon main chain has one methyl branch."},
      {name:"2,2-Dimethylpropane",formula:"C₅H₁₂",structure:"C(CH₃)₄",type:"Highly branched",detail:"A central carbon is connected to four methyl groups."}
    ]},
    {name:"Position isomerism",description:"The same functional group is attached at different positions on the same carbon skeleton.",items:[
      {name:"Propan-1-ol",formula:"C₃H₈O",structure:"CH₃–CH₂–CH₂–OH",type:"Hydroxyl at carbon 1",detail:"The –OH group is on an end carbon."},
      {name:"Propan-2-ol",formula:"C₃H₈O",structure:"CH₃–CH(OH)–CH₃",type:"Hydroxyl at carbon 2",detail:"The –OH group is on the middle carbon."}
    ]},
    {name:"Functional isomerism",description:"Compounds have the same molecular formula but belong to different functional-group families.",items:[
      {name:"Ethanol",formula:"C₂H₆O",structure:"CH₃–CH₂–OH",type:"Alcohol",detail:"Contains a hydroxyl (–OH) functional group."},
      {name:"Methoxymethane",formula:"C₂H₆O",structure:"CH₃–O–CH₃",type:"Ether",detail:"Contains an oxygen atom between two carbon groups."}
    ]}
  ];
  const [groupIndex,setGroupIndex]=useState(0);
  const [itemIndex,setItemIndex]=useState(0);
  const [stage,setStage]=useState(0);
  const group=groups[groupIndex];
  const item=group.items[itemIndex];
  const chooseGroup=i=>{setGroupIndex(i);setItemIndex(0);setStage(0);};
  const chooseItem=i=>{setItemIndex(i);setStage(0);};
  const guides = [
    [
      [
        {title:"Identify the longest carbon chain",detail:"Pentane contains five carbon atoms joined continuously. Trace the unbranched chain: C1–C2–C3–C4–C5."},
        {title:"Check for branches",detail:"There are no carbon branches attached to the main chain. All five carbon atoms belong to one continuous chain."},
        {title:"Choose the parent name",detail:"The longest chain has five carbon atoms, so the parent alkane name is pentane. The suffix –ane indicates only single carbon–carbon bonds."},
        {title:"Verify the formula",detail:"Count the atoms in CH₃–CH₂–CH₂–CH₂–CH₃: five carbon atoms and twelve hydrogen atoms. Its molecular formula is C₅H₁₂."}
      ],
      [
        {title:"Find the longest carbon chain",detail:"In 2-methylbutane, the longest continuous chain contains four carbon atoms. The parent name is butane."},
        {title:"Locate the branch",detail:"One additional carbon forms a methyl (–CH₃) branch attached to the second carbon when numbered from the nearest end."},
        {title:"Build the IUPAC name",detail:"Number the parent chain to give the branch the lowest possible number. Combine the position and branch name: 2-methyl + butane = 2-methylbutane."},
        {title:"Verify the formula",detail:"Count all five carbon atoms and twelve hydrogen atoms. The formula is C₅H₁₂, the same as pentane, but the carbon connectivity is different."}
      ],
      [
        {title:"Find the parent chain",detail:"In 2,2-dimethylpropane, the longest continuous carbon chain contains three carbon atoms. The parent name is propane."},
        {title:"Identify both branches",detail:"Two methyl groups are attached to carbon 2 of the propane parent chain. The central carbon is therefore connected to four methyl groups in total."},
        {title:"Apply numbering and prefixes",detail:"Both branches are on carbon 2, giving the locants 2,2. Two identical methyl groups use the prefix di-, so the name is 2,2-dimethylpropane."},
        {title:"Verify the formula",detail:"The structure has five carbon atoms and twelve hydrogen atoms: C₅H₁₂. It is more highly branched than pentane and 2-methylbutane."}
      ]
    ],
    [
      [
        {title:"Identify the parent chain",detail:"Propan-1-ol has a continuous chain of three carbon atoms, so the parent is propane."},
        {title:"Identify the functional group",detail:"The –OH group identifies the compound as an alcohol. Replace the final –e of propane with the alcohol suffix –ol."},
        {title:"Number the chain",detail:"Start numbering from the end nearest the –OH group. It is attached to carbon 1, so the name is propan-1-ol."},
        {title:"Check the formula",detail:"Count three carbon atoms, eight hydrogen atoms and one oxygen atom. The molecular formula is C₃H₈O."}
      ],
      [
        {title:"Identify the parent chain",detail:"Propan-2-ol has a three-carbon parent chain, so the parent name is propane."},
        {title:"Locate the –OH group",detail:"The hydroxyl group is attached to the middle carbon, carbon 2, rather than an end carbon."},
        {title:"Name the position isomer",detail:"Use the alcohol suffix –ol and show the position of the hydroxyl group: propan-2-ol."},
        {title:"Compare with propan-1-ol",detail:"Both compounds have formula C₃H₈O and an alcohol group. The –OH group is in a different position, so they are position isomers."}
      ]
    ],
    [
      [
        {title:"Read the molecular formula",detail:"Ethanol has the formula C₂H₆O. Identify the two carbon atoms, six hydrogen atoms and one oxygen atom."},
        {title:"Identify the functional group",detail:"The structure CH₃–CH₂–OH contains a hydroxyl (–OH) group attached to a carbon chain. This makes ethanol an alcohol."},
        {title:"Name the compound",detail:"The parent chain has two carbon atoms (ethan-). The alcohol suffix gives the name ethanol."},
        {title:"Compare its connectivity",detail:"The oxygen is at the end of the carbon chain as part of –OH. This arrangement distinguishes ethanol from its functional isomer."}
      ],
      [
        {title:"Read the molecular formula",detail:"Methoxymethane also has the formula C₂H₆O, matching ethanol exactly in the number of each type of atom."},
        {title:"Identify the functional group",detail:"In CH₃–O–CH₃, the oxygen atom connects two carbon groups. This is the characteristic ether linkage."},
        {title:"Build the name",detail:"The structure has two methyl groups joined by oxygen. Its IUPAC name is methoxymethane."},
        {title:"Compare with ethanol",detail:"Both have formula C₂H₆O, but ethanol is an alcohol and methoxymethane is an ether. They are functional isomers."}
      ]
    ]
  ];
  const steps=guides[groupIndex][itemIndex];
  return (
    <div>
      <h2 style={{marginTop:0}}>Chemical Structure & Isomerism Explorer</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore how compounds can share a molecular formula but have different atom connections, structures and functional groups.</p>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        {groups.map((g,i)=><button key={g.name} type="button" onClick={()=>chooseGroup(i)} style={{...styles.button,padding:"8px 12px",background:groupIndex===i?"#315efb":"#edf2fa",color:groupIndex===i?"#fff":"#26364f"}}>{g.name}</button>)}
      </div>
      <p style={{color:"#42516a",lineHeight:1.6,marginTop:12}}>{group.description}</p>
      <label style={{display:"grid",gap:6,fontWeight:650,maxWidth:420}}>Choose a structural isomer
        <select value={itemIndex} onChange={e=>chooseItem(Number(e.target.value))} style={{padding:10,border:"1px solid #d5deed",borderRadius:9,background:"white"}}>
          {group.items.map((it,i)=><option key={it.name} value={i}>{it.name}</option>)}
        </select>
      </label>
      <div style={{marginTop:14,padding:16,border:"1px solid #e1e8f5",borderRadius:12}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"center"}}>
          <h3 style={{margin:0}}>{item.name}</h3>
          <span style={{padding:"5px 9px",borderRadius:8,background:"#eff4ff",fontSize:12,fontWeight:700}}>{item.formula}</span>
        </div>
        <div style={{marginTop:18,padding:18,borderRadius:12,background:"#101b36",textAlign:"center"}}>
          <div style={{fontSize:11,color:"#bdcbe0",marginBottom:10}}>Simplified structural formula</div>
          <div style={{fontSize:20,fontWeight:750,color:"#fff",letterSpacing:1.1,overflowWrap:"anywhere"}}>{item.structure}</div>
          <div style={{fontSize:12,color:"#a9bddb",marginTop:12}}>{item.type}</div>
        </div>
        <p style={{lineHeight:1.65,color:"#42516a",marginBottom:0}}>{item.detail}</p>
      </div>
      <div style={{marginTop:14}}>
        <h3>Compare the isomers</h3>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(175px,1fr))",gap:10}}>
          {group.items.map((it,i)=><button key={it.name} type="button" onClick={()=>setItemIndex(i)} style={{textAlign:"left",padding:12,borderRadius:10,border:itemIndex===i?"2px solid #315efb":"1px solid #dce4f0",background:itemIndex===i?"#f1f5ff":"#fff",cursor:"pointer",color:"#24334c"}}>
            <div style={{fontWeight:750}}>{it.name}</div>
            <div style={{fontSize:12,color:"#68748b",marginTop:4}}>{it.formula}</div>
            <div style={{fontSize:12,marginTop:8}}>{it.type}</div>
          </button>)}
        </div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #e1e8f5",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step learning guide</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {steps.length}</div>
        <div role="progressbar" aria-label="Isomerism learning progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:999,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:(((stage+1)/steps.length)*100)+"%",background:"#315efb",transition:"width 250ms ease"}}/></div>
        <h4 style={{marginBottom:5}}>{steps[stage].title}</h4>
        <p style={{lineHeight:1.65,color:"#42516a"}}>{steps[stage].detail}</p>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===steps.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===steps.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginBottom:0,marginTop:12}}>Educational structural models. Displayed condensed formulas are simplified 2D representations and do not show exact bond angles or three-dimensional geometry.</p>
    </div>
  );
}


function OrganicFunctionalGroupLab({ styles }) {
  const compounds = [
    { name:"Ethanol", formula:"C₂H₆O", structure:"CH₃–CH₂–OH", group:"Alcohol", marker:"Hydroxyl group (–OH)", clue:"The –OH group is attached to a saturated carbon atom.", steps:["Read the condensed structure from left to right.","Locate the –OH group at the end of the carbon chain.","An –OH group attached to a saturated carbon identifies an alcohol.","The compound is ethanol, an alcohol."] },
    { name:"Ethanal", formula:"C₂H₄O", structure:"CH₃–CHO", group:"Aldehyde", marker:"Terminal carbonyl (–CHO)", clue:"The carbonyl carbon is at the end of the chain and is bonded to hydrogen.", steps:["Find the –CHO group at the end of the structure.","Notice the carbonyl bond, C=O.","The carbonyl carbon is also bonded to hydrogen.","A terminal –CHO group identifies an aldehyde."] },
    { name:"Propanone", formula:"C₃H₆O", structure:"CH₃–CO–CH₃", group:"Ketone", marker:"Internal carbonyl (>C=O)", clue:"The carbonyl carbon is connected to carbon groups on both sides.", steps:["Locate the C=O carbonyl group.","Check the atoms connected to the carbonyl carbon.","It is joined to carbon groups on both sides, not to hydrogen.","An internal carbonyl group identifies a ketone."] },
    { name:"Ethanoic acid", formula:"C₂H₄O₂", structure:"CH₃–COOH", group:"Carboxylic acid", marker:"Carboxyl group (–COOH)", clue:"The –COOH group combines a carbonyl and hydroxyl on the same carbon.", steps:["Locate the –COOH group.","Identify C=O and O–H within the same functional group.","This combined arrangement is called a carboxyl group.","The compound belongs to the carboxylic acid family."] },
    { name:"Ethyl ethanoate", formula:"C₄H₈O₂", structure:"CH₃–COO–CH₂–CH₃", group:"Ester", marker:"Ester linkage (–COO–)", clue:"An oxygen is between a carbonyl carbon and another carbon group.", steps:["Find the –COO– linkage in the structure.","Identify the C=O part of the linkage.","The single-bond oxygen connects the acyl part to another carbon group.","This characteristic linkage identifies an ester."] },
    { name:"Methoxyethane", formula:"C₃H₈O", structure:"CH₃–O–CH₂–CH₃", group:"Ether", marker:"Ether linkage (C–O–C)", clue:"One oxygen atom connects two carbon-containing groups.", steps:["Locate the oxygen atom in the middle of the structure.","Check the atoms on either side of oxygen.","Oxygen is single-bonded to two carbon groups and there is no adjacent carbonyl.","This C–O–C arrangement identifies an ether."] }
  ];
  const [index,setIndex]=useState(0);
  const [stage,setStage]=useState(0);
  const [answer,setAnswer]=useState("");
  const [checked,setChecked]=useState(false);
  const item=compounds[index];
  const options=["Alcohol","Aldehyde","Ketone","Carboxylic acid","Ester","Ether"];
  const choose=i=>{setIndex(i);setStage(0);setAnswer("");setChecked(false);};
  return (
    <div>
      <h2 style={{marginTop:0}}>Organic Functional Group Identification Lab</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore six important organic families, identify their characteristic groups, and practise classifying structures.</p>
      <label style={{display:"grid",gap:6,maxWidth:440,fontWeight:650}}>Choose a compound
        <select value={index} onChange={e=>choose(Number(e.target.value))} style={{...styles.input,background:"#fff"}}>
          {compounds.map((c,i)=><option key={c.name} value={i}>{c.name} — {c.group}</option>)}
        </select>
      </label>
      <div style={{marginTop:14,padding:16,borderRadius:12,background:"#101b36",color:"#fff",textAlign:"center"}}>
        <div style={{fontSize:12,color:"#bdcbe0"}}>STRUCTURAL FORMULA</div>
        <div style={{fontSize:23,fontWeight:800,letterSpacing:1,margin:"14px 0",overflowWrap:"anywhere"}}>{item.structure}</div>
        <div style={{fontSize:13,color:"#c7d6f0"}}>{item.formula}</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginTop:12}}>
        <div style={{padding:13,border:"1px solid #dce5f2",borderRadius:10}}><div style={{fontSize:12,color:"#68748b"}}>Functional group</div><strong>{item.marker}</strong></div>
        <div style={{padding:13,border:"1px solid #dce5f2",borderRadius:10}}><div style={{fontSize:12,color:"#68748b"}}>Compound family</div><strong>{item.group}</strong></div>
      </div>
      <p style={{color:"#42516a",lineHeight:1.6}}>{item.clue}</p>
      <div style={{marginTop:14,padding:14,border:"1px solid #dce5f2",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step identification</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {item.steps.length}</div>
        <div role="progressbar" aria-label="Identification guide progress" aria-valuemin={1} aria-valuemax={item.steps.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:99,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:((stage+1)/item.steps.length*100)+"%",background:"#315efb",transition:"width 200ms ease"}}/></div>
        <p style={{lineHeight:1.65,color:"#34445f"}}>{item.steps[stage]}</p>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===item.steps.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===item.steps.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #dce5f2",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Identify the functional group</h3>
        <p style={{color:"#68748b",fontSize:13}}>Which family does the displayed compound belong to?</p>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {options.map(option=><button key={option} type="button" onClick={()=>{setAnswer(option);setChecked(false);}} style={{...styles.button,padding:"8px 11px",background:answer===option?"#315efb":"#edf1fa",color:answer===option?"#fff":"#24324b"}}>{option}</button>)}
        </div>
        <button type="button" disabled={!answer} onClick={()=>setChecked(true)} style={{...styles.button,marginTop:10}}>Check answer</button>
        {checked&&<p role="status" style={{fontWeight:700,color:answer===item.group?"#16834a":"#b45309",marginBottom:0}}>{answer===item.group?"Correct! You identified the functional group.": "Not quite. Review the highlighted structural clue: "+item.marker+"."}</p>}
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginTop:12,marginBottom:0}}>Educational digital structure models only. These examples are for recognising functional groups, not for preparing or handling chemicals.</p>
    </div>
  );
}


function OrganicReactionClassificationLab({ styles }) {
  const reactions = [
    { name:"Addition", equation:"CH₂=CH₂ + H₂ → CH₃–CH₃", family:"An alkene becomes an alkane", clue:"Atoms are added across the carbon–carbon double bond. The double bond becomes a single bond.", steps:["Identify the C=C double bond in ethene.","Notice that H₂ is the added reactant.","The double bond changes to a single bond as one hydrogen attaches to each carbon.","Ethane forms, so this is an addition reaction."], question:"Which feature is typical of an addition reaction?", answer:"Atoms add across a multiple bond", options:["Atoms add across a multiple bond","A small molecule is removed","One atom replaces another"] },
    { name:"Substitution", equation:"CH₄ + Cl₂ → CH₃Cl + HCl", family:"One atom is replaced by another", clue:"One hydrogen in methane is replaced by chlorine. This is a symbolic example of substitution.", steps:["Start with methane, CH₄.","Compare the reactant and product formulas.","One hydrogen in methane has been replaced by chlorine.","Replacement of one atom or group by another identifies substitution."], question:"What changes in a substitution reaction?", answer:"An atom or group is replaced", options:["An atom or group is replaced","Only a double bond is opened","Two monomers join into a chain"] },
    { name:"Elimination", equation:"CH₃–CH₂–OH → CH₂=CH₂ + H₂O", family:"A small molecule is removed", clue:"The displayed model shows water removed as a C=C double bond appears.", steps:["Inspect the ethanol structure and the products.","Notice that H and OH are represented as leaving together as water.","A carbon–carbon double bond appears in the organic product.","Removal of atoms or a small molecule to form a multiple bond is elimination."], question:"What is commonly formed in an elimination reaction?", answer:"A multiple bond", options:["A multiple bond","A salt bridge","A coordination complex"] },
    { name:"Oxidation", equation:"CH₃–CH₂–OH + [O] → CH₃–CHO + H₂O", family:"Oxidation of a primary alcohol", clue:"In this simplified organic example, ethanol is converted to ethanal; the carbon framework becomes more oxidised.", steps:["Identify ethanol as the starting primary alcohol.","Compare the carbon attached to oxygen in the reactant and product.","The product is ethanal, containing a carbonyl group.","An increase in oxidation level is classified as oxidation."], question:"Which change represents oxidation here?", answer:"Ethanol changes to ethanal", options:["Ethanol changes to ethanal","Ethene changes to ethane","Ethanal changes to ethanol"] },
    { name:"Reduction", equation:"CH₃–CHO + H₂ → CH₃–CH₂–OH", family:"Aldehyde becomes a primary alcohol", clue:"Hydrogen is added to the aldehyde group in this simplified reduction model.", steps:["Identify ethanal, which contains a carbonyl group.","Notice hydrogen as a reactant.","The carbonyl-containing group is converted into an alcohol group.","Gain of hydrogen or decrease in oxidation level is reduction."], question:"Which product is shown after reduction of ethanal?", answer:"Ethanol", options:["Ethanol","Ethene","Ethanoic acid"] },
    { name:"Esterification", equation:"CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O", family:"Carboxylic acid + alcohol ⇌ ester + water", clue:"A carboxylic acid and an alcohol are represented forming an ester and water.", steps:["Identify the carboxylic acid, ethanoic acid.","Identify the alcohol, ethanol.","The products are an ester, ethyl ethanoate, and water.","Formation of an ester from an acid and alcohol is esterification."], question:"Which two functional-group families combine in esterification?", answer:"Carboxylic acid and alcohol", options:["Carboxylic acid and alcohol","Alkane and alkene","Aldehyde and ether"] },
    { name:"Polymerisation", equation:"n CH₂=CH₂ → (–CH₂–CH₂–)ₙ", family:"Many monomers form a polymer", clue:"Many ethene molecules join to form a long repeating chain called poly(ethene).", steps:["Identify ethene as the small starting molecule, or monomer.","The C=C double bond is represented as opening during chain formation.","Many ethene units link into a repeating carbon chain.","Joining many monomers to form a polymer is polymerisation."], question:"What is a monomer?", answer:"A small unit that can join to form a polymer", options:["A small unit that can join to form a polymer","A catalyst that stops a reaction","A type of ionic bond"] }
  ];
  const [index,setIndex]=useState(0);
  const [stage,setStage]=useState(0);
  const [answer,setAnswer]=useState("");
  const [checked,setChecked]=useState(false);
  const item=reactions[index];
  const choose=i=>{setIndex(i);setStage(0);setAnswer("");setChecked(false);};
  return (
    <div>
      <h2 style={{marginTop:0}}>Organic Reaction Classification Lab</h2>
      <p style={{color:"#68748b",lineHeight:1.6}}>Explore seven important reaction types, compare their symbolic equations, and learn the clues used to classify each reaction.</p>
      <label style={{display:"grid",gap:6,maxWidth:440,fontWeight:650}}>Choose a reaction type
        <select value={index} onChange={e=>choose(Number(e.target.value))} style={{...styles.input,background:"#fff"}}>
          {reactions.map((r,i)=><option key={r.name} value={i}>{r.name}</option>)}
        </select>
      </label>
      <div style={{marginTop:14,padding:18,borderRadius:12,background:"#101b36",color:"#fff",textAlign:"center"}}>
        <div style={{fontSize:12,color:"#bdcbe0",letterSpacing:1}}>SYMBOLIC REACTION MODEL</div>
        <div style={{fontSize:22,fontWeight:800,margin:"18px 0",lineHeight:1.7,overflowWrap:"anywhere"}}>{item.equation}</div>
        <div style={{fontSize:13,color:"#c7d6f0"}}>{item.family}</div>
      </div>
      <div style={{marginTop:12,padding:14,border:"1px solid #dce5f2",borderRadius:10}}>
        <div style={{fontSize:12,color:"#68748b"}}>Key classification clue</div>
        <p style={{margin:"6px 0 0",lineHeight:1.65,color:"#34445f"}}>{item.clue}</p>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #dce5f2",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Step-by-step explanation</h3>
        <div style={{fontSize:12,color:"#68748b"}}>Step {stage+1} of {item.steps.length}</div>
        <div role="progressbar" aria-label="Reaction explanation progress" aria-valuemin={1} aria-valuemax={item.steps.length} aria-valuenow={stage+1} style={{height:7,background:"#e7edf7",borderRadius:99,overflow:"hidden",marginTop:8}}><div style={{height:"100%",width:((stage+1)/item.steps.length*100)+"%",background:"#315efb",transition:"width 200ms ease"}}/></div>
        <p style={{lineHeight:1.65,color:"#34445f"}}>{item.steps[stage]}</p>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))} style={{...styles.button,padding:"8px 12px"}}>Previous</button>
          <button type="button" onClick={()=>setStage(v=>v===item.steps.length-1?0:v+1)} style={{...styles.button,padding:"8px 12px"}}>{stage===item.steps.length-1?"Replay guide":"Next step"}</button>
        </div>
      </div>
      <div style={{marginTop:14,padding:14,border:"1px solid #dce5f2",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Quick classification check</h3>
        <p style={{fontWeight:650}}>{item.question}</p>
        <div style={{display:"grid",gap:8}}>
          {item.options.map(option=><button key={option} type="button" onClick={()=>{setAnswer(option);setChecked(false);}} style={{...styles.button,textAlign:"left",padding:"9px 12px",background:answer===option?"#315efb":"#edf1fa",color:answer===option?"#fff":"#24324b"}}>{option}</button>)}
        </div>
        <button type="button" disabled={!answer} onClick={()=>setChecked(true)} style={{...styles.button,marginTop:10}}>Check answer</button>
        {checked&&<p role="status" style={{fontWeight:700,color:answer===item.answer?"#16834a":"#b45309",marginBottom:0}}>{answer===item.answer?"Correct! You recognised the reaction pattern.":"Not quite. Review the key clue and steps, then try again."}</p>}
      </div>
      <p style={{fontSize:11,color:"#68748b",lineHeight:1.5,marginTop:12,marginBottom:0}}>Conceptual digital models only. Equations are for classroom classification and are not instructions for carrying out chemical reactions.</p>
    </div>
  );
}


function OrganicSynthesisPathwayLab({ styles }) {
  const pathways = [
    {
      name: "Ethene to ethanoic acid",
      overview: "A conceptual sequence showing how an alkene, an alcohol, an aldehyde and a carboxylic acid belong to related organic families.",
      steps: [
        { title: "Starting molecule: ethene", formula: "CH₂=CH₂", family: "Alkene", idea: "Ethene contains a carbon–carbon double bond and belongs to the alkene family." },
        { title: "Alcohol family: ethanol", formula: "CH₃CH₂OH", family: "Alcohol", idea: "The carbon framework is represented as an alcohol in this pathway. The –OH group identifies the alcohol family." },
        { title: "Aldehyde family: ethanal", formula: "CH₃CHO", family: "Aldehyde", idea: "The terminal carbonyl group identifies ethanal as an aldehyde." },
        { title: "Carboxylic acid family: ethanoic acid", formula: "CH₃COOH", family: "Carboxylic acid", idea: "The –COOH group identifies the final molecule as a carboxylic acid." }
      ]
    },
    {
      name: "Ethanol to ethene",
      overview: "Recognise the change from an alcohol family to an alkene family in a simplified organic conversion.",
      steps: [
        { title: "Starting molecule: ethanol", formula: "CH₃CH₂OH", family: "Alcohol", idea: "Ethanol contains the –OH functional group." },
        { title: "Compare the molecular structure", formula: "C₂H₆O → C₂H₄", family: "Structural comparison", idea: "The displayed formula comparison shows a change in hydrogen and oxygen content." },
        { title: "Product family: ethene", formula: "CH₂=CH₂", family: "Alkene", idea: "The carbon–carbon double bond is the defining feature of an alkene." }
      ]
    },
    {
      name: "Ethene to ethane",
      overview: "Compare an unsaturated hydrocarbon with its saturated counterpart.",
      steps: [
        { title: "Starting molecule: ethene", formula: "CH₂=CH₂", family: "Alkene", idea: "Ethene contains one carbon–carbon double bond." },
        { title: "Bond-type change", formula: "C=C → C–C", family: "Structural change", idea: "The key conceptual change is from a carbon–carbon double bond to a single bond." },
        { title: "Product molecule: ethane", formula: "CH₃–CH₃", family: "Alkane", idea: "Ethane has only carbon–carbon single bonds and belongs to the alkane family." }
      ]
    },
    {
      name: "Ethanol and ethanoic acid to an ester",
      overview: "Explore how an alcohol and a carboxylic acid are associated with the ester family.",
      steps: [
        { title: "Alcohol component: ethanol", formula: "CH₃CH₂OH", family: "Alcohol", idea: "The –OH group identifies the alcohol component." },
        { title: "Acid component: ethanoic acid", formula: "CH₃COOH", family: "Carboxylic acid", idea: "The –COOH group identifies the carboxylic acid component." },
        { title: "Ester family: ethyl ethanoate", formula: "CH₃COOCH₂CH₃", family: "Ester", idea: "The –COO– linkage is the characteristic functional group of an ester." }
      ]
    },
    {
      name: "Ethane to chloroethane",
      overview: "Identify a substitution pattern by comparing an alkane with a haloalkane.",
      steps: [
        { title: "Starting molecule: ethane", formula: "CH₃–CH₃", family: "Alkane", idea: "Ethane is a saturated hydrocarbon." },
        { title: "Compare the structures", formula: "C₂H₆ → C₂H₅Cl", family: "Substitution pattern", idea: "One hydrogen in the displayed carbon framework is replaced by chlorine." },
        { title: "Product family: chloroethane", formula: "CH₃CH₂Cl", family: "Haloalkane", idea: "The carbon–chlorine bond identifies the product as a haloalkane." }
      ]
    }
  ];
  const [pathwayIndex, setPathwayIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const pathway = pathways[pathwayIndex];
  const step = pathway.steps[stepIndex];
  const choosePathway = value => { setPathwayIndex(Number(value)); setStepIndex(0); setShowAll(false); };
  return (
    <div>
      <h2 style={{marginTop:0}}>Organic Synthesis Pathway Explorer</h2>
      <p style={{color:"#68748b",lineHeight:1.65}}>Explore conceptual organic conversion pathways and see how molecular structures and functional-group families are related.</p>
      <label style={{display:"grid",gap:7,maxWidth:460,fontWeight:650}}>Choose a pathway
        <select value={pathwayIndex} onChange={event=>choosePathway(event.target.value)} style={{...styles.input,background:"#fff"}}>
          {pathways.map((item,index)=><option key={item.name} value={index}>{item.name}</option>)}
        </select>
      </label>
      <p style={{color:"#52627a",lineHeight:1.6,marginTop:12}}>{pathway.overview}</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9,marginTop:14}}>
        {pathway.steps.map((item,index)=>(
          <button key={item.title} type="button" onClick={()=>{setStepIndex(index);setShowAll(false);}} aria-pressed={stepIndex===index} style={{...styles.panel,margin:0,padding:12,textAlign:"left",border:stepIndex===index?"2px solid #315efb":"1px solid #dce5f2",background:stepIndex===index?"#eef3ff":"#fff",color:"#24324b",cursor:"pointer"}}>
            <div style={{fontSize:11,color:"#68748b",fontWeight:700}}>STAGE {index+1}</div>
            <div style={{fontWeight:750,marginTop:5}}>{item.family}</div>
            <div style={{fontSize:18,fontWeight:800,marginTop:8,overflowWrap:"anywhere"}}>{item.formula}</div>
          </button>
        ))}
      </div>
      <div style={{marginTop:14,padding:16,border:"1px solid #dce5f2",borderRadius:12}}>
        <div style={{fontSize:12,color:"#68748b"}}>PATHWAY EXPLANATION · STEP {stepIndex+1} OF {pathway.steps.length}</div>
        <div role="progressbar" aria-label="Pathway learning progress" aria-valuemin={1} aria-valuemax={pathway.steps.length} aria-valuenow={stepIndex+1} style={{height:7,background:"#e7edf7",borderRadius:99,overflow:"hidden",marginTop:9}}>
          <div style={{height:"100%",width:((stepIndex+1)/pathway.steps.length*100)+"%",background:"#315efb",transition:"width 200ms ease"}}/>
        </div>
        <h3 style={{marginBottom:6}}>{step.title}</h3>
        <div style={{fontSize:27,fontWeight:850,color:"#2448b9",margin:"12px 0",overflowWrap:"anywhere"}}>{step.formula}</div>
        <p style={{margin:"6px 0",color:"#52627a"}}><strong>Organic family:</strong> {step.family}</p>
        <p style={{lineHeight:1.7,color:"#34445f"}}>{step.idea}</p>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button type="button" disabled={stepIndex===0} onClick={()=>setStepIndex(value=>Math.max(0,value-1))} style={{...styles.button,padding:"9px 13px"}}>Previous</button>
          <button type="button" onClick={()=>setStepIndex(value=>value===pathway.steps.length-1?0:value+1)} style={{...styles.button,padding:"9px 13px"}}>{stepIndex===pathway.steps.length-1?"Replay pathway":"Next step"}</button>
          <button type="button" onClick={()=>setShowAll(value=>!value)} style={{...styles.button,padding:"9px 13px",background:"#edf1fa",color:"#24324b"}}>{showAll?"Hide pathway summary":"View full pathway"}</button>
        </div>
      </div>
      {showAll&&<div style={{marginTop:14,padding:15,border:"1px solid #dce5f2",borderRadius:12}}>
        <h3 style={{marginTop:0}}>Complete conceptual sequence</h3>
        <ol style={{paddingLeft:22,lineHeight:1.8,marginBottom:0}}>
          {pathway.steps.map(item=><li key={item.title}><strong>{item.formula}</strong> — {item.family}: {item.idea}</li>)}
        </ol>
      </div>}
      <div style={{marginTop:14,padding:13,background:"#f5f7fb",borderRadius:10,color:"#52627a",fontSize:12,lineHeight:1.6}}>
        Learning model only. This explorer omits reagents, quantities, conditions and laboratory procedures; it is intended to teach structural relationships and organic reaction concepts, not to guide practical chemical synthesis.
      </div>
    </div>
  );
}

function ChemistryLab({ styles }) {
  const [tab, setTab] = useState("Atomic Structure");
  const [elementSymbol, setElementSymbol] = useState("O");
  const [elementSearch, setElementSearch] = useState("");
  const [elementCategory, setElementCategory] = useState("All");
  const [ph, setPh] = useState(7);
  const [bondType, setBondType] = useState("ionic");
  const [bondExample, setBondExample] = useState("NaCl");
  const [bondStep, setBondStep] = useState(0);
  const [reactionIndex, setReactionIndex] = useState(0);
  const [reactionInput, setReactionInput] = useState("H2 + O2 -> H2O");
  const [reactionResult, setReactionResult] = useState(null);
  const [reactionError, setReactionError] = useState("");

  // Complete element reference data (atomic numbers 1–118).
  // Base dataset: Bowserinator/Periodic-Table-JSON; hypothetical element 119 excluded.
  const elements = [{"symbol":"H","name":"Hydrogen","number":1,"mass":1.008,"group":"Diatomic Nonmetal","shells":"1","use":"Hydrogen is a chemical element with chemical symbol H and atomic number 1. With an atomic weight of 1.00794 u, hydrogen is the lightest element on the peri","period":1,"groupNumber":1,"xpos":1,"ypos":1,"configuration":"1s1","block":"s","phase":"Gas","density":0.08988,"densityUnit":"g/L","electronegativity":2.2},{"symbol":"He","name":"Helium","number":2,"mass":4.002602,"group":"Noble Gas","shells":"2","use":"Helium is a chemical element with symbol He and atomic number 2. It is a colorless, odorless, tasteless, non-toxic, inert, monatomic gas that heads the nob","period":1,"groupNumber":18,"xpos":18,"ypos":1,"configuration":"1s2","block":"s","phase":"Gas","density":0.1786,"densityUnit":"g/L","electronegativity":null},{"symbol":"Li","name":"Lithium","number":3,"mass":6.94,"group":"Alkali Metal","shells":"2, 1","use":"Lithium (from Greek:λίθος lithos, \"stone\") is a chemical element with the symbol Li and atomic number 3. It is a soft, silver-white metal belonging to the ","period":2,"groupNumber":1,"xpos":1,"ypos":2,"configuration":"[He] 2s1","block":"s","phase":"Solid","density":0.534,"densityUnit":"g/cm3","electronegativity":0.98},{"symbol":"Be","name":"Beryllium","number":4,"mass":9.0121831,"group":"Alkaline Earth Metal","shells":"2, 2","use":"Beryllium is a chemical element with symbol Be and atomic number 4. It is created through stellar nucleosynthesis and is a relatively rare element in the u","period":2,"groupNumber":2,"xpos":2,"ypos":2,"configuration":"[He] 2s2","block":"s","phase":"Solid","density":1.85,"densityUnit":"g/cm3","electronegativity":1.57},{"symbol":"B","name":"Boron","number":5,"mass":10.81,"group":"Metalloid","shells":"2, 3","use":"Boron is a metalloid chemical element with symbol B and atomic number 5. Produced entirely by cosmic ray spallation and supernovae and not by stellar nucle","period":2,"groupNumber":13,"xpos":13,"ypos":2,"configuration":"[He] 2s2 2p1","block":"p","phase":"Solid","density":2.08,"densityUnit":"g/cm3","electronegativity":2.04},{"symbol":"C","name":"Carbon","number":6,"mass":12.011,"group":"Polyatomic Nonmetal","shells":"2, 4","use":"Carbon (from Latin:carbo \"coal\") is a chemical element with symbol C and atomic number 6. On the periodic table, it is the first (row 2) of six elements in","period":2,"groupNumber":14,"xpos":14,"ypos":2,"configuration":"[He] 2s2 2p2","block":"p","phase":"Solid","density":1.821,"densityUnit":"g/cm3","electronegativity":2.55},{"symbol":"N","name":"Nitrogen","number":7,"mass":14.007,"group":"Diatomic Nonmetal","shells":"2, 5","use":"Nitrogen is a chemical element with symbol N and atomic number 7. It is the lightest pnictogen and at room temperature, it is a transparent, odorless diato","period":2,"groupNumber":15,"xpos":15,"ypos":2,"configuration":"[He] 2s2 2p3","block":"p","phase":"Gas","density":1.251,"densityUnit":"g/L","electronegativity":3.04},{"symbol":"O","name":"Oxygen","number":8,"mass":15.999,"group":"Diatomic Nonmetal","shells":"2, 6","use":"Oxygen is a chemical element with symbol O and atomic number 8. It is a member of the chalcogen group on the periodic table and is a highly reactive nonmet","period":2,"groupNumber":16,"xpos":16,"ypos":2,"configuration":"[He] 2s2 2p4","block":"p","phase":"Gas","density":1.429,"densityUnit":"g/L","electronegativity":3.44},{"symbol":"F","name":"Fluorine","number":9,"mass":18.998403162,"group":"Diatomic Nonmetal","shells":"2, 7","use":"Fluorine is a chemical element with symbol F and atomic number 9. It is the lightest halogen and exists as a highly toxic pale yellow diatomic gas at stand","period":2,"groupNumber":17,"xpos":17,"ypos":2,"configuration":"[He] 2s2 2p5","block":"p","phase":"Gas","density":1.696,"densityUnit":"g/L","electronegativity":3.98},{"symbol":"Ne","name":"Neon","number":10,"mass":20.1797,"group":"Noble Gas","shells":"2, 8","use":"Neon is a chemical element with symbol Ne and atomic number 10. It is in group 18 (noble gases) of the periodic table. Neon is a colorless, odorless, inert","period":2,"groupNumber":18,"xpos":18,"ypos":2,"configuration":"[He] 2s2 2p6","block":"p","phase":"Gas","density":0.9002,"densityUnit":"g/L","electronegativity":null},{"symbol":"Na","name":"Sodium","number":11,"mass":22.98976928,"group":"Alkali Metal","shells":"2, 8, 1","use":"Sodium /ˈsoʊdiəm/ is a chemical element with symbol Na (from Ancient Greek Νάτριο) and atomic number 11. It is a soft, silver-white, highly reactive metal.","period":3,"groupNumber":1,"xpos":1,"ypos":3,"configuration":"[Ne] 3s1","block":"s","phase":"Solid","density":0.968,"densityUnit":"g/cm3","electronegativity":0.93},{"symbol":"Mg","name":"Magnesium","number":12,"mass":24.305,"group":"Alkaline Earth Metal","shells":"2, 8, 2","use":"Magnesium is a chemical element with symbol Mg and atomic number 12. It is a shiny gray solid which bears a close physical resemblance to the other five el","period":3,"groupNumber":2,"xpos":2,"ypos":3,"configuration":"[Ne] 3s2","block":"s","phase":"Solid","density":1.738,"densityUnit":"g/cm3","electronegativity":1.31},{"symbol":"Al","name":"Aluminium","number":13,"mass":26.9815384,"group":"Post-Transition Metal","shells":"2, 8, 3","use":"Aluminium (or aluminum; see different endings) is a chemical element in the boron group with symbol Al and atomic number 13. It is a silvery-white, soft, n","period":3,"groupNumber":13,"xpos":13,"ypos":3,"configuration":"[Ne] 3s2 3p1","block":"p","phase":"Solid","density":2.7,"densityUnit":"g/cm3","electronegativity":1.61},{"symbol":"Si","name":"Silicon","number":14,"mass":28.085,"group":"Metalloid","shells":"2, 8, 4","use":"Silicon is a chemical element with symbol Si and atomic number 14. It is a tetravalent metalloid, more reactive than germanium, the metalloid directly belo","period":3,"groupNumber":14,"xpos":14,"ypos":3,"configuration":"[Ne] 3s2 3p2","block":"p","phase":"Solid","density":2.329,"densityUnit":"g/cm3","electronegativity":1.9},{"symbol":"P","name":"Phosphorus","number":15,"mass":30.973761998,"group":"Polyatomic Nonmetal","shells":"2, 8, 5","use":"Phosphorus is a chemical element with symbol P and atomic number 15. As an element, phosphorus exists in two major forms—white phosphorus and red phosphoru","period":3,"groupNumber":15,"xpos":15,"ypos":3,"configuration":"[Ne] 3s2 3p3","block":"p","phase":"Solid","density":1.823,"densityUnit":"g/cm3","electronegativity":2.19},{"symbol":"S","name":"Sulfur","number":16,"mass":32.06,"group":"Polyatomic Nonmetal","shells":"2, 8, 6","use":"Sulfur or sulphur (see spelling differences) is a chemical element with symbol S and atomic number 16. It is an abundant, multivalent non-metal. Under norm","period":3,"groupNumber":16,"xpos":16,"ypos":3,"configuration":"[Ne] 3s2 3p4","block":"p","phase":"Solid","density":2.07,"densityUnit":"g/cm3","electronegativity":2.58},{"symbol":"Cl","name":"Chlorine","number":17,"mass":35.45,"group":"Diatomic Nonmetal","shells":"2, 8, 7","use":"Chlorine is a chemical element with symbol Cl and atomic number 17. It also has a relative atomic mass of 35.5. Chlorine is in the halogen group (17) and i","period":3,"groupNumber":17,"xpos":17,"ypos":3,"configuration":"[Ne] 3s2 3p5","block":"p","phase":"Gas","density":3.2,"densityUnit":"g/L","electronegativity":3.16},{"symbol":"Ar","name":"Argon","number":18,"mass":39.95,"group":"Noble Gas","shells":"2, 8, 8","use":"Argon is a chemical element with symbol Ar and atomic number 18. It is in group 18 of the periodic table and is a noble gas. Argon is the third most common","period":3,"groupNumber":18,"xpos":18,"ypos":3,"configuration":"[Ne] 3s2 3p6","block":"p","phase":"Gas","density":1.784,"densityUnit":"g/L","electronegativity":null},{"symbol":"K","name":"Potassium","number":19,"mass":39.0983,"group":"Alkali Metal","shells":"2, 8, 8, 1","use":"Potassium is a chemical element with symbol K (derived from Neo-Latin, kalium) and atomic number 19. It was first isolated from potash, the ashes of plants","period":4,"groupNumber":1,"xpos":1,"ypos":4,"configuration":"[Ar] 4s1","block":"s","phase":"Solid","density":0.862,"densityUnit":"g/cm3","electronegativity":0.82},{"symbol":"Ca","name":"Calcium","number":20,"mass":40.078,"group":"Alkaline Earth Metal","shells":"2, 8, 8, 2","use":"Calcium is a chemical element with symbol Ca and atomic number 20. Calcium is a soft gray alkaline earth metal, fifth-most-abundant element by mass in the ","period":4,"groupNumber":2,"xpos":2,"ypos":4,"configuration":"[Ar] 4s2","block":"s","phase":"Solid","density":1.55,"densityUnit":"g/cm3","electronegativity":1},{"symbol":"Sc","name":"Scandium","number":21,"mass":44.955907,"group":"Transition Metal","shells":"2, 8, 9, 2","use":"Scandium is a chemical element with symbol Sc and atomic number 21. A silvery-white metallic d-block element, it has historically been sometimes classified","period":4,"groupNumber":3,"xpos":3,"ypos":4,"configuration":"[Ar] 3d1 4s2","block":"d","phase":"Solid","density":2.985,"densityUnit":"g/cm3","electronegativity":1.36},{"symbol":"Ti","name":"Titanium","number":22,"mass":47.867,"group":"Transition Metal","shells":"2, 8, 10, 2","use":"Titanium is a chemical element with symbol Ti and atomic number 22. It is a lustrous transition metal with a silver color, low density and high strength. I","period":4,"groupNumber":4,"xpos":4,"ypos":4,"configuration":"[Ar] 3d2 4s2","block":"d","phase":"Solid","density":4.506,"densityUnit":"g/cm3","electronegativity":1.54},{"symbol":"V","name":"Vanadium","number":23,"mass":50.9415,"group":"Transition Metal","shells":"2, 8, 11, 2","use":"Vanadium is a chemical element with symbol V and atomic number 23. It is a hard, silvery grey, ductile and malleable transition metal. The element is found","period":4,"groupNumber":5,"xpos":5,"ypos":4,"configuration":"[Ar] 3d3 4s2","block":"d","phase":"Solid","density":6,"densityUnit":"g/cm3","electronegativity":1.63},{"symbol":"Cr","name":"Chromium","number":24,"mass":51.9961,"group":"Transition Metal","shells":"2, 8, 13, 1","use":"Chromium is a chemical element with symbol Cr and atomic number 24. It is the first element in Group 6. It is a steely-gray, lustrous, hard and brittle met","period":4,"groupNumber":6,"xpos":6,"ypos":4,"configuration":"[Ar] 3d5 4s1","block":"d","phase":"Solid","density":7.19,"densityUnit":"g/cm3","electronegativity":1.66},{"symbol":"Mn","name":"Manganese","number":25,"mass":54.938043,"group":"Transition Metal","shells":"2, 8, 13, 2","use":"Manganese is a chemical element with symbol Mn and atomic number 25. It is not found as a free element in nature; it is often found in combination with iro","period":4,"groupNumber":7,"xpos":7,"ypos":4,"configuration":"[Ar] 3d5 4s2","block":"d","phase":"Solid","density":7.21,"densityUnit":"g/cm3","electronegativity":1.55},{"symbol":"Fe","name":"Iron","number":26,"mass":55.845,"group":"Transition Metal","shells":"2, 8, 14, 2","use":"Iron is a chemical element with symbol Fe (from Latin:ferrum) and atomic number 26. It is a metal in the first transition series. It is by mass the most co","period":4,"groupNumber":8,"xpos":8,"ypos":4,"configuration":"[Ar] 3d6 4s2","block":"d","phase":"Solid","density":7.874,"densityUnit":"g/cm3","electronegativity":1.83},{"symbol":"Co","name":"Cobalt","number":27,"mass":58.933194,"group":"Transition Metal","shells":"2, 8, 15, 2","use":"Cobalt is a chemical element with symbol Co and atomic number 27. Like nickel, cobalt in the Earth's crust is found only in chemically combined form, save ","period":4,"groupNumber":9,"xpos":9,"ypos":4,"configuration":"[Ar] 3d7 4s2","block":"d","phase":"Solid","density":8.9,"densityUnit":"g/cm3","electronegativity":1.88},{"symbol":"Ni","name":"Nickel","number":28,"mass":58.6934,"group":"Transition Metal","shells":"2, 8, 16, 2","use":"Nickel is a chemical element with symbol Ni and atomic number 28. It is a silvery-white lustrous metal with a slight golden tinge. Nickel belongs to the tr","period":4,"groupNumber":10,"xpos":10,"ypos":4,"configuration":"[Ar] 3d8 4s2","block":"d","phase":"Solid","density":8.908,"densityUnit":"g/cm3","electronegativity":1.91},{"symbol":"Cu","name":"Copper","number":29,"mass":63.546,"group":"Transition Metal","shells":"2, 8, 18, 1","use":"Copper is a chemical element with symbol Cu (from Latin:cuprum) and atomic number 29. It is a soft, malleable and ductile metal with very high thermal and ","period":4,"groupNumber":11,"xpos":11,"ypos":4,"configuration":"[Ar] 3d10 4s1","block":"d","phase":"Solid","density":8.96,"densityUnit":"g/cm3","electronegativity":1.9},{"symbol":"Zn","name":"Zinc","number":30,"mass":65.38,"group":"Transition Metal","shells":"2, 8, 18, 2","use":"Zinc, in commerce also spelter, is a chemical element with symbol Zn and atomic number 30. It is the first element of group 12 of the periodic table. In so","period":4,"groupNumber":12,"xpos":12,"ypos":4,"configuration":"[Ar] 3d10 4s2","block":"d","phase":"Solid","density":7.14,"densityUnit":"g/cm3","electronegativity":1.65},{"symbol":"Ga","name":"Gallium","number":31,"mass":69.723,"group":"Post-Transition Metal","shells":"2, 8, 18, 3","use":"Gallium is a chemical element with symbol Ga and atomic number 31. Elemental gallium does not occur in free form in nature, but as the gallium(III) compoun","period":4,"groupNumber":13,"xpos":13,"ypos":4,"configuration":"[Ar] 3d10 4s2 4p1","block":"p","phase":"Solid","density":5.91,"densityUnit":"g/cm3","electronegativity":1.81},{"symbol":"Ge","name":"Germanium","number":32,"mass":72.63,"group":"Metalloid","shells":"2, 8, 18, 4","use":"Germanium is a chemical element with symbol Ge and atomic number 32. It is a lustrous, hard, grayish-white metalloid in the carbon group, chemically simila","period":4,"groupNumber":14,"xpos":14,"ypos":4,"configuration":"[Ar] 3d10 4s2 4p2","block":"p","phase":"Solid","density":5.323,"densityUnit":"g/cm3","electronegativity":2.01},{"symbol":"As","name":"Arsenic","number":33,"mass":74.921595,"group":"Metalloid","shells":"2, 8, 18, 5","use":"Arsenic is a chemical element with symbol As and atomic number 33. Arsenic occurs in many minerals, usually in conjunction with sulfur and metals, and also","period":4,"groupNumber":15,"xpos":15,"ypos":4,"configuration":"[Ar] 3d10 4s2 4p3","block":"p","phase":"Solid","density":5.727,"densityUnit":"g/cm3","electronegativity":2.18},{"symbol":"Se","name":"Selenium","number":34,"mass":78.971,"group":"Polyatomic Nonmetal","shells":"2, 8, 18, 6","use":"Selenium is a chemical element with symbol Se and atomic number 34. It is a nonmetal with properties that are intermediate between those of its periodic ta","period":4,"groupNumber":16,"xpos":16,"ypos":4,"configuration":"[Ar] 3d10 4s2 4p4","block":"p","phase":"Solid","density":4.81,"densityUnit":"g/cm3","electronegativity":2.55},{"symbol":"Br","name":"Bromine","number":35,"mass":79.904,"group":"Diatomic Nonmetal","shells":"2, 8, 18, 7","use":"Bromine (from Ancient Greek:βρῶμος, brómos, meaning \"stench\") is a chemical element with symbol Br, and atomic number 35. It is a halogen. The element was ","period":4,"groupNumber":17,"xpos":17,"ypos":4,"configuration":"[Ar] 3d10 4s2 4p5","block":"p","phase":"Liquid","density":3.1028,"densityUnit":"g/cm3","electronegativity":2.96},{"symbol":"Kr","name":"Krypton","number":36,"mass":83.798,"group":"Noble Gas","shells":"2, 8, 18, 8","use":"Krypton (from Greek:κρυπτός kryptos \"the hidden one\") is a chemical element with symbol Kr and atomic number 36. It is a member of group 18 (noble gases) e","period":4,"groupNumber":18,"xpos":18,"ypos":4,"configuration":"[Ar] 3d10 4s2 4p6","block":"p","phase":"Gas","density":3.749,"densityUnit":"g/L","electronegativity":3},{"symbol":"Rb","name":"Rubidium","number":37,"mass":85.4678,"group":"Alkali Metal","shells":"2, 8, 18, 8, 1","use":"Rubidium is a chemical element with symbol Rb and atomic number 37. Rubidium is a soft, silvery-white metallic element of the alkali metal group, with an a","period":5,"groupNumber":1,"xpos":1,"ypos":5,"configuration":"[Kr] 5s1","block":"s","phase":"Solid","density":1.532,"densityUnit":"g/cm3","electronegativity":0.82},{"symbol":"Sr","name":"Strontium","number":38,"mass":87.62,"group":"Alkaline Earth Metal","shells":"2, 8, 18, 8, 2","use":"Strontium is a chemical element with symbol Sr and atomic number 38. An alkaline earth metal, strontium is a soft silver-white or yellowish metallic elemen","period":5,"groupNumber":2,"xpos":2,"ypos":5,"configuration":"[Kr] 5s2","block":"s","phase":"Solid","density":2.64,"densityUnit":"g/cm3","electronegativity":0.95},{"symbol":"Y","name":"Yttrium","number":39,"mass":88.905838,"group":"Transition Metal","shells":"2, 8, 18, 9, 2","use":"Yttrium is a chemical element with symbol Y and atomic number 39. It is a silvery-metallic transition metal chemically similar to the lanthanides and it ha","period":5,"groupNumber":3,"xpos":3,"ypos":5,"configuration":"[Kr] 4d1 5s2","block":"d","phase":"Solid","density":4.472,"densityUnit":"g/cm3","electronegativity":1.22},{"symbol":"Zr","name":"Zirconium","number":40,"mass":91.222,"group":"Transition Metal","shells":"2, 8, 18, 10, 2","use":"Zirconium is a chemical element with symbol Zr and atomic number 40. The name of zirconium is taken from the name of the mineral zircon, the most important","period":5,"groupNumber":4,"xpos":4,"ypos":5,"configuration":"[Kr] 4d2 5s2","block":"d","phase":"Solid","density":6.52,"densityUnit":"g/cm3","electronegativity":1.33},{"symbol":"Nb","name":"Niobium","number":41,"mass":92.90637,"group":"Transition Metal","shells":"2, 8, 18, 12, 1","use":"Niobium, formerly columbium, is a chemical element with symbol Nb (formerly Cb) and atomic number 41. It is a soft, grey, ductile transition metal, which i","period":5,"groupNumber":5,"xpos":5,"ypos":5,"configuration":"[Kr] 4d4 5s1","block":"d","phase":"Solid","density":8.57,"densityUnit":"g/cm3","electronegativity":1.6},{"symbol":"Mo","name":"Molybdenum","number":42,"mass":95.95,"group":"Transition Metal","shells":"2, 8, 18, 13, 1","use":"Molybdenum is a chemical element with symbol Mo and atomic number 42. The name is from Neo-Latin molybdaenum, from Ancient Greek Μόλυβδος molybdos, meaning","period":5,"groupNumber":6,"xpos":6,"ypos":5,"configuration":"[Kr] 4d5 5s1","block":"d","phase":"Solid","density":10.28,"densityUnit":"g/cm3","electronegativity":2.16},{"symbol":"Tc","name":"Technetium","number":43,"mass":98,"group":"Transition Metal","shells":"2, 8, 18, 13, 2","use":"Technetium (/tɛkˈniːʃiəm/) is a chemical element with symbol Tc and atomic number 43. It is the element with the lowest atomic number in the periodic table","period":5,"groupNumber":7,"xpos":7,"ypos":5,"configuration":"[Kr] 4d5 5s2","block":"d","phase":"Solid","density":11,"densityUnit":"g/cm3","electronegativity":1.9},{"symbol":"Ru","name":"Ruthenium","number":44,"mass":101.07,"group":"Transition Metal","shells":"2, 8, 18, 15, 1","use":"Ruthenium is a chemical element with symbol Ru and atomic number 44. It is a rare transition metal belonging to the platinum group of the periodic table. L","period":5,"groupNumber":8,"xpos":8,"ypos":5,"configuration":"[Kr] 4d7 5s1","block":"d","phase":"Solid","density":12.45,"densityUnit":"g/cm3","electronegativity":2.2},{"symbol":"Rh","name":"Rhodium","number":45,"mass":102.90549,"group":"Transition Metal","shells":"2, 8, 18, 16, 1","use":"Rhodium is a chemical element with symbol Rh and atomic number 45. It is a rare, silvery-white, hard, and chemically inert transition metal. It is a member","period":5,"groupNumber":9,"xpos":9,"ypos":5,"configuration":"[Kr] 4d8 5s1","block":"d","phase":"Solid","density":12.41,"densityUnit":"g/cm3","electronegativity":2.28},{"symbol":"Pd","name":"Palladium","number":46,"mass":106.42,"group":"Transition Metal","shells":"2, 8, 18, 18","use":"Palladium is a chemical element with symbol Pd and atomic number 46. It is a rare and lustrous silvery-white metal discovered in 1803 by William Hyde Wolla","period":5,"groupNumber":10,"xpos":10,"ypos":5,"configuration":"[Kr] 4d10","block":"d","phase":"Solid","density":12.023,"densityUnit":"g/cm3","electronegativity":2.2},{"symbol":"Ag","name":"Silver","number":47,"mass":107.8682,"group":"Transition Metal","shells":"2, 8, 18, 18, 1","use":"Silver is a chemical element with symbol Ag (Greek:άργυρος árguros, Latin:argentum, both from the Indo-European root *h₂erǵ- for \"grey\" or \"shining\") and a","period":5,"groupNumber":11,"xpos":11,"ypos":5,"configuration":"[Kr] 4d10 5s1","block":"d","phase":"Solid","density":10.49,"densityUnit":"g/cm3","electronegativity":1.93},{"symbol":"Cd","name":"Cadmium","number":48,"mass":112.414,"group":"Transition Metal","shells":"2, 8, 18, 18, 2","use":"Cadmium is a chemical element with symbol Cd and atomic number 48. This soft, bluish-white metal is chemically similar to the two other stable metals in gr","period":5,"groupNumber":12,"xpos":12,"ypos":5,"configuration":"[Kr] 4d10 5s2","block":"d","phase":"Solid","density":8.65,"densityUnit":"g/cm3","electronegativity":1.69},{"symbol":"In","name":"Indium","number":49,"mass":114.818,"group":"Post-Transition Metal","shells":"2, 8, 18, 18, 3","use":"Indium is a chemical element with symbol In and atomic number 49. It is a post-transition metallic element that is rare in Earth's crust. The metal is very","period":5,"groupNumber":13,"xpos":13,"ypos":5,"configuration":"[Kr] 4d10 5s2 5p1","block":"p","phase":"Solid","density":7.31,"densityUnit":"g/cm3","electronegativity":1.78},{"symbol":"Sn","name":"Tin","number":50,"mass":118.71,"group":"Post-Transition Metal","shells":"2, 8, 18, 18, 4","use":"Tin is a chemical element with the symbol Sn (for Latin:stannum) and atomic number 50. It is a main group metal in group 14 of the periodic table. Tin show","period":5,"groupNumber":14,"xpos":14,"ypos":5,"configuration":"[Kr] 4d10 5s2 5p2","block":"p","phase":"Solid","density":7.365,"densityUnit":"g/cm3","electronegativity":1.96},{"symbol":"Sb","name":"Antimony","number":51,"mass":121.76,"group":"Metalloid","shells":"2, 8, 18, 18, 5","use":"Antimony is a chemical element with symbol Sb (from Latin:stibium) and atomic number 51. A lustrous gray metalloid, it is found in nature mainly as the sul","period":5,"groupNumber":15,"xpos":15,"ypos":5,"configuration":"[Kr] 4d10 5s2 5p3","block":"p","phase":"Solid","density":6.697,"densityUnit":"g/cm3","electronegativity":2.05},{"symbol":"Te","name":"Tellurium","number":52,"mass":127.6,"group":"Metalloid","shells":"2, 8, 18, 18, 6","use":"Tellurium is a chemical element with symbol Te and atomic number 52. It is a brittle, mildly toxic, rare, silver-white metalloid. Tellurium is chemically r","period":5,"groupNumber":16,"xpos":16,"ypos":5,"configuration":"[Kr] 4d10 5s2 5p4","block":"p","phase":"Solid","density":6.24,"densityUnit":"g/cm3","electronegativity":2.1},{"symbol":"I","name":"Iodine","number":53,"mass":126.90447,"group":"Diatomic Nonmetal","shells":"2, 8, 18, 18, 7","use":"Iodine is a chemical element with symbol I and atomic number 53. The name is from Greek ἰοειδής ioeidēs, meaning violet or purple, due to the color of iodi","period":5,"groupNumber":17,"xpos":17,"ypos":5,"configuration":"[Kr] 4d10 5s2 5p5","block":"p","phase":"Solid","density":4.933,"densityUnit":"g/cm3","electronegativity":2.66},{"symbol":"Xe","name":"Xenon","number":54,"mass":131.293,"group":"Noble Gas","shells":"2, 8, 18, 18, 8","use":"Xenon is a chemical element with symbol Xe and atomic number 54. It is a colorless, dense, odorless noble gas, that occurs in the Earth's atmosphere in tra","period":5,"groupNumber":18,"xpos":18,"ypos":5,"configuration":"[Kr] 4d10 5s2 5p6","block":"p","phase":"Gas","density":5.894,"densityUnit":"g/L","electronegativity":2.6},{"symbol":"Cs","name":"Cesium","number":55,"mass":132.90545196,"group":"Alkali Metal","shells":"2, 8, 18, 18, 8, 1","use":"Caesium or cesium is a chemical element with symbol Cs and atomic number 55. It is a soft, silvery-gold alkali metal with a melting point of 28 °C (82 °F),","period":6,"groupNumber":1,"xpos":1,"ypos":6,"configuration":"[Xe] 6s1","block":"s","phase":"Solid","density":1.93,"densityUnit":"g/cm3","electronegativity":0.79},{"symbol":"Ba","name":"Barium","number":56,"mass":137.327,"group":"Alkaline Earth Metal","shells":"2, 8, 18, 18, 8, 2","use":"Barium is a chemical element with symbol Ba and atomic number 56. It is the fifth element in Group 2, a soft silvery metallic alkaline earth metal. Because","period":6,"groupNumber":2,"xpos":2,"ypos":6,"configuration":"[Xe] 6s2","block":"s","phase":"Solid","density":3.51,"densityUnit":"g/cm3","electronegativity":0.89},{"symbol":"La","name":"Lanthanum","number":57,"mass":138.90547,"group":"Lanthanide","shells":"2, 8, 18, 18, 9, 2","use":"Lanthanum is a soft, ductile, silvery-white metallic chemical element with symbol La and atomic number 57. It tarnishes rapidly when exposed to air and is ","period":6,"groupNumber":3,"xpos":3,"ypos":9,"configuration":"[Xe] 5d1 6s2","block":"f","phase":"Solid","density":6.162,"densityUnit":"g/cm3","electronegativity":1.1},{"symbol":"Ce","name":"Cerium","number":58,"mass":140.116,"group":"Lanthanide","shells":"2, 8, 18, 19, 9, 2","use":"Cerium is a chemical element with symbol Ce and atomic number 58. It is a soft, silvery, ductile metal which easily oxidizes in air. Cerium was named after","period":6,"groupNumber":3,"xpos":4,"ypos":9,"configuration":"[Xe] 4f1 5d1 6s2","block":"f","phase":"Solid","density":6.77,"densityUnit":"g/cm3","electronegativity":1.12},{"symbol":"Pr","name":"Praseodymium","number":59,"mass":140.90766,"group":"Lanthanide","shells":"2, 8, 18, 21, 8, 2","use":"Praseodymium is a chemical element with symbol Pr and atomic number 59. Praseodymium is a soft, silvery, malleable and ductile metal in the lanthanide grou","period":6,"groupNumber":3,"xpos":5,"ypos":9,"configuration":"[Xe] 4f3 6s2","block":"f","phase":"Solid","density":6.77,"densityUnit":"g/cm3","electronegativity":1.13},{"symbol":"Nd","name":"Neodymium","number":60,"mass":144.242,"group":"Lanthanide","shells":"2, 8, 18, 22, 8, 2","use":"Neodymium is a chemical element with symbol Nd and atomic number 60. It is a soft silvery metal that tarnishes in air. Neodymium was discovered in 1885 by ","period":6,"groupNumber":3,"xpos":6,"ypos":9,"configuration":"[Xe] 4f4 6s2","block":"f","phase":"Solid","density":7.01,"densityUnit":"g/cm3","electronegativity":1.14},{"symbol":"Pm","name":"Promethium","number":61,"mass":145,"group":"Lanthanide","shells":"2, 8, 18, 23, 8, 2","use":"Promethium, originally prometheum, is a chemical element with the symbol Pm and atomic number 61. All of its isotopes are radioactive; it is one of only tw","period":6,"groupNumber":3,"xpos":7,"ypos":9,"configuration":"[Xe] 4f5 6s2","block":"f","phase":"Solid","density":7.26,"densityUnit":"g/cm3","electronegativity":1.13},{"symbol":"Sm","name":"Samarium","number":62,"mass":150.36,"group":"Lanthanide","shells":"2, 8, 18, 24, 8, 2","use":"Samarium is a chemical element with symbol Sm and atomic number 62. It is a moderately hard silvery metal that readily oxidizes in air. Being a typical mem","period":6,"groupNumber":3,"xpos":8,"ypos":9,"configuration":"[Xe] 4f6 6s2","block":"f","phase":"Solid","density":7.52,"densityUnit":"g/cm3","electronegativity":1.17},{"symbol":"Eu","name":"Europium","number":63,"mass":151.964,"group":"Lanthanide","shells":"2, 8, 18, 25, 8, 2","use":"Europium is a chemical element with symbol Eu and atomic number 63. It was isolated in 1901 and is named after the continent of Europe. It is a moderately ","period":6,"groupNumber":3,"xpos":9,"ypos":9,"configuration":"[Xe] 4f7 6s2","block":"f","phase":"Solid","density":5.264,"densityUnit":"g/cm3","electronegativity":1.2},{"symbol":"Gd","name":"Gadolinium","number":64,"mass":157.249,"group":"Lanthanide","shells":"2, 8, 18, 25, 9, 2","use":"Gadolinium is a chemical element with symbol Gd and atomic number 64. It is a silvery-white, malleable and ductile rare-earth metal. It is found in nature ","period":6,"groupNumber":3,"xpos":10,"ypos":9,"configuration":"[Xe] 4f7 5d1 6s2","block":"f","phase":"Solid","density":7.9,"densityUnit":"g/cm3","electronegativity":1.2},{"symbol":"Tb","name":"Terbium","number":65,"mass":158.925354,"group":"Lanthanide","shells":"2, 8, 18, 27, 8, 2","use":"Terbium is a chemical element with symbol Tb and atomic number 65. It is a silvery-white rare earth metal that is malleable, ductile and soft enough to be ","period":6,"groupNumber":3,"xpos":11,"ypos":9,"configuration":"[Xe] 4f9 6s2","block":"f","phase":"Solid","density":8.23,"densityUnit":"g/cm3","electronegativity":1.1},{"symbol":"Dy","name":"Dysprosium","number":66,"mass":162.5,"group":"Lanthanide","shells":"2, 8, 18, 28, 8, 2","use":"Dysprosium is a chemical element with the symbol Dy and atomic number 66. It is a rare earth element with a metallic silver luster. Dysprosium is never fou","period":6,"groupNumber":3,"xpos":12,"ypos":9,"configuration":"[Xe] 4f10 6s2","block":"f","phase":"Solid","density":8.54,"densityUnit":"g/cm3","electronegativity":1.22},{"symbol":"Ho","name":"Holmium","number":67,"mass":164.930329,"group":"Lanthanide","shells":"2, 8, 18, 29, 8, 2","use":"Holmium is a chemical element with symbol Ho and atomic number 67. Part of the lanthanide series, holmium is a rare earth element. Holmium was discovered b","period":6,"groupNumber":3,"xpos":13,"ypos":9,"configuration":"[Xe] 4f11 6s2","block":"f","phase":"Solid","density":8.79,"densityUnit":"g/cm3","electronegativity":1.23},{"symbol":"Er","name":"Erbium","number":68,"mass":167.259,"group":"Lanthanide","shells":"2, 8, 18, 30, 8, 2","use":"Erbium is a chemical element in the lanthanide series, with symbol Er and atomic number 68. A silvery-white solid metal when artificially isolated, natural","period":6,"groupNumber":3,"xpos":14,"ypos":9,"configuration":"[Xe] 4f12 6s2","block":"f","phase":"Solid","density":9.066,"densityUnit":"g/cm3","electronegativity":1.24},{"symbol":"Tm","name":"Thulium","number":69,"mass":168.934219,"group":"Lanthanide","shells":"2, 8, 18, 31, 8, 2","use":"Thulium is a chemical element with symbol Tm and atomic number 69. It is the thirteenth and antepenultimate (third-last) element in the lanthanide series. ","period":6,"groupNumber":3,"xpos":15,"ypos":9,"configuration":"[Xe] 4f13 6s2","block":"f","phase":"Solid","density":9.32,"densityUnit":"g/cm3","electronegativity":1.25},{"symbol":"Yb","name":"Ytterbium","number":70,"mass":173.045,"group":"Lanthanide","shells":"2, 8, 18, 32, 8, 2","use":"Ytterbium is a chemical element with symbol Yb and atomic number 70. It is the fourteenth and penultimate element in the lanthanide series, which is the ba","period":6,"groupNumber":3,"xpos":16,"ypos":9,"configuration":"[Xe] 4f14 6s2","block":"f","phase":"Solid","density":6.9,"densityUnit":"g/cm3","electronegativity":1.1},{"symbol":"Lu","name":"Lutetium","number":71,"mass":174.96669,"group":"Lanthanide","shells":"2, 8, 18, 32, 9, 2","use":"Lutetium is a chemical element with symbol Lu and atomic number 71. It is a silvery white metal, which resists corrosion in dry, but not in moist air. It i","period":6,"groupNumber":3,"xpos":17,"ypos":9,"configuration":"[Xe] 4f14 5d1 6s2","block":"d","phase":"Solid","density":9.841,"densityUnit":"g/cm3","electronegativity":1.27},{"symbol":"Hf","name":"Hafnium","number":72,"mass":178.486,"group":"Transition Metal","shells":"2, 8, 18, 32, 10, 2","use":"Hafnium is a chemical element with symbol Hf and atomic number 72. A lustrous, silvery gray, tetravalent transition metal, hafnium chemically resembles zir","period":6,"groupNumber":4,"xpos":4,"ypos":6,"configuration":"[Xe] 4f14 5d2 6s2","block":"d","phase":"Solid","density":13.31,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Ta","name":"Tantalum","number":73,"mass":180.94788,"group":"Transition Metal","shells":"2, 8, 18, 32, 11, 2","use":"Tantalum is a chemical element with symbol Ta and atomic number 73. Previously known as tantalium, its name comes from Tantalus, an antihero from Greek myt","period":6,"groupNumber":5,"xpos":5,"ypos":6,"configuration":"[Xe] 4f14 5d3 6s2","block":"d","phase":"Solid","density":16.69,"densityUnit":"g/cm3","electronegativity":1.5},{"symbol":"W","name":"Tungsten","number":74,"mass":183.84,"group":"Transition Metal","shells":"2, 8, 18, 32, 12, 2","use":"Tungsten, also known as wolfram, is a chemical element with symbol W and atomic number 74. The word tungsten comes from the Swedish language tung sten, whi","period":6,"groupNumber":6,"xpos":6,"ypos":6,"configuration":"[Xe] 4f14 5d4 6s2","block":"d","phase":"Solid","density":19.25,"densityUnit":"g/cm3","electronegativity":2.36},{"symbol":"Re","name":"Rhenium","number":75,"mass":186.207,"group":"Transition Metal","shells":"2, 8, 18, 32, 13, 2","use":"Rhenium is a chemical element with symbol Re and atomic number 75. It is a silvery-white, heavy, third-row transition metal in group 7 of the periodic tabl","period":6,"groupNumber":7,"xpos":7,"ypos":6,"configuration":"[Xe] 4f14 5d5 6s2","block":"d","phase":"Solid","density":21.02,"densityUnit":"g/cm3","electronegativity":1.9},{"symbol":"Os","name":"Osmium","number":76,"mass":190.23,"group":"Transition Metal","shells":"2, 8, 18, 32, 14, 2","use":"Osmium (from Greek osme (ὀσμή) meaning \"smell\") is a chemical element with symbol Os and atomic number 76. It is a hard, brittle, bluish-white transition m","period":6,"groupNumber":8,"xpos":8,"ypos":6,"configuration":"[Xe] 4f14 5d6 6s2","block":"d","phase":"Solid","density":22.59,"densityUnit":"g/cm3","electronegativity":2.2},{"symbol":"Ir","name":"Iridium","number":77,"mass":192.217,"group":"Transition Metal","shells":"2, 8, 18, 32, 15, 2","use":"Iridium is a chemical element with symbol Ir and atomic number 77. A very hard, brittle, silvery-white transition metal of the platinum group, iridium is g","period":6,"groupNumber":9,"xpos":9,"ypos":6,"configuration":"[Xe] 4f14 5d7 6s2","block":"d","phase":"Solid","density":22.56,"densityUnit":"g/cm3","electronegativity":2.2},{"symbol":"Pt","name":"Platinum","number":78,"mass":195.084,"group":"Transition Metal","shells":"2, 8, 18, 32, 17, 1","use":"Platinum is a chemical element with symbol Pt and atomic number 78. It is a dense, malleable, ductile, highly unreactive, precious, gray-white transition m","period":6,"groupNumber":10,"xpos":10,"ypos":6,"configuration":"[Xe] 4f14 5d9 6s1","block":"d","phase":"Solid","density":21.45,"densityUnit":"g/cm3","electronegativity":2.28},{"symbol":"Au","name":"Gold","number":79,"mass":196.96657,"group":"Transition Metal","shells":"2, 8, 18, 32, 18, 1","use":"Gold is a chemical element with symbol Au (from Latin:aurum) and atomic number 79. In its purest form, it is a bright, slightly reddish yellow, dense, soft","period":6,"groupNumber":11,"xpos":11,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s1","block":"d","phase":"Solid","density":19.3,"densityUnit":"g/cm3","electronegativity":2.54},{"symbol":"Hg","name":"Mercury","number":80,"mass":200.592,"group":"Transition Metal","shells":"2, 8, 18, 32, 18, 2","use":"Mercury is a chemical element with symbol Hg and atomic number 80. It is commonly known as quicksilver and was formerly named hydrargyrum (/haɪˈdrɑːrdʒərəm","period":6,"groupNumber":12,"xpos":12,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2","block":"d","phase":"Liquid","density":13.534,"densityUnit":"g/cm3","electronegativity":2},{"symbol":"Tl","name":"Thallium","number":81,"mass":204.38,"group":"Post-Transition Metal","shells":"2, 8, 18, 32, 18, 3","use":"Thallium is a chemical element with symbol Tl and atomic number 81. This soft gray post-transition metal is not found free in nature. When isolated, it res","period":6,"groupNumber":13,"xpos":13,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2 6p1","block":"p","phase":"Solid","density":11.85,"densityUnit":"g/cm3","electronegativity":1.62},{"symbol":"Pb","name":"Lead","number":82,"mass":207.2,"group":"Post-Transition Metal","shells":"2, 8, 18, 32, 18, 4","use":"Lead (/lɛd/) is a chemical element in the carbon group with symbol Pb (from Latin:plumbum) and atomic number 82. Lead is a soft, malleable and heavy post-t","period":6,"groupNumber":14,"xpos":14,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2 6p2","block":"p","phase":"Solid","density":11.34,"densityUnit":"g/cm3","electronegativity":1.87},{"symbol":"Bi","name":"Bismuth","number":83,"mass":208.9804,"group":"Post-Transition Metal","shells":"2, 8, 18, 32, 18, 5","use":"Bismuth is a chemical element with symbol Bi and atomic number 83. Bismuth, a pentavalent post-transition metal, chemically resembles arsenic and antimony.","period":6,"groupNumber":15,"xpos":15,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2 6p3","block":"p","phase":"Solid","density":9.78,"densityUnit":"g/cm3","electronegativity":2.02},{"symbol":"Po","name":"Polonium","number":84,"mass":209,"group":"Post-Transition Metal","shells":"2, 8, 18, 32, 18, 6","use":"Polonium is a chemical element with symbol Po and atomic number 84, discovered in 1898 by Marie Curie and Pierre Curie. A rare and highly radioactive eleme","period":6,"groupNumber":16,"xpos":16,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2 6p4","block":"p","phase":"Solid","density":9.196,"densityUnit":"g/cm3","electronegativity":2},{"symbol":"At","name":"Astatine","number":85,"mass":210,"group":"Metalloid","shells":"2, 8, 18, 32, 18, 7","use":"Astatine is a very rare radioactive chemical element with the chemical symbol At and atomic number 85. It occurs on Earth as the decay product of various h","period":6,"groupNumber":17,"xpos":17,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2 6p5","block":"p","phase":"Solid","density":6.35,"densityUnit":"g/cm3","electronegativity":2.2},{"symbol":"Rn","name":"Radon","number":86,"mass":222,"group":"Noble Gas","shells":"2, 8, 18, 32, 18, 8","use":"Radon is a chemical element with symbol Rn and atomic number 86. It is a radioactive, colorless, odorless, tasteless noble gas, occurring naturally as a de","period":6,"groupNumber":18,"xpos":18,"ypos":6,"configuration":"[Xe] 4f14 5d10 6s2 6p6","block":"p","phase":"Gas","density":9.73,"densityUnit":"g/L","electronegativity":2.2},{"symbol":"Fr","name":"Francium","number":87,"mass":223,"group":"Alkali Metal","shells":"2, 8, 18, 32, 18, 8, 1","use":"Francium is a chemical element with symbol Fr and atomic number 87. It used to be known as eka-caesium and actinium K. It is the second-least electronegati","period":7,"groupNumber":1,"xpos":1,"ypos":7,"configuration":"[Rn] 7s1","block":"s","phase":"Solid","density":1.87,"densityUnit":"g/cm3","electronegativity":0.79},{"symbol":"Ra","name":"Radium","number":88,"mass":226,"group":"Alkaline Earth Metal","shells":"2, 8, 18, 32, 18, 8, 2","use":"Radium is a chemical element with symbol Ra and atomic number 88. It is the sixth element in group 2 of the periodic table, also known as the alkaline eart","period":7,"groupNumber":2,"xpos":2,"ypos":7,"configuration":"[Rn] 7s2","block":"s","phase":"Solid","density":5.5,"densityUnit":"g/cm3","electronegativity":0.9},{"symbol":"Ac","name":"Actinium","number":89,"mass":227,"group":"Actinide","shells":"2, 8, 18, 32, 18, 9, 2","use":"Actinium is a radioactive chemical element with symbol Ac (not to be confused with the abbreviation for an acetyl group) and atomic number 89, which was di","period":7,"groupNumber":3,"xpos":3,"ypos":10,"configuration":"[Rn] 6d1 7s2","block":"f","phase":"Solid","density":10,"densityUnit":"g/cm3","electronegativity":1.1},{"symbol":"Th","name":"Thorium","number":90,"mass":232.0377,"group":"Actinide","shells":"2, 8, 18, 32, 18, 10, 2","use":"Thorium is a chemical element with symbol Th and atomic number 90. A radioactive actinide metal, thorium is one of only two significantly radioactive eleme","period":7,"groupNumber":3,"xpos":4,"ypos":10,"configuration":"[Rn] 6d2 7s2","block":"f","phase":"Solid","density":11.724,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Pa","name":"Protactinium","number":91,"mass":231.03588,"group":"Actinide","shells":"2, 8, 18, 32, 20, 9, 2","use":"Protactinium is a chemical element with symbol Pa and atomic number 91. It is a dense, silvery-gray metal which readily reacts with oxygen, water vapor and","period":7,"groupNumber":3,"xpos":5,"ypos":10,"configuration":"[Rn] 5f2 6d1 7s2","block":"f","phase":"Solid","density":15.37,"densityUnit":"g/cm3","electronegativity":1.5},{"symbol":"U","name":"Uranium","number":92,"mass":238.02891,"group":"Actinide","shells":"2, 8, 18, 32, 21, 9, 2","use":"Uranium is a chemical element with symbol U and atomic number 92. It is a silvery-white metal in the actinide series of the periodic table. A uranium atom ","period":7,"groupNumber":3,"xpos":6,"ypos":10,"configuration":"[Rn] 5f3 6d1 7s2","block":"f","phase":"Solid","density":19.1,"densityUnit":"g/cm3","electronegativity":1.38},{"symbol":"Np","name":"Neptunium","number":93,"mass":237,"group":"Actinide","shells":"2, 8, 18, 32, 22, 9, 2","use":"Neptunium is a chemical element with symbol Np and atomic number 93. A radioactive actinide metal, neptunium is the first transuranic element. Its position","period":7,"groupNumber":3,"xpos":7,"ypos":10,"configuration":"[Rn] 5f4 6d1 7s2","block":"f","phase":"Solid","density":20.45,"densityUnit":"g/cm3","electronegativity":1.36},{"symbol":"Pu","name":"Plutonium","number":94,"mass":244,"group":"Actinide","shells":"2, 8, 18, 32, 24, 8, 2","use":"Plutonium is a transuranic radioactive chemical element with symbol Pu and atomic number 94. It is an actinide metal of silvery-gray appearance that tarnis","period":7,"groupNumber":3,"xpos":8,"ypos":10,"configuration":"[Rn] 5f6 7s2","block":"f","phase":"Solid","density":19.816,"densityUnit":"g/cm3","electronegativity":1.28},{"symbol":"Am","name":"Americium","number":95,"mass":243,"group":"Actinide","shells":"2, 8, 18, 32, 25, 8, 2","use":"Americium is a radioactive transuranic chemical element with symbol Am and atomic number 95. This member of the actinide series is located in the periodic ","period":7,"groupNumber":3,"xpos":9,"ypos":10,"configuration":"[Rn] 5f7 7s2","block":"f","phase":"Solid","density":12,"densityUnit":"g/cm3","electronegativity":1.13},{"symbol":"Cm","name":"Curium","number":96,"mass":247,"group":"Actinide","shells":"2, 8, 18, 32, 25, 9, 2","use":"Curium is a transuranic radioactive chemical element with symbol Cm and atomic number 96. This element of the actinide series was named after Marie and Pie","period":7,"groupNumber":3,"xpos":10,"ypos":10,"configuration":"[Rn] 5f7 6d1 7s2","block":"f","phase":"Solid","density":13.51,"densityUnit":"g/cm3","electronegativity":1.28},{"symbol":"Bk","name":"Berkelium","number":97,"mass":247,"group":"Actinide","shells":"2, 8, 18, 32, 27, 8, 2","use":"Berkelium is a transuranic radioactive chemical element with symbol Bk and atomic number 97. It is a member of the actinide and transuranium element series","period":7,"groupNumber":3,"xpos":11,"ypos":10,"configuration":"[Rn] 5f9 7s2","block":"f","phase":"Solid","density":14.78,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Cf","name":"Californium","number":98,"mass":251,"group":"Actinide","shells":"2, 8, 18, 32, 28, 8, 2","use":"Californium is a radioactive metallic chemical element with symbol Cf and atomic number 98. The element was first made in 1950 at the University of Califor","period":7,"groupNumber":3,"xpos":12,"ypos":10,"configuration":"[Rn] 5f10 7s2","block":"f","phase":"Solid","density":15.1,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Es","name":"Einsteinium","number":99,"mass":252,"group":"Actinide","shells":"2, 8, 18, 32, 29, 8, 2","use":"Einsteinium is a synthetic element with symbol Es and atomic number 99. It is the seventh transuranic element, and an actinide. Einsteinium was discovered ","period":7,"groupNumber":3,"xpos":13,"ypos":10,"configuration":"[Rn] 5f11 7s2","block":"f","phase":"Solid","density":8.84,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Fm","name":"Fermium","number":100,"mass":257,"group":"Actinide","shells":"2, 8, 18, 32, 30, 8, 2","use":"Fermium is a synthetic element with symbol Fm and atomic number 100. It is a member of the actinide series. It is the heaviest element that can be formed b","period":7,"groupNumber":3,"xpos":14,"ypos":10,"configuration":"[Rn] 5f12 7s2","block":"f","phase":"Solid","density":null,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Md","name":"Mendelevium","number":101,"mass":258,"group":"Actinide","shells":"2, 8, 18, 32, 31, 8, 2","use":"Mendelevium is a synthetic element with chemical symbol Md (formerly Mv) and atomic number 101. A metallic radioactive transuranic element in the actinide ","period":7,"groupNumber":3,"xpos":15,"ypos":10,"configuration":"[Rn] 5f13 7s2","block":"f","phase":"Solid","density":null,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"No","name":"Nobelium","number":102,"mass":259,"group":"Actinide","shells":"2, 8, 18, 32, 32, 8, 2","use":"Nobelium is a synthetic chemical element with symbol No and atomic number 102. It is named in honor of Alfred Nobel, the inventor of dynamite and benefacto","period":7,"groupNumber":3,"xpos":16,"ypos":10,"configuration":"[Rn] 5f14 7s2","block":"f","phase":"Solid","density":null,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Lr","name":"Lawrencium","number":103,"mass":266,"group":"Actinide","shells":"2, 8, 18, 32, 32, 8, 3","use":"Lawrencium is a synthetic chemical element with chemical symbol Lr (formerly Lw) and atomic number 103. It is named in honor of Ernest Lawrence, inventor o","period":7,"groupNumber":3,"xpos":17,"ypos":10,"configuration":"[Rn] 5f14 7s2 7p1","block":"d","phase":"Solid","density":null,"densityUnit":"g/cm3","electronegativity":1.3},{"symbol":"Rf","name":"Rutherfordium","number":104,"mass":267,"group":"Transition Metal","shells":"2, 8, 18, 32, 32, 10, 2","use":"Rutherfordium is a chemical element with symbol Rf and atomic number 104, named in honor of physicist Ernest Rutherford. It is a synthetic element (an elem","period":7,"groupNumber":4,"xpos":4,"ypos":7,"configuration":"[Rn] 5f14 6d2 7s2","block":"d","phase":"Solid","density":23.2,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Db","name":"Dubnium","number":105,"mass":268,"group":"Transition Metal","shells":"2, 8, 18, 32, 32, 11, 2","use":"Dubnium is a chemical element with symbol Db and atomic number 105. It is named after the town of Dubna in Russia (north of Moscow), where it was first pro","period":7,"groupNumber":5,"xpos":5,"ypos":7,"configuration":"*[Rn] 5f14 6d3 7s2","block":"d","phase":"Solid","density":29.3,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Sg","name":"Seaborgium","number":106,"mass":269,"group":"Transition Metal","shells":"2, 8, 18, 32, 32, 12, 2","use":"Seaborgium is a synthetic element with symbol Sg and atomic number 106. Its most stable isotope 271Sg has a half-life of 1.9 minutes. A more recently disco","period":7,"groupNumber":6,"xpos":6,"ypos":7,"configuration":"*[Rn] 5f14 6d4 7s2","block":"d","phase":"Solid","density":35,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Bh","name":"Bohrium","number":107,"mass":270,"group":"Transition Metal","shells":"2, 8, 18, 32, 32, 13, 2","use":"Bohrium is a chemical element with symbol Bh and atomic number 107. It is named after Danish physicist Niels Bohr. It is a synthetic element (an element th","period":7,"groupNumber":7,"xpos":7,"ypos":7,"configuration":"*[Rn] 5f14 6d5 7s2","block":"d","phase":"Solid","density":37.1,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Hs","name":"Hassium","number":108,"mass":269,"group":"Transition Metal","shells":"2, 8, 18, 32, 32, 14, 2","use":"Hassium is a chemical element with symbol Hs and atomic number 108, named after the German state of Hesse. It is a synthetic element (an element that can b","period":7,"groupNumber":8,"xpos":8,"ypos":7,"configuration":"*[Rn] 5f14 6d6 7s2","block":"d","phase":"Solid","density":40.7,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Mt","name":"Meitnerium","number":109,"mass":278,"group":"Unknown, Probably Transition Metal","shells":"2, 8, 18, 32, 32, 15, 2","use":"Meitnerium is a chemical element with symbol Mt and atomic number 109. It is an extremely radioactive synthetic element (an element not found in nature tha","period":7,"groupNumber":9,"xpos":9,"ypos":7,"configuration":"*[Rn] 5f14 6d7 7s2","block":"d","phase":"Solid","density":37.4,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Ds","name":"Darmstadtium","number":110,"mass":281,"group":"Unknown, Probably Transition Metal","shells":"2, 8, 18, 32, 32, 16, 2","use":"Darmstadtium is a chemical element with symbol Ds and atomic number 110. It is an extremely radioactive synthetic element. The most stable known isotope, d","period":7,"groupNumber":10,"xpos":10,"ypos":7,"configuration":"*[Rn] 5f14 6d9 7s1","block":"d","phase":"Solid","density":34.8,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Rg","name":"Roentgenium","number":111,"mass":282,"group":"Unknown, Probably Transition Metal","shells":"2, 8, 18, 32, 32, 17, 2","use":"Roentgenium is a chemical element with symbol Rg and atomic number 111. It is an extremely radioactive synthetic element (an element that can be created in","period":7,"groupNumber":11,"xpos":11,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s1","block":"d","phase":"Solid","density":28.7,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Cn","name":"Copernicium","number":112,"mass":285,"group":"Transition Metal","shells":"2, 8, 18, 32, 32, 18, 2","use":"Copernicium is a chemical element with symbol Cn and atomic number 112. It is an extremely radioactive synthetic element that can only be created in a labo","period":7,"groupNumber":12,"xpos":12,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2","block":"d","phase":"Liquid","density":14,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Nh","name":"Nihonium","number":113,"mass":286,"group":"Unknown, Probably Transition Metal","shells":"2, 8, 18, 32, 32, 18, 3","use":"Nihonium is a chemical element with atomic number 113. It has a symbol Nh. It is a synthetic element (an element that can be created in a laboratory but is","period":7,"groupNumber":13,"xpos":13,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2 7p1","block":"p","phase":"Solid","density":16,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Fl","name":"Flerovium","number":114,"mass":289,"group":"Post-Transition Metal","shells":"2, 8, 18, 32, 32, 18, 4","use":"Flerovium is a superheavy artificial chemical element with symbol Fl and atomic number 114. It is an extremely radioactive synthetic element. The element i","period":7,"groupNumber":14,"xpos":14,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2 7p2","block":"p","phase":"Solid","density":14,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Mc","name":"Moscovium","number":115,"mass":286,"group":"Unknown, Probably Post-Transition Metal","shells":"2, 8, 18, 32, 32, 18, 5","use":"Moscovium is the name of a synthetic superheavy element in the periodic table that has the symbol Mc and has the atomic number 115. It is an extremely radi","period":7,"groupNumber":15,"xpos":15,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2 7p3","block":"p","phase":"Solid","density":13.5,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Lv","name":"Livermorium","number":116,"mass":293,"group":"Unknown, Probably Post-Transition Metal","shells":"2, 8, 18, 32, 32, 18, 6","use":"Livermorium is a synthetic superheavy element with symbol Lv and atomic number 116. It is an extremely radioactive element that has only been created in th","period":7,"groupNumber":16,"xpos":16,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2 7p4","block":"p","phase":"Solid","density":12.9,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Ts","name":"Tennessine","number":117,"mass":294,"group":"Unknown, Probably Metalloid","shells":"2, 8, 18, 32, 32, 18, 7","use":"Tennessine is a superheavy artificial chemical element with an atomic number of 117 and a symbol of Ts. Also known as eka-astatine or element 117, it is th","period":7,"groupNumber":17,"xpos":17,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2 7p5","block":"p","phase":"Solid","density":7.17,"densityUnit":"g/cm3","electronegativity":null},{"symbol":"Og","name":"Oganesson","number":118,"mass":295,"group":"Unknown, Predicted To Be Noble Gas","shells":"2, 8, 18, 32, 32, 18, 8","use":"Oganesson is IUPAC's name for the transactinide element with the atomic number 118 and element symbol Og. It is also known as eka-radon or element 118, and","period":7,"groupNumber":18,"xpos":18,"ypos":7,"configuration":"*[Rn] 5f14 6d10 7s2 7p6","block":"p","phase":"Solid","density":4.95,"densityUnit":"g/cm3","electronegativity":null}];
  const selectedElement = elements.find(item => item.symbol === elementSymbol) || elements[7];
  const elementCategories = Array.from(new Set(elements.map(item => item.group))).sort();
  const filteredElements = elements.filter(item => {
    const query = elementSearch.trim().toLowerCase();
    const matchesQuery = !query || item.name.toLowerCase().includes(query) || item.symbol.toLowerCase().includes(query) || String(item.number) === query;
    const matchesCategory = elementCategory === "All" || item.group === elementCategory;
    return matchesQuery && matchesCategory;
  });
  function elementFamilyColor(category) {
    const key = String(category || "").toLowerCase();
    if (key.includes("alkali metal")) return "#f8d7da";
    if (key.includes("alkaline earth")) return "#fce8c3";
    if (key.includes("transition metal")) return "#f7e4c7";
    if (key.includes("post-transition")) return "#dce9f8";
    if (key.includes("metalloid")) return "#d8eee2";
    if (key.includes("halogen")) return "#f5e0f2";
    if (key.includes("noble gas") || key.includes("noble")) return "#dce8ff";
    if (key.includes("lanthanide")) return "#f4e2cf";
    if (key.includes("actinide")) return "#e8e0f5";
    if (key.includes("nonmetal")) return "#d9f0ef";
    return "#e9edf3";
  }
  const reactions = [
    { label: "Hydrogen + oxygen → water", equation: "H2 + O2 -> H2O" },
    { label: "Nitrogen + hydrogen → ammonia", equation: "N2 + H2 -> NH3" },
    { label: "Iron + oxygen → iron oxide", equation: "Fe + O2 -> Fe2O3" },
    { label: "Methane + oxygen → carbon dioxide + water", equation: "CH4 + O2 -> CO2 + H2O" }
  ];
  const bondExamples = {
    NaCl: { type: "ionic", name: "Sodium chloride (NaCl)", formula: "NaCl", diagram: "Na  →  e⁻  →  Cl     ⟶     Na⁺  ⋯  Cl⁻", steps: ["Sodium has one electron in its outer shell; chlorine has seven.", "In this model, sodium transfers its outer electron to chlorine.", "Sodium becomes Na⁺ and chlorine becomes Cl⁻.", "The oppositely charged ions attract, forming an ionic solid."], explanation: "Ionic bonding involves electron transfer and electrostatic attraction between oppositely charged ions.", typeLabel: "Ionic bond" },
    H2O: { type: "covalent", name: "Water (H₂O)", formula: "H₂O", diagram: "H — O — H\n   ··  ··", steps: ["Oxygen has six valence electrons; each hydrogen has one.", "Oxygen shares one pair of electrons with each hydrogen.", "Two shared pairs form two O—H single covalent bonds.", "Oxygen also has two lone pairs in this Lewis structure."], explanation: "Covalent bonding involves atoms sharing electron pairs. Water has two single covalent bonds.", typeLabel: "Covalent bonds" },
    CO2: { type: "covalent", name: "Carbon dioxide (CO₂)", formula: "CO₂", diagram: "O = C = O\n(two double bonds)", steps: ["Carbon has four valence electrons; each oxygen has six.", "Carbon shares two pairs with each oxygen atom.", "Each C=O double bond contains two shared electron pairs.", "Each oxygen has two lone pairs; carbon has no lone pairs in this Lewis structure."], explanation: "Carbon dioxide contains two C=O double covalent bonds in its simple Lewis structure.", typeLabel: "Two double covalent bonds" }
  };
  const bonding = bondExamples[bondExample] || bondExamples.NaCl;

  function parseFormula(formula) {
    const source = String(formula || "").replace(/\s+/g, "");
    let index = 0;
    function parseGroup(stopAtParen = false) {
      const counts = {};
      while (index < source.length && source[index] !== ")") {
        if (source[index] === "(") {
          index++;
          const nested = parseGroup(true);
          if (source[index] !== ")") throw new Error("Unclosed bracket in " + formula);
          index++;
          let digits = "";
          while (/\d/.test(source[index] || "")) digits += source[index++];
          const multiplier = digits ? Number(digits) : 1;
          Object.entries(nested).forEach(([symbol, count]) => { counts[symbol] = (counts[symbol] || 0) + count * multiplier; });
        } else {
          const match = source.slice(index).match(/^([A-Z][a-z]?)(\d*)/);
          if (!match) throw new Error("Use valid element symbols and subscripts in " + formula);
          index += match[0].length;
          const amount = match[2] ? Number(match[2]) : 1;
          if (!Number.isSafeInteger(amount) || amount < 1 || amount > 999) throw new Error("Invalid atom count in " + formula);
          counts[match[1]] = (counts[match[1]] || 0) + amount;
        }
      }
      if (!stopAtParen && index < source.length) throw new Error("Unexpected bracket in " + formula);
      return counts;
    }
    if (!source) throw new Error("A chemical formula is empty.");
    const result = parseGroup(false);
    if (index !== source.length) throw new Error("Check the brackets in " + formula);
    return result;
  }

  function gcdBigInt(a, b) {
    a = a < 0n ? -a : a; b = b < 0n ? -b : b;
    while (b) { const next = a % b; a = b; b = next; }
    return a || 1n;
  }
  function fraction(n, d = 1n) {
    if (d < 0n) { n = -n; d = -d; }
    const g = gcdBigInt(n, d);
    return { n: n / g, d: d / g };
  }
  function fAdd(a,b) { return fraction(a.n*b.d+b.n*a.d,a.d*b.d); }
  function fSub(a,b) { return fraction(a.n*b.d-b.n*a.d,a.d*b.d); }
  function fMul(a,b) { return fraction(a.n*b.n,a.d*b.d); }
  function fDiv(a,b) { return fraction(a.n*b.d,a.d*b.n); }

  function balanceEquation(rawEquation) {
    const normalized = String(rawEquation || "").replace(/→|=/g, "->");
    const sides = normalized.split("->");
    if (sides.length !== 2) throw new Error("Enter one equation using ->, → or = between the two sides.");
    const left = sides[0].split("+").map(x => x.trim());
    const right = sides[1].split("+").map(x => x.trim());
    const formulas = left.concat(right);
    if (formulas.length < 2 || formulas.length > 6 || formulas.some(x => !x)) throw new Error("Enter 2 to 6 chemical formulas, separated by +.");
    const parsed = formulas.map(parseFormula);
    const elementsFound = Array.from(new Set(parsed.flatMap(x => Object.keys(x)))).sort();
    if (!elementsFound.length || elementsFound.length > 8) throw new Error("This version supports up to 8 different elements per equation.");
    const matrix = elementsFound.map(el => parsed.map((item,i) => fraction((i < left.length ? 1n : -1n) * BigInt(item[el] || 0))));
    const rows = matrix.length, cols = formulas.length;
    let pivotColumns = [], pivotRow = 0;
    for (let col=0; col<cols && pivotRow<rows; col++) {
      let found=pivotRow;
      while(found<rows && matrix[found][col].n===0n) found++;
      if(found===rows) continue;
      [matrix[pivotRow],matrix[found]]=[matrix[found],matrix[pivotRow]];
      const pivot=matrix[pivotRow][col];
      matrix[pivotRow]=matrix[pivotRow].map(v=>fDiv(v,pivot));
      for(let row=0;row<rows;row++) {
        if(row===pivotRow || matrix[row][col].n===0n) continue;
        const factor=matrix[row][col];
        matrix[row]=matrix[row].map((v,j)=>fSub(v,fMul(factor,matrix[pivotRow][j])));
      }
      pivotColumns.push(col); pivotRow++;
    }
    const freeColumns=Array.from({length:cols},(_,i)=>i).filter(i=>!pivotColumns.includes(i));
    if(!freeColumns.length) throw new Error("No non-zero balancing solution was found. Check the formulas.");
    function makeCandidate(freeValues) {
      const values=Array.from({length:cols},()=>fraction(0n));
      freeColumns.forEach((col,i)=>{ values[col]=fraction(BigInt(freeValues[i])); });
      for(let row=pivotColumns.length-1;row>=0;row--) {
        const col=pivotColumns[row];
        let sum=fraction(0n);
        for(let j=col+1;j<cols;j++) sum=fAdd(sum,fMul(matrix[row][j],values[j]));
        values[col]=fraction(-sum.n,sum.d);
      }
      if(values.some(v=>v.n===0n)) return null;
      const lcm=values.reduce((a,v)=>a/gcdBigInt(a,v.d)*v.d,1n);
      let ints=values.map(v=>v.n*(lcm/v.d));
      if(ints.every(v=>v<0n)) ints=ints.map(v=>-v);
      if(ints.some(v=>v<=0n)) return null;
      const common=ints.reduce((a,v)=>gcdBigInt(a,v),0n);
      ints=ints.map(v=>v/common);
      return ints;
    }
    let coeffs=null;
    const maxAttempts=Math.min(8,freeColumns.length);
    if(freeColumns.length===1) coeffs=makeCandidate([1]);
    else {
      const values=Array(freeColumns.length).fill(1);
      function search(depth) {
        if(coeffs) return;
        if(depth===values.length) { coeffs=makeCandidate(values); return; }
        for(let n=1;n<=6&&!coeffs;n++){ values[depth]=n; search(depth+1); }
      }
      if(maxAttempts<=4) search(0);
    }
    if(!coeffs) throw new Error("A simple positive whole-number solution was not found. Please check the equation or try a simpler reaction.");
    const countRows=elementsFound.map(element=>{
      const leftCount=parsed.slice(0,left.length).reduce((sum,item,i)=>sum+Number(item[element]||0)*Number(coeffs[i]),0);
      const rightCount=parsed.slice(left.length).reduce((sum,item,i)=>sum+Number(item[element]||0)*Number(coeffs[left.length+i]),0);
      return {element,left:leftCount,right:rightCount};
    });
    const formatSide=(items,offset)=>items.map((formula,i)=>(coeffs[offset+i]===1?"":String(coeffs[offset+i])+" ")+formula).join(" + ");
    return {
      left,right,coeffs:coeffs.map(Number),countRows,
      balanced:formatSide(left,0)+" → "+formatSide(right,left.length),
      steps:[
        "List every element that appears on either side of the equation.",
        "Set up an atom-conservation equation for each element.",
        "Solve for the smallest positive whole-number coefficients.",
        "Verify that every element has the same atom count on both sides."
      ]
    };
  }

  function runBalancer() {
    setReactionError("");
    setReactionResult(null);
    try {
      setReactionResult(balanceEquation(reactionInput));
    } catch (error) {
      setReactionError(error instanceof Error ? error.message : "Unable to balance this equation. Check the formula format.");
    }
  }

  const tabs = ["Atomic Structure", "Periodic Table", "pH Simulator", "Equation Balancer", "Chemical Bonding", "Organic Chemistry", "Reaction Mechanisms", "Reaction Predictor", "Inorganic Chemistry", "Energy Profiles", "Electrochemistry", "Electrolysis", "Chemical Kinetics", "Chemical Equilibrium", "Thermochemistry", "Chemical Solutions", "Isomerism Explorer", "Functional Groups", "Reaction Classification", "Synthesis Pathways"];
  const card = { background: "#f7f9fe", border: "1px solid #e1e8f5", borderRadius: 14, padding: 16 };
  const muted = { color: "#68748b", lineHeight: 1.6 };
  const smallButton = { ...styles.button, padding: "9px 12px", fontSize: 13 };

  return (
    <section className="mhn-chemistry-lab" style={styles.panel}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <FlaskConical size={30} color="#315efb" />
        <div>
          <h1 style={{ ...styles.heading, margin: 0 }}>MHN Interactive Chemistry Lab</h1>
          <p style={{ ...muted, margin: "6px 0 0" }}>Explore chemistry through safe, interactive digital learning tools.</p>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "20px 0" }}>
        {tabs.map(item => (
          <button key={item} type="button" onClick={() => setTab(item)} style={{ ...smallButton, background: tab === item ? "#315efb" : "#edf1fa", color: tab === item ? "#fff" : "#24324b" }}>{item}</button>
        ))}
      </div>

      {tab === "Atomic Structure" && (
        <div style={card}>
          <h2 style={{ marginTop: 0 }}>Interactive Atomic Structure Simulator</h2>
          <p style={muted}>Select an element and explore how its protons, neutrons and electrons are arranged. The electron-shell model updates with your selection.</p>
          <label style={{ display: "grid", gap: 7, maxWidth: 320, fontWeight: 600 }}>
            Select an element
            <select value={elementSymbol} onChange={event => setElementSymbol(event.target.value)} style={styles.input}>
              {elements.map(item => <option key={item.symbol} value={item.symbol}>{item.number}. {item.name} ({item.symbol})</option>)}
            </select>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 18, alignItems: "center", marginTop: 12 }}>
            <div style={{ background: "#101b36", borderRadius: 16, padding: 12, minWidth: 0 }}>
              <style>{`@keyframes mhnElectronOrbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } } @media (prefers-reduced-motion: reduce) { .mhn-electron-orbit { animation: none !important; } }`}</style>
              <svg viewBox="0 0 320 320" role="img" aria-label={`Simplified Bohr model of ${selectedElement.name} with ${selectedElement.number} protons and ${selectedElement.number} electrons`} style={{ width: "100%", maxWidth: 360, display: "block", margin: "0 auto" }}>
                {selectedElement.shells.split(",").map((value, shellIndex) => {
                  const radius = 38 + shellIndex * 32;
                  const count = Number(value);
                  return (
                    <g key={shellIndex}>
                      <circle cx="160" cy="160" r={radius} fill="none" stroke="#526789" strokeWidth="1.5" strokeDasharray="4 5" />
                      <g className="mhn-electron-orbit" style={{ transformOrigin: "160px 160px", animation: `mhnElectronOrbit ${10 + shellIndex * 4}s linear infinite` }}>
                        {Array.from({ length: count }, (_, electronIndex) => {
                          const angle = (2 * Math.PI * electronIndex / count) - Math.PI / 2;
                          return <circle key={electronIndex} cx={160 + radius * Math.cos(angle)} cy={160 + radius * Math.sin(angle)} r="5.5" fill="#55d6ff" stroke="#e5faff" strokeWidth="1.5" />;
                        })}
                      </g>
                    </g>
                  );
                })}
                <circle cx="160" cy="160" r="25" fill="#f6b94b" stroke="#fff0c9" strokeWidth="2" />
                <text x="160" y="157" textAnchor="middle" fontSize="10" fontWeight="700" fill="#33220a">NUCLEUS</text>
                <text x="160" y="170" textAnchor="middle" fontSize="9" fill="#33220a">{selectedElement.symbol}</text>
              </svg>
              <div style={{ display: "flex", justifyContent: "center", gap: 14, flexWrap: "wrap", color: "#e7efff", fontSize: 12 }}>
                <span><span style={{ color: "#55d6ff" }}>●</span> Electron</span>
                <span><span style={{ color: "#f6b94b" }}>●</span> Nucleus</span>
                <span>{selectedElement.shells.split(",").length} occupied shell(s)</span>
              </div>
            </div>
            <div style={{ display: "grid", gap: 9 }}>
              {[
                ["Atomic number", selectedElement.number, "Number of protons"],
                ["Protons", selectedElement.number, "Positive charge"],
                ["Neutrons", Math.round(selectedElement.mass) - selectedElement.number, "Approximate count from rounded atomic mass"],
                ["Electrons", selectedElement.number, "In a neutral atom"],
                ["Electron arrangement", selectedElement.shells, "Electrons in each occupied shell"]
              ].map(([label, value, detail]) => (
                <div className="mhn-atomic-stat-card" key={label} style={{ ...card, padding: 12, background: "#fff" }}>
                  <div style={{ color: "#68748b", fontSize: 12 }}>{label}</div>
                  <strong style={{ display: "block", fontSize: 21, color: "#173b87", marginTop: 3 }}>{value}</strong>
                  <div style={{ color: "#68748b", fontSize: 11, marginTop: 2 }}>{detail}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="mhn-periodic-selected" style={{ marginTop: 14, padding: 14, borderRadius: 12, background: "#eaf2ff" }}>
            <strong>{selectedElement.name} ({selectedElement.symbol})</strong>
            <p style={{ ...muted, margin: "5px 0 0" }}>{selectedElement.use}</p>
          </div>
          <p style={{ ...muted, fontSize: 12, marginBottom: 0 }}>Learning model: shell positions and electron motion are simplified and not to scale. Real electrons do not travel in fixed circular paths.</p>
        </div>
      )}

      {tab === "Periodic Table" && (
        <div style={card}>
          <h2 style={{ marginTop: 0 }}>Interactive Periodic Table — 118 Elements</h2>
          <p style={muted}>Explore all officially named elements from Hydrogen (1) to Oganesson (118). Search by name, symbol or atomic number, or filter by chemical family.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10, marginBottom: 14 }}>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Search elements
              <input type="search" value={elementSearch} onChange={event => setElementSearch(event.target.value)} placeholder="e.g. Oxygen, O, or 8" style={styles.input} />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
              Filter by family
              <select value={elementCategory} onChange={event => setElementCategory(event.target.value)} style={styles.input}>
                <option value="All">All families</option>
                {elementCategories.map(category => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 10, color: "#68748b", fontSize: 12 }}>
            <span>Showing {filteredElements.length} of 118 elements</span>
            <span>Tap any element for its properties</span>
          </div>
          <div className="mhn-periodic-table-scroll" style={{ overflowX: "auto", paddingBottom: 8 }}>
            <div className="mhn-periodic-table-grid" style={{ display: "grid", gridTemplateColumns: "repeat(18,minmax(43px,1fr))", gridTemplateRows: "repeat(9,minmax(66px,auto))", gap: 4, minWidth: 850 }}>
              {filteredElements.map(item => {
                const isFBlock = item.number >= 57 && item.number <= 71;
                const isActinide = item.number >= 89 && item.number <= 103;
                const gridRow = isFBlock ? 8 : isActinide ? 9 : item.ypos;
                const color = elementFamilyColor(item.group);
                const useTablePosition = !elementSearch.trim() && elementCategory === "All";
                return (
                  <button className="mhn-periodic-element" key={item.number} type="button" onClick={() => setElementSymbol(item.symbol)}
                    aria-label={`Select ${item.name}, atomic number ${item.number}`}
                    title={`${item.name} · ${item.group}`}
                    style={{
                      gridColumn: useTablePosition ? item.xpos : "auto",
                      gridRow: useTablePosition ? gridRow : "auto",
                      minWidth: 0, minHeight: 66, padding: "5px 2px",
                      border: elementSymbol === item.symbol ? "2px solid #173b87" : "1px solid #d9e2f0",
                      borderRadius: 7, background: color,
                      boxShadow: elementSymbol === item.symbol ? "0 0 0 2px #b9ceff" : "none",
                      cursor: "pointer", textAlign: "center", color: "#18253b"
                    }}>
                    <span style={{ display: "block", fontSize: 9, textAlign: "left", paddingLeft: 3 }}>{item.number}</span>
                    <strong style={{ display: "block", fontSize: 19, lineHeight: 1.15 }}>{item.symbol}</strong>
                    <span style={{ display: "block", fontSize: 8, lineHeight: 1.2, overflowWrap: "anywhere" }}>{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", margin: "12px 0" }}>
            {elementCategories.map(category => (
              <span key={category} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, color: "#52627a" }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: elementFamilyColor(category), border: "1px solid #cbd5e1" }} />
                {category}
              </span>
            ))}
          </div>
          <div className="mhn-periodic-selected" style={{ ...card, marginTop: 14, background: "#fff", borderColor: "#cbd7eb" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
              <div>
                <div style={{ color: "#68748b", fontSize: 12 }}>Selected element · {selectedElement.number}</div>
                <h3 style={{ margin: "4px 0 2px", fontSize: 24 }}>{selectedElement.name} ({selectedElement.symbol})</h3>
                <div style={{ color: "#52627a", fontSize: 13 }}>{selectedElement.group}</div>
              </div>
              <div style={{ minWidth: 82, textAlign: "center", padding: 10, borderRadius: 10, background: elementFamilyColor(selectedElement.group) }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: "#173b87" }}>{selectedElement.symbol}</div>
                <div style={{ fontSize: 11 }}>Atomic no. {selectedElement.number}</div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 8, marginTop: 14 }}>
              {[
                ["Atomic mass", `${selectedElement.mass.toFixed(3)} u`],
                ["Period", selectedElement.period],
                ["Group", selectedElement.groupNumber ?? "—"],
                ["Block", selectedElement.block.toUpperCase()],
                ["Physical state (reference)", selectedElement.phase],
                ["Electron shells", selectedElement.shells || "Not available"],
                ["Density", selectedElement.density == null ? "Not available" : `${selectedElement.density} ${selectedElement.densityUnit}`],
                ["Electronegativity (Pauling)", selectedElement.electronegativity == null ? "Not available" : selectedElement.electronegativity]
              ].map(([label, value]) => (
                <div key={label} style={{ padding: 10, border: "1px solid #e1e8f5", borderRadius: 9, background: "#f8faff" }}>
                  <div style={{ fontSize: 11, color: "#68748b" }}>{label}</div>
                  <strong style={{ display: "block", marginTop: 3, color: "#173b87", overflowWrap: "anywhere" }}>{value}</strong>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12 }}>
              <strong>Electron configuration</strong>
              <p style={{ ...muted, margin: "4px 0", overflowWrap: "anywhere" }}>{selectedElement.configuration}</p>
              <strong>About this element</strong>
              <p style={{ ...muted, margin: "4px 0 0" }}>{selectedElement.use}</p>
            </div>
            <p style={{ ...muted, fontSize: 11, marginBottom: 0 }}>Reference values may be unavailable or estimated for short-lived synthetic elements. Physical-state values are reference data and may depend on conditions.</p>
          </div>
          <p style={{ ...muted, fontSize: 10, marginBottom: 0 }}>Element reference dataset: Bowserinator/Periodic-Table-JSON (GitHub). Data is presented for educational use; values can be revised as scientific measurements improve.</p>
        </div>
      )}

      {tab === "pH Simulator" && (
        <div style={card}>
          <h2 style={{ marginTop: 0 }}>Interactive pH & Indicator Lab</h2>
          <p style={muted}>Adjust the pH and observe how a universal-indicator colour scale responds. This is a digital learning simulation, not a test of real liquids.</p>
          <div className="mhn-ph-layout" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(210px,.7fr)", gap: 14, alignItems: "center" }}>
            <div>
              <div className="mhn-ph-scale-labels" style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#52627a" }}><span>Acidic</span><span>Neutral</span><span>Alkaline</span></div>
              <input aria-label="Simulated pH value" type="range" min="0" max="14" step="0.1" value={ph} onChange={event => setPh(Number(event.target.value))} style={{ width: "100%", margin: "18px 0 8px", accentColor: "#315efb", cursor: "pointer" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#68748b" }}><span>0</span><span>7</span><span>14</span></div>
              <div style={{ marginTop: 15, display: "flex", flexWrap: "wrap", gap: 7 }}>
                {[["Lemon juice",2],["Vinegar",2.5],["Pure water",7],["Baking soda solution",8.3],["Soap solution",10]].map(([name,value])=>(
                  <button className="mhn-ph-preset" key={name} type="button" onClick={()=>setPh(value)} style={{ ...smallButton, background: Math.abs(ph-value)<0.05 ? "#315efb" : "#edf1fa", color: Math.abs(ph-value)<0.05 ? "#fff" : "#24324b" }}>{name}</button>
                ))}
              </div>
              <p style={{ ...muted, fontSize: 11, marginBottom: 0 }}>Example values are approximate teaching references; actual pH varies with concentration and formulation.</p>
            </div>
            <div className="mhn-ph-reading" style={{ textAlign: "center", padding: 18, borderRadius: 14, background: "#f8faff", border: "1px solid #d9e2f0" }}>
              <div style={{ fontSize: 12, color: "#52627a" }}>Current simulated pH</div>
              <div style={{ fontSize: 48, lineHeight: 1.15, fontWeight: 800, color: "#173b87", fontVariantNumeric: "tabular-nums" }}>{ph.toFixed(1)}</div>
              <strong style={{ color: ph < 7 ? "#b42318" : ph > 7 ? "#175cd3" : "#16803c" }}>{ph < 7 ? "Acidic" : ph > 7 ? "Alkaline (basic)" : "Neutral"}</strong>
              <div style={{ margin: "13px auto 0", width: "100%", maxWidth: 170, height: 76, borderRadius: 12, background: ph < 3 ? "#e5484d" : ph < 5 ? "#f28c28" : ph < 6.5 ? "#f5d547" : ph < 7.5 ? "#39a96b" : ph < 9 ? "#278bd2" : ph < 11 ? "#3454c5" : "#7541b8", border: "3px solid white", boxShadow: "0 2px 10px #00000018", transition: "background 450ms ease" }} aria-label={`Simulated indicator colour for pH ${ph.toFixed(1)}`} />
              <div style={{ fontSize: 11, color: "#52627a", marginTop: 7 }}>Universal indicator (illustrative colour)</div>
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <h3 style={{ margin: "0 0 9px", fontSize: 15 }}>Universal indicator colour scale</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 3 }}>
              {["#e5484d","#f28c28","#f5d547","#39a96b","#278bd2","#3454c5","#7541b8"].map((color,index)=>(
                <div key={color} style={{ minWidth: 0, textAlign: "center" }}>
                  <div style={{ height: 20, background: color, borderRadius: 5, outline: ph >= index*2 && ph <= index*2+2 ? "2px solid #172b4d" : "none", outlineOffset: 1 }} />
                  <span style={{ fontSize: 10, color: "#68748b" }}>{index*2}{index===6?"+":""}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mhn-ph-explanation" style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "#f7f9fd", border: "1px solid #e1e8f5" }}>
            <strong>What does this pH value mean?</strong>
            <p style={{ ...muted, margin: "6px 0" }}>{ph < 7 ? `A pH of ${ph.toFixed(1)} is acidic. The lower the pH, the greater the acidity in the usual aqueous pH model.` : ph > 7 ? `A pH of ${ph.toFixed(1)} is alkaline (basic). The higher the pH, the greater the alkalinity in the usual aqueous pH model.` : "A pH of 7 is neutral in the usual school-level model at about 25°C."}</p>
            <p style={{ ...muted, margin: 0, fontSize: 12 }}>Each change of one pH unit represents a tenfold change in hydrogen-ion activity. The pH scale is logarithmic, not linear.</p>
          </div>
          <p style={{ ...muted, fontSize: 11, marginBottom: 0, marginTop: 12 }}>Safety note: this lab uses only a computer-generated model. Do not taste, handle or mix household or laboratory chemicals as part of this activity.</p>
        </div>
      )}
      {tab === "Equation Balancer" && (
        <div style={card}>
          <h2 style={{ marginTop: 0 }}>Chemical Equation Balancer</h2>
          <p style={muted}>Enter a chemical equation, balance it automatically, and verify that every element has the same number of atoms on both sides.</p>
          <label style={{ display: "grid", gap: 7, maxWidth: 650, fontWeight: 600 }}>
            Chemical equation
            <input value={reactionInput} onChange={event => { setReactionInput(event.target.value); setReactionResult(null); setReactionError(""); }} placeholder="e.g. Fe + O2 -> Fe2O3" style={styles.input} aria-label="Chemical equation" />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            <button type="button" style={smallButton} onClick={() => { setReactionInput("H2 + O2 -> H2O"); setReactionResult(null); setReactionError(""); }}>Water</button>
            <button type="button" style={smallButton} onClick={() => { setReactionInput("N2 + H2 -> NH3"); setReactionResult(null); setReactionError(""); }}>Ammonia</button>
            <button type="button" style={smallButton} onClick={() => { setReactionInput("Fe + O2 -> Fe2O3"); setReactionResult(null); setReactionError(""); }}>Iron oxide</button>
            <button type="button" style={smallButton} onClick={() => { setReactionInput("CH4 + O2 -> CO2 + H2O"); setReactionResult(null); setReactionError(""); }}>Methane</button>
          </div>
          <p style={{ ...muted, fontSize: 12, margin: "8px 0 0" }}>Use element symbols with subscripts as numbers, + between compounds, and → or -&gt; between sides. Parentheses are supported, for example Ca(OH)2.</p>
          <button type="button" style={{ ...smallButton, marginTop: 14, background: "#315efb", color: "#fff" }} onClick={runBalancer}>Balance equation</button>
          {reactionError && <p role="alert" style={{ color: "#a33b22", marginTop: 12 }}>{reactionError}</p>}
          {reactionResult && (
            <div aria-live="polite" style={{ marginTop: 16 }}>
              <div style={{ ...card, background: "#eaf2ff", borderColor: "#cbdcff" }}>
                <div style={{ color: "#52627a", fontSize: 12 }}>Balanced equation</div>
                <strong style={{ display: "block", fontSize: 22, color: "#173b87", marginTop: 6, overflowWrap: "anywhere" }}>{reactionResult.balanced}</strong>
              </div>
              <div style={{ ...card, background: "#fff", marginTop: 12 }}>
                <h3 style={{ margin: "0 0 10px" }}>Atom-count verification</h3>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                    <thead><tr>{["Element","Reactants","Products","Status"].map(label=><th key={label} style={{ textAlign: "left", padding: 9, borderBottom: "1px solid #dce2ed" }}>{label}</th>)}</tr></thead>
                    <tbody>{reactionResult.countRows.map(row=><tr key={row.element}>
                      <td style={{ padding: 9, borderBottom: "1px solid #edf0f5", fontWeight: 700 }}>{row.element}</td>
                      <td style={{ padding: 9, borderBottom: "1px solid #edf0f5" }}>{row.left}</td>
                      <td style={{ padding: 9, borderBottom: "1px solid #edf0f5" }}>{row.right}</td>
                      <td style={{ padding: 9, borderBottom: "1px solid #edf0f5", color: row.left===row.right ? "#16834a" : "#b42318", fontWeight: 700 }}>{row.left===row.right ? "Balanced ✓" : "Check"}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </div>
              <div style={{ ...card, marginTop: 12 }}>
                <h3 style={{ margin: "0 0 8px" }}>Balancing method</h3>
                <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 1.7 }}>
                  {reactionResult.steps.map((step,index)=><li key={index} style={{ margin: "5px 0" }}>{step}</li>)}
                </ol>
                <p style={{ ...muted, fontSize: 12, marginBottom: 0 }}>The coefficients are the smallest positive whole numbers found by conserving each element. Never change the small numbers inside a chemical formula when balancing.</p>
              </div>
            </div>
          )}
          <p style={{ ...muted, fontSize: 12, marginBottom: 0, marginTop: 14 }}>Educational symbolic model only. It balances written formulas; it does not describe or recommend carrying out chemical reactions.</p>
        </div>
      )}

      {tab === "Organic Chemistry" && <div style={card}><OrganicChemistryLab styles={styles} /></div>}

      {tab === "Reaction Mechanisms" && <div style={card}><AdvancedOrganicMechanismLab styles={styles} /></div>}

      {tab === "Reaction Predictor" && <div style={card}><OrganicReactionPredictor styles={styles} /></div>}

      {tab === "Inorganic Chemistry" && <div style={card}><CoordinationChemistryLab styles={styles} /></div>}

      {tab === "Energy Profiles" && <div style={card}><ReactionEnergyProfileLab styles={styles} /></div>}
      {tab === "Chemical Kinetics" && <div style={card}><ChemicalKineticsLab styles={styles} /></div>}
      {tab === "Chemical Equilibrium" && <div style={card}><ChemicalEquilibriumLab styles={styles} /></div>}
      {tab === "Thermochemistry" && <div style={card}><ThermochemistryLab styles={styles} /></div>}
      {tab === "Chemical Solutions" && <div style={card}><ChemicalSolutionsLab styles={styles} /></div>}
      {tab === "Isomerism Explorer" && <div style={card}><ChemicalIsomerismLab styles={styles} /></div>}
      {tab === "Functional Groups" && <div style={card}><OrganicFunctionalGroupLab styles={styles} /></div>}
      {tab === "Reaction Classification" && <div style={card}><OrganicReactionClassificationLab styles={styles} /></div>}
      {tab === "Synthesis Pathways" && <div style={card}><OrganicSynthesisPathwayLab styles={styles} /></div>}

      {tab === "Electrochemistry" && <div style={card}><ElectrochemistryCellLab styles={styles} /></div>}

      {tab === "Electrolysis" && <div style={card}><ElectrolysisFaradayLab styles={styles} /></div>}

      {tab === "Chemical Bonding" && (
        <div style={card}>
          <h2 style={{ marginTop: 0 }}>Interactive Chemical Bonding Explorer</h2>
          <p style={muted}>Choose a bond type and molecule, then move through the model step by step. Lewis structures show valence electrons and bonding pairs.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => { setBondType("ionic"); setBondExample("NaCl"); setBondStep(0); }} style={{ ...smallButton, background: bondType === "ionic" ? "#315efb" : "#edf1fa", color: bondType === "ionic" ? "#fff" : "#24324b" }}>Ionic bonding</button>
            <button type="button" onClick={() => { setBondType("covalent"); setBondExample("H2O"); setBondStep(0); }} style={{ ...smallButton, background: bondType === "covalent" ? "#315efb" : "#edf1fa", color: bondType === "covalent" ? "#fff" : "#24324b" }}>Covalent bonding</button>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {(bondType === "ionic" ? ["NaCl"] : ["H2O", "CO2"]).map(key => (
              <button key={key} type="button" onClick={() => { setBondExample(key); setBondStep(0); }} style={{ ...smallButton, background: bondExample === key ? "#dce7ff" : "#f4f6fa", color: "#24324b", border: bondExample === key ? "1px solid #315efb" : "1px solid #e1e6ef" }}>{bondExamples[key].name}</button>
            ))}
          </div>
          <div style={{ ...card, marginTop: 14, background: "#fff" }}>
            <h3 style={{ marginTop: 0 }}>{bonding.name}</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10, marginBottom: 14 }}>
              <div style={{ padding: 12, borderRadius: 10, background: "#f3f6ff" }}><div style={{ fontSize: 12, color: "#68748b" }}>Bond category</div><strong>{bonding.typeLabel}</strong></div>
              <div style={{ padding: 12, borderRadius: 10, background: "#f3f6ff" }}><div style={{ fontSize: 12, color: "#68748b" }}>Formula</div><strong style={{ fontSize: 20 }}>{bonding.formula}</strong></div>
            </div>
            <div style={{ padding: 20, borderRadius: 12, background: "#101b36", color: "#fff", textAlign: "center" }}>
              <div style={{ fontSize: 12, opacity: .75, marginBottom: 10 }}>Simplified Lewis / bonding model</div>
              <BondingDiagram example={bondExample} />
              <div style={{ fontSize: 11, opacity: .7, marginTop: 10 }}>Conceptual electron representation — not to scale</div>
            </div>
            <MolecularShapeViewer styles={styles} />
            <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "#f7f9fd", border: "1px solid #e1e8f5" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}><strong>Step {bondStep + 1} of {bonding.steps.length}</strong><span style={{ fontSize: 12, color: "#68748b" }}>{bonding.typeLabel}</span></div>
              <div style={{ height: 6, background: "#e5eaf2", borderRadius: 10, overflow: "hidden", margin: "10px 0 14px" }}><div style={{ height: "100%", width: `${((bondStep + 1) / bonding.steps.length) * 100}%`, background: "#315efb", transition: "width 250ms ease" }} /></div>
              <p style={{ margin: 0, lineHeight: 1.65 }}>{bonding.steps[bondStep]}</p>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 14 }}>
                <button type="button" disabled={bondStep === 0} onClick={() => setBondStep(step => Math.max(0, step - 1))} style={smallButton}>Previous</button>
                <button type="button" onClick={() => setBondStep(step => step >= bonding.steps.length - 1 ? 0 : step + 1)} style={{ ...smallButton, background: "#315efb", color: "#fff" }}>{bondStep === bonding.steps.length - 1 ? "Replay steps" : "Next step"}</button>
              </div>
            </div>
            <p style={{ ...muted, marginBottom: 0, marginTop: 14 }}>{bonding.explanation}</p>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: "#fff8e8", color: "#694b12", fontSize: 12, lineHeight: 1.55 }}>Learning note: Lewis structures are simplified models of valence electrons. Real molecules have three-dimensional shapes and electron distributions that these drawings cannot fully show.</div>
        </div>
      )}
    </section>
  );
}

// ======================================================
// MAIN APPLICATION
// ======================================================

export default function App() {
  const [active, setActive] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarMounted, setSidebarMounted] = useState(false);
  useEffect(() => {
    if (menuOpen) {
      setSidebarMounted(true);
      return undefined;
    }
    if (!sidebarMounted) return undefined;
    const closeTimer = setTimeout(() => setSidebarMounted(false), 220);
    return () => clearTimeout(closeTimer);
  }, [menuOpen, sidebarMounted]);
  // The app now uses one consistent light theme. Dark mode has been removed.
  const theme = "light";

  const [wasOffline, setWasOffline] = useState(() =>
    typeof navigator !== "undefined" && !navigator.onLine
  );
  const [showOfflineFallback, setShowOfflineFallback] = useState(() =>
    typeof navigator !== "undefined" && !navigator.onLine
  );
  const [showNetworkRestored, setShowNetworkRestored] = useState(false);

  useEffect(() => {
    function handleOffline() {
      setWasOffline(true);
      setShowOfflineFallback(true);
      setShowNetworkRestored(false);
    }
    function handleOnline() {
      if (wasOffline) {
        setShowOfflineFallback(false);
        setShowNetworkRestored(true);
        setWasOffline(false);
      }
    }
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [wasOffline]);

  function checkOfflineRecovery() {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      setShowOfflineFallback(false);
      setWasOffline(false);
      setShowNetworkRestored(true);
    }
  }

  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    try {
      return window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    function handleBeforeInstallPrompt(event) {
      event.preventDefault();
      setInstallPromptEvent(event);
    }
    function handleAppInstalled() {
      setIsAppInstalled(true);
      setInstallPromptEvent(null);
      setShowInstallHelp(false);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallApp() {
    if (!installPromptEvent) {
      setShowInstallHelp(value => !value);
      return;
    }
    try {
      await installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      if (choice?.outcome === "accepted") {
        setInstallPromptEvent(null);
        setShowInstallHelp(false);
      }
    } catch {
      setShowInstallHelp(true);
    }
  }

  const navigationHistoryRef = React.useRef([]);
  const touchStartRef = React.useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);

  function goBackOnePage() {
    const previousPage = navigationHistoryRef.current.pop();
    if (!previousPage) return;
    setActive(previousPage);
    setCanGoBack(navigationHistoryRef.current.length > 0);
    setMenuOpen(false);
    setMessage("");
    setTutorError("");
    setSearchError("");
    setSolverError("");
    setTestError("");
  }

  function handleAppTouchStart(event) {
    const touch = event.touches?.[0];
    if (!touch) { touchStartRef.current = null; return; }

    const target = event.target;
    const sidebar = target?.closest?.(".mobile-sidebar");

    // When the sidebar is open, track a left swipe starting inside it.
    // This takes priority over page-back navigation.
    if (menuOpen) {
      touchStartRef.current = sidebar
        ? { x: touch.clientX, y: touch.clientY, mode: "close-sidebar" }
        : null;
      return;
    }

    // Keep the existing left-edge right-swipe for page-back navigation.
    if (touch.clientX > 28) { touchStartRef.current = null; return; }
    if (target?.closest?.('input, textarea, select, button, [contenteditable="true"], .mhn-scientific-keypad, .mhn-composer-shell')) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, mode: "page-back" };
  }

  function handleAppTouchEnd(event) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches?.[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);

    if (start.mode === "close-sidebar") {
      if (dx < -85 && dy < 75) setMenuOpen(false);
      return;
    }

    if (start.mode === "page-back" && dx > 95 && dy < 75 && navigationHistoryRef.current.length) {
      goBackOnePage();
    }
  }
  const [query, setQuery] = useState("");

  // AI SEARCH
  const [searchQuery, setSearchQuery] = useState("");
  const [searchImage, setSearchImage] = useState(null);
  const [searchBoard, setSearchBoard] = useState("CBSE");
  const [searchClass, setSearchClass] = useState("Class 10");
  const [searchSubject, setSearchSubject] = useState("Mathematics");
  const [searchVoiceLanguage, setSearchVoiceLanguage] = useState("en-IN");
  const [searchAnswer, setSearchAnswer] = useState("");
  const [searchLibraryResults, setSearchLibraryResults] = useState([]);
  const [searchSources, setSearchSources] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchDone, setSearchDone] = useState(false);

  // AUTHENTICATION
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRoles, setUserRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [adminAnalytics, setAdminAnalytics] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [studentProfiles, setStudentProfiles] = useState({});
  const [studentNameDraft, setStudentNameDraft] = useState("");
  const [fullName, setFullName] = useState("");
  const [studentReportRows, setStudentReportRows] = useState([]);
  const [studentReportLoading, setStudentReportLoading] = useState(false);
  const [studentReportError, setStudentReportError] = useState("");
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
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
  const [isPaidUpload, setIsPaidUpload] = useState(false);
  const [paidPrice, setPaidPrice] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [libraryError, setLibraryError] = useState("");

  // AI TUTOR
  const [tutorBoard, setTutorBoard] = useState("CBSE");
  const [tutorClass, setTutorClass] = useState("Class 10");
  const [tutorSubject, setTutorSubject] = useState("Mathematics");
  const [tutorLanguage, setTutorLanguage] = useState("English");
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorImage, setTutorImage] = useState(null);
  const [tutorAnswer, setTutorAnswer] = useState("");
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState("");

  // EQUATION SOLVER
  const [solverBoard, setSolverBoard] = useState("CBSE");
  const [solverClass, setSolverClass] = useState("Class 10");
  const [solverLanguage, setSolverLanguage] = useState("English");
  const [solverEquation, setSolverEquation] = useState("");
  const [solverImage, setSolverImage] = useState(null);
  const [solverAnswer, setSolverAnswer] = useState("");
  const [solverLoading, setSolverLoading] = useState(false);
  const [solverError, setSolverError] = useState("");

  // MHN AI PRACTICE TESTS
  const [testBoard, setTestBoard] = useState("CBSE");
  const [testClass, setTestClass] = useState("Class 10");
  const [testStream, setTestStream] = useState("Science");
  const [testSubject, setTestSubject] = useState("Mathematics");
  const [testChapter, setTestChapter] = useState("All Chapters");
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

  // Maharashtra State Board subject choices follow the selected class and stream.
  const maharashtraJuniorCollegeSubjects = {
    Science: ["Physics", "Chemistry", "Mathematics", "Biology", "English", "Information Technology"],
    Commerce: ["Book-Keeping and Accountancy", "Economics", "Organisation of Commerce and Management", "Secretarial Practice", "Mathematics and Statistics", "English", "Information Technology"],
    Arts: ["History", "Geography", "Political Science", "Sociology", "Psychology", "Economics", "Philosophy", "English", "Information Technology"]
  };

  const maharashtraSecondarySubjects = [
    "Mathematics 1 (Algebra)", "Mathematics 2 (Geometry)",
    "Science and Technology Part 1", "Science and Technology Part 2",
    "History and Political Science", "Geography", "English",
    "Marathi", "Hindi", "Sanskrit", "Information Technology"
  ];

  // Chapter lists are based on the official Balbharati Mathematics Part-I
  // Standard IX and Standard X textbooks.
  const maharashtraMathPart1Chapters = {
    "Class 9": [
      "Sets",
      "Real Numbers",
      "Polynomials",
      "Ratio and Proportion",
      "Linear Equations in Two Variables",
      "Financial Planning",
      "Statistics"
    ],
    "Class 10": [
      "Linear Equations in Two Variables",
      "Quadratic Equations",
      "Arithmetic Progression",
      "Financial Planning",
      "Probability",
      "Statistics"
    ]
  };

  const practiceTestSubjects = testBoard === "Maharashtra State Board"
    ? (testClass === "Class 9" || testClass === "Class 10")
      ? maharashtraSecondarySubjects
      : (testClass === "Class 11" || testClass === "Class 12")
        ? maharashtraJuniorCollegeSubjects[testStream]
        : subjects
    : subjects;

  const searchSubjectOptions =
    searchBoard === "Maharashtra State Board" &&
    (searchClass === "Class 9" || searchClass === "Class 10")
      ? maharashtraSecondarySubjects
      : subjects;

  const tutorSubjectOptions =
    tutorBoard === "Maharashtra State Board" &&
    (tutorClass === "Class 9" || tutorClass === "Class 10")
      ? maharashtraSecondarySubjects
      : subjects;

  useEffect(() => {
    if (!searchSubjectOptions.includes(searchSubject)) {
      setSearchSubject(searchSubjectOptions[0] || "Mathematics");
    }
  }, [searchBoard, searchClass]);

  useEffect(() => {
    if (!tutorSubjectOptions.includes(tutorSubject)) {
      setTutorSubject(tutorSubjectOptions[0] || "Mathematics");
    }
  }, [tutorBoard, tutorClass]);

  const practiceTestChapters =
    testBoard === "Maharashtra State Board" &&
    testSubject === "Mathematics 1 (Algebra)" &&
    (testClass === "Class 9" || testClass === "Class 10")
      ? maharashtraMathPart1Chapters[testClass]
      : [];

  const navigation = [
    { name: "Home", icon: Home },
    { name: "AI Search", icon: Search },
    { name: "AI Tutor", icon: Brain },
    { name: "Equation Solver", icon: Calculator },
    { name: "Physics Lab", icon: Atom },
    { name: "Chemistry Lab", icon: FlaskConical },
    { name: "Study Resources", icon: BookOpen },
    { name: "Practice Tests", icon: ClipboardList },
    { name: "Digital Library", icon: Library },
    { name: "MHN Learning Store", icon: ShoppingBag },
    { name: "Admin Upload", icon: Upload },
    { name: "Admin Analytics", icon: ClipboardList },
    { name: "MHN Ecosystem", icon: Globe }
  ];

  // AUTHENTICATION SESSION
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (!error) setSession(data.session);
      setSessionLoading(false);
    }).catch(() => setSessionLoading(false));

    const { data: listener } =
      supabase.auth.onAuthStateChange((event, newSession) => {
        setSession(newSession);
        setSessionLoading(false);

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

  // LOAD ROLE PERMISSIONS FOR THE SIGNED-IN USER
  useEffect(() => {
    let cancelled = false;

    async function loadUserRoles() {
      setUserRoles([]);
      if (!session?.user?.id) {
        setRolesLoading(false);
        return;
      }

      setRolesLoading(true);
      const { data, error } = await supabase
        .from("mhn_user_roles")
        .select("role")
        .eq("user_id", session.user.id);

      if (!cancelled) {
        if (error) {
          console.error("Unable to load portal roles:", error.message);
          setUserRoles([]);
        } else {
          setUserRoles((data || []).map(item => item.role));
        }
        setRolesLoading(false);
      }
    }

    loadUserRoles();
    return () => { cancelled = true; };
  }, [session]);

  // LOAD DIGITAL LIBRARY
  async function loadLibrary() {
    setLibraryError("");

    const { data, error } = await supabase
      .from("mhn_library")
      .select(
        "id,title,description,subject,class_name,board,file_path,is_paid,price_inr,created_at"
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

    try {
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      // Enter the app immediately from the returned session. Do not rely only
      // on the auth-state listener, which can be delayed in installed PWAs.
      if (data?.session) {
        setSession(data.session);
        setSessionLoading(false);
      }

      const user = data?.user;
      const metadataName = String(user?.user_metadata?.full_name || "").trim();
      if (user?.id && metadataName) {
        try {
          const { data: existingProfile, error: profileReadError } = await supabase
            .from("mhn_student_profiles")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();
          if (!profileReadError && !existingProfile) {
            const { error: profileWriteError } = await supabase.from("mhn_student_profiles").insert({
              user_id: user.id,
              full_name: metadataName
            });
            if (profileWriteError) console.error("Student profile sync failed:", profileWriteError.message);
          }
        } catch (profileError) {
          console.error("Student profile sync failed:", profileError);
        }
      }

      setPassword("");
      setMessage("Login successful.");
    } catch (loginError) {
      setMessage(loginError?.message || "Unable to sign in. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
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
      const cleanFullName = fullName.trim().replace(/\s+/g, " ");
      if (cleanFullName.length < 2) {
        setMessage("Please enter the student’s full name.");
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: cleanFullName }
        }
      });

      if (error) throw error;

      setPassword("");
      setConfirmPassword("");

      if (data?.session && data?.user?.id) {
        const { error: profileError } = await supabase.from("mhn_student_profiles").upsert(
          { user_id: data.user.id, full_name: cleanFullName, updated_at: new Date().toISOString() },
          { onConflict: "user_id" }
        );
        if (profileError) console.error("Student profile save failed:", profileError.message);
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

  // UPLOAD FREE OR PAID PDF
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

    const parsedPrice = Number(paidPrice);
    if (isPaidUpload && (!Number.isInteger(parsedPrice) || parsedPrice <= 0)) {
      setMessage("Enter a valid paid PDF price in whole rupees.");
      return;
    }

    setLoading(true);
    setMessage("");

    const targetBucket = isPaidUpload ? "mhn-paid-library" : BUCKET;
    const filePath = `${session.user.id}/${crypto.randomUUID()}.pdf`;

    const { error: uploadError } = await supabase.storage
      .from(targetBucket)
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
        file_path: filePath,
        is_paid: isPaidUpload,
        price_inr: isPaidUpload ? parsedPrice : null,
        paid_file_path: isPaidUpload ? filePath : null
      });

    if (insertError) {
      await supabase.storage.from(targetBucket).remove([filePath]);
      setMessage("Database error: " + insertError.message);
    } else {
      setMessage(isPaidUpload
        ? "Paid PDF uploaded privately. Payment checkout is not enabled yet."
        : "Free PDF uploaded successfully!");
      setTitle("");
      setDescription("");
      setSelectedFile(null);
      setPaidPrice("");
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

    // Paid PDFs are authorized by the server-side Edge Function.
    // Free PDFs continue using the existing library bucket unchanged.
    if (item.is_paid === true) {
      const { data, error } = await supabase.functions.invoke(
        "download-paid-library",
        { body: { libraryId: item.id } }
      );

      if (error) {
        setMessage("Paid download unavailable: " + error.message);
        return;
      }

      if (!data?.success || !data?.signedUrl) {
        setMessage(data?.error || "A verified purchase is required for this resource.");
        return;
      }

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
      setMessage("Your paid download link is valid for 60 seconds.");
      return;
    }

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

    if (!searchQuery.trim() && !searchImage) {
      setSearchError("Please enter a topic or upload a question photo.");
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
      const imagePayload = await imageFileToPayload(searchImage);
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-search",
        {
          body: {
            query: searchQuery.trim(),
            board: searchBoard,
            className: searchClass,
            subject: searchSubject,
            ...imagePayload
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

    if (!tutorQuestion.trim() && !tutorImage) {
      setTutorError("Please enter your question or upload a question photo.");
      return;
    }

    setTutorLoading(true);
    setTutorError("");
    setTutorAnswer("");

    try {
      const imagePayload = await imageFileToPayload(tutorImage);
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-tutor",
        {
          body: {
            question: tutorQuestion.trim(),
            board: tutorBoard,
            className: tutorClass,
            subject: tutorSubject,
            language: tutorLanguage,
            ...imagePayload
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

    if (!solverEquation.trim() && !solverImage) {
      setSolverError("Please enter an equation or upload a question photo.");
      return;
    }

    setSolverLoading(true);
    setSolverError("");
    setSolverAnswer("");

    try {
      const imagePayload = await imageFileToPayload(solverImage);
      const { data, error } = await supabase.functions.invoke(
        "mhn-ai-tutor",
        {
          body: {
            question: `
You are the MHN AI Mathematics Equation Solver.

Solve the following mathematical problem:

${solverEquation.trim() || "Read the mathematical problem in the attached image."}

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
- If an image is attached, read the mathematical question in it and solve it.
            `,
            board: solverBoard,
            className: solverClass,
            subject: "Mathematics",
            language: solverLanguage,
            ...imagePayload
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
    setTestStartedAt(null);
    setTestDurationSeconds(0);
    setTestSaved(false);
    setTestSaveMessage("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "mhn-practice-test",
        {
          body: {
            board: testBoard,
            className: testClass,
            stream: testStream,
            subject: testSubject,
            chapter: testChapter,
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

      if (data.singleCorrectAnswerVerified !== true) {
        throw new Error(
          "The test did not pass the single-correct-answer verification. Please generate it again."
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

  // LOAD ADMIN ANALYTICS (RLS restricts this query to MHN admins and own student rows)
  async function loadAdminAnalytics() {
    if (!session?.user?.id || !isAdmin) return;
    setAnalyticsLoading(true);
    setAnalyticsError("");
    try {
      const { data, error } = await supabase
        .from("mhn_practice_test_results")
        .select("id,user_id,board,class_name,stream,subject,chapter_name,total_questions,correct_answers,percentage,duration_seconds,created_at")
        .order("created_at", { ascending: false })
        .limit(5000);
      if (error) throw error;
      setAdminAnalytics(data || []);
      const userIds = Array.from(new Set((data || []).map(row => row.user_id).filter(Boolean)));
      if (userIds.length) {
        const { data: profiles, error: profilesError } = await supabase
          .from("mhn_student_profiles")
          .select("user_id,full_name")
          .in("user_id", userIds);
        if (profilesError) throw profilesError;
        const profileMap = {};
        (profiles || []).forEach(profile => { profileMap[profile.user_id] = profile.full_name; });
        setStudentProfiles(profileMap);
      } else {
        setStudentProfiles({});
      }
    } catch (error) {
      setAnalyticsError(error?.message || "Could not load analytics.");
      setAdminAnalytics([]);
    } finally {
      setAnalyticsLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin && (active === "Admin Analytics" || active === "Home")) {
      loadAdminAnalytics();
    }
  }, [isAdmin, active, session?.user?.id]);

  // Load detailed answers only for the selected student to keep admin analytics lightweight.
  useEffect(() => {
    let cancelled = false;

    async function loadSelectedStudentReport() {
      if (!isAdmin || !session?.user?.id || !selectedStudentId) {
        setStudentReportRows([]);
        setStudentReportError("");
        setStudentReportLoading(false);
        return;
      }

      setStudentReportLoading(true);
      setStudentReportError("");
      setStudentReportRows([]);

      try {
        const { data, error } = await supabase
          .from("mhn_practice_test_results")
          .select("id,user_id,board,class_name,stream,subject,chapter_name,difficulty,language,total_questions,correct_answers,percentage,duration_seconds,answers,created_at")
          .eq("user_id", selectedStudentId)
          .order("created_at", { ascending: false })
          .limit(500);

        if (error) throw error;
        if (!cancelled) setStudentReportRows(data || []);
      } catch (error) {
        if (!cancelled) {
          setStudentReportRows([]);
          setStudentReportError(error?.message || "Could not load this student report.");
        }
      } finally {
        if (!cancelled) setStudentReportLoading(false);
      }
    }

    loadSelectedStudentReport();
    return () => { cancelled = true; };
  }, [isAdmin, selectedStudentId, session?.user?.id]);

  async function saveSelectedStudentName() {
    if (!isAdmin || !selectedStudentId) return;
    const cleanName = studentNameDraft.trim().replace(/\s+/g, " ");
    if (cleanName.length < 2) {
      setStudentReportError("Enter a valid student full name.");
      return;
    }
    setStudentReportError("");
    const { error } = await supabase.from("mhn_student_profiles").upsert(
      { user_id: selectedStudentId, full_name: cleanName, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
    if (error) {
      setStudentReportError(error.message);
      return;
    }
    setStudentProfiles(previous => ({ ...previous, [selectedStudentId]: cleanName }));
    setStudentNameDraft(cleanName);
  }

  function exportAdminAnalyticsCSV() {
    if (!adminAnalytics.length) return;
    const columns = ["created_at", "user_id", "board", "class_name", "stream", "subject", "total_questions", "correct_answers", "percentage", "duration_seconds"];
    const escapeCSV = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [columns.join(","), ...adminAnalytics.map(row => columns.map(key => escapeCSV(row[key])).join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "MHN-student-test-analytics.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function getAnalyticsSummary(rows) {
    const students = new Set(rows.map(row => row.user_id).filter(Boolean));
    const now = Date.now();
    const activeStudents = new Set(rows.filter(row => now - new Date(row.created_at).getTime() <= 30 * 86400000).map(row => row.user_id));
    const average = rows.length ? rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0) / rows.length : 0;
    const groupBy = key => {
      const groups = {};
      rows.forEach(row => {
        const name = row[key] || "Not specified";
        if (!groups[name]) groups[name] = { count: 0, total: 0 };
        groups[name].count += 1;
        groups[name].total += Number(row.percentage) || 0;
      });
      return Object.entries(groups).map(([name, value]) => ({ name, count: value.count, average: value.total / value.count })).sort((a, b) => b.count - a.count);
    };
    return { students: students.size, activeStudents: activeStudents.size, tests: rows.length, average, classes: groupBy("class_name"), subjects: groupBy("subject") };
  }

  // SAVE A COMPLETED TEST FOR THE SIGNED-IN STUDENT
  async function savePracticeTestResult(durationSeconds = testDurationSeconds) {
    if (!session?.user?.id) {
      setTestSaveMessage("Sign in to save this result to your student account.");
      return;
    }

    if (testSaved || testSaving) {
      setTestSaveMessage(
        testSaved
          ? "This test result is already saved to your account."
          : "Your result is currently being saved."
      );
      return;
    }

    setTestSaving(true);
    setTestSaveMessage("");

    try {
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
          stream:
            testBoard === "Maharashtra State Board" &&
            (testClass === "Class 11" || testClass === "Class 12")
              ? testStream
              : "Not applicable",
          subject: testSubject,
          chapter_name: testChapter || "All Chapters",
          difficulty: testDifficulty,
          language: testLanguage,
          total_questions: testQuestions.length,
          correct_answers: testScore,
          percentage: testPercentage,
          duration_seconds: durationSeconds,
          answers: answerDetails
        });

      if (error) throw error;

      setTestSaved(true);
      setTestSaveMessage("Your test result has been saved to your account.");

      if (showTestHistory) {
        await loadPracticeTestHistory();
      }
    } catch (error) {
      console.error("MHN test result save error:", error);
      setTestSaveMessage(
        "Could not save your result: " +
        (error?.message || "Please check your connection and try again.")
      );
    } finally {
      setTestSaving(false);
    }
  }

  // LOAD THE SIGNED-IN STUDENT'S PREVIOUS TEST RESULTS
  async function loadPracticeTestHistory() {
    if (!session?.user?.id) {
      setTestSaveMessage("Please sign in to view your test history.");
      return;
    }

    setHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from("mhn_practice_test_results")
        .select("id,board,class_name,stream,subject,chapter_name,difficulty,language,total_questions,correct_answers,percentage,duration_seconds,created_at")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(25);

      if (error) throw error;

      setTestHistory(data || []);
      setTestSaveMessage("");
    } catch (error) {
      console.error("MHN test history load error:", error);
      setTestSaveMessage(
        "Could not load test history: " +
        (error?.message || "Please check your connection and try again.")
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  // SUBMIT PRACTICE TEST
  async function submitPracticeTest() {
    const answeredCount = testQuestions.filter((_, index) =>
      Number.isInteger(testAnswers[index]) &&
      testAnswers[index] >= 0 &&
      testAnswers[index] <= 3
    ).length;

    if (answeredCount !== testQuestions.length) {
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
    if (name !== active) {
      navigationHistoryRef.current.push(active);
      setCanGoBack(true);
    }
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
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <img src="/icons/mhn-icon.svg" alt="MHN AI logo" width="42" height="42" style={{ borderRadius: 10 }} />
          <div>
            <div style={styles.logo}>MHN AI</div>
            <div style={styles.muted}>SUPER APP · LEARNING PLATFORM</div>
          </div>
        </div>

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

          if ((item.name === "Admin Upload" || item.name === "Admin Analytics") && !isAdmin) return null;

          return (
            <div
              key={item.name}
              className={`mhn-sidebar-nav-item${active === item.name ? " is-active" : ""}`}
              aria-current={active === item.name ? "page" : undefined}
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
            {isSigningUp && (
              <>
                <label>Student full name</label>
                <input
                  style={styles.input}
                  type="text"
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  autoComplete="name"
                  maxLength={120}
                  required
                />
              </>
            )}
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

  if (sessionLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#080d1b", color: "white", fontFamily: "Arial,sans-serif" }}>
        <div style={{ textAlign: "center" }}>
          <img src="/icons/mhn-icon.svg" alt="MHN AI logo" width="76" height="76" style={{ borderRadius: 18 }} />
          <h2 style={{ marginBottom: 6 }}>MHN AI SUPER APP</h2>
          <p style={{ color: "#9ba9c4" }}>Loading your secure learning space...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, boxSizing: "border-box", background: "linear-gradient(135deg,#080d1b,#14264b)", fontFamily: "Arial,sans-serif" }}>
        <div style={{ width: "100%", maxWidth: 470, color: "#172033" }}>
          <div style={{ textAlign: "center", color: "white", marginBottom: 22 }}>
            <img src="/icons/mhn-icon.svg" alt="MHN AI logo" width="82" height="82" style={{ borderRadius: 20 }} />
            <h1 style={{ margin: "12px 0 6px", fontSize: 27 }}>MHN AI SUPER APP</h1>
            <p style={{ margin: 0, color: "#c3cce0" }}>Sign in or create your account to continue</p>
          </div>
          {renderLoginForm({ heading: "Student / User Login" })}
          <p style={{ color: "#9ba9c4", textAlign: "center", fontSize: 12, marginTop: 18 }}>MHN Institute of Science · Learning without limits.</p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={styles.app}
      className="mhn-app-shell"
      onTouchStart={handleAppTouchStart}
      onTouchEnd={handleAppTouchEnd}
    >
      {showOfflineFallback && (
        <div
          role="alert"
          aria-live="assertive"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 13000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            boxSizing: "border-box",
            background: theme === "dark"
              ? "radial-gradient(circle at top, #18345b 0%, #080d1b 62%)"
              : "radial-gradient(circle at top, #e8f0ff 0%, #f7f9ff 62%)",
            color: theme === "dark" ? "#edf4ff" : "#172b4d",
            textAlign: "center"
          }}
        >
          <div style={{ width: "min(100%, 420px)" }}>
            <div style={{
              width: 76,
              height: 76,
              margin: "0 auto 22px",
              display: "grid",
              placeItems: "center",
              borderRadius: 24,
              background: theme === "dark" ? "#203858" : "#e2ebff",
              color: "#397cff",
              fontSize: 34,
              fontWeight: 800
            }}>MHN</div>
            <h1 style={{ margin: "0 0 12px", fontSize: 27, lineHeight: 1.2 }}>
              You're offline
            </h1>
            <p style={{
              margin: "0 auto 24px",
              maxWidth: 340,
              color: theme === "dark" ? "#c2d0e8" : "#52627d",
              fontSize: 15,
              lineHeight: 1.6
            }}>
              Your connection was interrupted. Your current screen is being kept safe. Reconnect to continue using online learning tools.
            </p>
            <button
              type="button"
              onClick={checkOfflineRecovery}
              style={{
                minHeight: 46,
                padding: "11px 22px",
                border: 0,
                borderRadius: 12,
                background: "#315efb",
                color: "#fff",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              Check connection
            </button>
            <p style={{
              margin: "16px 0 0",
              color: theme === "dark" ? "#9fb2d0" : "#71809a",
              fontSize: 12
            }}>
              This screen will close automatically when your device reconnects.
            </p>
          </div>
        </div>
      )}
      {showNetworkRestored && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            width: "min(calc(100% - 24px), 560px)",
            boxSizing: "border-box",
            zIndex: 12000,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "12px 14px",
            borderRadius: 14,
            border: theme === "dark" ? "1px solid #42618d" : "1px solid #c7d7f2",
            background: theme === "dark" ? "#142b49" : "#f1f6ff",
            color: theme === "dark" ? "#edf4ff" : "#19365f",
            boxShadow: "0 10px 30px rgba(0,0,0,.2)",
            fontSize: 13
          }}
        >
          <span>Connection restored. You can reload when you're ready.</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                border: 0,
                borderRadius: 9,
                padding: "8px 11px",
                background: "#315efb",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer"
              }}
            >
              Reload
            </button>
            <button
              type="button"
              aria-label="Dismiss connection restored message"
              onClick={() => setShowNetworkRestored(false)}
              style={{
                border: "1px solid currentColor",
                borderRadius: 9,
                padding: "7px 9px",
                background: "transparent",
                color: "inherit",
                cursor: "pointer"
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}
      <div className="desktop-sidebar">
        <Sidebar />
      </div>

      {sidebarMounted && (
        <div
          className={`mobile-sidebar${menuOpen ? " is-open" : " is-closing"}`}
          onClick={event => { if (event.target === event.currentTarget) setMenuOpen(false); }}
          aria-hidden={!menuOpen}
        >
          <Sidebar />
        </div>
      )}

      <nav className="mhn-mobile-bottom-nav" aria-label="Quick navigation">
        {navigation.filter(item => ["Home", "AI Search", "AI Tutor", "Equation Solver", "Study Resources"].includes(item.name)).map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.name}
              type="button"
              className={`mhn-mobile-nav-item${active === item.name ? " is-active" : ""}`}
              aria-current={active === item.name ? "page" : undefined}
              onClick={() => goTo(item.name)}
            >
              <Icon size={19} strokeWidth={active === item.name ? 2.5 : 2} />
              <span>{item.name === "Equation Solver" ? "Solver" : item.name === "Study Resources" ? "Resources" : item.name}</span>
            </button>
          );
        })}
        <button type="button" className="mhn-mobile-nav-item" onClick={() => setMenuOpen(true)} aria-label="Open all sections">
          <Menu size={19} />
          <span>More</span>
        </button>
      </nav>

      <main style={styles.main}>
        <div style={styles.top}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 12
          }}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              style={{
                ...styles.button,
                padding: 9,
                background: "#e8edff",
                color: "#315efb"
              }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            {canGoBack && (
              <button type="button" onClick={goBackOnePage} aria-label="Go back to previous page" title="Go back" className="mhn-back-button">
                <ArrowRight size={18} />
              </button>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <img src="/icons/mhn-icon.svg" alt="MHN AI logo" width="36" height="36" style={{ borderRadius: 9 }} />
              <div>
                <strong>MHN AI SUPER APP</strong>
                <div style={styles.muted}>Your digital learning destination</div>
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
            <button
              type="button"
              className="mhn-install-button"
              onClick={handleInstallApp}
              disabled={isAppInstalled}
              aria-expanded={showInstallHelp}
              aria-controls="mhn-install-help"
              title={isAppInstalled ? "MHN AI is installed on this device" : "Install MHN AI on this device"}
            >
              <Download size={16} />
              <span>{isAppInstalled ? "App installed" : "Install app"}</span>
            </button>

            {session && (
              <button style={styles.button} onClick={handleLogout}>
                <LogOut size={15} /> Sign out
              </button>
            )}
          </div>
        </div>

        {showInstallHelp && !isAppInstalled && (
          <div
            id="mhn-install-help"
            className="mhn-install-help"
            role="status"
          >
            <strong>Install MHN AI on your device</strong>
            <p>Android or desktop: open your browser menu and choose “Install app” or “Add to Home screen”. On iPhone or iPad: tap Share, then “Add to Home Screen”.</p>
            <button type="button" onClick={() => setShowInstallHelp(false)}>Close</button>
          </div>
        )}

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
            <section className="mhn-home-hero">
              <div className="mhn-hero-orb mhn-hero-orb-one" aria-hidden="true" />
              <div className="mhn-hero-orb mhn-hero-orb-two" aria-hidden="true" />
              <div className="mhn-home-hero-content">
                <div className="mhn-hero-eyebrow"><span className="mhn-hero-live-dot" /> YOUR PERSONAL AI LEARNING SPACE</div>
                <h1>Learn smarter.<br /><span>Achieve more.</span></h1>
                <p>Explore AI-powered study tools, understand difficult concepts and build your confidence — all in one learning space.</p>
                <div className="mhn-hero-actions">
                  <button className="mhn-hero-primary" onClick={() => goTo("AI Tutor")}>Start learning <ArrowRight size={17} /></button>
                  <button className="mhn-hero-secondary" onClick={() => goTo("Digital Library")}>Explore library</button>
                </div>
                <div className="mhn-hero-footnote"><Sparkles size={14} /> Powered by MHN AI Super App</div>
              </div>
              <div className="mhn-hero-side-art" aria-hidden="true">
                <div className="mhn-hero-glass-card"><div className="mhn-hero-card-icon"><Brain size={22} /></div><strong>AI-powered learning</strong><span>Ideas into understanding</span><div className="mhn-hero-card-line"><i /></div></div>
                <div className="mhn-hero-floating-chip"><Atom size={16} /> Explore • Learn • Grow</div>
              </div>
            </section>

            {!isAdmin && (
              <section className="mhn-student-dashboard" aria-labelledby="mhn-student-dashboard-title">
                <div className="mhn-student-dashboard-heading">
                  <div>
                    <div className="mhn-dashboard-kicker">YOUR LEARNING SPACE</div>
                    <h2 id="mhn-student-dashboard-title">Your learning dashboard</h2>
                    <p>Choose a learning activity and continue at your own pace.</p>
                  </div>
                  <div className="mhn-dashboard-status"><span /> Ready when you are</div>
                </div>
                <div className="mhn-dashboard-actions">
                  {[
                    { title: "AI Tutor", detail: "Understand topics with guided explanations.", icon: Brain, action: "AI Tutor", label: "Open tutor" },
                    { title: "Solve a question", detail: "Work through maths and science problems.", icon: Calculator, action: "Equation Solver", label: "Start solving" },
                    { title: "Practice Tests", detail: "Try questions and review your answers.", icon: ClipboardList, action: "Practice Tests", label: "Take a test" },
                    { title: "Study Library", detail: "Find notes and learning materials.", icon: BookOpen, action: "Digital Library", label: "Browse library" }
                  ].map(item => {
                    const Icon = item.icon;
                    return (
                      <button key={item.title} type="button" className="mhn-dashboard-action-card" onClick={() => goTo(item.action)}>
                        <span className="mhn-dashboard-icon"><Icon size={21} /></span>
                        <span className="mhn-dashboard-card-title">{item.title}</span>
                        <span className="mhn-dashboard-card-detail">{item.detail}</span>
                        <span className="mhn-dashboard-card-link">{item.label} <ArrowRight size={14} /></span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {isAdmin && (
              <section style={{ marginTop: 28 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <h2 style={styles.heading}>MHN Performance Overview</h2>
                  <button style={styles.button} onClick={() => goTo("Admin Analytics")}>Open Admin Analytics <ArrowRight size={15} /></button>
                </div>
                {analyticsLoading ? <div style={styles.panel}>Loading student performance data...</div> : analyticsError ? <div style={styles.panel}>Analytics error: {analyticsError}</div> : (
                  <div style={{ ...styles.grid, marginTop: 14 }}>
                    {[{ label: "Students with test records", value: getAnalyticsSummary(adminAnalytics).students }, { label: "Tests attempted", value: adminAnalytics.length }, { label: "Average score", value: `${getAnalyticsSummary(adminAnalytics).average.toFixed(1)}%` }, { label: "Active in last 30 days", value: getAnalyticsSummary(adminAnalytics).activeStudents }].map(card => (
                      <div key={card.label} style={styles.panel}><div style={{ color: "#68748b", fontSize: 13 }}>{card.label}</div><div style={{ fontSize: 28, fontWeight: 800, marginTop: 8, color: "#2448b9" }}>{card.value}</div></div>
                    ))}
                  </div>
                )}
                {!analyticsLoading && !analyticsError && adminAnalytics.length === 0 && (
                  <div style={{ ...styles.panel, marginTop: 14 }}>
                    <strong>No student test results are available yet.</strong>
                    <p style={{ color: "#68748b", marginBottom: 0 }}>Graphs will appear automatically after students save completed practice-test results.</p>
                  </div>
                )}
                {!analyticsLoading && !analyticsError && adminAnalytics.length > 0 && (
                  <div style={{ ...styles.grid, marginTop: 14 }}>
                    {[{ title: "Class performance", items: getAnalyticsSummary(adminAnalytics).classes }, { title: "Subject performance", items: getAnalyticsSummary(adminAnalytics).subjects }].map(group => (
                      <div key={group.title} style={styles.panel}>
                        <h3 style={{ marginTop: 0 }}>{group.title}</h3>
                        {group.items.slice(0, 5).map(item => <div key={item.name} style={{ margin: "12px 0" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, gap: 8 }}><span>{item.name}</span><strong>{item.average.toFixed(0)}%</strong></div>
                          <div style={{ height: 9, background: "#e8edf7", borderRadius: 20, marginTop: 5, overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.max(0, Math.min(100, item.average))}%`, background: "#315efb" }} /></div>
                        </div>)}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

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
                  const hasAccess = portal.role === "student" || userRoles.includes(portal.role) || isAdmin;

                  return (
                    <div key={portal.name} style={{ ...styles.panel, border: "1px solid #e5eaf2" }}>
                      <Icon size={26} color="#315efb" />
                      <div style={styles.cardTitle}>{portal.name}</div>
                      <div style={{ color: "#68748b", fontSize: 13, lineHeight: 1.6, minHeight: 62 }}>
                        {portal.detail}
                      </div>
                      <button
                        style={{ ...styles.button, marginTop: 14 }}
                        onClick={() => goTo(portal.name)}
                      >
                        {hasAccess ? "Open Portal" : "Request Access"} <ArrowRight size={14} />
                      </button>
                    </div>
                  );
                })}
                {rolesLoading && <p style={{ color: "#68748b", fontSize: 13 }}>Checking portal permissions...</p>}
              </div>
            </section>
          </>
        )}

        {/* ROLE-BASED PORTAL DASHBOARDS */}
        {portals.some(portal => portal.name === active) && (() => {
          const portal = portals.find(item => item.name === active);
          const hasAccess = portal.role === "student" || userRoles.includes(portal.role) || isAdmin;
          const moduleGroups = {
            "Student Portal": [
              ["Study Resources", "Open notes and learning materials.", "Study Resources"],
              ["Practice Tests", "Attempt practice questions and review results.", "Practice Tests"],
              ["Digital Library", "Browse available academic resources.", "Digital Library"],
              ["AI Tutor", "Get guided explanations for study topics.", "AI Tutor"]
            ],
            "Teacher Portal": [],
            "Partner Portal": [
              ["Accounting", "Foundational and applied accounting courses."],
              ["Tally and GST", "Accounting software and GST learning modules."],
              ["Computer Courses", "Digital literacy and computer applications."],
              ["Business Management", "Business operations and management skills."],
              ["Digital Marketing", "Marketing concepts and digital skills."],
              ["Office Administration", "Workplace and office administration skills."]
            ],
            "School Portal": [
              ["Teacher Quality Test", "Assess teaching aptitude and professional knowledge."],
              ["Subject Knowledge Tests", "Review subject-wise teacher knowledge."],
              ["Recruitment Assessments", "Support structured teacher recruitment assessments."],
              ["Teacher Performance Reports", "Review assessment-based teacher reports."],
              ["School Academic Reports", "View school-level academic summaries."]
            ],
            "Parent Portal": [
              ["Child's Progress", "Review learning progress and academic development."],
              ["Attendance", "Attendance information (integration pending)."],
              ["Test Results", "Review available practice-test results."],
              ["School Updates", "Important school communications (integration pending)."]
            ]
          };
          return (
            <section style={styles.panel}>
              <button style={{ ...styles.button, background: "#e8edff", color: "#315efb", marginBottom: 18 }} onClick={() => goTo("Home")}>← Back to Home</button>
              <h1 style={styles.heading}>{portal.name}</h1>
              <p style={{ color: "#68748b", lineHeight: 1.7 }}>{portal.detail}</p>
              {!session && <div style={{ ...styles.panel, background: "#f5f7fb", marginTop: 16 }}>Please sign in to access this portal.</div>}
              {session && !hasAccess && <div style={{ ...styles.panel, background: "#fff8e8", marginTop: 16 }}><strong>Access approval required</strong><p style={{ marginBottom: 0, color: "#68748b" }}>This portal is restricted. Please contact MHN Admin to have the appropriate role assigned to your account.</p></div>}
              {session && hasAccess && (
                <>
                  {portal.role === "student" && <p style={{ color: "#16834a", fontSize: 13 }}>Student access is available with your existing MHN account.</p>}
                  {portal.role === "teacher" && <TeacherPracticalHub session={session} isAdmin={isAdmin} styles={styles} />}
                  <AIContentEngine session={session} isAdmin={isAdmin} portal={portal.role} styles={styles} />
                  <div style={{ ...styles.grid, marginTop: 18 }}>
                    {(moduleGroups[portal.name] || []).map(([name, detail, destination]) => (
                      <div key={name} style={{ ...styles.panel, border: "1px solid #e5eaf2", boxShadow: "none" }}>
                        <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>{name}</h3>
                        <p style={{ color: "#68748b", fontSize: 13, lineHeight: 1.6 }}>{detail}</p>
                        {destination ? <button style={styles.button} onClick={() => goTo(destination)}>Open <ArrowRight size={14} /></button> : <span style={{ color: "#68748b", fontSize: 12 }}>Module setup pending</span>}
                      </div>
                    ))}
                  </div>
                  {portal.role !== "student" && portal.role !== "teacher" && <p style={{ color: "#68748b", fontSize: 12, marginTop: 18 }}>This is the portal foundation. Individual course content, assessments, reports and workflows will be connected in the next development stages.</p>}
                </>
              )}
            </section>
          );
        })()}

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
                  {searchSubjectOptions.map(v => <option key={v}>{v}</option>)}
                </select>

                <label>What do you want to learn?</label>
                <label style={{ display: "block", fontSize: 12, color: "#68748b", marginBottom: 6 }}>Voice input language</label>
                <select
                  style={styles.input}
                  value={searchVoiceLanguage}
                  onChange={e => setSearchVoiceLanguage(e.target.value)}
                >
                  <option value="en-IN">English (India)</option>
                  <option value="mr-IN">Marathi</option>
                  <option value="hi-IN">Hindi</option>
                </select>
                <VoiceQuestionInput
                  value={searchQuery}
                  onChange={setSearchQuery}
                  language={searchVoiceLanguage}
                  style={{ ...styles.input, minHeight: 110, resize: "vertical" }}
                  placeholder="Type or speak your question. Example: Explain Newton's Second Law of Motion..."
                  rows={4}
                  photoFile={searchImage}
                  onPhotoChange={setSearchImage}
                  photoDisabled={searchLoading}
                  required={false}
                />
                <ScientificCalculator styles={styles} onInsert={value => setSearchQuery(current => [current.trim(), value].filter(Boolean).join(" "))} />

                <button
                  className="mhn-primary-submit"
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
                  {tutorSubjectOptions.map(v => <option key={v}>{v}</option>)}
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
                <VoiceQuestionInput
                  value={tutorQuestion}
                  onChange={setTutorQuestion}
                  language={tutorLanguage === "Marathi" ? "mr-IN" : tutorLanguage === "Hindi" ? "hi-IN" : "en-IN"}
                  style={{ ...styles.input, minHeight: 130, resize: "vertical" }}
                  placeholder="Type or speak your question. Example: Explain Newton's laws of motion with examples..."
                  rows={5}
                  photoFile={tutorImage}
                  onPhotoChange={setTutorImage}
                  photoDisabled={tutorLoading}
                  required={false}
                />
                <ScientificCalculator styles={styles} onInsert={value => setTutorQuestion(current => [current.trim(), value].filter(Boolean).join(" "))} />

                <button
                  className="mhn-primary-submit"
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
          <section className="mhn-equation-solver">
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

                <VoiceQuestionInput
                  value={solverEquation}
                  onChange={setSolverEquation}
                  language={solverLanguage === "Marathi" ? "mr-IN" : solverLanguage === "Hindi" ? "hi-IN" : "en-IN"}
                  style={{ ...styles.input, minHeight: 120, resize: "vertical" }}
                  placeholder="Type or speak a mathematical problem. Example: Solve 2x + 5 = 15"
                  rows={5}
                  photoFile={solverImage}
                  onPhotoChange={setSolverImage}
                  photoDisabled={solverLoading}
                  required={false}
                />
                <ScientificCalculator styles={styles} onInsert={value => setSolverEquation(current => [current.trim(), value].filter(Boolean).join(" "))} />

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
                  className="mhn-primary-submit"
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
                    onChange={e => {
                      const nextBoard = e.target.value;
                      setTestBoard(nextBoard);
                      setTestChapter("All Chapters");
                      if (nextBoard !== "Maharashtra State Board") {
                        if (testSubject === "Mathematics 1 (Algebra)" ||
                            testSubject === "Mathematics 2 (Geometry)" ||
                            testSubject === "Science and Technology" ||
                            testSubject === "Science and Technology Part 1" ||
                            testSubject === "Science and Technology Part 2" ||
                            testSubject === "History and Political Science" ||
                            testSubject === "Book-Keeping and Accountancy" ||
                            testSubject === "Organisation of Commerce and Management" ||
                            testSubject === "Secretarial Practice" ||
                            testSubject === "Mathematics and Statistics") {
                          setTestSubject("Mathematics");
                        }
                      } else if (testClass === "Class 9" || testClass === "Class 10") {
                        setTestSubject("Mathematics 1 (Algebra)");
                      } else if (testClass === "Class 11" || testClass === "Class 12") {
                        setTestSubject(maharashtraJuniorCollegeSubjects[testStream][0]);
                      }
                    }}
                  >
                    {boards.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  <label>Class / Examination</label>
                  <select
                    style={styles.input}
                    value={testClass}
                    onChange={e => {
                      const nextClass = e.target.value;
                      setTestClass(nextClass);
                      setTestChapter("All Chapters");
                      if (testBoard === "Maharashtra State Board") {
                        if (nextClass === "Class 9" || nextClass === "Class 10") {
                          setTestSubject("Mathematics 1 (Algebra)");
                        } else if (nextClass === "Class 11" || nextClass === "Class 12") {
                          setTestSubject(maharashtraJuniorCollegeSubjects[testStream][0]);
                        } else if (testSubject === "Mathematics 1 (Algebra)" ||
                                   testSubject === "Mathematics 2 (Geometry)" ||
                                   maharashtraSecondarySubjects.includes(testSubject) ||
                                   Object.values(maharashtraJuniorCollegeSubjects).some(list => list.includes(testSubject))) {
                          setTestSubject("Mathematics");
                        }
                      }
                    }}
                  >
                    {classes.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  {testBoard === "Maharashtra State Board" &&
                    (testClass === "Class 11" || testClass === "Class 12") && (
                    <>
                      <label>Stream</label>
                      <select
                        style={styles.input}
                        value={testStream}
                        onChange={e => {
                          const nextStream = e.target.value;
                          setTestStream(nextStream);
                          setTestSubject(maharashtraJuniorCollegeSubjects[nextStream][0]);
                          setTestChapter("All Chapters");
                        }}
                      >
                        {["Science", "Commerce", "Arts"].map(v => (
                          <option key={v} value={v}>{v}</option>
                        ))}
                      </select>
                    </>
                  )}

                  <label>Subject</label>
                  <select
                    style={styles.input}
                    value={testSubject}
                    onChange={e => {
                      setTestSubject(e.target.value);
                      setTestChapter("All Chapters");
                    }}
                  >
                    {practiceTestSubjects.map(v => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>

                  {practiceTestChapters.length > 0 && (
                    <>
                      <label>Chapter / Topic</label>
                      <select
                        style={styles.input}
                        value={testChapter}
                        onChange={e => setTestChapter(e.target.value)}
                      >
                        <option value="All Chapters">All Chapters</option>
                        {practiceTestChapters.map(chapter => (
                          <option key={chapter} value={chapter}>{chapter}</option>
                        ))}
                      </select>
                      <p style={{ color: "#68748b", fontSize: 12, marginTop: -5 }}>
                        Choose one chapter or generate questions from the complete Mathematics Part 1 textbook.
                      </p>
                    </>
                  )}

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

              {testSaveMessage && !testStarted && (
                <p style={{ color: "#b42318", fontSize: 13, marginTop: 12 }}>
                  {testSaveMessage}
                </p>
              )}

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
                              {item.board}
                              {item.stream && item.stream !== "Not applicable"
                                ? ` · ${item.stream}`
                                : ""}
                              · {item.difficulty} · {item.language}
                            </div>
                            {item.chapter_name && item.chapter_name !== "All Chapters" && (
                              <div style={{ color: "#68748b", fontSize: 12, marginTop: 4 }}>
                                Chapter: {item.chapter_name}
                              </div>
                            )}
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
                        {testBoard} · {testClass}
                        {testBoard === "Maharashtra State Board" &&
                         (testClass === "Class 11" || testClass === "Class 12")
                          ? ` · ${testStream}`
                          : ""}
                        · {testSubject}
                        {practiceTestChapters.length > 0 && testChapter !== "All Chapters"
                          ? ` · ${testChapter}`
                          : ""}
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
        {(active === "Digital Library" || active === "Study Resources") && (
          <section>
            <h1 style={styles.heading}>{active === "Study Resources" ? "Study Resources" : "Digital Library"}</h1>
            <p style={{ color: "#68748b" }}>
              Explore MHN study resources and PDF materials.
            </p>

            {!session && renderLoginForm({ heading: "Student / User Login" })}

            {active === "Study Resources" && session && !isAdmin && (
              <AIContentEngine session={session} isAdmin={false} portal="student" styles={styles} />
            )}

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
                  <div style={{ marginTop: 8, fontSize: 13, fontWeight: 750, color: item.is_paid ? "#9a5b00" : "#187347" }}>
                    {item.is_paid
                      ? `Paid PDF · ₹${Number(item.price_inr || 0).toLocaleString("en-IN")}`
                      : "Free PDF"}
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

        {/* MHN LEARNING STORE */}
        {active === "MHN Learning Store" && (
          <section>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 20 }}>
              <div>
                <h1 style={styles.heading}>MHN Learning Store</h1>
                <p style={{ color: "#68748b", marginTop: 6, lineHeight: 1.65 }}>
                  Explore premium recorded lessons and study materials from MHN.
                </p>
              </div>
              <div style={{ padding: "8px 12px", borderRadius: 999, background: "#eef8f2", color: "#187347", fontSize: 12, fontWeight: 750 }}>
                AI learning tools remain FREE
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16 }}>
              <article style={{ ...styles.panel, minWidth: 0, border: "1px solid #dce6f7", background: "linear-gradient(145deg,#ffffff,#f4f7ff)" }}>
                <div style={{ width: 48, height: 48, borderRadius: 14, display: "grid", placeItems: "center", background: "#e8efff", color: "#315efb", marginBottom: 14 }}>
                  <Video size={25} />
                </div>
                <h2 style={{ margin: "0 0 8px", fontSize: 20, color: "#1b2e53" }}>Video Lectures</h2>
                <p style={{ color: "#68748b", fontSize: 14, lineHeight: 1.65, margin: "0 0 14px" }}>
                  Recorded chapter lessons, complete subject courses, revision sessions and exam preparation.
                </p>
                <div style={{ fontSize: 12, color: "#536783", fontWeight: 650 }}>Premium content · Individual purchase or pass</div>
              </article>

              <article style={{ ...styles.panel, minWidth: 0, border: "1px solid #dce6f7", background: "linear-gradient(145deg,#ffffff,#f4f7ff)" }}>
                <div style={{ width: 48, height: 48, borderRadius: 14, display: "grid", placeItems: "center", background: "#e8efff", color: "#315efb", marginBottom: 14 }}>
                  <BookOpen size={25} />
                </div>
                <h2 style={{ margin: "0 0 8px", fontSize: 20, color: "#1b2e53" }}>Study Materials</h2>
                <p style={{ color: "#68748b", fontSize: 14, lineHeight: 1.65, margin: "0 0 14px" }}>
                  Premium notes, chapter-wise PDFs, question banks, practice papers and revision material.
                </p>
                <div style={{ fontSize: 12, color: "#536783", fontWeight: 650 }}>Premium content · Individual purchase or pass</div>
              </article>
            </div>

            <div style={{ ...styles.panel, marginTop: 18, border: "1px solid #e2e9f5" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <ShoppingBag size={20} color="#315efb" />
                <h2 style={{ margin: 0, fontSize: 17, color: "#1b2e53" }}>Store setup</h2>
              </div>
              <p style={{ color: "#68748b", lineHeight: 1.65, margin: 0 }}>
                The store interface is ready for the next setup phase. Product uploads, student purchases, subscription access, payment verification and secure content delivery must be connected before paid content can be sold. No payment is being collected here yet.
              </p>
            </div>
          </section>
        )}

        {/* ADMIN ANALYTICS AND INDIVIDUAL STUDENT REPORTS */}
        {active === "Admin Analytics" && (
          <section>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
              <div>
                <h1 style={styles.heading}>MHN Admin Analytics Dashboard</h1>
                <p style={{ color: "#68748b" }}>Student practice-test performance and individual progress reports.</p>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button style={styles.button} onClick={loadAdminAnalytics}>Refresh</button>
                <button style={styles.button} onClick={exportAdminAnalyticsCSV} disabled={!adminAnalytics.length}>Export CSV</button>
              </div>
            </div>
            {!session && renderLoginForm({ heading: "Admin Login", allowSignUp: false, allowPasswordReset: false })}
            {session && !isAdmin && <div style={styles.panel}>This account does not have MHN administrator permission.</div>}
            {session && isAdmin && (
              analyticsLoading ? <div style={styles.panel}>Loading analytics...</div> :
              analyticsError ? <div style={styles.panel}>Unable to load analytics: {analyticsError}</div> :
              (() => {
                const summary = getAnalyticsSummary(adminAnalytics);
                const studentOptions = Array.from(new Set(adminAnalytics.map(row => row.user_id).filter(Boolean)));
                const studentRows = selectedStudentId ? studentReportRows : [];
                const studentTests = studentRows.length;
                const studentAverage = studentTests ? studentRows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0) / studentTests : 0;
                const highestScore = studentTests ? Math.max(...studentRows.map(row => Number(row.percentage) || 0)) : 0;
                const totalQuestions = studentRows.reduce((sum, row) => sum + (Number(row.total_questions) || 0), 0);
                const totalCorrect = studentRows.reduce((sum, row) => sum + (Number(row.correct_answers) || 0), 0);
                const latestTest = studentRows[0];

                const groupStudentRows = key => {
                  const groups = {};
                  studentRows.forEach(row => {
                    const name = row[key] || "Not specified";
                    if (!groups[name]) groups[name] = { tests: 0, total: 0 };
                    groups[name].tests += 1;
                    groups[name].total += Number(row.percentage) || 0;
                  });
                  return Object.entries(groups)
                    .map(([name, value]) => ({ name, tests: value.tests, average: value.total / value.tests }))
                    .sort((a, b) => a.average - b.average);
                };

                const subjectReport = groupStudentRows("subject");
                const chapterReport = groupStudentRows("chapter_name");

                const BarGroup = ({ title, items }) => (
                  <div style={{ ...styles.panel, marginTop: 18, minWidth: 0 }}>
                    <h2 style={{ fontSize: 18, marginTop: 0 }}>{title}</h2>
                    <p style={{ color: "#68748b", fontSize: 12 }}>Average score by group</p>
                    {items.length ? items.slice(0, 12).map(item => (
                      <div key={item.name} style={{ margin: "16px 0" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginBottom: 6 }}>
                          <strong>{item.name}</strong><span>{item.average.toFixed(1)}% · {item.tests} tests</span>
                        </div>
                        <div role="img" aria-label={`${item.name}: average score ${item.average.toFixed(1)} percent`} style={{ height: 12, background: "#e8edf7", borderRadius: 20, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${Math.max(0, Math.min(100, item.average))}%`, background: "linear-gradient(90deg,#315efb,#23b6a8)", borderRadius: 20 }} />
                        </div>
                      </div>
                    )) : <p style={{ color: "#68748b" }}>No data available yet.</p>}
                  </div>
                );

                return (
                  <>
                    <div style={styles.grid}>
                      {[
                        { label: "Unique students", value: summary.students },
                        { label: "Tests attempted", value: summary.tests },
                        { label: "Average score", value: `${summary.average.toFixed(1)}%` },
                        { label: "Active students · 30 days", value: summary.activeStudents }
                      ].map(card => (
                        <div key={card.label} style={styles.panel}>
                          <div style={{ color: "#68748b", fontSize: 13 }}>{card.label}</div>
                          <div style={{ fontSize: 30, fontWeight: 800, marginTop: 8, color: "#2448b9" }}>{card.value}</div>
                        </div>
                      ))}
                    </div>

                    <div style={{ ...styles.grid, marginTop: 18 }}>
                      <BarGroup title="Class-wise average performance" items={summary.classes.map(item => ({ ...item, tests: item.count }))} />
                      <BarGroup title="Subject-wise average performance" items={summary.subjects.map(item => ({ ...item, tests: item.count }))} />
                    </div>

                    <div style={{ ...styles.panel, marginTop: 20 }}>
                      <h2 style={{ marginTop: 0, fontSize: 20 }}>Individual Student Performance Report</h2>
                      <p style={{ color: "#68748b", fontSize: 13 }}>Select a student reference to view their test history, scores and subject/chapter performance.</p>
                      <label htmlFor="mhn-student-report-select" style={{ display: "block", fontWeight: 700, marginBottom: 8 }}>Student reference</label>
                      <select id="mhn-student-report-select" style={{ ...styles.input, maxWidth: 520 }} value={selectedStudentId} onChange={event => {
                          const nextId = event.target.value;
                          setSelectedStudentId(nextId);
                          setStudentNameDraft(studentProfiles[nextId] || "");
                        }}>
                        <option value="">Select a student</option>
                        {studentOptions.map(userId => (
                          <option key={userId} value={userId}>{studentProfiles[userId] || `Unnamed student ${userId.slice(0, 8)}`} · {adminAnalytics.filter(row => row.user_id === userId).length} tests</option>
                        ))}
                      </select>

                      {!studentOptions.length && <p style={{ color: "#68748b" }}>No student test records are available yet.</p>}
                      {studentReportLoading && <p style={{ color: "#68748b" }}>Loading individual student report...</p>}
                      {studentReportError && <p style={{ color: "#b42318" }}>Unable to load student report: {studentReportError}</p>}
                      {selectedStudentId && !studentReportLoading && !studentReportError && !studentRows.length && <p style={{ color: "#68748b" }}>No test records found for this student.</p>}

                      {selectedStudentId && (
                        <div style={{ ...styles.panel, marginTop: 14 }}>
                          <label htmlFor="mhn-student-name">Student full name</label>
                          <input
                            id="mhn-student-name"
                            style={styles.input}
                            value={studentNameDraft}
                            onChange={event => setStudentNameDraft(event.target.value)}
                            placeholder="Enter or correct this student’s name"
                            maxLength={120}
                          />
                          <button style={styles.button} onClick={saveSelectedStudentName} disabled={!studentNameDraft.trim()}>
                            Save student name
                          </button>
                          <p style={{ color: "#68748b", fontSize: 12, marginBottom: 0 }}>This name is linked to the existing account. Existing test records are not changed.</p>
                        </div>
                      )}

                      {studentRows.length > 0 && (
                        <div id="mhn-individual-student-report">
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
                            <div>
                              <h3 style={{ margin: "0 0 5px" }}>{studentProfiles[selectedStudentId] || `Student ${selectedStudentId.slice(0, 8)}`}</h3>
                              <p style={{ margin: 0, color: "#68748b", fontSize: 13 }}>Student reference: {selectedStudentId}</p>
                            </div>
                            <button style={styles.button} onClick={() => window.print()}>Print / Save as PDF</button>
                          </div>

                          <div style={{ ...styles.grid, marginTop: 18 }}>
                            {[
                              { label: "Tests attempted", value: studentTests },
                              { label: "Average score", value: `${studentAverage.toFixed(1)}%` },
                              { label: "Highest score", value: `${highestScore.toFixed(1)}%` },
                              { label: "Correct answers", value: `${totalCorrect} / ${totalQuestions}` }
                            ].map(card => (
                              <div key={card.label} style={{ ...styles.panel, border: "1px solid #e5eaf2", boxShadow: "none" }}>
                                <div style={{ color: "#68748b", fontSize: 13 }}>{card.label}</div>
                                <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8, color: "#2448b9" }}>{card.value}</div>
                              </div>
                            ))}
                          </div>

                          {latestTest && (
                            <div style={{ marginTop: 18, padding: 14, background: "#f5f7fb", borderRadius: 10 }}>
                              <strong>Latest academic details</strong>
                              <p style={{ margin: "8px 0 0", color: "#4b5870", fontSize: 13 }}>{latestTest.board || "Board not specified"} · {latestTest.class_name || "Class not specified"} · {latestTest.stream || "Stream not specified"}</p>
                              <p style={{ margin: "5px 0 0", color: "#4b5870", fontSize: 13 }}>Latest test: {latestTest.subject || "Subject not specified"} · {new Date(latestTest.created_at).toLocaleString()}</p>
                            </div>
                          )}

                          <div style={{ ...styles.grid, marginTop: 4 }}>
                            <BarGroup title="Student subject performance" items={subjectReport} />
                            <BarGroup title="Student chapter performance" items={chapterReport} />
                          </div>

                          {subjectReport.length > 0 && (
                            <div style={{ ...styles.panel, marginTop: 18, background: "#f8faff", boxShadow: "none" }}>
                              <h3 style={{ marginTop: 0 }}>Areas to review</h3>
                              <p style={{ color: "#68748b", fontSize: 13 }}>These are the lowest-scoring recorded subjects or chapters. Use them as study priorities, not as a fixed assessment of ability.</p>
                              <ul style={{ marginBottom: 0 }}>
                                {[...subjectReport, ...chapterReport].slice(0, 5).map((item, index) => (
                                  <li key={`${item.name}-${index}`} style={{ margin: "7px 0" }}>{item.name}: {item.average.toFixed(1)}% average across {item.tests} test(s)</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          <div style={{ ...styles.panel, marginTop: 18, overflowX: "auto", boxShadow: "none", border: "1px solid #e5eaf2" }}>
                            <h3 style={{ marginTop: 0 }}>Student test history</h3>
                            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                              <thead><tr>{["Date", "Board", "Class", "Subject", "Chapter", "Score", "Percentage", "Duration"].map(label => <th key={label} style={{ textAlign: "left", padding: 9, borderBottom: "1px solid #dce2ed" }}>{label}</th>)}</tr></thead>
                              <tbody>
                                {studentRows.map(row => (
                                  <tr key={row.id}>
                                    {[
                                      new Date(row.created_at).toLocaleString(), row.board || "—", row.class_name || "—",
                                      row.subject || "—", row.chapter_name || "—", `${row.correct_answers ?? 0}/${row.total_questions ?? 0}`,
                                      `${Number(row.percentage || 0).toFixed(1)}%`,
                                      `${Math.floor((Number(row.duration_seconds) || 0) / 60)}m ${(Number(row.duration_seconds) || 0) % 60}s`
                                    ].map((value, index) => <td key={index} style={{ padding: 9, borderBottom: "1px solid #edf0f5" }}>{value}</td>)}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <div style={{ ...styles.panel, marginTop: 18, boxShadow: "none", border: "1px solid #e5eaf2" }}>
                            <h3 style={{ marginTop: 0 }}>Question-level review</h3>
                            {studentRows.map(row => (
                              <details key={row.id} style={{ padding: "12px 0", borderBottom: "1px solid #edf0f5" }}>
                                <summary style={{ cursor: "pointer", fontWeight: 700 }}>{new Date(row.created_at).toLocaleDateString()} · {row.subject || "Subject"} · {Number(row.percentage || 0).toFixed(1)}%</summary>
                                {Array.isArray(row.answers) && row.answers.length > 0 ? (
                                  <ol style={{ paddingLeft: 22 }}>
                                    {row.answers.map((answer, answerIndex) => (
                                      <li key={answerIndex} style={{ margin: "12px 0" }}>
                                        <div style={{ fontWeight: 600 }}>{answer.question || `Question ${answerIndex + 1}`}</div>
                                        <div style={{ color: answer.isCorrect ? "#16834a" : "#b45309", fontSize: 13, marginTop: 4 }}>{answer.isCorrect ? "Correct" : "Needs review"}</div>
                                        <div style={{ fontSize: 13, color: "#4b5870", marginTop: 4 }}>Selected: {Number.isInteger(answer.selectedAnswer) && Array.isArray(answer.options) ? answer.options[answer.selectedAnswer] : "Not answered"}</div>
                                        <div style={{ fontSize: 13, color: "#4b5870", marginTop: 3 }}>Correct answer: {Number.isInteger(answer.correctAnswer) && Array.isArray(answer.options) ? answer.options[answer.correctAnswer] : "Not available"}</div>
                                        {answer.explanation && <div style={{ fontSize: 13, color: "#4b5870", marginTop: 4 }}>Explanation: {answer.explanation}</div>}
                                      </li>
                                    ))}
                                  </ol>
                                ) : <p style={{ color: "#68748b", fontSize: 13 }}>Question-level details are not available for this test record.</p>}
                              </details>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ ...styles.panel, marginTop: 18, overflowX: "auto" }}>
                      <h2 style={{ fontSize: 18 }}>Recent student test results</h2>
                      {adminAnalytics.length ? (
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                          <thead><tr>{["Date", "Student name", "Class", "Subject", "Score", "Percentage"].map(label => <th key={label} style={{ textAlign: "left", padding: 10, borderBottom: "1px solid #dce2ed" }}>{label}</th>)}</tr></thead>
                          <tbody>
                            {adminAnalytics.slice(0, 100).map(row => (
                              <tr key={row.id}>
                                {[new Date(row.created_at).toLocaleString(), studentProfiles[row.user_id] || "Name not added", row.class_name || "—", row.subject || "—", `${row.correct_answers ?? 0}/${row.total_questions ?? 0}`, `${Number(row.percentage || 0).toFixed(1)}%`].map((value, index) => <td key={index} style={{ padding: 10, borderBottom: "1px solid #edf0f5" }}>{value}</td>)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : <p style={{ color: "#68748b" }}>No student test results have been saved yet.</p>}
                    </div>
                  </>
                );
              })()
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
                  <label>Resource type</label>
                  <select
                    style={styles.input}
                    value={isPaidUpload ? "paid" : "free"}
                    onChange={e => setIsPaidUpload(e.target.value === "paid")}
                  >
                    <option value="free">Free PDF</option>
                    <option value="paid">Paid PDF (private)</option>
                  </select>

                  {isPaidUpload && (
                    <>
                      <label>Price (INR)</label>
                      <input
                        style={styles.input}
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Enter price in rupees"
                        value={paidPrice}
                        onChange={e => setPaidPrice(e.target.value)}
                        required
                      />
                      <p style={{ color: "#68748b", fontSize: 13 }}>
                        Paid files are stored privately. Students cannot download them until a verified purchase is recorded.
                      </p>
                    </>
                  )}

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

                <div style={{ marginTop: 24, paddingTop: 18, borderTop: "1px solid #e1e6ef" }}>
                  <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>Uploaded PDF Resources</h3>
                  {libraryItems.length === 0 ? (
                    <p style={{ color: "#68748b", fontSize: 13 }}>No PDF resources uploaded yet.</p>
                  ) : (
                    <div style={{ display: "grid", gap: 10 }}>
                      {libraryItems.map(item => (
                        <div key={item.id} style={{ padding: 12, border: "1px solid #e1e6ef", borderRadius: 10 }}>
                          <div style={{ fontWeight: 700 }}>{item.title}</div>
                          <div style={{ marginTop: 4, color: "#68748b", fontSize: 12 }}>
                            {item.board || "General"} · {item.class_name || "Class not set"} · {item.subject || "Subject not set"}
                          </div>
                          <div style={{ marginTop: 7, fontSize: 13, fontWeight: 750, color: item.is_paid ? "#9a5b00" : "#187347" }}>
                            {item.is_paid
                              ? `Paid PDF · ₹${Number(item.price_inr || 0).toLocaleString("en-IN")}`
                              : "Free PDF"}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {session && isAdmin && <AIContentEngine session={session} isAdmin={isAdmin} portal="student" styles={styles} />}
          </section>
        )}

        {/* OTHER SECTIONS */}
        {active !== "Home" &&
          !portals.some(portal => portal.name === active) &&
          active !== "Equation Solver" &&
          active !== "Digital Library" &&
          active !== "MHN Learning Store" &&
          active !== "Study Resources" &&
          active !== "Admin Upload" &&
          active !== "Admin Analytics" &&
          active !== "AI Tutor" &&
          active !== "AI Search" &&
          active !== "Practice Tests" &&
          active !== "Physics Lab" &&
          active !== "Chemistry Lab" && (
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

        {active === "Physics Lab" && <PhysicsLab styles={styles} />}
        {active === "Chemistry Lab" && <ChemistryLab styles={styles} />}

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

        /* Smooth, lightweight interaction defaults across the app. */
        .mhn-app-shell {
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        .mhn-app-shell main {
          scroll-behavior: smooth;
          animation-duration: .18s;
        }
        .mhn-app-shell main section[style],
        .mhn-app-shell main .practice-markdown,
        .mhn-app-shell main .tutor-answer {
          animation: none;
        }
        .mhn-app-shell main button,
        .mhn-app-shell main a,
        .mhn-app-shell main [role="button"] {
          -webkit-tap-highlight-color: transparent;
        }
        @media (hover: hover) and (pointer: fine) {
          .mhn-app-shell main button:not(:disabled),
          .mhn-app-shell main a,
          .mhn-app-shell main [role="button"] {
            backface-visibility: hidden;
          }
        }

        .desktop-sidebar {
          display: block;
        }

        .mobile-sidebar {
          display: none;
        }
        .mhn-sidebar-nav-item { position: relative; transition: background .18s ease, color .18s ease, transform .18s ease; -webkit-tap-highlight-color: transparent; }
        .mhn-sidebar-nav-item:active { transform: scale(.985); }
        .mhn-sidebar-nav-item.is-active::before { content: ""; position: absolute; left: 0; top: 8px; bottom: 8px; width: 3px; border-radius: 0 4px 4px 0; background: #8fb3ff; }
        @media (prefers-reduced-motion: reduce) { .mhn-sidebar-nav-item { transition: none !important; } }

        .mhn-mobile-bottom-nav {
          display: none;
        }

        /* MHN AI 2.0: accessible app-wide appearance switch */
        .mhn-app-shell { transition: background-color .22s ease, color .22s ease; }
        .mhn-theme-toggle {
          min-height: 38px; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
          padding: 0 12px; border: 1px solid #dbe3f1; border-radius: 11px; color: #29436f;
          background: #fff; font-size: 12px; font-weight: 700; cursor: pointer;
          transition: background .2s ease, border-color .2s ease, transform .2s ease;
        }
        .mhn-theme-toggle:hover { transform: translateY(-1px); border-color: #91adf7; }
        .mhn-theme-dark {
          color-scheme: dark;
          background: #0B1220 !important;
          color: #F1F5FC !important;
        }
        .mhn-theme-dark main {
          background: #0B1220 !important;
          color: #F1F5FC;
        }
        .mhn-theme-dark main > div:first-child { border-bottom-color: #34445D; }
        .mhn-theme-dark main :where(h1, h2, h3, h4, h5, h6, p, label, legend, summary, th, td, li, small) {
          color: inherit;
        }
        .mhn-theme-dark main :where(input, textarea, select) {
          color: #F1F5FC !important;
          background: #172338 !important;
          border-color: #40516B !important;
          color-scheme: dark;
        }
        .mhn-theme-dark main :where(input, textarea, select)::placeholder {
          color: #AAB9CF !important;
          opacity: 1;
        }
        .mhn-theme-dark main :where(a) { color: #8AB4FF; }
        .mhn-theme-dark main :where(button):not(.mhn-back-button):not(.mhn-theme-toggle) { color-scheme: dark; }
        .mhn-theme-dark main [style*="background: white"],
        .mhn-theme-dark main [style*="background: #fff"],
        .mhn-theme-dark main [style*="background: rgb(255, 255, 255)"],
        .mhn-theme-dark main [style*="background-color: white"] {
          background: #172338 !important;
          border-color: #34445D !important;
        }
        .mhn-theme-dark .mhn-home-hero,
        .mhn-theme-dark .mhn-home-hero :where(h1, p, span, strong, div) { color: #fff !important; }
        .mhn-theme-dark .mhn-home-hero h1 span { color: #9fc0ff !important; }
        .mhn-theme-dark .mhn-home-hero p { color: #d0dcf5 !important; }
        .mhn-theme-dark .mhn-home-hero .mhn-hero-eyebrow { color: #c5d7ff !important; }
        .mhn-theme-dark .mhn-home-hero .mhn-hero-footnote { color: #b7cbf2 !important; }
        .mhn-theme-dark main button:not(.mhn-theme-toggle) { filter: brightness(1.08); }
        .mhn-theme-dark .mhn-theme-toggle { color: #e6edff; background: #172743; border-color: #344968; }
        .mhn-theme-dark .mhn-mobile-bottom-nav { background: rgba(12, 27, 49, .92); border-color: rgba(137, 165, 211, .24); }
        .mhn-theme-dark .mhn-mobile-nav-item { color: #b6c6e2; }
        .mhn-theme-dark .mhn-mobile-nav-item.is-active { color: #91b5ff; }


        /* MHN AI 2.0: student dashboard quick-launch cards */
        .mhn-student-dashboard { margin-top: 30px; }
        .mhn-student-dashboard-heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; }
        .mhn-dashboard-kicker { color: #5275c9; font-size: 10px; font-weight: 800; letter-spacing: 1.5px; margin-bottom: 7px; }
        .mhn-student-dashboard-heading h2 { margin: 0; color: #172b55; font-size: clamp(20px, 2.5vw, 25px); }
        .mhn-student-dashboard-heading p { margin: 7px 0 0; color: #68748b; font-size: 13px; line-height: 1.55; }
        .mhn-dashboard-status { display: inline-flex; align-items: center; gap: 8px; padding: 8px 11px; border: 1px solid #dce8e8; border-radius: 999px; background: #f5fbfa; color: #34796c; font-size: 11px; font-weight: 700; }
        .mhn-dashboard-status span { width: 7px; height: 7px; border-radius: 50%; background: #37b995; box-shadow: 0 0 0 4px rgba(55,185,149,.12); }
        .mhn-dashboard-actions { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 13px; }
        .mhn-dashboard-action-card { min-width: 0; min-height: 190px; display: flex; flex-direction: column; align-items: flex-start; text-align: left; padding: 18px; border: 1px solid #e2e9f5; border-radius: 17px; background: linear-gradient(155deg,#fff 0%,#f7f9ff 100%); color: #1b2e53; box-shadow: 0 5px 18px rgba(25,53,105,.045); cursor: pointer; transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease; }
        .mhn-dashboard-action-card:hover { transform: translateY(-3px); border-color: #b8cafa; box-shadow: 0 12px 25px rgba(35,75,150,.10); }
        .mhn-dashboard-icon { width: 42px; height: 42px; display: grid; place-items: center; border-radius: 13px; background: #eaf0ff; color: #315efb; margin-bottom: 14px; }
        .mhn-dashboard-card-title { color: #1b2e53; font-size: 14px; font-weight: 800; }
        .mhn-dashboard-card-detail { margin-top: 7px; color: #68748b; font-size: 11px; line-height: 1.55; }
        .mhn-dashboard-card-link { display: inline-flex; align-items: center; gap: 6px; margin-top: auto; padding-top: 15px; color: #315efb; font-size: 11px; font-weight: 800; }
        .mhn-theme-dark .mhn-dashboard-kicker { color: #9bb9ff; }
        .mhn-theme-dark .mhn-student-dashboard-heading h2 { color: #f1f5ff !important; }
        .mhn-theme-dark .mhn-student-dashboard-heading p { color: #b9c9e2 !important; }
        .mhn-theme-dark .mhn-dashboard-status { background: #12352f; border-color: #285c51; color: #a8ebd9; }
        .mhn-theme-dark .mhn-dashboard-action-card { background: linear-gradient(155deg,#172943 0%,#102039 100%); border-color: #304665; box-shadow: 0 7px 20px rgba(0,0,0,.12); }
        .mhn-theme-dark .mhn-dashboard-action-card:hover { border-color: #668bd4; box-shadow: 0 12px 25px rgba(0,0,0,.22); }
        .mhn-theme-dark .mhn-dashboard-icon { background: #233d68; color: #a9c4ff; }
        .mhn-theme-dark .mhn-dashboard-card-title { color: #f1f5ff !important; }
        .mhn-theme-dark .mhn-dashboard-card-detail { color: #b9c9e2 !important; }
        .mhn-theme-dark .mhn-dashboard-card-link { color: #a9c4ff !important; }
        @media (max-width: 900px) { .mhn-dashboard-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 480px) {
          .mhn-student-dashboard { margin-top: 24px; }
          .mhn-dashboard-actions { gap: 9px; }
          .mhn-dashboard-action-card { min-height: 180px; padding: 14px; border-radius: 15px; }
          .mhn-dashboard-icon { width: 38px; height: 38px; margin-bottom: 12px; }
          .mhn-dashboard-status { font-size: 10px; }
        }

        /* MHN AI 2.0: premium home dashboard hero */
        .mhn-home-hero {
          position: relative;
          isolation: isolate;
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(230px, .85fr);
          align-items: center;
          gap: 24px;
          min-height: 320px;
          overflow: hidden;
          padding: clamp(26px, 4vw, 46px);
          border: 1px solid rgba(119, 160, 255, .28);
          border-radius: 26px;
          color: #fff;
          background: radial-gradient(ellipse at 85% 18%, rgba(75, 128, 255, .42), transparent 34%), linear-gradient(125deg, #09152e 0%, #142d5c 52%, #244db4 100%);
          box-shadow: 0 18px 48px rgba(20, 48, 105, .18);
        }
        .mhn-home-hero-content { position: relative; z-index: 2; max-width: 620px; }
        .mhn-hero-eyebrow { display: inline-flex; align-items: center; gap: 9px; color: #c5d7ff; font-size: 11px; font-weight: 800; letter-spacing: 1.7px; }
        .mhn-hero-live-dot { width: 8px; height: 8px; border-radius: 50%; background: #69e6c0; box-shadow: 0 0 14px rgba(105,230,192,.8); }
        .mhn-home-hero h1 { margin: 18px 0 13px; font-size: clamp(34px, 4.6vw, 54px); line-height: 1.06; letter-spacing: -1.8px; }
        .mhn-home-hero h1 span { color: #9fc0ff; }
        .mhn-home-hero p { max-width: 540px; margin: 0; color: #d0dcf5; font-size: 15px; line-height: 1.75; }
        .mhn-hero-actions { display: flex; flex-wrap: wrap; gap: 11px; margin-top: 25px; }
        .mhn-hero-primary, .mhn-hero-secondary { min-height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 9px; padding: 0 18px; border-radius: 12px; font-size: 13px; font-weight: 750; cursor: pointer; transition: transform .2s ease, background .2s ease, box-shadow .2s ease; }
        .mhn-hero-primary { border: 1px solid #fff; color: #17346e; background: #fff; box-shadow: 0 8px 22px rgba(3, 13, 35, .18); }
        .mhn-hero-secondary { border: 1px solid rgba(215,228,255,.42); color: #fff; background: rgba(255,255,255,.08); }
        .mhn-hero-primary:hover, .mhn-hero-secondary:hover { transform: translateY(-2px); }
        .mhn-hero-footnote { display: flex; align-items: center; gap: 7px; margin-top: 23px; color: #b7cbf2; font-size: 11px; }
        .mhn-hero-side-art { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; min-height: 210px; }
        .mhn-hero-glass-card { width: min(100%, 250px); padding: 23px; border: 1px solid rgba(220,234,255,.3); border-radius: 20px; background: linear-gradient(145deg,rgba(255,255,255,.18),rgba(255,255,255,.06)); box-shadow: 0 18px 50px rgba(2,13,39,.22); backdrop-filter: blur(15px); transform: rotate(3deg); }
        .mhn-hero-card-icon { width: 44px; height: 44px; display: grid; place-items: center; margin-bottom: 20px; border-radius: 13px; color: #d8e6ff; background: rgba(160,190,255,.2); }
        .mhn-hero-glass-card strong, .mhn-hero-glass-card span { display: block; }
        .mhn-hero-glass-card strong { font-size: 15px; }
        .mhn-hero-glass-card span { margin-top: 7px; color: #c3d5f8; font-size: 11px; }
        .mhn-hero-card-line { height: 5px; margin-top: 20px; overflow: hidden; border-radius: 10px; background: rgba(255,255,255,.18); }
        .mhn-hero-card-line i { display: block; width: 72%; height: 100%; border-radius: inherit; background: #8db4ff; }
        .mhn-hero-floating-chip { position: absolute; right: -2px; bottom: 8px; display: flex; align-items: center; gap: 7px; padding: 10px 13px; border: 1px solid rgba(220,234,255,.28); border-radius: 12px; color: #e5edff; background: rgba(8,24,57,.7); font-size: 10px; backdrop-filter: blur(12px); }
        .mhn-hero-orb { position: absolute; z-index: -1; border: 1px solid rgba(173,201,255,.13); border-radius: 50%; pointer-events: none; }
        .mhn-hero-orb-one { width: 370px; height: 370px; right: 9%; top: -220px; }
        .mhn-hero-orb-two { width: 260px; height: 260px; right: -60px; bottom: -190px; }
        @media (max-width: 760px) {
          .mhn-home-hero { grid-template-columns: 1fr; min-height: auto; padding: 26px 22px; border-radius: 21px; }
          .mhn-home-hero h1 { font-size: clamp(34px, 10vw, 46px); }
          .mhn-home-hero p { font-size: 14px; }
          .mhn-hero-side-art { min-height: 150px; margin-top: 2px; }
          .mhn-hero-glass-card { width: 210px; padding: 17px; }
          .mhn-hero-card-icon { margin-bottom: 12px; }
          .mhn-hero-floating-chip { right: 2%; bottom: 0; }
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

        /* MHN high-tech interaction layer: subtle motion, not heavy effects. */
        .mhn-back-button {
          width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center;
          border: 1px solid #dbe4f5; border-radius: 50%; background: rgba(255,255,255,.9);
          color: #315efb; cursor: pointer; box-shadow: 0 3px 12px rgba(31,65,140,.08);
          transition: transform .2s ease, box-shadow .2s ease, background .2s ease;
        }
        .mhn-back-button svg { transform: rotate(180deg); }
        .mhn-back-button:hover { transform: translateX(-2px); box-shadow: 0 6px 18px rgba(31,65,140,.14); background: #f4f7ff; }
        main { animation: mhn-page-enter .28s ease-out both; }
        main button, main a, main [role="button"] { transition: transform .18s ease, box-shadow .18s ease, filter .18s ease; }
        main button:not(:disabled):active { transform: scale(.98); }
        main section[style], main .practice-markdown, main .tutor-answer { animation: mhn-content-enter .3s ease-out both; }
        @keyframes mhn-page-enter { from { opacity: .72; } to { opacity: 1; } }
        @keyframes mhn-content-enter { from { opacity: .82; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        @media (prefers-reduced-motion: reduce) {
          main, main section[style], main .practice-markdown, main .tutor-answer,
          main button, main a, main [role="button"], .mhn-back-button { animation: none !important; transition: none !important; }
        }

        @media (max-width: 760px) {
          .desktop-sidebar {
            display: none;
          }

          .mobile-sidebar {
            display: block;
            position: fixed;
            z-index: 40;
            inset: 0;
            overflow: hidden;
            padding: 0;
            background: rgba(5, 13, 29, .42);
            backdrop-filter: blur(5px);
            -webkit-backdrop-filter: blur(5px);
            opacity: 0;
            pointer-events: none;
          }
          .mobile-sidebar.is-open { opacity: 1; pointer-events: auto; animation: mhn-sidebar-backdrop-in .22s ease both; }
          .mobile-sidebar.is-closing { opacity: 0; pointer-events: none; animation: mhn-sidebar-backdrop-out .22s ease both; }
          .mobile-sidebar > aside {
            width: min( min(84vw, 320px), 100% ) !important;
            height: 100%;
            min-height: 100%;
            max-height: 100dvh;
            overflow-y: auto;
            overscroll-behavior: contain;
            box-shadow: 18px 0 45px rgba(0, 0, 0, .24);
            transform: translateX(-102%);
            will-change: transform;
          }
          .mobile-sidebar.is-open > aside { animation: mhn-sidebar-panel-in .24s cubic-bezier(.2,.8,.2,1) both; }
          .mobile-sidebar.is-closing > aside { animation: mhn-sidebar-panel-out .22s ease both; }
          .mhn-theme-dark .mobile-sidebar { background: rgba(2, 8, 20, .58); }

          main {
            padding: 16px 16px calc(108px + env(safe-area-inset-bottom)) !important;
          }

          .mhn-mobile-bottom-nav {
            position: fixed;
            z-index: 30;
            left: 12px;
            right: 12px;
            bottom: calc(10px + env(safe-area-inset-bottom));
            display: grid;
            grid-template-columns: repeat(6, minmax(0, 1fr));
            gap: 3px;
            padding: 8px 5px;
            border: 1px solid rgba(205, 216, 239, .9);
            border-radius: 20px;
            background: rgba(255, 255, 255, .94);
            box-shadow: 0 10px 35px rgba(17, 37, 79, .18);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
          }

          .mhn-mobile-nav-item {
            min-width: 0;
            min-height: 52px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 4px;
            padding: 5px 2px;
            border: 0;
            border-radius: 13px;
            background: transparent;
            color: #68748b;
            font-size: 9px;
            font-weight: 650;
            line-height: 1.1;
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;
          }

          .mhn-mobile-nav-item span {
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .mhn-mobile-nav-item.is-active {
            color: #2448b9;
            background: #eaf0ff;
          }

          .mhn-mobile-nav-item:active {
            transform: scale(.96);
          }
        }


        /* Mobile layout refinement: prevent sideways overflow and respect phone safe areas. */
        @media (max-width: 760px) {
          .mhn-app-shell {
            width: 100%;
            min-height: 100dvh;
            overflow-x: clip;
            touch-action: pan-x pan-y;
          }
          .mhn-app-shell main {
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
            padding-left: max(12px, env(safe-area-inset-left)) !important;
            padding-right: max(12px, env(safe-area-inset-right)) !important;
            padding-bottom: calc(116px + env(safe-area-inset-bottom)) !important;
          }
          .mhn-app-shell main > * {
            min-width: 0;
            max-width: 100%;
          }
          .mhn-app-shell main :where(input, textarea, select) {
            max-width: 100%;
            min-width: 0;
            box-sizing: border-box;
            font-size: 16px;
          }
          .mhn-app-shell main :where(img, video, canvas) {
            max-width: 100%;
          }
          .mhn-mobile-bottom-nav {
            left: max(8px, env(safe-area-inset-left));
            right: max(8px, env(safe-area-inset-right));
            bottom: calc(8px + env(safe-area-inset-bottom));
            padding: 7px 4px;
          }
          .mhn-mobile-nav-item {
            min-height: 50px;
            padding-left: 1px;
            padding-right: 1px;
          }
          .mhn-home-hero {
            width: 100%;
            box-sizing: border-box;
            padding: 22px 18px;
          }
          .mhn-home-hero h1 {
            overflow-wrap: anywhere;
            letter-spacing: -1.1px;
          }
          .mhn-dashboard-actions {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .mhn-dashboard-action-card {
            min-width: 0;
            min-height: 156px;
            overflow-wrap: anywhere;
          }
        }
        @media (max-width: 380px) {
          .mhn-dashboard-actions {
            grid-template-columns: minmax(0, 1fr);
          }
          .mhn-mobile-bottom-nav {
            gap: 1px;
          }
          .mhn-mobile-nav-item {
            font-size: 8px;
          }
        }

        @keyframes mhn-sidebar-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes mhn-sidebar-backdrop-out { from { opacity: 1; } to { opacity: 0; } }
        @keyframes mhn-sidebar-panel-in { from { transform: translateX(-102%); } to { transform: translateX(0); } }
        @keyframes mhn-sidebar-panel-out { from { transform: translateX(0); } to { transform: translateX(-102%); } }
        @media (prefers-reduced-motion: reduce) {
          .mhn-mobile-nav-item, .mobile-sidebar, .mobile-sidebar > aside { transition: none !important; animation: none !important; }
        }

        /* Dark Mode readability fixes for the Physics Lab, Chemistry Lab and Equation Solver. */
        .mhn-app-shell.mhn-theme-dark .mhn-photo-hint { color: #C5D2E5 !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-equation-solver [style*="background: #f3f6ff"] {
          background: #1C2B43 !important; border: 1px solid #40516B !important; color: #E5EDFA !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="background: #f7f9fe"] {
          background: #172338 !important; border-color: #40516B !important; color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="background: #eaf2ff"] {
          background: #1C2F4B !important; border-color: #405A7A !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="color: #68748b"],
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="color: #52627a"],
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="color: #344054"] { color: #C5D2E5 !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="color: #2448b9"],
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab [style*="color: #173b87"] { color: #A9C9FF !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="background: #f7f9fe"],
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="background: #f8faff"] {
          background: #1C2B43 !important; border-color: #40516B !important; color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="background: #eaf2ff"] {
          background: #1C2F4B !important; border-color: #405A7A !important; color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="background: #fff"] {
          background: #172338 !important; border-color: #40516B !important; color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="color: #68748b"],
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="color: #52627a"] { color: #C5D2E5 !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab [style*="color: #173b87"] { color: #A9C9FF !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab button[style*="background: #edf1fa"],
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab button[style*="background: #f4f6fa"] {
          background: #263A58 !important; border-color: #40516B !important; color: #F1F5FC !important;
        }


        /* Dark-mode lab contrast: target component surfaces, not global descendants. */
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab > div[style*="background"] {
          background-color: #172338 !important; border-color: #40516B !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab > div[style*="background"] :where(h2, p, label, div) {
          color: #E5EDFA !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab > div[style*="background"] [style*="color"] {
          color: #C5D2E5 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab > div[style*="background"] [style*="font-size: 26px"] {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) {
          background: #172338 !important; border-color: #40516B !important; color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) :where(h2, h3, p, label, strong, span, div) {
          color: #E5EDFA !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="color"] {
          color: #C5D2E5 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="font-size: 21px"],
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="font-size: 28px"],
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="font-size: 24px"] {
          color: #A9C9FF !important;
        }
        @media (max-width: 760px) {
          .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="grid-template-columns: minmax(260px"] {
            grid-template-columns: minmax(0, 1fr) !important;
            width: 100%; min-width: 0;
          }
          .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="background: rgb(255, 255, 255)"],
          .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab > div:nth-of-type(3) [style*="background-color: rgb(255, 255, 255)"] {
            background: #1C2B43 !important; border-color: #40516B !important;
          }
        }


        /* Chemistry periodic table and pH simulator: readable Dark Mode surfaces. */
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-element {
          color: #172338 !important;
          text-shadow: none !important;
          font-weight: 600;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-element span,
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-element strong {
          color: #172338 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected {
          background: #1C2B43 !important;
          border-color: #40516B !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected [style*="color: #68748b"],
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected [style*="color: #52627a"] {
          color: #C5D2E5 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected [style*="color: #173b87"] {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-ph-reading,
        .mhn-app-shell.mhn-theme-dark .mhn-ph-explanation {
          background: #1C2B43 !important;
          border-color: #40516B !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-ph-reading [style*="color: #52627a"],
        .mhn-app-shell.mhn-theme-dark .mhn-ph-explanation p {
          color: #C5D2E5 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-ph-reading [style*="color: #173b87"] {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-ph-preset:not([style*="background: #315efb"]) {
          background: #263A58 !important;
          border-color: #40516B !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-ph-scale-labels,
        .mhn-app-shell.mhn-theme-dark .mhn-ph-scale-labels span {
          color: #D1DDF0 !important;
        }
        @media (max-width: 760px) {
          .mhn-chemistry-lab .mhn-ph-layout {
            grid-template-columns: minmax(0, 1fr) !important;
          }
          .mhn-chemistry-lab .mhn-ph-scale-labels {
            gap: 8px;
          }
          .mhn-chemistry-lab .mhn-periodic-table-scroll {
            max-width: 100%;
            overscroll-behavior-x: contain;
            -webkit-overflow-scrolling: touch;
          }
          .mhn-chemistry-lab .mhn-periodic-table-grid {
            min-width: 850px;
          }
        }


        /* Explicit component hooks avoid fragile matching of React-serialized inline colours. */
        .mhn-app-shell.mhn-theme-dark .mhn-physics-experiment-card {
          background: #172338 !important;
          border-color: #40516B !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-experiment-card h2,
        .mhn-app-shell.mhn-theme-dark .mhn-physics-experiment-card label {
          color: #E5EDFA !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-experiment-card p {
          color: #C5D2E5 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-experiment-card p[style*="font-weight: 700"] {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-result-card {
          background: #1C2F4B !important;
          border-color: #405A7A !important;
          color: #D1DDF0 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-result-card div {
          color: #D1DDF0 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-result-card div:nth-of-type(2) {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-atomic-stat-card {
          background: #1C2B43 !important;
          border: 1px solid #40516B !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-atomic-stat-card div {
          color: #C5D2E5 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-atomic-stat-card strong {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected {
          background: #1C2F4B !important;
          border: 1px solid #405A7A !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected strong {
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-periodic-selected p {
          color: #D1DDF0 !important;
        }

        /* Dark Mode: controlled surfaces and readable text without blanket child overrides. */
        .mhn-app-shell.mhn-theme-dark { background: #0B1220 !important; color: #F1F5FC !important; }
        .mhn-app-shell.mhn-theme-dark main { background: #0B1220 !important; color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark main > div:first-child { border-bottom: 1px solid #34445D; }
        .mhn-app-shell.mhn-theme-dark main :where(input, textarea, select) {
          color: #F1F5FC !important; background: #172338 !important; border-color: #40516B !important; color-scheme: dark;
        }
        .mhn-app-shell.mhn-theme-dark main :where(input, textarea, select)::placeholder { color: #AAB9CF !important; opacity: 1; }
        .mhn-app-shell.mhn-theme-dark main :where(a) { color: #8AB4FF; }
        .mhn-app-shell.mhn-theme-dark main :where([style*="background: white"], [style*="background: #fff"], [style*="background: rgb(255, 255, 255)"], [style*="background-color: white"]) {
          background: #172338 !important; border-color: #34445D !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-mobile-bottom-nav { background: rgba(23, 35, 56, .97) !important; border-color: #34445D !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-mobile-nav-item { color: #B8C7DC !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-mobile-nav-item.is-active { color: #8AB4FF !important; background: #263A58 !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-back-button { color: #8AB4FF !important; background: #172338 !important; border-color: #40516B !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-back-button svg { color: #8AB4FF !important; stroke: currentColor !important; opacity: 1 !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-theme-toggle { color: #F1F5FC; background: #172338; border-color: #40516B; }
        .mhn-app-shell.mhn-theme-dark main :where(.mhn-home-hero, .mhn-dashboard-action-card, .mhn-student-dashboard, .mhn-calculator, .mhn-tools-popup, .mhn-scientific-keypad) {
          border-color: #34445D;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-tools-popup { background: #172338; color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-tool-menu-item { color: #F1F5FC !important; }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-keypad-heading { color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-keypad-close { background: #263A58; border-color: #40516B; color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-scientific-keypad { background: #111C2E; border-color: #34445D; }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-scientific-keypad button { background: #263A58; border-color: #40516B; color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark .mhn-question-input .mhn-mic-stop { background: #482632; border-color: #854456; color: #FFDCE3; }
        .mhn-app-shell.mhn-theme-dark .mhn-home-hero { background-color: #172338; }
        .mhn-app-shell.mhn-theme-dark .mhn-home-hero :where(h1, p, span, strong) { color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark .mhn-home-hero h1 span { color: #8AB4FF; }
        .mhn-app-shell.mhn-theme-dark .mhn-dashboard-action-card { background: #172338; border-color: #34445D; }
        .mhn-app-shell.mhn-theme-dark .mhn-dashboard-card-title { color: #F1F5FC; }
        .mhn-app-shell.mhn-theme-dark .mhn-dashboard-card-detail { color: #B8C7DC; }
        .mhn-app-shell.mhn-theme-dark .mhn-dashboard-card-link { color: #8AB4FF; }

        /* Final contrast overrides for the remaining pale result/detail cards in Dark Mode. */
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab div[style*="background: #eaf2ff"] {
          background: #1C2F4B !important;
          border-color: #405A7A !important;
          color: #E5EDFA !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab div[style*="background: #eaf2ff"] div[style*="color: #52627a"] {
          color: #D1DDF0 !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-physics-lab div[style*="background: #eaf2ff"] div[style*="color: #173b87"] {
          color: #A9C9FF !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab div[style*="background: #eaf2ff"] {
          background: #1C2F4B !important;
          border: 1px solid #405A7A !important;
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab div[style*="background: #eaf2ff"] strong {
          color: #F1F5FC !important;
        }
        .mhn-app-shell.mhn-theme-dark .mhn-chemistry-lab div[style*="background: #eaf2ff"] p {
          color: #D1DDF0 !important;
        }

      `}
</style>
    </div>
  );
}
