
function formatTutorMath(input) {
  let text = String(input || "");

  // Remove escaped Markdown symbols.
  text = text.replace(/\\([*_#`])/g, "$1");

  // Join equations broken across separate lines.
  text = text.replace(
    /([A-Za-z])\s*\n\s*=\s*\n\s*([A-Za-z0-9×*+\-]+)/g,
    "$1 = $2"
  );

  // Format standalone equation lines for KaTeX.
  text = text.split("\n").map(line => {
    const trimmed = line.trim();

    if (
      trimmed &&
      !trimmed.startsWith("$") &&
      !trimmed.startsWith("#") &&
      /^[A-Za-z0-9()[\].+\-*/×÷=^√\s]+$/.test(trimmed) &&
      /[=]/.test(trimmed)
    ) {
      return `$$${trimmed}$$`;
    }

    return line;
  }).join("\n");

  return text;
}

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
          className: tutorClass,
          subject: tutorSubject,
          language: tutorLanguage
        }
      }
    );

    if (error) throw error;

    const responseText =
      data?.answer || data?.response || data?.message;

    if (!responseText) {
      throw new Error("The AI service returned an empty answer.");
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
