const { GoogleGenerativeAI } = require('@google/generative-ai');

function getGeminiClient() {
  if (!process.env.API_KEY) return null;
  try {
    return new GoogleGenerativeAI(process.env.API_KEY);
  } catch (e) {
    return null;
  }
}

async function generateWithGemini(prompt) {
  const genAI = getGeminiClient();
  if (!genAI) throw new Error('Gemini API key not configured');

  const candidateModels = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-pro'];
  let lastError = null;

  for (const modelName of candidateModels) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      const text = result?.response?.text?.();
      if (text && text.trim()) {
        return text.trim();
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Gemini generation failed');
}

function localNavigationBotReply(message) {
  const q = String(message || '').toLowerCase();
  if (/(hi|hello|hey|سلام|اهلا|مرحبا)/.test(q)) {
    return 'Hello! Welcome to PAROT. Ask me how to join live sessions, check grades, take quizzes, or use study tools!';
  }
  if (/(session|room|video|meeting|call|غرفة|جلسة|فيديو)/.test(q)) {
    return 'To start or join a live session, open "Create Session" (for teachers) or "Study Tools -> Study with friends" from the left sidebar, then share your Room Code with participants.';
  }
  if (/(quiz|exam|test|اختبار|كويز)/.test(q)) {
    return 'You can take interactive coding & subject quizzes from the "Quiz" tab in the left sidebar. Your scores automatically sync to your Grades page!';
  }
  if (/(assign|homework|task|واجب)/.test(q)) {
    return 'Open "Assignments" in the left sidebar to download assignment briefs and submit your solutions.';
  }
  if (/(grade|score|gpa|درجات)/.test(q)) {
    return 'Check the "Grades" tab in the left sidebar to view your assessment breakdown, GPA, and performance charts.';
  }
  if (/(pomodoro|study|office|ai|مذاكرة)/.test(q)) {
    return 'Visit "StudyTools" in the left sidebar for the Pomodoro focus timer, Study with Friends video rooms, PAROT Office, and Ask AI!';
  }
  if (/(schedule|timetable|class|جدول)/.test(q)) {
    return 'Your live Class Schedule is right on the Dashboard! Admins and teachers can add slots or run the AI Schedule Optimizer.';
  }
  return 'I am PAROT Assistant! I can guide you to Lectures, Assignments, Grades, Quizzes, Live Sessions, and Study Tools from the sidebar.';
}

function localStudyTutorFallback(message, subject = 'General') {
  const q = String(message || '').trim();
  const lower = q.toLowerCase();

  if (lower.includes('pomodoro')) {
    return `**Pomodoro Technique (${subject})**\n1. Pick one focused task.\n2. Study with zero distractions for **25 minutes**.\n3. Take a **5-minute break**.\n4. After 4 cycles, take a 15-minute recharge.\nYou can launch our built-in timer directly in **Study Tools → Pomodoro**!`;
  }
  if (lower.includes('html') || lower.includes('css') || lower.includes('javascript') || lower.includes('api')) {
    return `Here is a quick breakdown for **${q}**:\n- **HTML** structures the content of a web page using semantic tags.\n- **CSS** styles layout, colors, spacing (like \`padding\` inside borders and \`margin\` outside), and responsive grids.\n- **JavaScript** adds interactivity, DOM updates, and async \`fetch()\` calls to backend **APIs** (Application Programming Interfaces).\n\nTip: Try the Coding Quiz in the **Quiz** tab to test yourself!`;
  }
  if (lower.includes('matrix') || lower.includes('algebra') || lower.includes('math')) {
    return `**Math Study Guide (${q}):**\n1. Write down the known variables and dimensions first.\n2. Check whether operations (like matrix multiplication $A_{m\\times n} \\cdot B_{n\\times p}$) satisfy dimension rules.\n3. Verify your result by substituting back into the original equation.\n\nShare a specific problem and I will walk through it step-by-step!`;
  }
  return `Here is a structured study approach for **"${q}"** (${subject}):\n1. **Core Concept:** Break the topic into 2–3 foundational definitions.\n2. **Active Recall:** Write a 2-sentence summary without looking at your notes.\n3. **Practice:** Apply it to one concrete example or past quiz question.\n\n*(Note: Live cloud AI key is currently offline/rate-limited, so PAROT Local Study Tutor is assisting you.)*`;
}

async function askNavigationBot(message, user) {
  const clean = String(message || '').trim();
  if (!clean) return 'Please type a question so I can help!';

  const userName = user?.name || 'there';
  const role = user?.userType || 'student';

  const prompt = [
    `You are PAROT Bot, the friendly educational platform assistant for PAROT.`,
    `The current user is "${userName}" (role: ${role}).`,
    `Guide them concisely (2-4 sentences) on PAROT features: Dashboard & Class Schedule, Lectures (/lec), Assignments (/Assignment), Grades (/grades), StudyTools (/Study: Pomodoro, Study with Friends, Ask AI, Office), Create Session (/session), Quizzes (/quiz), Announcements (/Announcement), Reports (/Report), and Profile (/profile).`,
    `User message: "${clean}"`,
  ].join('\n');

  try {
    return await generateWithGemini(prompt);
  } catch (err) {
    return localNavigationBotReply(clean);
  }
}

async function askStudyAI(message, subject = 'General') {
  const clean = String(message || '').trim();
  if (!clean) return 'Please ask a study question!';

  const prompt = [
    `You are PAROT AI Tutor, an expert, encouraging academic tutor for university and school students.`,
    `Subject context: ${subject}.`,
    `Give a clear, well-structured, accurate answer with examples where helpful. Keep it concise and easy to read.`,
    `Student question: "${clean}"`,
  ].join('\n');

  try {
    return await generateWithGemini(prompt);
  } catch (err) {
    return localStudyTutorFallback(clean, subject);
  }
}

module.exports = {
  askNavigationBot,
  askStudyAI,
};
