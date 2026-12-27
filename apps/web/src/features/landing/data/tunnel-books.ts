export interface TunnelBookItem {
  id: string;
  title: string;
  author: string;
  genre: string;
  coverSrc: string;
  spineColor: string;
  tagline: string;
}

/**
 * Curated literary sample dataset using the illustrated classic covers
 * provided for the Reamora Perspective Book Tunnel and Library Showcase.
 */
export const TUNNEL_BOOKS: readonly TunnelBookItem[] = [
  {
    id: "wizard-of-oz",
    title: "The Wonderful Wizard of Oz",
    author: "L. Frank Baum",
    genre: "Fantasy",
    coverSrc: "/images/covers/wizard-of-oz.jpg",
    spineColor: "#1a3c40",
    tagline: "Follow the yellow brick road into an unforgettable Emerald City.",
  },
  {
    id: "the-secret-garden",
    title: "The Secret Garden",
    author: "Frances Hodgson Burnett",
    genre: "Classic",
    coverSrc: "/images/covers/the-secret-garden.jpg",
    spineColor: "#1e3a29",
    tagline: "Behind a locked ivy door lies a world waiting to bloom again.",
  },
  {
    id: "treasure-island",
    title: "Treasure Island",
    author: "Robert Louis Stevenson",
    genre: "Adventure",
    coverSrc: "/images/covers/treasure-island.jpg",
    spineColor: "#203b49",
    tagline: "High seas, maps, and mutiny on the voyage for buried gold.",
  },
  {
    id: "the-war-of-the-worlds",
    title: "The War of the Worlds",
    author: "H. G. Wells",
    genre: "Sci-Fi",
    coverSrc: "/images/covers/the-war-of-the-worlds.jpg",
    spineColor: "#3b1c14",
    tagline: "Earth's quiet skies shatter as Martian tripods descend.",
  },
  {
    id: "the-time-machine",
    title: "The Time Machine",
    author: "H. G. Wells",
    genre: "Sci-Fi",
    coverSrc: "/images/covers/the-time-machine.jpg",
    spineColor: "#2a2033",
    tagline: "A Victorian inventor journeys eight hundred millennia ahead.",
  },
  {
    id: "dracula",
    title: "Dracula",
    author: "Bram Stoker",
    genre: "Gothic",
    coverSrc: "/images/covers/dracula.jpg",
    spineColor: "#2d1215",
    tagline: "Letters, journals, and shadows cast from Transylvania to London.",
  },
  {
    id: "frankenstein",
    title: "Frankenstein",
    author: "Mary Shelley",
    genre: "Gothic",
    coverSrc: "/images/covers/frankenstein.jpg",
    spineColor: "#1e2a33",
    tagline: "Ambition, creation, and solitude across the frozen peaks.",
  },
  {
    id: "sherlock-holmes",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
    genre: "Mystery",
    coverSrc: "/images/covers/sherlock-holmes.jpg",
    spineColor: "#1f2730",
    tagline: "Twelve razor-sharp mysteries from 221B Baker Street.",
  },
  {
    id: "alices-adventures-in-wonderland",
    title: "Alice's Adventures in Wonderland",
    author: "Lewis Carroll",
    genre: "Fantasy",
    coverSrc: "/images/covers/alices-adventures-in-wonderland.jpg",
    spineColor: "#182848",
    tagline: "Through the keyhole into a curious realm of riddles and wonder.",
  },
  {
    id: "pride-and-prejudice",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    genre: "Romance",
    coverSrc: "/images/covers/pride-and-prejudice.jpg",
    spineColor: "#294435",
    tagline: "Wit, longing, and society in Regency-era Hertfordshire.",
  },
] as const;
