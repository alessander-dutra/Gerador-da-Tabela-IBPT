import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Note: In a real project you would install clsx and tailwind-merge. 
// Since we are in a pure TSX environment without npm install capabilities in this prompt context,
// we will implement a simplified version or just standard string concatenation if libraries aren't available.
// However, assuming standard React environment availability:

export function cn(...inputs: (string | undefined | null | false)[]) {
  return inputs.filter(Boolean).join(" ");
}

export const formatDate = (dateString: string) => {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(new Date(dateString));
};