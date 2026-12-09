// Uploaded documents live in frontend state only (no fabricated files).
export const INITIAL_DOCUMENTS = [];

export const STUDY_SHORTCUTS = [
  {
    id: 'summarise',
    title: 'Summarise',
    description: 'Simplify lengthy notes and documents.',
    section: 'summaries',
    promptPrefix: 'Summarise the key concepts and takeaways from ',
  },
  {
    id: 'test-yourself',
    title: 'Test Yourself',
    description: 'Generate practice questions and MCQs.',
    section: 'quizzes',
    promptPrefix: 'Create a 5-question practice quiz from ',
  },
  {
    id: 'flashcards',
    title: 'Flashcards',
    description: 'Revise important concepts.',
    section: 'flashcards',
    promptPrefix: 'Build concise study flashcards for ',
  },
  {
    id: 'explain',
    title: 'Explain a Topic',
    description: 'Understand difficult concepts in simpler language.',
    section: 'notes',
    promptPrefix: 'Explain in simple, intuitive terms: ',
  },
];

// No fabricated conversation threads or fake document references.
export const INITIAL_CHATS = [];

export const INITIAL_STUDY_MATERIALS = {
  summaries: [],
  flashcards: [],
  quizzes: [],
  notes: [],
};
