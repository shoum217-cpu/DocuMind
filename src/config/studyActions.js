export const SUGGESTED_STUDY_ACTIONS = [
  {
    id: 'summarize',
    label: 'Summarize this chapter',
    prompt: 'Summarize this chapter',
    category: 'summaries',
    categoryLabel: 'Summary',
    mode: 'submit',
  },
  {
    id: 'mcqs',
    label: 'Make 5 MCQs',
    prompt: 'Make 5 MCQs',
    category: 'quizzes',
    categoryLabel: 'MCQs',
    mode: 'submit',
  },
  {
    id: 'test-yourself',
    label: 'Test yourself',
    prompt: 'Test Yourself',
    category: 'quizzes',
    categoryLabel: 'Quiz',
    mode: 'submit',
  },
  {
    id: 'hardest-concept',
    label: 'Explain the hardest concept',
    prompt: 'Explain the hardest concept',
    category: 'notes',
    categoryLabel: 'Saved Note',
    mode: 'submit',
  },
  {
    id: 'flashcards',
    label: 'Create flashcards',
    prompt: 'Create flashcards',
    category: 'flashcards',
    categoryLabel: 'Flashcards',
    mode: 'submit',
  },
  {
    id: 'explain-example',
    label: 'Explain this topic with an example',
    prompt: 'Explain this topic with an example',
    category: 'notes',
    categoryLabel: 'Saved Note',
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
    mode: 'prefill',
  },
  {
    id: 'general-coding',
    label: 'Help me with coding',
    prompt: 'Help me understand this code: ',
    category: 'notes',
    categoryLabel: 'Saved Note',
    mode: 'prefill',
  },
  {
    id: 'general-study-plan',
    label: 'Create a study plan',
    prompt: 'Create a study plan for ',
    category: 'summaries',
    categoryLabel: 'Study Plan',
    mode: 'prefill',
  },
  {
    id: 'general-solve',
    label: 'Solve a problem',
    prompt: 'Help me solve this problem step by step: ',
    category: 'notes',
    categoryLabel: 'Saved Note',
    mode: 'prefill',
  },
  {
    id: 'general-quiz',
    label: 'Generate a quiz',
    prompt: 'Generate a quiz about ',
    category: 'quizzes',
    categoryLabel: 'Quiz',
    mode: 'prefill',
  },
  {
    id: 'general-test-knowledge',
    label: 'Test my knowledge',
    prompt: 'Test my knowledge on ',
    category: 'quizzes',
    categoryLabel: 'Quiz',
    mode: 'prefill',
  },
];

export const STUDY_ACTION_BY_ID = Object.fromEntries(
  [...SUGGESTED_STUDY_ACTIONS, ...GENERAL_SUGGESTED_ACTIONS].map((action) => [
    action.id,
    action,
  ])
);
