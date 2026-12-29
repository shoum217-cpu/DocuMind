export const SUGGESTED_STUDY_ACTIONS = [
  {
    id: 'summarize',
    label: 'Summarize PDF',
    prompt: 'Summarize this chapter',
    category: 'summaries',
    categoryLabel: 'Summary',
    icon: 'fileText',
    mode: 'submit',
  },
  {
    id: 'mcqs',
    label: 'Generate MCQs',
    prompt: 'Make 5 MCQs',
    category: 'quizzes',
    categoryLabel: 'MCQs',
    icon: 'listChecks',
    mode: 'submit',
  },
  {
    id: 'flashcards',
    label: 'Create flashcards',
    prompt: 'Create flashcards',
    category: 'flashcards',
    categoryLabel: 'Flashcards',
    icon: 'layers',
    mode: 'submit',
  },
  {
    id: 'explain-example',
    label: 'Explain a topic',
    prompt: 'Explain this topic with an example',
    category: 'notes',
    categoryLabel: 'Saved Note',
    icon: 'lightbulb',
    mode: 'submit',
  },
];

export const GENERAL_SUGGESTED_ACTIONS = [
  {
    id: 'general-concept',
    label: 'Explain a concept',
    prompt: 'Explain the concept of ',
    category: 'notes',
    categoryLabel: 'Saved Note',
    icon: 'lightbulb',
    mode: 'prefill',
  },
  {
    id: 'general-coding',
    label: 'Help me code',
    prompt: 'Help me understand this code: ',
    category: 'notes',
    categoryLabel: 'Saved Note',
    icon: 'codeXml',
    mode: 'prefill',
  },
  {
    id: 'general-study-plan',
    label: 'Create a study plan',
    prompt: 'Create a study plan for ',
    category: 'summaries',
    categoryLabel: 'Study Plan',
    icon: 'calendarDays',
    mode: 'prefill',
  },
  {
    id: 'general-quiz',
    label: 'Generate a quiz',
    prompt: 'Generate a quiz about ',
    category: 'quizzes',
    categoryLabel: 'Quiz',
    icon: 'listChecks',
    mode: 'prefill',
  },
];

// Keep legacy action IDs indexed so previously saved study materials resolve labels properly.
const LEGACY_STUDY_ACTIONS = [
  {
    id: 'test-yourself',
    label: 'Test yourself',
    prompt: 'Test Yourself',
    category: 'quizzes',
    categoryLabel: 'Quiz',
  },
  {
    id: 'hardest-concept',
    label: 'Explain the hardest concept',
    prompt: 'Explain the hardest concept',
    category: 'notes',
    categoryLabel: 'Saved Note',
  },
  {
    id: 'general-solve',
    label: 'Solve a problem',
    prompt: 'Help me solve this problem step by step: ',
    category: 'notes',
    categoryLabel: 'Saved Note',
  },
  {
    id: 'general-test-knowledge',
    label: 'Test my knowledge',
    prompt: 'Test my knowledge on ',
    category: 'quizzes',
    categoryLabel: 'Quiz',
  },
];

export const STUDY_ACTION_BY_ID = Object.fromEntries(
  [
    ...SUGGESTED_STUDY_ACTIONS,
    ...GENERAL_SUGGESTED_ACTIONS,
    ...LEGACY_STUDY_ACTIONS,
  ].map((action) => [action.id, action])
);
