export interface StarterTopicSeed {
  title: string;
  lessons: string[];
}

export const STARTER_TOPICS: StarterTopicSeed[] = [
  {
    title: "Agentic AI",
    lessons: [
      "LLM Fundamentals & Prompting",
      "Tool Calling & Function Schemas",
      "ReAct & Planning Loops",
      "Memory & Context Management",
      "Evaluating AI Agents",
    ],
  },
  {
    title: "AI Engineering",
    lessons: [
      "Embeddings & Vector Search",
      "Retrieval-Augmented Generation (RAG)",
      "Structured Outputs & Guardrails",
      "Latency, Cost & Caching",
      "Observability & Evals",
    ],
  },
  {
    title: "Python",
    lessons: [
      "Variables, Types & Control Flow",
      "Functions & Modules",
      "Lists, Dicts & Comprehensions",
      "OOP & Dataclasses",
      "Asyncio & HTTP APIs",
    ],
  },
  {
    title: "Java",
    lessons: [
      "Syntax, Types & OOP Basics",
      "Collections & Generics",
      "Exceptions & File I/O",
      "Streams & Lambdas",
      "Concurrency Basics",
    ],
  },
];
