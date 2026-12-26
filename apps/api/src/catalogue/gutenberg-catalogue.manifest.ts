export interface PublicDomainBookCandidate {
  gutenbergId: number;
  title: string;
  author: string;
  authorDeathYear: number;
  genre: string;
  tags: string[];
  description: string;
  language: string;
  sourceName: 'Project Gutenberg';
  sourceUrl: string;
  txtDownloadUrl: string;
  licenseInfo: string;
  isFeatured: boolean;
}

/**
 * Verified public-domain classics for India (Indian Copyright Act, 1957: life + 60 years;
 * all authors below died between 1851 and 1946) and Project Gutenberg (US public domain).
 * Original Reamora SVG covers are generated during import so no third-party cover art is used.
 */
export const GUTENBERG_CLASSICS_MANIFEST: readonly PublicDomainBookCandidate[] = [
  {
    gutenbergId: 1342,
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    authorDeathYear: 1817,
    genre: 'Classic Literature',
    tags: ['romance', 'regency', 'satire', 'classic'],
    description:
      'Elizabeth Bennet navigates society, family expectations, and her evolving relationship with the proud Mr. Darcy.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/1342',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/1342/pg1342.txt',
    licenseInfo: 'Public Domain in India (author d. 1817) and US; Project Gutenberg #1342',
    isFeatured: true,
  },
  {
    gutenbergId: 11,
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    authorDeathYear: 1898,
    genre: 'Fantasy',
    tags: ['fantasy', 'wonderland', 'classic', 'whimsical'],
    description:
      'Young Alice tumbles down a rabbit hole into a surreal world of riddles, eccentric creatures, and upside-down logic.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/11',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/11/pg11.txt',
    licenseInfo: 'Public Domain in India (author d. 1898) and US; Project Gutenberg #11',
    isFeatured: true,
  },
  {
    gutenbergId: 1661,
    title: 'The Adventures of Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    authorDeathYear: 1930,
    genre: 'Mystery',
    tags: ['mystery', 'detective', 'victorian', 'short-stories'],
    description:
      'Twelve classic mysteries solved by consulting detective Sherlock Holmes and Dr. John Watson in Victorian London.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/1661',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/1661/pg1661.txt',
    licenseInfo: 'Public Domain in India (author d. 1930) and US; Project Gutenberg #1661',
    isFeatured: true,
  },
  {
    gutenbergId: 84,
    title: 'Frankenstein; Or, The Modern Prometheus',
    author: 'Mary Shelley',
    authorDeathYear: 1851,
    genre: 'Gothic & Horror',
    tags: ['gothic', 'science-fiction', 'classic', 'philosophy'],
    description:
      'Scientist Victor Frankenstein gives life to a sentient creature, triggering a tragic meditation on ambition and responsibility.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/84',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/84/pg84.txt',
    licenseInfo: 'Public Domain in India (author d. 1851) and US; Project Gutenberg #84',
    isFeatured: false,
  },
  {
    gutenbergId: 345,
    title: 'Dracula',
    author: 'Bram Stoker',
    authorDeathYear: 1912,
    genre: 'Gothic & Horror',
    tags: ['gothic', 'horror', 'epistolary', 'classic'],
    description:
      'Told through journals and letters, Jonathan Harker and Van Helsing confront Count Dracula across Transylvania and England.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/345',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/345/pg345.txt',
    licenseInfo: 'Public Domain in India (author d. 1912) and US; Project Gutenberg #345',
    isFeatured: false,
  },
  {
    gutenbergId: 35,
    title: 'The Time Machine',
    author: 'H. G. Wells',
    authorDeathYear: 1946,
    genre: 'Science Fiction',
    tags: ['sci-fi', 'time-travel', 'dystopia', 'classic'],
    description:
      'A Victorian inventor travels hundreds of thousands of years into the future and discovers the Eloi and Morlocks.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/35',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/35/pg35.txt',
    licenseInfo: 'Public Domain in India (author d. 1946) and US; Project Gutenberg #35',
    isFeatured: true,
  },
  {
    gutenbergId: 36,
    title: 'The War of the Worlds',
    author: 'H. G. Wells',
    authorDeathYear: 1946,
    genre: 'Science Fiction',
    tags: ['sci-fi', 'invasion', 'classic'],
    description:
      'Martian cylinders land in southern England, chronicling humanity’s struggle to survive an alien invasion.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/36',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/36/pg36.txt',
    licenseInfo: 'Public Domain in India (author d. 1946) and US; Project Gutenberg #36',
    isFeatured: false,
  },
  {
    gutenbergId: 120,
    title: 'Treasure Island',
    author: 'Robert Louis Stevenson',
    authorDeathYear: 1894,
    genre: 'Adventure',
    tags: ['adventure', 'pirates', 'seafaring', 'classic'],
    description:
      'Young Jim Hawkins sets sail aboard the Hispaniola in search of Captain Flint’s buried treasure alongside Long John Silver.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/120',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/120/pg120.txt',
    licenseInfo: 'Public Domain in India (author d. 1894) and US; Project Gutenberg #120',
    isFeatured: false,
  },
  {
    gutenbergId: 113,
    title: 'The Secret Garden',
    author: 'Frances Hodgson Burnett',
    authorDeathYear: 1924,
    genre: 'Classic Literature',
    tags: ['classic', 'coming-of-age', 'yorkshire'],
    description:
      'Orphaned Mary Lennox discovers a locked, overgrown garden at Misselthwaite Manor that transforms everyone around it.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/113',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/113/pg113.txt',
    licenseInfo: 'Public Domain in India (author d. 1924) and US; Project Gutenberg #113',
    isFeatured: false,
  },
  {
    gutenbergId: 55,
    title: 'The Wonderful Wizard of Oz',
    author: 'L. Frank Baum',
    authorDeathYear: 1919,
    genre: 'Fantasy',
    tags: ['fantasy', 'adventure', 'oz', 'classic'],
    description:
      'Dorothy and Toto are swept by a cyclone to the Land of Oz and follow the Yellow Brick Road to the Emerald City.',
    language: 'en-IN',
    sourceName: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/55',
    txtDownloadUrl: 'https://www.gutenberg.org/cache/epub/55/pg55.txt',
    licenseInfo: 'Public Domain in India (author d. 1919) and US; Project Gutenberg #55',
    isFeatured: false,
  },
] as const;

export function stripProjectGutenbergBoilerplate(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const startMatch = normalized.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  const endMatch = normalized.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);

  const startIdx = startMatch && startMatch.index !== undefined
    ? startMatch.index + startMatch[0].length
    : 0;
  const endIdx = endMatch && endMatch.index !== undefined
    ? endMatch.index
    : normalized.length;

  return normalized.slice(startIdx, endIdx).trim();
}
