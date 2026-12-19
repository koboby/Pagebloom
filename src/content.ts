export type Chapter = { title: string; minutes: number; body: string[] }
export type Book = { slug: string; title: string; subtitle: string; topic: string; description: string; minutes: number; cover: string; accent: string; chapters: Chapter[] }
export type Article = { slug: string; title: string; category: string; date: string; minutes: number; excerpt: string; body: string[] }

// Public content is loaded from Supabase. Keep these typed empty arrays so
// unpublished sample/demo content is never shown to readers as real material.
export const books: Book[] = []
export const articles: Article[] = []
export const topics: string[] = []
