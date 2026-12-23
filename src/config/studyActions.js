export const SUGGESTED_STUDY_ACTIONS = [
  {
    id: 'summarize',
    label: 'Summarize this chapter',
    prompt: 'Summarize this chapter',
    category: 'summaries',
    categoryLabel: 'Summary',
  },
  {
    id: 'mcqs',
    label: 'Make 5 MCQs',
    prompt: 'Make 5 MCQs',
    category: 'quizzes',
    categoryLabel: 'MCQs',
  },
  {
    id: 'test-yourself',
    label: 'Test Yourself',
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
    id: 'flashcards',
    label: 'Create flashcards',
    prompt: 'Create flashcards',
    category: 'flashcards',
    categoryLabel: 'Flashcards',
  },
  {
    id: 'explain-example',
    label: 'Explain this topic with an example',
    prompt: 'Explain this topic with an example',
    category: 'notes',
    categoryLabel: 'Saved Note',
  },
];

export const STUDY_ACTION_BY_ID = Object.fromEntries(
  SUGGESTED_STUDY_ACTIONS.map((action) => [action.id, action])
);
