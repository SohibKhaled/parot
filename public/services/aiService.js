const { GoogleGenerativeAI } = require('@google/generative-ai');

let geminiCooldownUntil = 0;

function getGeminiClient() {
  if (!process.env.API_KEY) return null;
  if (Date.now() < geminiCooldownUntil) return null;
  try {
    return new GoogleGenerativeAI(process.env.API_KEY);
  } catch (e) {
    return null;
  }
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('AI request timed out')), ms)),
  ]);
}

async function generateWithGemini(prompt) {
  const genAI = getGeminiClient();
  if (!genAI) throw new Error('Gemini API offline or cooling down');

  const candidateModels = ['gemini-2.0-flash', 'gemini-1.5-flash'];
  let lastError = null;

  for (const modelName of candidateModels) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await withTimeout(model.generateContent(prompt), 3500);
      const text = result?.response?.text?.();
      if (text && text.trim()) {
        return text.trim();
      }
    } catch (err) {
      lastError = err;
      // Put Gemini in short cooldown on auth/network failure so subsequent prompts answer in <5ms
      geminiCooldownUntil = Date.now() + 60 * 1000;
      break;
    }
  }
  throw lastError || new Error('Gemini generation failed');
}

function localNavigationBotReply(message) {
  const q = String(message || '').toLowerCase();
  if (/(hi|hello|hey|سلام|اهلا|أهلا|مرحبا|صباح|مساء)/.test(q)) {
    return 'أهلاً بك في PAROT! اسألني عن الحصص المباشرة، تسجيل الحضور بالـ QR، الدرجات، الكويزات، أو أدوات المذاكرة والـ AI.';
  }
  if (/(attendance|qr|حضور|غياب|كيو ار|اسكان|scan|location|موقع)/.test(q)) {
    return 'لتسجيل الحضور: يفتح الطالب كود الـ QR من الداشبورد أو صفحة "Attendance QR"، ويدخل المدرس من موبايله على "Attendance QR" داخل المحاضرة ويمسح كود الطالب بالكاميرا مع تسجيل الموقع الجغرافي (GPS) لحظياً.';
  }
  if (/(session|room|video|meeting|call|غرفة|جلسة|فيديو|ميتنج)/.test(q)) {
    return 'لبدء أو دخول حصة لايف: افتح "Live Session" أو "Study Tools -> Study with friends" من القائمة الجانبية، ثم شارك كود الغرفة مع زملائك.';
  }
  if (/(quiz|exam|test|اختبار|كويز|امتحان)/.test(q)) {
    return 'تقدر تدخل على الكويزات التفاعلية من تاب "Quiz" في القائمة الجانبية (متاح أكتر من تخصص)، والدرجة بتتحفظ تلقائياً في صفحة Grades!';
  }
  if (/(assign|homework|task|واجب|تاسك)/.test(q)) {
    return 'افتح صفحة "Assignments" لتحميل ملفات الواجبات ورفع حلك مباشرة من الموبايل أو الكمبيوتر.';
  }
  if (/(grade|score|gpa|درجات|نتيجة)/.test(q)) {
    return 'من صفحة "Grades" تقدر تتابع كل درجاتك، المعدل التراكمي (GPA)، ومستوى تقدمك في المواد.';
  }
  if (/(pomodoro|study|office|ai|مذاكرة|بومودورو|ذكاء)/.test(q)) {
    return 'من "StudyTools" تقدر تستخدم تايمر Pomodoro، غرف المذاكرة الجماعية، PAROT Office، أو تتكلم مباشرة مع PAROT AI من تاب "PAROT AI"!';
  }
  if (/(schedule|timetable|class|جدول|مواعيد)/.test(q)) {
    return 'جدول المحاضرات موجود مباشرة في الـ Dashboard (متجاوب للموبايل والكمبيوتر)، والمدرس أو الأدمن يقدر يضيف حصص أو يشغل منظم الجدول الذكي.';
  }
  return 'أنا مساعد PAROT الذكي! أقدر أوجهك للمحاضرات، تسجيل الحضور بالـ QR والموقع، الواجبات، الدرجات، الكويزات، أدوات المذاكرة، أو مدرس الـ AI.';
}

function localStudyTutorFallback(message, subject = 'General') {
  const q = String(message || '').trim();
  const lower = q.toLowerCase();
  const isArabic = /[\u0600-\u06FF]/.test(q);

  if (lower.includes('pomodoro') || q.includes('بومودورو')) {
    return isArabic
      ? `**تقنية بومودورو (Pomodoro) للمذاكرة (${subject}):**\n1. حدد مهمة واحدة واضحة.\n2. ذاكر بتركيز تام لمدة **25 دقيقة** بدون تشتيت.\n3. خُد راحة **5 دقائق**.\n4. بعد 4 دورات خُد راحة 15 دقيقة.\nجرب التايمر المدمج في **Study Tools → Pomodoro**!`
      : `**Pomodoro Technique (${subject}):**\n1. Pick one focused task.\n2. Study distraction-free for **25 minutes**.\n3. Take a **5-minute break**.\n4. After 4 rounds, take 15 minutes to recharge.\nLaunch our built-in timer in **Study Tools → Pomodoro**!`;
  }

  if (/(http|get|post|api|rest|express|node)/.test(lower)) {
    return `**Web / API Quick Guide (${subject}):**\n- **GET** retrieves resources cleanly via URL/query params without changing server state (idempotent & cacheable).\n- **POST** sends a structured request body (JSON / Form) to create or mutate server records (like submitting a quiz or attendance scan).\n- **REST APIs** use HTTP status codes (\`200 OK\`, \`201 Created\`, \`400 Bad Request\`, \`401 Unauthorized\`) to communicate cleanly.\n\nTry practicing in **Quiz → Web & Coding**!`;
  }

  if (/(html|css|javascript|js|dom|flexbox|grid)/.test(lower)) {
    return `**Frontend Fundamentals (${q}):**\n- **HTML**: Semantic document structure (\`<header>\`, \`<main>\`, \`<section>\`).\n- **CSS**: Responsive layouts using **Flexbox** (1D row/col) and **CSS Grid** (2D layout), plus \`padding\` (inside border) vs \`margin\` (outside border).\n- **JavaScript**: Event listeners, \`async/await\` with \`fetch()\`, and dynamic DOM updates.\n\nWant 3 practice questions on this? Ask me "Quiz me on ${subject}"!`;
  }

  if (/(algorithm|data structure|big o|stack|queue|tree|graph|sort|بحث|خوارزم)/.test(lower)) {
    return `**Algorithms & Data Structures Breakdown (${q}):**\n- **Stack (LIFO)** vs **Queue (FIFO)**: Stacks power undo/call-stack; Queues power task scheduling & BFS.\n- **Time Complexity (Big-O)**: Binary Search runs in **O(log n)** on sorted arrays, Hash Maps average **O(1)** lookup, Merge Sort guarantees **O(n log n)**.\n- Pro Tip: Always trace edge cases (empty input, single item, duplicates) before coding!`;
  }

  if (/(sql|database|mongo|nosql|join|قاعدة بيانات)/.test(lower)) {
    return `**Databases Study Summary (${q}):**\n- **SQL (Relational)**: Tables with strict schemas and \`JOIN\` relations (e.g., PostgreSQL, MySQL).\n- **NoSQL (Document)**: Flexible JSON documents with fast nested reads (e.g., MongoDB).\n- Index fields you filter or sort on frequently (like \`email\`, \`subject\`, \`sessionDate\`) for millisecond queries.`;
  }

  if (/(matrix|matrices|calculus|derivative|integral|linear|algebra|math|مصفوف|تفاضل|تكامل)/.test(lower)) {
    return `**Mathematics Study Breakdown (${q}):**\n1. Check dimensions/domain first (e.g., multiplying matrices requires inner dimensions to match: $A_{m\\times n} \\cdot B_{n\\times p} = C_{m\\times p}$).\n2. Apply the core rule step-by-step (row-by-column dot products, power rule, or Gaussian elimination).\n3. Sanity-check with a small test value or determinant check.`;
  }

  if (/(quiz me|practice|exam|اسئلة|اختبرني|امتحان|ملخص)/.test(lower)) {
    return `**3 Quick Practice Questions (${subject}):**\n1. What problem does **${q}** solve in real applications?\n2. What is the difference between its best case and common edge cases?\n3. Write a 3-sentence explanation as if teaching a classmate.\n\nReply with your answer to any of the 3 and I will review it!`;
  }

  return isArabic
    ? `**ملخص دراسي ذكي لـ "${q}" (${subject}):**\n1. **الفكرة الأساسية:** قسّم الموضوع إلى 3 مفاهيم رئيسية واكتب تعريف كل مفهوم بسطر واحد.\n2. **الربط العملي:** طبّق الفكرة على مثال عملي أو مسألة من المحاضرة.\n3. **المراجعة النشطة (Active Recall):** اقفل الملاحظات واكتب أهم نقطتين من ذاكرتك ثم ادخل على تاب **Quiz** لاختبار نفسك.`
    : `**Structured Study Guide for "${q}" (${subject}):**\n1. **Core Concept:** Break the topic into 2–3 foundational definitions.\n2. **Worked Example:** Trace one concrete example step-by-step from input to output.\n3. **Active Recall:** Summarize the key takeaway in 2 sentences from memory, then test yourself in the **Quiz** tab!`;
}

async function askNavigationBot(message, user) {
  const clean = String(message || '').trim();
  if (!clean) return 'Please type a question so I can help!';

  const userName = user?.name || 'there';
  const role = user?.userType || 'student';

  const prompt = [
    `You are PAROT Bot, the friendly educational platform assistant for PAROT.`,
    `The current user is "${userName}" (role: ${role}).`,
    `Reply concisely (2-3 sentences, match user language Arabic or English) explaining how to use PAROT: Dashboard & Schedule (/dashboard), Lectures (/lec), Attendance QR Scanner & GPS Location (/attendance), Assignments (/Assignment), Grades (/grades), StudyTools (/Study: Pomodoro, Study with Friends, Ask AI, Office), Ask PAROT AI (/ParotAI), Live Session (/session), Quizzes (/quiz), Announcements (/Announcement), Reports (/Report).`,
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
    `You are PAROT AI Tutor, an expert university & high-school study assistant.`,
    `Subject focus: ${subject}. Match the user's language (Arabic or English).`,
    `Give a clear, accurate, well-structured educational answer with short examples or steps.`,
    `Student question: ${clean}`,
  ].join('\n\n');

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
